using System.Collections;
using System.Collections.Concurrent;
using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using System.Reflection;
using NCalc;
using NCalc.Cache;
using NCalc.Factories;
using NCalc.Handlers;
using QuestViva.Engine;
using QuestViva.Engine.Functions;
using QuestViva.Engine.Scripts;

namespace QuestViva.Engine.Expressions;

public class NcalcExpressionEvaluator<T> : IExpressionEvaluator<T>, IDynamicExpressionEvaluator
{
    private readonly ScriptContext _scriptContext;
    private readonly Expression _nCalcExpression;
    private readonly ExpressionOwner _expressionOwner;
    private readonly string _expression;

    private static readonly ExpressionConfiguration Configuration =
        ExpressionConfiguration.FromOptions(ExpressionOptions.NoStringTypeCoercion);

    public NcalcExpressionEvaluator(string expression, ScriptContext scriptContext)
    {
        ScriptDispatchRoots.EnsureRooted();
        _scriptContext = scriptContext;
        _expressionOwner = scriptContext.WorldModel.ExpressionOwner;
        _expression = Utility.ResolveElementName(expression);
        scriptContext.WorldModel.ExpressionCreated?.Invoke(expression);

        _nCalcExpression = new QuestNCalcExpression(expression,
            Configuration,
            // Invariant so "text" + 100.4 prints "100.4" whatever the host's locale (the default is
            // CultureInfo.CurrentCulture, which gives "100,4" on e.g. a Swedish machine).
            CultureInfo.InvariantCulture,
            QuestNCalcExpressionFactory.GetInstance(),
            LogicalExpressionCache.GetInstance());

        _nCalcExpression.EvaluateParameter += EvaluateParameter;
        _nCalcExpression.EvaluateAsyncFunction += EvaluateFunctionAsync;
        _nCalcExpression.EvaluateBinaryAsync += EvaluateBinaryAsync;
    }

    async Task<object?> IDynamicExpressionEvaluator.EvaluateAsync(Context c)
    {
        return await EvaluateAsync(c);
    }

    public async Task<T> EvaluateAsync(Context c)
    {
        // Setting an AsyncLocal inside this async method only affects this evaluation's own async
        // flow: the caller's value comes back when it returns, and NCalc's event handlers below
        // see this evaluation's state, not the state of a nested one.
        var state = new EvaluationState(c);
        _state.Value = state;
        try
        {
            var result = CoerceLong(await _nCalcExpression.EvaluateAsync());

            if (typeof(T) == typeof(double) && result is int i)
            {
                return (T) (object) (double) i;
            }

            // Unboxing null to a value type throws a raw NullReferenceException - typically this
            // is an attribute that has never been set, as in 'if (obj.flag)'.
            if (result is null && default(T) is not null)
            {
                var usage = typeof(T) == typeof(bool) ? "as true or false" : "here";
                throw new Exception(state.LastNullPropertyAccessDescription != null
                    ? $"'{state.LastNullPropertyAccessDescription}' is null (it has not been set) and cannot be used {usage}."
                    : $"This value cannot be used {usage} because it has not been set - check whether an attribute or variable has been assigned a value before using it.");
            }

            // T is unconstrained, so a null result (e.g. for Expression<object>) is passed through as-is
            return (T) result!;
        }
        catch (Exception ex)
        {
            var innerMessage = ex.InnerException?.Message ?? ex.Message;
            throw new Exception($"Error evaluating expression '{_expression}': {innerMessage}", ex);
        }
    }

    // NCalc returns Int64 for integer literals; coerce to Int32 to match engine expectations.
    [return: NotNullIfNotNull(nameof(value))]
    private static object? CoerceLong(object? value)
    {
        return value is long l ? (int) l : value;
    }

    // The state of one evaluation. Every call of a script line shares this evaluator, so a
    // function that calls itself from an expression ("Fact(n - 1) * n") evaluates it again while
    // the outer evaluation is still running. Each evaluation therefore keeps its own state rather
    // than sharing instance fields, or the outer one reads the inner call's variables (#3218).
    // An AsyncLocal rather than a save-and-restore around each evaluation, because evaluations need
    // not finish in the order they started: a function can suspend on a wait or get input while
    // another script evaluates the same line.
    private sealed class EvaluationState(Context context)
    {
        public Context Context { get; } = context;

