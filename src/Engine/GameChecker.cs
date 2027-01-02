using NCalc;
using QuestViva.Engine.Expressions;
using QuestViva.Engine.Functions;
using QuestViva.Engine.Scripts;
using QuestViva.Engine.Types;

namespace QuestViva.Engine;

// One problem GameChecker found, each one something that fails when the game runs it. Element and
// Attribute say where, when it's known: Kind is the element's kind ("object", "exit", "command",
// "function", "type", ...), and Filename the library it comes from, or null for the game file itself.
// Text is Message in a form the Editor can translate, when there is one: Message is always English.
public sealed record CheckProblem(
    string Message,
    string? Kind = null,
    string? Element = null,
    string? Attribute = null,
    string? Filename = null,
    ProblemText? Text = null)
{
    public CheckProblem(ProblemText text, string? kind = null, string? element = null, string? attribute = null,
        string? filename = null)
        : this(text.ToEnglish(), kind, element, attribute, filename, text)
    {
    }

    // This problem, at the same place, saying text instead.
    public CheckProblem Saying(ProblemText text) => this with { Message = text.ToEnglish(), Text = text };

    // This problem, at the same place, saying what went wrong in ex.
    public CheckProblem Saying(Exception ex) =>
        ex is ScriptParseException parse ? Saying(parse.Text) : this with { Message = ex.Message, Text = null };
}

// Finds problems in a loaded game without running it, for `qv check`.
//
// The engine parses a script only when it first runs (LazyLoadScript), and an expression only when
// it's first evaluated, so a game with a misspelt command or function loads cleanly and fails in
// play. GameChecker parses every script in the game's own elements up front, with a ScriptFactory
// that doesn't defer anything, and checks each expression those scripts contain: that it parses,
// and that every function it calls exists, with no more arguments than a game function takes.
// Fewer is fine in an expression: the rest are null, and Core relies on it (QuickParams).
//
// "The game's own elements" means everything except the built-in libraries (Core.aslx, the
// language files, ...), which ship with the engine: the game file's elements, and those of any
// library the author included alongside it. A published .quest file has its libraries inlined,
// so its Core functions are checked too.
//
// Object and variable names in expressions aren't checked: whether "lamp" is an object, a local
// variable or a function parameter depends on what has run before, which a static check can't
// always tell.
public static class GameChecker
{
    // Functions the expression evaluator handles itself, before looking for a game function.
    private static readonly string[] EvaluatorFunctions =
        ["__Quest_MethodCall__", "__Quest_PropertyAccess__", "__Quest_Index__", "__Quest_BitwiseNot__", "cast", "if",
            "IsDefined"];

    // The .NET methods expressions can call by name, which the evaluator tries before game functions.
    // Math methods that Quest 5 didn't have come after game functions, so they aren't here.
    private static readonly HashSet<string> BuiltInFunctions = new(
        typeof(ExpressionOwner).GetMethods()
            .Concat(typeof(Math).GetMethods().Where(m => !Quest5Math.IsNewMethod(m.Name)))
            .Concat(typeof(StringFunctions).GetMethods())
            .Concat(typeof(DateTimeFunctions).GetMethods())
            .Select(m => m.Name),
        StringComparer.InvariantCultureIgnoreCase);

    // Whether name is a function built into the engine, which an expression calls in preference to
    // a game function with the same name. A statement calls the game function. Core relies on this,
    // with library functions such as Ask and ShowMenu beside the engine's own.
    public static bool IsEngineFunction(string name) =>
        EvaluatorFunctions.Contains(name, StringComparer.InvariantCultureIgnoreCase) || BuiltInFunctions.Contains(name);

    // Whether function returns a value but can never give it to anything: one that returns a value
    // is there to be called in an expression, and there the engine's function of the same name runs
    // instead. One with no return type, such as Core's Ask and ShowMenu, is called as a statement,
    // which reaches it.
    public static bool IsHiddenByEngineFunction(Element function) =>
        function.ElemType == ElementType.Function &&
        !string.IsNullOrEmpty(function.Fields[FieldDefinitions.ReturnType]) &&
        IsEngineFunction(function.Name);