        // Set to true while evaluating cast()'s type argument so EvaluateParameter
        // returns the identifier name as a string rather than trying to resolve it as a variable.
        public bool EvaluatingCastType { get; set; }

        // Set by __Quest_PropertyAccess__ (see EvaluateAslFunctionAsync) whenever it resolves to null
        // because the attribute has never been assigned, e.g. "object.unsetattribute". EvaluateBinaryAsync
        // snapshots this right after evaluating each operand so a null-operand error can name the
        // actual unset attribute instead of just saying "this value".
        public string? LastNullPropertyAccessDescription { get; set; }
    }

    private readonly AsyncLocal<EvaluationState?> _state = new();

    // Set at the start of EvaluateAsync, before NCalc raises any of the evaluation events below
    private EvaluationState State => _state.Value!;

    private void EvaluateParameter(string name, ParameterEventArgs args)
    {
        var tryMath = EvaluateVariableFromType(typeof(Math), name);
        if (tryMath.handled && Quest5Math.IsQuest5Constant(name))
        {
            args.Result = tryMath.result;
            return;
        }

        if (State.EvaluatingCastType)
        {
            args.Result = name.ToLowerInvariant();
            return;
        }

        if (TryResolveVariable(name, out var result))
        {
            args.Result = result;
            return;
        }

        if (tryMath.handled)
        {
            args.Result = tryMath.result;
            return;
        }

        throw new Exception($"Unknown object or variable '{name}'");
    }

    private bool TryResolveVariable(string name, out object? result)
    {
        result = null;
        if (name.Equals("null", StringComparison.InvariantCultureIgnoreCase)) return true;

        if (State.Context.Parameters?.TryGetValue(name, out result) == true)
            return true;

        if (!_scriptContext.WorldModel.TryResolveExpressionElement(Utility.ResolveElementName(name), out var element))
            return false;

        result = element;
        return true;
    }

    private async Task EvaluateFunctionAsync(string name, FunctionEventArgs args)
    {
        var tryExpressionOwner =
            await EvaluateFunctionFromTypeAsync(typeof(ExpressionOwner), _expressionOwner, name, args.Parameters);
        if (tryExpressionOwner.handled)
        {
            args.Result = tryExpressionOwner.result;
            return;
        }

        // A Math method that Quest 5 didn't have is only called when the game has no function of
        // that name - see Quest5Math
        if (!Quest5Math.IsNewMethod(name) || _scriptContext.WorldModel.Procedure(name) == null)
        {
            var tryMath = await EvaluateFunctionFromTypeAsync(typeof(Math), null, name, args.Parameters);
            if (tryMath.handled)
            {
                args.Result = tryMath.result;
                return;
            }
        }

        var tryStringFunctions = await EvaluateFunctionFromTypeAsync(typeof(StringFunctions), null, name, args.Parameters);
        if (tryStringFunctions.handled)
        {
            args.Result = tryStringFunctions.result;
            return;
        }

        var tryDateTimeFunctions = await EvaluateFunctionFromTypeAsync(typeof(DateTimeFunctions), null, name, args.Parameters);
        if (tryDateTimeFunctions.handled)
        {
            args.Result = tryDateTimeFunctions.result;
            return;
        }

        args.Result = await EvaluateAslFunctionAsync(name, args);
    }

    private static async Task<(bool handled, object? result)> EvaluateFunctionFromTypeAsync([DynamicallyAccessedMembers(DynamicallyAccessedMemberTypes.PublicMethods)] Type type, object? instance,
        string name, FunctionData parameters)
    {
        var methods = GetPublicMethodsByName(type, name);
        if (methods == null) return (false, null);

        var evaluatedArgs = new object?[parameters.Count];
        for (var i = 0; i < parameters.Count; i++)
            evaluatedArgs[i] = CoerceLong(await parameters.EvaluateAsync(i));

        var (handled, result) = DispatchToMethod(methods, instance, name, evaluatedArgs);
        if (handled && result is Task task)
        {
            await task;
#pragma warning disable IL2075 // Task<T>.Result is a BCL property, always available at runtime
            result = task.GetType().GetProperty("Result")?.GetValue(task);
#pragma warning restore IL2075
        }
        return (handled, result);
    }

    // Concurrent because games in separate WorldModels can be running on different threads at
    // once, e.g. headless sessions or parallel tests.
    private static readonly ConcurrentDictionary<(Type, string), MethodBase[]?> MethodCache = [];