    // The world is best loaded in edit mode (InitialiseEdit), which doesn't stop at the first
    // script it can't create. Its scripts are still parsed as playing the game would parse them:
    // edit mode keeps some things as the Editor shows them, such as a switch case's comma-separated
    // values as one expression.
    public static IReadOnlyList<CheckProblem> Check(WorldModel world)
    {
        var problems = new List<CheckProblem>();

        foreach (var displaced in world.Elements.DisplacedLocalElements)
        {
            var replacement = world.Elements.Get(displaced.Name);
            problems.Add(new CheckProblem(
                ProblemText.Of("duplicateElement", ("name", displaced.Name), ("kind", Kind(displaced)),
                    ("replacementKind", Kind(replacement))),
                Kind(displaced), displaced.Name, null, LibraryFilename(displaced)));
        }

        CheckVerbs(world, problems);

        foreach (var function in world.Elements.GetElements(ElementType.Function))
        {
            if (!IsBuiltIn(function) && IsHiddenByEngineFunction(function))
            {
                problems.Add(new CheckProblem(
                    ProblemText.Of("hiddenByEngineFunction", ("name", function.Name)),
                    Kind(function), function.Name, null, LibraryFilename(function)));
            }
        }

        // Every script's text first, in the mode the game was loaded in: getting the text of a
        // script that's partly parsed parses the rest, which must not happen in play mode, where
        // a script that can't be created throws.
        var scripts = new List<(CheckProblem Where, string Text)>();
        foreach (var element in world.Elements.GetElements().ToList())
        {
            if (IsBuiltIn(element))
            {
                continue;
            }

            var filename = LibraryFilename(element);
            foreach (var attribute in element.Fields.FieldNames.ToList())
            {
                switch (element.Fields.Get(attribute))
                {
                    case IScript script:
                        AddScript(Where(element, attribute, filename), script);
                        break;
                    case QuestDictionary<IScript> dictionary:
                        foreach (var (key, value) in dictionary)
                        {
                            AddScript(Where(element, $"{attribute}[\"{key}\"]", filename), value);
                        }

                        break;
                }
            }
        }

        var editMode = world.EditMode;
        world.EditMode = false;
        try
        {
            var factory = new ScriptFactory(world, lazy: false);
            foreach (var (where, text) in scripts)
            {
                CheckScript(world, factory, text, where, problems);
            }
        }
        finally
        {
            world.EditMode = editMode;
        }

        return problems;

        void AddScript(CheckProblem where, IScript script)
        {
            try
            {
                scripts.Add((where,
                    script is LazyLoadScript { UnparsedScript: { } unparsed } ? unparsed : script.Save()));
            }
            catch (Exception ex)
            {
                problems.Add(where.Saying(ex));
            }
        }
    }

    // Core's InitVerbsList, which runs as the game starts, adds every verb to a dictionary keyed by
    // the attribute it runs, for the verbs objects show in the panes. Two verbs with the same
    // attribute make it stop with an error part way through, leaving the verbs after it out. A game verb that only repeats a built-in one, such as "buy", is the usual
    // way to get there: giving the object a script attribute with the built-in verb's name is all
    // that's needed. Replacing a library verb by giving it the same name is fine, as only one is left.
    private static void CheckVerbs(WorldModel world, List<CheckProblem> problems)
    {
        if (!world.Elements.ContainsKey(ElementType.Function, "InitVerbsList"))
        {
            return;
        }

        var verbs = world.Elements.GetElements(ElementType.Object)
            .Where(e => e.Type == ObjectType.Command && e.Fields.HasString("property"))
            .GroupBy(e => e.Fields.GetString("property")!, StringComparer.Ordinal)
            .Where(g => g.Count() > 1);

        foreach (var group in verbs)
        {
            // One report per clash, on the verb the game added: either the game's verb beside a
            // built-in one, or every game verb after the first.
            var first = group.FirstOrDefault(IsBuiltIn) ?? group.First();
            foreach (var verb in group.Where(v => v != first && !IsBuiltIn(v)))
            {
                var other = first;
                var otherFilename = LibraryFilename(other);
                // A verb added in the Editor gets a generated name such as "k94", so say which verb by
                // its pattern too, when it has one.
                var pattern = verb.Fields.Get("pattern") switch
                {
                    EditorCommandPattern { Pattern.Length: > 0 } p => p.Pattern,
                    string { Length: > 0 } p => p,
                    _ => null
                };
                var code = IsBuiltIn(other) ? "verbSharesBuiltInAttribute"
                    : otherFilename != null ? "verbSharesAttributeInLibrary"
                    : "verbSharesAttribute";
                (string, object)[] args =
                    [("attribute", group.Key), ("other", other.Name), ("filename", otherFilename ?? "")];
                problems.Add(new CheckProblem(
                    pattern == null
                        ? ProblemText.Of(code, args)
                        : ProblemText.Of(code + "WithPattern", [("pattern", pattern), ..args]),
                    Kind(verb), verb.Name, "property", LibraryFilename(verb)));
            }
        }
    }

    internal static bool IsBuiltIn(Element element) =>
        element.MetaFields[MetaFieldDefinitions.Library] &&
        element.MetaFields[MetaFieldDefinitions.Filename] is { } filename &&
        WorldModel.IsBuiltInLibrary(Path.GetFileName(filename));

    // The library an element comes from, or null for the game file itself.
    internal static string? LibraryFilename(Element element) =>
        element.MetaFields[MetaFieldDefinitions.Library]
            ? Path.GetFileName(element.MetaFields[MetaFieldDefinitions.Filename])
            : null;