    private static MethodBase[]? GetPublicMethodsByName([DynamicallyAccessedMembers(DynamicallyAccessedMemberTypes.PublicMethods)] Type type, string name)
    {
        var key = (type, name);
        if (MethodCache.TryGetValue(key, out var cached))
            return cached;

        var methods = type.GetMethods()
            .Where(m => m.IsPublic && m.Name.Equals(name, StringComparison.InvariantCultureIgnoreCase))
            .ToArray<MethodBase>();
        var result = methods.Length == 0 ? null : methods;
        MethodCache[key] = result;
        return result;
    }

    private static (bool handled, object? result) DispatchToMethod(MethodBase[] methods, object? instance, string name,
        object?[] evaluatedArgs)
    {
        // First, try to find a method with a params parameter.
        var paramsMethods = methods
            .Where(m =>
            {
                var ps = m.GetParameters();
                return ps.Length > 0 &&
                       ps.Last().IsDefined(typeof(ParamArrayAttribute), false);
            })
            .ToArray();

        foreach (var method in paramsMethods)
        {
            var ps = method.GetParameters();
            var fixedParamCount = ps.Length - 1; // the last parameter is the params array

            // We must have at least as many arguments as the fixed parameters.
            if (evaluatedArgs.Length < fixedParamCount)
            {
                continue;
            }

            var fixedArgsMatch = true;
            for (var i = 0; i < fixedParamCount; i++)
            {
                if (evaluatedArgs[i] == null ||
                    ps[i].ParameterType.IsInstanceOfType(evaluatedArgs[i]))
                {
                    continue;
                }

                fixedArgsMatch = false;
                break;
            }

            if (!fixedArgsMatch)
            {
                continue;
            }

            // We assume here that all extra arguments (if any) can be converted to the element type.
            var elementType = ps.Last().ParameterType.GetElementType()!;
            var paramsCount = evaluatedArgs.Length - fixedParamCount;
#pragma warning disable IL3050 // elementType is derived from a statically-typed parameter reflection; safe in this context
            var paramsArray = Array.CreateInstance(elementType, paramsCount);
#pragma warning restore IL3050
            for (var i = 0; i < paramsCount; i++)
            {
                var arg = evaluatedArgs[fixedParamCount + i];
                if (arg != null && !elementType.IsInstanceOfType(arg))
                {
                    fixedArgsMatch = false;
                    break;
                }

                paramsArray.SetValue(arg, i);
            }

            if (!fixedArgsMatch)
            {
                continue;
            }

            // Build the new arguments list: fixed parameters + one array for the params parameter.
            var newArgs = evaluatedArgs.Take(fixedParamCount)
                .Concat([paramsArray])
                .ToArray();
            return (true, method.Invoke(instance, newArgs));
        }

        // If no params-method was found that can handle these arguments, try a normal method.
        var types = evaluatedArgs.Select(a => a?.GetType() ?? typeof(object)).ToArray();
        var methodNoParams = Type.DefaultBinder!.SelectMethod(BindingFlags.Default, methods, types, null);

        // DefaultBinder can't match when null args produce typeof(object) as a stand-in type.
        // Fall back to the first overload where all non-null args are type-compatible.
        if (methodNoParams == null && evaluatedArgs.Any(a => a == null))
        {
            methodNoParams = methods.OfType<MethodBase>().FirstOrDefault(m =>
            {
                var ps = m.GetParameters();
                if (ps.Length != evaluatedArgs.Length) return false;
                for (var i = 0; i < evaluatedArgs.Length; i++)
                {
                    if (evaluatedArgs[i] == null)
                    {
                        if (ps[i].ParameterType.IsValueType &&
                            Nullable.GetUnderlyingType(ps[i].ParameterType) == null)
                            return false;
                        continue;
                    }
                    if (!ps[i].ParameterType.IsInstanceOfType(evaluatedArgs[i])) return false;
                }
                return true;
            });
        }

        if (methodNoParams == null)
        {
            throw new Exception(DescribeUnhandledParameters(name, evaluatedArgs));
        }

        return (true, methodNoParams.Invoke(instance, evaluatedArgs));
    }

    // FLEE compiled expressions to IL so C# operator overloads (e.g. QuestList<T> - Element)
    // resolved automatically. NCalc evaluates at runtime and doesn't use operator overloads,
    // so we intercept binary operations on non-standard types and dispatch via reflection.
    private async Task EvaluateBinaryAsync(BinaryEventArgs args)
    {
        if (args.BinaryExpression.Type is BinaryExpressionType.And or BinaryExpressionType.Or
            or BinaryExpressionType.BitwiseXOr)
        {
            await EvaluateAndOrXorAsync(args);
            return;
        }

        var isEquality = args.BinaryExpression.Type is BinaryExpressionType.Equal or BinaryExpressionType.NotEqual;
        var isInOperator = args.BinaryExpression.Type is BinaryExpressionType.In or BinaryExpressionType.NotIn;

        var isBitwise = args.BinaryExpression.Type is BinaryExpressionType.LeftShift or BinaryExpressionType.RightShift
            or BinaryExpressionType.BitwiseAnd or BinaryExpressionType.BitwiseOr;

        var operatorName = args.BinaryExpression.Type switch
        {
            BinaryExpressionType.Plus => "op_Addition",
            BinaryExpressionType.Minus => "op_Subtraction",
            BinaryExpressionType.Times => "op_Multiply",
            BinaryExpressionType.Div => "op_Division",
            BinaryExpressionType.Modulo => "op_Modulus",
            _ => null
        };

        if (operatorName == null && !isEquality && !isInOperator && !isBitwise) return;

        var state = State;
        state.LastNullPropertyAccessDescription = null;
        var left = await args.LeftValueAsync();
        var leftNullDescription = left is null ? state.LastNullPropertyAccessDescription : null;

        state.LastNullPropertyAccessDescription = null;
        var right = await args.RightValueAsync();
        var rightNullDescription = right is null ? state.LastNullPropertyAccessDescription : null;

        // NCalc's built-in 'in' operator does a plain foreach over the right-hand IEnumerable,
        // which for IDictionary yields boxed KeyValuePairs rather than keys, so it can never
        // match a key on the left. Route dictionaries through IDictionary.Contains(key) instead,
        // matching DictionaryContains()'s behaviour.
        if (isInOperator)
        {
            if (right is IDictionary dictionary)
            {
                var contains = left != null && dictionary.Contains(left);
                args.Result = args.BinaryExpression.Type == BinaryExpressionType.In ? contains : !contains;
            }

            return;
        }

        if (isBitwise)
        {
            if (left is null || right is null)
            {
                throw new Exception(NullInCalculationMessage(left is null ? leftNullDescription : rightNullDescription));
            }

            args.Result = EvaluateBitwise(args.BinaryExpression.Type, left, right);
            return;
        }

        HandleBinaryResult(args, isEquality, operatorName, left, right, leftNullDescription, rightNullDescription);
    }

    // In FLEE, "and", "or" and "xor" are logical operators for booleans but bitwise operators for
    // integers (e.g. "seed and 0x7FFF"), whereas NCalc's And/Or always convert both sides to
    // booleans. The "xor" keyword is parsed as BitwiseXOr, so it arrives here too.
    private static async Task EvaluateAndOrXorAsync(BinaryEventArgs args)
    {
        var type = args.BinaryExpression.Type;
        var left = await args.LeftValueAsync();

        object? right = null;
        var rightEvaluated = false;
        if (IsIntegerType(left))
        {
            right = await args.RightValueAsync();
            rightEvaluated = true;
            if (IsIntegerType(right))
            {
                var l = Convert.ToInt64(left);
                var r = Convert.ToInt64(right);
                args.Result = type switch
                {
                    BinaryExpressionType.And => l & r,
                    BinaryExpressionType.Or => l | r,
                    _ => l ^ r
                };
                return;
            }
        }

        // Logical: "and"/"or" short-circuit, so the right side is only evaluated when needed.
        var leftBool = ToBoolean(left);
        if (type == BinaryExpressionType.And && !leftBool)
        {
            args.Result = false;
            return;
        }

        if (type == BinaryExpressionType.Or && leftBool)
        {
            args.Result = true;
            return;
        }

        if (!rightEvaluated) right = await args.RightValueAsync();
        var rightBool = ToBoolean(right);
        args.Result = type == BinaryExpressionType.BitwiseXOr ? leftBool != rightBool : rightBool;
    }