    private static CheckProblem Where(Element element, string attribute, string? filename) =>
        new("", Kind(element), element.Name, attribute, filename);

    internal static string Kind(Element element) => element.ElemType switch
    {
        ElementType.Object => element.Type switch
        {
            ObjectType.Exit => "exit",
            ObjectType.Command => "command",
            ObjectType.Game => "game",
            ObjectType.TurnScript => "turn script",
            _ => "object"
        },
        ElementType.ObjectType => "type",
        _ => element.ElemType.ToString().ToLowerInvariant()
    };

    private static void CheckScript(WorldModel world, ScriptFactory factory, string text, CheckProblem where,
        List<CheckProblem> problems)
    {
        void OnError(object? sender, ScriptFactory.AddErrorEventArgs e) =>
            problems.Add(where.Saying(e.Text));

        // Each expression and call once per script: a script that repeats one only needs one report.
        var expressions = new HashSet<string>();
        var calls = new HashSet<(string, int)>();
        factory.ErrorHandler += OnError;
        world.ExpressionCreated = e => expressions.Add(e);
        world.FunctionCallCreated = (name, argCount) => calls.Add((name, argCount));
        try
        {
            factory.CreateScript(text, new ScriptContext(world), lazy: false);
        }
        catch (Exception ex)
        {
            problems.Add(where.Saying(ex));
        }
        finally
        {
            factory.ErrorHandler -= OnError;
            world.ExpressionCreated = null;
            world.FunctionCallCreated = null;
        }

        foreach (var (name, argCount) in calls)
        {
            CheckCall(world, name, argCount, where, problems);
        }

        foreach (var expression in expressions)
        {
            CheckExpression(world, expression, where, problems);
        }
    }

    private static void CheckExpression(WorldModel world, string expression, CheckProblem where, List<CheckProblem> problems)
    {
        if (expression.Trim().Length == 0)
        {
            problems.Add(where.Saying(ProblemText.Of("emptyExpression")));
            return;
        }

        // A name with spaces has "___SPACE___" in place of each one by now
        var shownExpression = Utility.ResolveElementName(expression);

        LogicalExpression parsed;
        try
        {
            parsed = QuestNCalcExpressionFactory.GetInstance().Create(expression);
        }
        catch (Exception ex)
        {
            var reason = ex.InnerException?.Message ?? ex.Message;
            problems.Add(where.Saying(ProblemText.Of("unparseableExpression", ("expression", shownExpression),
                ("reason", reason))));
            return;
        }

        foreach (var function in Functions(parsed))
        {
            var name = function.Identifier.Name;
            var argCount = function.Parameters.Count;
            var procedure = world.Procedure(name);
            if (IsEngineFunction(name) || (procedure == null && Quest5Math.IsNewMethod(name)))
            {
                continue;
            }

            if (procedure == null)
            {
                problems.Add(where.Saying(ProblemText.Of("unknownFunction",
                    ("name", Utility.ResolveElementName(name)), ("expression", shownExpression))));
                continue;
            }

            var paramCount = procedure.Fields[FieldDefinitions.ParamNames]?.Count ?? 0;
            if (argCount > paramCount)
            {
                problems.Add(where.Saying(ProblemText.Of("expressionArgumentCount", ("name", name),
                    ("count", paramCount), ("arguments", argCount), ("expression", shownExpression))));
            }
        }
    }

    // A function called as a statement, "DoThing (a, b)". Unlike a call in an expression, too few
    // arguments is an error from ASL 520 on, and with no arguments at all FunctionCallScript doesn't
    // check the count.
    private static void CheckCall(WorldModel world, string name, int argCount, CheckProblem where,
        List<CheckProblem> problems)
    {
        var procedure = world.Procedure(name);
        if (procedure == null)
        {
            problems.Add(where.Saying(ProblemText.Of("unknownCommandOrFunction", ("name", name))));
            return;
        }

        var paramCount = procedure.Fields[FieldDefinitions.ParamNames]?.Count ?? 0;
        if (argCount == 0 || argCount == paramCount)
        {
            return;
        }

        if (argCount > paramCount || world.Version >= WorldModelVersion.v520)
        {
            problems.Add(where.Saying(ProblemText.Of("callArgumentCount", ("name", name), ("count", paramCount),
                ("arguments", argCount))));
        }
    }

    private static IEnumerable<Function> Functions(LogicalExpression expression)
    {
        var children = expression switch
        {
            Function f => [..f.Parameters],
            BinaryExpression b => [b.LeftExpression, b.RightExpression],
            TernaryExpression t => [t.LeftExpression, t.MiddleExpression, t.RightExpression],
            UnaryExpression u => [u.Expression],
            LogicalExpressionList list => [..list],
            _ => new List<LogicalExpression>()
        };

        if (expression is Function function)
        {
            yield return function;
        }

        foreach (var child in children)
        {
            foreach (var f in Functions(child))
            {
                yield return f;
            }
        }
    }
}