    // NCalc converts the operands of "<<", ">>", "&" and "|" to UInt64, which isn't a Quest type and
    // can't hold a negative number.
    private static object EvaluateBitwise(BinaryExpressionType type, object left, object right)
    {
        // "&" and "|" mean the same as "and" and "or" when either side is a boolean, except that
        // both sides are always evaluated.
        if (type is BinaryExpressionType.BitwiseAnd or BinaryExpressionType.BitwiseOr && (left is bool || right is bool))
        {
            var leftBool = ToBoolean(left);
            var rightBool = ToBoolean(right);
            return type == BinaryExpressionType.BitwiseAnd ? leftBool && rightBool : leftBool || rightBool;
        }

        var l = ToInt64(left);
        var r = ToInt64(right);
        return type switch
        {
            BinaryExpressionType.BitwiseAnd => l & r,
            BinaryExpressionType.BitwiseOr => l | r,
            BinaryExpressionType.LeftShift => ShiftLeft(l, r),
            _ => l >> ShiftCount(l, r)
        };
    }

    // Whole-number literals reach here as longs, so the value rather than the type says whether
    // this is an int. An int is shifted as 32 bits, as in FLEE, so "1 << 31 >> 31" is -1. Only a
    // hexadecimal literal such as 0xFFFFFFFF, or a calculation on the way to a result, is bigger.
    private static long ShiftLeft(long value, long count) =>
        IsInt32(value) ? (int) value << ShiftCount(value, count) : value << ShiftCount(value, count);

    private static int ShiftCount(long value, long count) => (int) (count & (IsInt32(value) ? 31 : 63));

    private static bool IsInt32(long value) => value is >= int.MinValue and <= int.MaxValue;

    private static long ToInt64(object value) => Convert.ToInt64(value, CultureInfo.InvariantCulture);

    private static string NullInCalculationMessage(string? description) => description != null
        ? $"'{description}' is null (it has not been set) and cannot be used in this calculation."
        : "Cannot use this value in a calculation because it has not been set - check whether an attribute or variable has been assigned a value before using it.";

    private static bool ToBoolean(object? value) => Convert.ToBoolean(value, CultureInfo.InvariantCulture);

    // An attribute rather than #pragma: a pragma only silences the Roslyn analyzer, not the IL
    // trimmer that runs on publish.
    [UnconditionalSuppressMessage("Trimming", "IL2072", Justification = "Types exposed to scripts are rooted in ScriptDispatchRoots.cs")]
    private static void HandleBinaryResult(BinaryEventArgs args, bool isEquality, string? operatorName, object? left,
        object? right, string? leftNullDescription, string? rightNullDescription)
    {
        // NCalc's internal equality logic calls Convert.ChangeType() which requires IConvertible.
        // Element doesn't implement IConvertible, so intercept equality/inequality for non-standard
        // types and use Equals() instead — matching FLEE's behaviour of returning false for
        // cross-type comparisons (e.g. string vs Element, or Element vs string).
        if (isEquality && (!IsStandardNCalcType(left) || !IsStandardNCalcType(right)))
        {
            var equal = Equals(left, right);
            args.Result = args.BinaryExpression.Type == BinaryExpressionType.Equal ? equal : !equal;
            return;
        }

        // NCalc always returns Double for /, but FLEE compiled to IL where int/int = int.
        // Intercept integer division to match FLEE's behavior.
        if (args.BinaryExpression.Type == BinaryExpressionType.Div
            && IsIntegerType(left) && IsIntegerType(right))
        {
            args.Result = Convert.ToInt64(left) / Convert.ToInt64(right);
            return;
        }

        // Let NCalc handle standard numeric/bool/string/null operations natively
        if (IsStandardNCalcType(left) && IsStandardNCalcType(right))
        {
            // NCalc's native arithmetic throws a raw NullReferenceException when an operand is
            // null instead of a proper value - this typically means the operand is an attribute
            // that has never been assigned. Equality/inequality already handles null cleanly
            // (both here and natively in NCalc), so this only needs to guard arithmetic.
            //
            // "text" + unset is *not* arithmetic: it's string concatenation, where both .NET and
            // NCalc treat a null operand as an empty string, and real games rely on that. Core's
            // own FormatStatusAttribute concatenates a status attribute's value with no null check
            // whenever the attribute has no format string ('CapFirst(attr) + ": " + value'), so
            // guarding it here turns every status bar listing a not-yet-set attribute into a
            // script error.
            if (!isEquality && (left is null || right is null) && !IsStringConcatenation(args, left, right))
            {
                throw new Exception(NullInCalculationMessage(left is null ? leftNullDescription : rightNullDescription));
            }

            return;
        }

        var leftType = left?.GetType();
        var rightType = right?.GetType();

        foreach (var declaringType in new[] { leftType, rightType }.Where(t => t != null).Distinct())
        {
            // operatorName is only null for equality, which is always handled above
            var method = TryFindOperatorOverload(declaringType!, operatorName!, leftType, rightType);
            if (method != null)
            {
                args.Result = method.Invoke(null, [left, right]);
                return;
            }
        }
    }

    // '+' means concatenation as soon as either side is a string, so a null on the other side is
    // an empty string rather than an unset number - see the guard in HandleBinaryResult.
    private static bool IsStringConcatenation(BinaryEventArgs args, object? left, object? right) =>
        args.BinaryExpression.Type == BinaryExpressionType.Plus && (left is string || right is string);

    private static bool IsStandardNCalcType(object? value) =>
        value is null or int or long or double or float or decimal or byte or short or uint or ulong or ushort or sbyte or bool or string;

    // "ToInt function can't take a double", "Left function can't take a string and a double". This
    // is also what a call with the wrong number of parameters gets, so it lists every one.
    private static string DescribeUnhandledParameters(string name, object?[] args)
    {
        if (args.Length == 0)
        {
            return $"{name} function can't be called with no parameters";
        }

        var described = args.Select(a => WithArticle(QuestTypeName(a))).ToList();
        var list = described.Count == 1
            ? described[0]
            : $"{string.Join(", ", described.Take(described.Count - 1))} and {described[^1]}";
        return $"{name} function can't take {list}";
    }

    private static string WithArticle(string typeName) => typeName switch
    {
        "null" => "null",
        _ when "aeiou".Contains(char.ToLowerInvariant(typeName[0])) => $"an {typeName}",
        _ => $"a {typeName}"
    };

    // The type name an author knows a value by, as TypeOf gives it ("int" rather than "Int32"),
    // falling back to the .NET name for anything that isn't a Quest type.
    private static string QuestTypeName(object? value)
    {
        if (value == null)
        {
            return "null";
        }

        try
        {
            return WorldModel.ConvertTypeToTypeName(value.GetType());
        }
        catch (ArgumentOutOfRangeException)
        {
            return value.GetType().Name;
        }
    }

    private static bool IsIntegerType(object? value) =>
        value is int or long or byte or short or uint or ulong or ushort or sbyte;

    private static MethodInfo? TryFindOperatorOverload([DynamicallyAccessedMembers(DynamicallyAccessedMemberTypes.PublicMethods)] Type declaringType, string operatorName, Type? leftType, Type? rightType)
    {
        foreach (var method in declaringType.GetMethods(BindingFlags.Public | BindingFlags.Static)
            .Where(m => m.Name == operatorName))
        {
            var ps = method.GetParameters();
            if (ps.Length != 2) continue;
            if (leftType != null && !ps[0].ParameterType.IsAssignableFrom(leftType)) continue;
            if (rightType != null && !ps[1].ParameterType.IsAssignableFrom(rightType)) continue;
            return method;
        }
        return null;
    }

    private static (bool handled, object? result) EvaluateVariableFromType([DynamicallyAccessedMembers(DynamicallyAccessedMemberTypes.PublicFields)] Type type, string name)
    {
        var fields = type
            .GetFields(BindingFlags.Public | BindingFlags.Static)
            .Where(f => f.IsLiteral && !f.IsInitOnly)
            .ToArray();

        var field = fields.FirstOrDefault(f => f.Name.Equals(name, StringComparison.InvariantCultureIgnoreCase));

        if (field == null)
        {
            return (false, null);
        }

        return (true, field.GetRawConstantValue());
    }

    private async Task<object?> EvaluateAslFunctionAsync(string name, FunctionEventArgs args)
    {
        if (name == "__Quest_MethodCall__")
        {
            if (args.Parameters.Count < 2)
                throw new Exception("__Quest_MethodCall__ requires at least 2 arguments");
            var receiver = CoerceLong(await args.Parameters.EvaluateAsync(0));
            var methodName = await args.Parameters.EvaluateAsync(1) as string
                ?? throw new Exception("__Quest_MethodCall__ second argument must be a string method name");
            var methodArgs = new object?[args.Parameters.Count - 2];
            for (var i = 0; i < methodArgs.Length; i++)
                methodArgs[i] = CoerceLong(await args.Parameters.EvaluateAsync(i + 2));
            return DispatchMethodCall(receiver, methodName, methodArgs);
        }

        if (name == "__Quest_PropertyAccess__")
        {
            if (args.Parameters.Count != 2)
                throw new Exception("__Quest_PropertyAccess__ requires exactly 2 arguments");
            var receiver = await args.Parameters.EvaluateAsync(0);
            var propertyName = await args.Parameters.EvaluateAsync(1) as string
                ?? throw new Exception("__Quest_PropertyAccess__ second argument must be a property name string");
            if (receiver is Element element)
            {
                var fieldName = Utility.ResolveElementName(propertyName);
                if (!element.Fields.Exists(fieldName, true))
                {
                    // Record what produced this null, so a guard further up the evaluation (e.g.
                    // arithmetic on a null operand) can name the actual unset attribute in its
                    // error message instead of just saying "this value".
                    State.LastNullPropertyAccessDescription = $"{element.Name}.{propertyName}";
                    return null;
                }

                return element.Fields.Get(fieldName);
            }
#pragma warning disable IL2075 // script-accessible types are explicitly rooted in ScriptDispatchRoots.cs
            var prop = receiver?.GetType().GetProperty(propertyName,
                BindingFlags.Public | BindingFlags.Instance | BindingFlags.IgnoreCase);
#pragma warning restore IL2075
            if (prop != null)
                return prop.GetValue(receiver);
            throw new Exception($"Property '{propertyName}' not found on '{receiver?.GetType().Name}'");
        }

        if (name == "__Quest_Index__")
        {
            if (args.Parameters.Count != 2)
                throw new Exception("Subscript operator requires exactly 2 operands");
            State.LastNullPropertyAccessDescription = null;
            var collection = await args.Parameters.EvaluateAsync(0);
            if (collection == null)
                throw new Exception(NullValueMessage("indexed"));
            State.LastNullPropertyAccessDescription = null;
            var key = CoerceLong(await args.Parameters.EvaluateAsync(1));
            if (collection is IQuestList)
                return _expressionOwner.ListItem(collection, ListIndex(key));
            if (key == null)
                throw new Exception(NullValueMessage("used as a dictionary key"));
            return _expressionOwner.DictionaryItem(collection, key.ToString());
        }

        if (name == "__Quest_BitwiseNot__")
        {
            State.LastNullPropertyAccessDescription = null;
            return await args.Parameters.EvaluateAsync(0) switch
            {
                null => throw new Exception(NullInCalculationMessage(State.LastNullPropertyAccessDescription)),
                bool b => !b,
                var value => ~ToInt64(value)
            };
        }

        if (name.Equals("cast", StringComparison.InvariantCultureIgnoreCase))
        {
            if (args.Parameters.Count != 2)
                throw new Exception("cast() expects 2 parameters: value and type");
            var value = CoerceLong(await args.Parameters.EvaluateAsync(0));
            var state = State;
            state.EvaluatingCastType = true;
            object? typeArg;
            try { typeArg = await args.Parameters.EvaluateAsync(1); }
            finally { state.EvaluatingCastType = false; }
            var typeName = typeArg as string
                ?? throw new Exception("cast() second parameter must be a type name (int, double, string, bool)");
            return CastValue(value, typeName);
        }

        if (name.Equals("if", StringComparison.InvariantCultureIgnoreCase))
        {
            if (args.Parameters.Count != 3)
                throw new Exception("'if' function expects 3 parameters: condition, trueValue, falseValue");
            var condition = await args.Parameters.EvaluateAsync(0);
            return condition is true
                ? await args.Parameters.EvaluateAsync(1)
                : await args.Parameters.EvaluateAsync(2);
        }

        if (name == "IsDefined")
        {
            if (args.Parameters.Count != 1)
                throw new Exception("IsDefined function expects 1 parameter");
            if (await args.Parameters.EvaluateAsync(0) is not string variableName)
                throw new Exception("IsDefined function expects a string parameter");
            return State.Context.Parameters?.ContainsKey(variableName) == true;
        }

        return await RunQuestProcedureAsync(name, args.Parameters.Count,
            i => args.Parameters.EvaluateAsync(i));
    }

    // The index in "list[index]". An index worked out with a division ("list[count / 2.0]") is a
    // double, so a whole-number double is accepted too.
    private int ListIndex(object? key)
    {
        switch (key)
        {
            case int i:
                return i;
            case double d when d == Math.Floor(d) && d is >= int.MinValue and <= int.MaxValue:
                return (int) d;
            case null:
                throw new Exception(NullValueMessage("used as a list index"));
            default:
                throw new Exception($"A list index must be a whole number, but got {ExpressionOwner.DescribeValue(key)}.");
        }
    }

    // Names the unset attribute when the null came from one, as EvaluateAsync's message does
    private string NullValueMessage(string usage)
    {
        return State.LastNullPropertyAccessDescription != null
            ? $"'{State.LastNullPropertyAccessDescription}' is null (it has not been set) and cannot be {usage}."
            : $"This value is null and cannot be {usage} - check whether it has been assigned a value.";
    }

    private async Task<object?> RunQuestProcedureAsync(string name, int argCount, Func<int, Task<object?>> evaluateArgAsync)
    {
        var proc = _scriptContext.WorldModel.Procedure(name);

        if (proc == null)
        {
            throw new Exception($"Unknown function '{name}'");
        }

        var paramNames = proc.Fields[FieldDefinitions.ParamNames];
        ExpressionOwner.CheckArgumentCount(name, argCount, paramNames?.Count ?? 0);

        var parameters = new Parameters();

        for (var cnt = 0; cnt < argCount; cnt++)
        {
            parameters.Add((string) paramNames![cnt]!, await evaluateArgAsync(cnt));
        }

        return await _scriptContext.WorldModel.RunProcedureAsync(name, parameters, true);
    }

    // An attribute rather than #pragma: a pragma only silences the Roslyn analyzer, not the IL
    // trimmer that runs on publish.
    [UnconditionalSuppressMessage("Trimming", "IL2075", Justification = "Script-accessible types are explicitly rooted in ScriptDispatchRoots.cs")]
    private static object? DispatchMethodCall(object? receiver, string methodName, object?[] methodArgs)
    {
        var argTypes = methodArgs.Select(a => a?.GetType() ?? typeof(object)).ToArray();
        var method = receiver?.GetType().GetMethod(methodName, argTypes);

        if (method == null && methodArgs.Any(a => a == null))
        {
            method = receiver?.GetType().GetMethods()
                .Where(m => m.Name == methodName)
                .FirstOrDefault(m =>
                {
                    var ps = m.GetParameters();
                    if (ps.Length != methodArgs.Length) return false;
                    for (var i = 0; i < methodArgs.Length; i++)
                    {
                        if (methodArgs[i] == null)
                        {
                            if (ps[i].ParameterType.IsValueType &&
                                Nullable.GetUnderlyingType(ps[i].ParameterType) == null)
                                return false;
                            continue;
                        }
                        if (!ps[i].ParameterType.IsInstanceOfType(methodArgs[i])) return false;
                    }
                    return true;
                });
        }

        if (method == null)
            throw new Exception($"Method '{methodName}' not found on '{receiver?.GetType().Name}'");
        return method.Invoke(receiver, methodArgs);
    }

    // In the invariant culture, like the rest of the evaluator, so that cast(1.5, "string") is
    // "1.5" whatever the player's locale.
    private static object? CastValue(object? value, string typeName) => typeName switch
    {
        "boolean" => Convert.ToBoolean(value, CultureInfo.InvariantCulture),
        "byte" => Convert.ToByte(value, CultureInfo.InvariantCulture),
        "sbyte" => Convert.ToSByte(value, CultureInfo.InvariantCulture),
        "short" => Convert.ToInt16(value, CultureInfo.InvariantCulture),
        "ushort" => Convert.ToUInt16(value, CultureInfo.InvariantCulture),
        "int" => (int) Convert.ToDouble(value, CultureInfo.InvariantCulture),
        "uint" => Convert.ToUInt32(value, CultureInfo.InvariantCulture),
        "long" => Convert.ToInt64(value, CultureInfo.InvariantCulture),
        "ulong" => Convert.ToUInt64(value, CultureInfo.InvariantCulture),
        "single" => Convert.ToSingle(value, CultureInfo.InvariantCulture),
        "double" => Convert.ToDouble(value, CultureInfo.InvariantCulture),
        "decimal" => Convert.ToDecimal(value, CultureInfo.InvariantCulture),
        "char" => Convert.ToChar(value, CultureInfo.InvariantCulture),
        "object" => value,
        "string" => Convert.ToString(value, CultureInfo.InvariantCulture),
        _ => throw new Exception($"cast(): unknown type '{typeName}'")
    };
}
