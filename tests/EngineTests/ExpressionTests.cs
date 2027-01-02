using System.Globalization;
using QuestViva.Engine;
using QuestViva.Engine.Functions;
using QuestViva.Engine.Scripts;
using Shouldly;

namespace QuestViva.EngineTests;

[TestClass]
public class ExpressionTests
{
    private const string ObjectName = "object";

    private const string ChildName = "child";

    // object names can contain spaces, so this must be handled in expressions
    private const string OtherObjectName = "other object";

    // note - attribute names cannot contain spaces
    private const string AttributeName = "attribute";
    private const string AttributeValue = "attributevalue";
    private const string ChildAttributeValue = "childattributevalue";
    private const string OtherObjectAttributeValue = "some other value";

    private const string IntAttributeName = "intattribute";
    private const int IntAttributeValue = 42;

    private const string DoubleAttributeName = "doubleattribute";
    private const double DoubleAttributeValue = 23.45;

    private const string BoolAttributeName = "boolattribute";
    private const bool BoolAttributeValue = true;

    private const string DictAttributeName = "dictattribute";
    private Element _child = null!;
    private Element _object = null!;
    private ScriptContext _scriptContext = null!;
    private ScriptFactory _scriptFactory = null!;

    private WorldModel _worldModel = null!;

    [TestInitialize]
    public void Setup()
    {
        _worldModel = Helpers.CreateWorldModel();
        _scriptContext = new ScriptContext(_worldModel);
        _scriptFactory = new ScriptFactory(_worldModel);

        _object = _worldModel.GetElementFactory(ElementType.Object).Create("object");
        _object.Fields.Set(AttributeName, AttributeValue);
        _object.Fields.Set(IntAttributeName, IntAttributeValue);
        _object.Fields.Set(BoolAttributeName, BoolAttributeValue);
        _object.Fields.Set(DoubleAttributeName, DoubleAttributeValue);
        _object.Fields.Set(DictAttributeName, new QuestDictionary<string> { { "key1", "val1" }, { "key2", "val2" } });

        _child = _worldModel.GetElementFactory(ElementType.Object).Create("child");
        _child.Parent = _object;
        _child.Fields.Set(AttributeName, ChildAttributeValue);

        var otherObject = _worldModel.GetElementFactory(ElementType.Object).Create(OtherObjectName);
        otherObject.Fields.Set(AttributeName, OtherObjectAttributeValue);

        AddFunction("CustomIntFunction", "int", ["param1", "param2"], "return (param1 + param2)");
        AddFunction("CustomStringFunction", "string", ["param1", "param2"], "return (\"a\" + param1 + param2)");
        AddFunction("CustomDoubleFunction", "double", ["param1", "param2"], "return (1.1 + param1 + param2)");
        AddFunction("CustomBooleanFunction", "boolean", ["param1", "param2"], "return (param1 or param2)");
        AddFunction("CustomStringListFunction", "stringlist", ["param1", "param2"],
            """
            result = NewStringList()
            list add (result, param1)
            list add (result, param2)
            return (result)
            """);
    }

    private void AddFunction(string name, string returnType, IEnumerable<string> parameters, string script)
    {
        var function = _worldModel.GetElementFactory(ElementType.Function).Create(name);
        function.Fields[FieldDefinitions.ReturnType] = returnType;
        function.Fields[FieldDefinitions.ParamNames] = [.. parameters];
        function.Fields[FieldDefinitions.Script] = _scriptFactory.CreateScript(script, _scriptContext);
    }

    [TestMethod]
    public async Task StringConcatenationFormatsDoublesInvariantly()
    {
        var original = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = new CultureInfo("sv-SE");
            (await RunExpression<string>("\"v=\" + 100.4")).ShouldBe("v=100.4");
            (await RunExpression<string>($"\"v=\" + object.{DoubleAttributeName}")).ShouldBe("v=23.45");
        }
        finally
        {
            CultureInfo.CurrentCulture = original;
        }
    }

    // The string functions and cast() give the same answer whatever the player's locale.
    [TestMethod]
    [DataRow("sv-SE", "cast(1.5, string)", "1.5")]
    [DataRow("sv-SE", "cast(\"1.5\", double)", 1.5)]
    [DataRow("sv-SE", "cast(\"1.5\", int)", 1)]
    [DataRow("sv-SE", "IsNumeric(\"1.5\")", true)]
    [DataRow("sv-SE", "IsNumeric(\"1,5\")", true)]
    [DataRow("sv-SE", "IsNumeric(\"1.5.\")", false)]
    [DataRow("sv-SE", "IsNumeric(\"&H1F\")", true)]
    [DataRow("sv-SE", "IsNumeric(\"Infinity\")", false)]
    [DataRow("sv-SE", "IsNumeric(\"NaN\")", false)]
    [DataRow("sv-SE", "IsNumeric(\"\u00a45\")", false)]
    [DataRow("sv-SE", "IsInt(\"\u22125\")", false)]
    [DataRow("sv-SE", "IsInt(\"-5\")", true)]
    [DataRow("tr-TR", "LCase(\"TITLE\")", "title")]
    [DataRow("tr-TR", "UCase(\"title\")", "TITLE")]
    [DataRow("tr-TR", "CapFirst(\"in\")", "In")]
    [DataRow("tr-TR", "IsNumeric(\"1.5\")", true)]
    public async Task StringFunctionsIgnoreThePlayersLocale(string culture, string expression, object expectedResult)
    {
        var original = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = new CultureInfo(culture);
            (await RunExpressionGeneric(expression)).ShouldBe(expectedResult);
        }
        finally
        {
            CultureInfo.CurrentCulture = original;
        }
    }

    // ru-RU and el-GR have ANSI code pages other than 1252, so VB's Asc/Chr would give other answers there
    [TestMethod]
    [DataRow("en-US")]
    [DataRow("sv-SE")]
    [DataRow("ru-RU")]
    [DataRow("el-GR")]
    public async Task AscAndChrUseWindows1252InEveryCulture(string culture)
    {
        var original = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = new CultureInfo(culture);
            (await RunExpression<int>("Asc(\"A\")")).ShouldBe(65);
            (await RunExpression<int>("Asc(\"abc\")")).ShouldBe(97);
            (await RunExpression<int>("Asc(\"é\")")).ShouldBe(233);
            (await RunExpression<int>("Asc(\"–\")")).ShouldBe(150);
            (await RunExpression<int>("Asc(\"€\")")).ShouldBe(128);
            (await RunExpression<int>("Asc(\"Ω\")")).ShouldBe(0x3A9);
            (await RunExpression<string>("Chr(65)")).ShouldBe("A");
            (await RunExpression<string>("Chr(233)")).ShouldBe("é");
            (await RunExpression<string>("Chr(150)")).ShouldBe("–");
            (await RunExpression<string>("Chr(937)")).ShouldBe("Ω");
        }
        finally
        {
            CultureInfo.CurrentCulture = original;
        }
    }

    // Not for every code the other way round: Chr(338) is "Œ", whose Asc is its Windows-1252 code, 140. And
    // most C1 controls (U+0080 to U+009F) share their code with a Windows-1252 character, so they don't
    // round-trip either: Asc of U+0096 is 150, and Chr(150) is an en dash.
    [TestMethod]
    public void ChrOfAscRoundTrips()
    {
        for (var i = 0; i <= 0x10FFFF; i++)
        {
            if (i is >= 0xD800 and <= 0xDFFF or >= 0x80 and <= 0x9F)
            {
                continue;
            }

            var c = char.ConvertFromUtf32(i);
            StringFunctions.Chr(StringFunctions.Asc(c)).ShouldBe(c);
        }

        for (var i = 0; i <= 255; i++)
        {
            StringFunctions.Asc(StringFunctions.Chr(i)).ShouldBe(i);
        }
    }

    [TestMethod]
    [DataRow(-1)]
    [DataRow(0x110000)]
    [DataRow(0xD800)]
    [DataRow(0xDFFF)]
    public void ChrRejectsCodesWithNoCharacter(int code)
    {
        Should.Throw<ArgumentOutOfRangeException>(() => StringFunctions.Chr(code));
    }

    [TestMethod]
    [DataRow("😀", 0x1F600)]
    [DataRow("😀 and more", 0x1F600)]
    [DataRow("𝄞", 0x1D11E)]
    [DataRow("\U0010FFFF", 0x10FFFF)]
    public async Task AscAndChrUseTheCodePointOfASurrogatePair(string character, int codePoint)
    {
        (await RunExpression<int>($"Asc(\"{character}\")")).ShouldBe(codePoint);
        (await RunExpression<string>($"Chr({codePoint})")).ShouldBe(character[..2]);
    }

    // Only half of a pair: Asc gives that half's own code, and Chr refuses it, as it can't make half a pair.
    // The input is given as code units, because MSTest turns a lone surrogate in a DataRow string into U+FFFD.
    [TestMethod]
    [DataRow(new[] { 0xD83D })]
    [DataRow(new[] { 0xD83D, 'x' })]
    [DataRow(new[] { 0xDE00 })]
    [DataRow(new[] { 0xDE00, 0xD83D })]
    public void AscOfALoneSurrogateGivesItsCodeUnit(int[] codeUnits)
    {
        var input = new string(codeUnits.Select(u => (char)u).ToArray());
        char.IsSurrogate(input[0]).ShouldBeTrue();
        var code = StringFunctions.Asc(input);
        code.ShouldBe(codeUnits[0]);
        Should.Throw<ArgumentOutOfRangeException>(() => StringFunctions.Chr(code));
    }

    [TestMethod]
    public void AscRejectsEmptyString()
    {
        Should.Throw<ArgumentException>(() => StringFunctions.Asc(""));
    }

    [TestMethod]
    public void ExpressionResultFormatsDoublesInvariantly()
    {
        var original = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = new CultureInfo("sv-SE");
            Utility.ExpressionResultToString(100.4).ShouldBe("100.4");
            Utility.ExpressionResultToString(-10.5).ShouldBe("-10.5");
        }
        finally
        {
            CultureInfo.CurrentCulture = original;
        }
    }

    private Task<T> RunExpression<T>(string expression)
    {
        var expr = new Expression<T>(expression, _scriptContext);
        var c = new Context();
        return expr.ExecuteAsync(c);
    }

    private Task<object?> RunExpressionGeneric(string expression)
    {
        var expr = new ExpressionDynamic(expression, _scriptContext);
        var c = new Context();
        return expr.ExecuteAsync(c);
    }

    [TestMethod]
    [DataRow("\"hello world\"", "hello world")]
    [DataRow($"{ObjectName}.{AttributeName}", AttributeValue)]
    [DataRow($"{ChildName}.{AttributeName}", ChildAttributeValue)]
    [DataRow($"GetString({ObjectName}, \"{AttributeName}\")", AttributeValue)]
    [DataRow($"\"{AttributeValue}\"", AttributeValue)]
    [DataRow("\"hello\" + \" \" + \"world\"", "hello world")]
    [DataRow($"{ObjectName}.{AttributeName} + \" suffix\"", AttributeValue + " suffix")]
    [DataRow("\"prefix \" + object.attribute", "prefix " + AttributeValue)]
    [DataRow("CustomStringFunction(\"b\", \"c\")", "abc")]
    [DataRow("TypeOf(\"hello\")", "string")]
    [DataRow("TypeOf(123)", "int")]
    [DataRow("TypeOf(null)", "null")]
    public async Task TestStringExpressions(string expression, string expectedResult)
    {
        var result = await RunExpression<string>(expression);
        result.ShouldBe(expectedResult);
    }

    [TestMethod]
    public async Task TestPropertyAccess_AttributeNameWithSpace()
    {
        _object.Fields.Set("my attr", "spacedvalue");
        var result = await RunExpression<string>("object.my attr");
        result.ShouldBe("spacedvalue");
    }

    [TestMethod]
    public async Task TestPropertyAccess_AttributeNameStartingWithTrueOrFalse()
    {
        // A property name after a dot is captured directly from the raw identifier text by
        // QuestNCalcLogicalExpressionParser's propertyAccessSuffix rule (see
        // src/Engine/Expressions/QuestNCalcLogicalExpressionParser.cs) rather than going
        // through the primary-expression parser, so this path never had the true/false bug -
        // this just documents that it keeps working.
        _object.Fields.Set("trueattribute", "val1");
        var result = await RunExpression<string>("object.trueattribute");
        result.ShouldBe("val1");
    }

    [TestMethod]
    public async Task TestObjectNameStartingWithTrueOrFalse()
    {
        // Regression test: QuestNCalcLogicalExpressionParser's primary rule tried
        // booleanTrue/booleanFalse before identifierExpression, and Parlot's OneOf returns on
        // the first partial match - so "Truecoat" matched "true" as a boolean literal and left
        // "coat" dangling, and a multi-word name like "True North Cave" (placeholder-joined
        // into "True___SPACE___North___SPACE___Cave" before hitting the parser) failed the
        // same way. Fixed at the grammar level by requiring a word boundary after true/false.
        const string trueObjectName = "True North Cave";
        const string falseObjectName = "Falsework";
        var trueObject = _worldModel.GetElementFactory(ElementType.Object).Create(trueObjectName);
        var falseObject = _worldModel.GetElementFactory(ElementType.Object).Create(falseObjectName);

        (await RunExpressionGeneric(trueObjectName)).ShouldBe(trueObject);
        (await RunExpressionGeneric(falseObjectName)).ShouldBe(falseObject);

        (await RunExpression<bool>($"{trueObjectName} = {trueObjectName}")).ShouldBeTrue();
        (await RunExpression<bool>($"{falseObjectName} = {falseObjectName}")).ShouldBeTrue();
        (await RunExpression<bool>($"{trueObjectName} = {falseObjectName}")).ShouldBeFalse();

        // Actual boolean literals must still evaluate as booleans, unaffected by the fix.
        (await RunExpression<bool>("true")).ShouldBeTrue();
        (await RunExpression<bool>("false")).ShouldBeFalse();
        (await RunExpression<bool>($"{trueObjectName} <> null and true")).ShouldBeTrue();
    }

    [TestMethod]
    [DataRow("1", 1)]
    [DataRow("1 + 2", 3)]
    [DataRow($"{ObjectName}.{IntAttributeName}", IntAttributeValue)]
    [DataRow($"{ObjectName}.{IntAttributeName} + 3", IntAttributeValue + 3)]
    [DataRow("ListCount(AllObjects())", 3)]
    [DataRow("CustomIntFunction(1, 2)", 3)]
    // FLEE treats and/or/xor as bitwise operators on integers (issue #2314)
    [DataRow("12 and 10", 8)]
    [DataRow("12 or 10", 14)]
    [DataRow("12 xor 10", 6)]
    [DataRow($"{ObjectName}.{IntAttributeName} and 0x7FFF", IntAttributeValue & 0x7FFF)]
    [DataRow("(0x8D0E >> 1 xor 0x9F81 >> 1) and 0x7FFF", 2375)]
    [DataRow("((0x8D0E >> 1 xor 0x9F81 >> 1) and 0x7FFF) % 100", 75)]
    // FLEE precedence is and > or > xor for integers too
    [DataRow("1 or 6 and 3", 3)]
    [DataRow("6 and 3 or 1", 3)]
    [DataRow("1 xor 3 or 4", 6)]
    [DataRow("4 or 1 xor 3", 6)]
    [DataRow("7 xor 6 and 3", 5)]
    // FLEE treats not as a bitwise complement on integers
    [DataRow("not 5", -6)]
    [DataRow("not 0", -1)]
    [DataRow("not -1", 0)]
    [DataRow($"not {ObjectName}.{IntAttributeName}", ~IntAttributeValue)]
    [DataRow("not 5 and 0xFF", 250)]
    [DataRow("12 and not 4", 8)]
    [DataRow("not not 5", 5)]
    // NCalc's own shifts and bitwise operators return UInt64 (issue #3537)
    [DataRow("1 << 3", 8)]
    [DataRow("24 >> 3", 3)]
    [DataRow("-8 >> 1", -4)]
    [DataRow("-8 << 1", -16)]
    [DataRow($"{ObjectName}.{IntAttributeName} << 1", IntAttributeValue << 1)]
    [DataRow($"1 << {ObjectName}.{IntAttributeName}", 1 << (IntAttributeValue & 31))]
    [DataRow("1 << 31", int.MinValue)]
    [DataRow("1 << 31 >> 31", -1)]
    [DataRow("1 << 32", 1)]
    [DataRow("0xFFFFFFFF >> 28", 15)]
    [DataRow("1 << 2 + 1", 8)]
    [DataRow("(1 << 3) + 1", 9)]
    [DataRow("12 & 10", 8)]
    [DataRow("12 | 10", 14)]
    [DataRow("-8 & 0xFF", 248)]
    [DataRow("-8 | 1", -7)]
    [DataRow("1 | 6 & 3", 3)]
    [DataRow("~5", -6)]
    [DataRow("~-6", 5)]
    [DataRow("~~5", 5)]
    [DataRow("12 & ~4", 8)]
    [DataRow($"~{ObjectName}.{IntAttributeName}", ~IntAttributeValue)]
    [DataRow("GetRandomInt(8, 1 << 3)", 8)]
    // A decimal number is rounded, as NCalc does
    [DataRow("6.0 >> 1", 3)]
    [DataRow("~5.0", -6)]
    public async Task TestIntExpressions(string expression, int expectedResult)
    {
        var result = await RunExpression<int>(expression);
        result.ShouldBe(expectedResult);
    }

    [TestMethod]
    [DataRow("1.0", 1.0)]
    [DataRow("1.1 + 2", 3.1)]
    [DataRow("1.1 + 2.2", 3.3)]
    [DataRow($"{ObjectName}.{DoubleAttributeName}", DoubleAttributeValue)]
    [DataRow("CustomDoubleFunction(2.2, 3.3)", 6.6)]
    [DataRow("PI", Math.PI)]
    [DataRow("pi", Math.PI)]
    [DataRow("Sqrt(4)", 2.0)]
    [DataRow("sqrt(4)", 2.0)]
    [DataRow("Abs(-5)", 5.0)]
    [DataRow("2 ^ 3", 8.0)]
    [DataRow("2 ^ -1", 0.5)]
    [DataRow("E ^ -1", 1.0 / Math.E)]
    public async Task TestDoubleExpressions(string expression, double expectedResult)
    {
        var result = await RunExpression<double>(expression);
        Math.Abs(result - expectedResult).ShouldBeLessThan(0.000001);
    }

    [TestMethod]
    [DataRow("true", true)]
    [DataRow("false", false)]
    [DataRow("True", true)]
    [DataRow("False", false)]
    [DataRow("TRUE", true)]
    [DataRow("FALSE", false)]
    [DataRow("not true", !true)]
    [DataRow("not false", !false)]
    [DataRow("true and true", true)]
    [DataRow("true and false", false)]
    [DataRow("true or true", true)]
    [DataRow("false or true", true)]
    [DataRow("false or false", false)]
    [DataRow("true xor true", false)]
    [DataRow("true xor false", true)]
    [DataRow("false xor true", true)]
    [DataRow("false xor false", false)]
    [DataRow("true and true xor true", false)]
    // & and | combine booleans as "and" and "or" do, and ~ is "not"
    [DataRow("true & true", true)]
    [DataRow("true & false", false)]
    [DataRow("false | true", true)]
    [DataRow("false | false", false)]
    [DataRow("1 = 1 & 2 = 3", false)]
    [DataRow("1 = 1 | 2 = 3", true)]
    [DataRow("true & 5", true)]
    [DataRow("0 | false", false)]
    [DataRow("~true", false)]
    [DataRow("~false", true)]
    // FLEE precedence, tightest first: not > and > or > xor
    [DataRow("true or false and false", true)]
    [DataRow("false and false or true", true)]
    [DataRow("false and false xor true", true)]
    [DataRow("true xor true and false", true)]
    [DataRow("true xor false or true", false)]
    [DataRow("true or true xor true", false)]
    [DataRow("true xor true or true", false)]
    [DataRow("(true xor true) or true", true)]
    [DataRow("true or false xor true or false", false)]
    [DataRow("not false or true and false", true)]
    [DataRow("not true or true and true", true)]
    [DataRow("not (true or true) and true", false)]
    [DataRow("1 = 1 or 1 = 2 and 1 = 2", true)]
    [DataRow("true || false && false", true)]
    [DataRow("not 0 = 0", false)]
    [DataRow("not 5 = 3", true)]
    [DataRow("(not 5) = 3", false)]
    [DataRow("(not 5) = -6", true)]
    [DataRow("false or true and not false", true)]
    // "true or (false and ...)" short-circuits; "(true or false) and ..." would divide by zero
    [DataRow("true or false and 1 / 0 = 1", true)]
    // and/or short-circuit, so the right-hand side (which would throw) is never evaluated
    [DataRow("false and 1 / 0 = 1", false)]
    [DataRow("true or 1 / 0 = 1", true)]
    [DataRow($"{ObjectName}.{BoolAttributeName}", BoolAttributeValue)]
    [DataRow($"not {ObjectName}.{BoolAttributeName}", !BoolAttributeValue)]
    [DataRow("1 = 1", true)]
    [DataRow("1 = 2", false)]
    [DataRow("1 + 2 = 3", true)]
    [DataRow("1 + 2 = 4", false)]
    [DataRow("1 <> 2", true)]
    [DataRow("1 <> 1", false)]
    [DataRow($"{ObjectName} <> null", true)]
    [DataRow($"{ObjectName} = null", false)]
    [DataRow($"not ({ObjectName} = null)", true)]
    [DataRow($"not {ObjectName} = null", true)]
    [DataRow($"{ObjectName} <> NULL", true)]
    [DataRow($"{ObjectName} <> Null", true)]
    [DataRow($"{ObjectName} = NULL", false)]
    [DataRow($"{ObjectName} = {ObjectName}", true)]
    [DataRow($"{ObjectName} = {ChildName}", false)]
    [DataRow($"{ObjectName} <> {ChildName}", true)]
    [DataRow($"{ObjectName}.parent = null", true)]
    [DataRow($"{ObjectName}.parent <> null", false)]
    [DataRow($"{ChildName}.parent = {ObjectName}", true)]
    [DataRow($"{ChildName}.parent = {ObjectName} and true", true)]
    [DataRow($"true and {ChildName}.parent = {ObjectName} and true", true)]
    [DataRow($"HasAttribute({ObjectName}, \"{AttributeName}\")", true)]
    [DataRow($"not HasAttribute({ObjectName}, \"{AttributeName}\")", false)]
    [DataRow($"HasAttribute({ObjectName}, \"invalid\")", false)]
    [DataRow($"not HasAttribute({ObjectName}, \"invalid\")", true)]
    [DataRow($"not HasAttribute({ObjectName}, \"invalid\") and true", true)]
    [DataRow($"true and not HasAttribute({ObjectName}, \"invalid\")", true)]
    [DataRow($"HasString({ObjectName}, \"{AttributeName}\")", true)]
    [DataRow($"HasBoolean({ObjectName}, \"{AttributeName}\")", false)]
    [DataRow($"HasBoolean({ObjectName}, \"{BoolAttributeName}\")", true)]
    [DataRow($"HasInt({ObjectName}, \"{IntAttributeName}\")", true)]
    [DataRow($"HasInt({ObjectName}, \"{AttributeName}\")", false)]
    [DataRow("ListContains(AllObjects(), object)", true)]
    [DataRow("listcontains(allobjects(), object)", true)]
    [DataRow("CustomBooleanFunction(true, false)", true)]
    [DataRow($"{OtherObjectName} = {OtherObjectName} and (true xor false)", true)]
    [DataRow($"{OtherObjectName} = {OtherObjectName} and (false xor false)", false)]
    public async Task TestBooleanExpressions(string expression, bool expectedResult)
    {
        var result = await RunExpression<bool>(expression);
        result.ShouldBe(expectedResult);
    }

    [TestMethod]
    [DataRow("game", "game")]
    [DataRow("object", "object")]
    [DataRow("object.parent", "null")]
    [DataRow("child", "child")]
    [DataRow("child.parent", "object")]
    [DataRow("child.parent.parent", "null")]
    [DataRow("GetObject(\"object\")", "object")]
    [DataRow("GetObject(\"invalid\")", "null")]
    [DataRow("ObjectListItem(AllObjects(), 0)", "object")]
    [DataRow("GetObject(\"child\").parent", "object")]
    public async Task TestObjectExpressions(string expression, string expectedElementName)
    {
        var result = await RunExpressionGeneric(expression);
        var expectedResult = expectedElementName == "null" ? null : _worldModel.Elements.Get(expectedElementName);
        result.ShouldBe(expectedResult);
    }

    [TestMethod]
    [DataRow("1 < 2", true)]
    [DataRow("2 < 1", false)]
    [DataRow("1 < 1", false)]
    [DataRow("2 > 1", true)]
    [DataRow("1 > 2", false)]
    [DataRow("1 > 1", false)]
    [DataRow("1 <= 1", true)]
    [DataRow("1 <= 2", true)]
    [DataRow("2 <= 1", false)]
    [DataRow("1 >= 1", true)]
    [DataRow("2 >= 1", true)]
    [DataRow("1 >= 2", false)]
    [DataRow($"{ObjectName}.{IntAttributeName} > 0", true)]
    [DataRow($"{ObjectName}.{IntAttributeName} < 100", true)]
    [DataRow($"{ObjectName}.{IntAttributeName} >= 42", true)]
    [DataRow($"{ObjectName}.{IntAttributeName} <= 42", true)]
    public async Task TestComparisonOperators(string expression, bool expectedResult)
    {
        var result = await RunExpression<bool>(expression);
        result.ShouldBe(expectedResult);
    }

    [TestMethod]
    [DataRow("LCase(\"ABC\")", "abc")]
    [DataRow("LCase(\"Hello World\")", "hello world")]
    [DataRow("LengthOf(\"hello\")", 5)]
    [DataRow("LengthOf(\"\")", 0)]
    [DataRow("Mid(\"hello\", 2)", "ello")]
    [DataRow("Mid(\"hello\", 2, 3)", "ell")]
    [DataRow("Right(\"abcdef\", 3)", "def")]
    [DataRow("Instr(\"hello world\", \"world\")", 7)]
    [DataRow("Instr(\"hello world\", \"xyz\")", 0)]
    [DataRow("EndsWith(\"hello\", \"lo\")", true)]
    [DataRow("EndsWith(\"hello\", \"he\")", false)]
    [DataRow("StartsWith(\"hello\", \"he\")", true)]
    [DataRow("StartsWith(\"hello\", \"lo\")", false)]
    [DataRow("Replace(\"hello world\", \"world\", \"there\")", "hello there")]
    [DataRow("Trim(\"  hello  \")", "hello")]
    [DataRow("IsNumeric(\"42\")", true)]
    [DataRow("IsNumeric(\"abc\")", false)]
    public async Task TestStringFunctions(string expression, object expectedResult)
    {
        var result = await RunExpressionGeneric(expression);
        result.ShouldBe(expectedResult);
    }

    [TestMethod]
    [DataRow($"GetBoolean({ObjectName}, \"{BoolAttributeName}\")", true)]
    [DataRow($"GetString({ObjectName}, \"{AttributeName}\")", AttributeValue)]
    [DataRow($"GetInt({ObjectName}, \"{IntAttributeName}\")", IntAttributeValue)]
    public async Task TestGetAttributeFunctions(string expression, object expectedResult)
    {
        var result = await RunExpressionGeneric(expression);
        result.ShouldBe(expectedResult);
    }

    [TestMethod]
    public async Task TestGetDouble()
    {
        var result = await RunExpressionGeneric($"GetDouble({ObjectName}, \"{DoubleAttributeName}\")");
        ((double)result!).ShouldBe(DoubleAttributeValue, 0.000001);
    }

    [TestMethod]
    [DataRow($"DictionaryContains({ObjectName}.{DictAttributeName}, \"key1\")", true)]
    [DataRow($"DictionaryContains({ObjectName}.{DictAttributeName}, \"missing\")", false)]
    [DataRow($"DictionaryCount({ObjectName}.{DictAttributeName})", 2)]
    [DataRow($"StringDictionaryItem({ObjectName}.{DictAttributeName}, \"key1\")", "val1")]
    [DataRow($"StringDictionaryItem({ObjectName}.{DictAttributeName}, \"key2\")", "val2")]
    public async Task TestDictionaryFunctions(string expression, object expectedResult)
    {
        var result = await RunExpressionGeneric(expression);
        result.ShouldBe(expectedResult);
    }

    [TestMethod]
    [DataRow("ToInt(\"42\")", 42)]
    [DataRow("ToDouble(\"3.14\")", 3.14)]
    [DataRow("ToString(42)", "42")]
    [DataRow("ToString(3.14)", "3.14")]
    public async Task TestTypeConversionFunctions(string expression, object expectedResult)
    {
        var result = await RunExpressionGeneric(expression);
        result.ShouldBe(expectedResult);
    }

    // IsInt and IsDouble take any value, so a variable that might hold a number or a string can be
    // checked, and whenever one says yes, ToInt or ToDouble accepts the same value.
    [TestMethod]
    [DataRow("IsInt(5)", true)]
    [DataRow("IsInt(\"5\")", true)]
    [DataRow("IsInt(\"abc\")", false)]
    [DataRow("IsInt(4.9)", false)]
    [DataRow("IsInt(null)", false)]
    [DataRow("IsInt(true)", false)]
    [DataRow($"IsInt({ObjectName})", false)]
    [DataRow($"IsInt({ObjectName}.{IntAttributeName})", true)]
    [DataRow("IsDouble(5)", true)]
    [DataRow("IsDouble(4.9)", true)]
    [DataRow("IsDouble(\"4.9\")", true)]
    [DataRow("IsDouble(\"abc\")", false)]
    [DataRow("IsDouble(null)", false)]
    [DataRow($"IsDouble({ObjectName})", false)]
    public async Task TestIsIntAndIsDoubleTakeAnyValue(string expression, bool expectedResult)
    {
        (await RunExpression<bool>(expression)).ShouldBe(expectedResult);
    }

    [TestMethod]
    [DataRow("ToInt(5)", 5)]
    [DataRow($"ToInt({ObjectName}.{IntAttributeName})", IntAttributeValue)]
    [DataRow("ToInt(4.9)", 4)]
    [DataRow("ToInt(-4.9)", -4)]
    [DataRow("ToInt(Floor(7 / 2.0))", 3)]
    [DataRow("ToInt(2147483647.5)", int.MaxValue)]
    [DataRow("ToDouble(5)", 5.0)]
    [DataRow("ToDouble(4.9)", 4.9)]
    public async Task TestToIntAndToDoubleAcceptNumbers(string expression, object expectedResult)
    {
        var result = await RunExpressionGeneric(expression);
        result.ShouldBe(expectedResult);
    }

    // ToInt truncates a double the same way cast does.
    [TestMethod]
    [DataRow(4.9)]
    [DataRow(-4.9)]
    [DataRow(4.0)]
    public async Task TestToIntOfDoubleMatchesCast(double value)
    {
        var number = value.ToString(System.Globalization.CultureInfo.InvariantCulture);
        var toInt = await RunExpressionGeneric($"ToInt({number})");
        var cast = await RunExpressionGeneric($"cast({number}, \"int\")");
        toInt.ShouldBe(cast);
    }

    [TestMethod]
    [DataRow("ToInt(1e20)")]
    [DataRow("ToInt(-1e20)")]
    [DataRow("ToInt(2147483648.0)")]
    public async Task TestToIntRejectsOutOfRangeDouble(string expression)
    {
        var ex = await Should.ThrowAsync<Exception>(() => RunExpressionGeneric(expression));
        GetExceptionMessages(ex).ShouldContain(m => m.Contains("out of range"));
    }

    // Parsing text stays strict: "4.9" typed where a whole number was wanted is bad input.
    [TestMethod]
    public async Task TestToIntStillRejectsDecimalString()
    {
        await Should.ThrowAsync<Exception>(() => RunExpressionGeneric("ToInt(\"4.9\")"));
    }

    [TestMethod]
    public async Task TestParameterTypeErrorUsesQuestTypeNames()
    {
        var ex = await Should.ThrowAsync<Exception>(() => RunExpressionGeneric($"LCase({ObjectName})"));
        GetExceptionMessages(ex).ShouldContain(m => m.Contains("LCase function can't take an object"));
    }

    [TestMethod]
    [DataRow("Left(\"abc\", 1.5)", "Left function can't take a string and a double")]
    [DataRow("Left(null, 1.5)", "Left function can't take null and a double")]
    [DataRow("Left(\"abc\", 1, 2)", "Left function can't take a string, an int and an int")]
    [DataRow("LCase()", "LCase function can't be called with no parameters")]
    public async Task TestParameterErrorListsEveryParameter(string expression, string expectedMessage)
    {
        var ex = await Should.ThrowAsync<Exception>(() => RunExpressionGeneric(expression));
        GetExceptionMessages(ex).ShouldContain(m => m.Contains(expectedMessage));
    }

    private static List<string> GetExceptionMessages(Exception ex)
    {
        var messages = new List<string>();
        for (var e = ex; e != null; e = e.InnerException)
        {
            messages.Add(e.Message);
        }

        return messages;
    }

    [TestMethod]
    public async Task TestCallingNewStringListFunction()
    {
        var result = await RunExpressionGeneric("NewStringList()");
        var resultList = result.ShouldBeAssignableTo<QuestList<string>>()!;
        resultList.Count.ShouldBe(0);
    }

    [TestMethod]
    public async Task TestListCombineWithNullSecondList()
    {
        // ListCombine(list, null) used to throw ArgumentNullException while
        // ListCombine(null, list) worked - see issue #2240.
        var list = new QuestList<string>(["a", "b"]);
        var c = new Context { Parameters = new Parameters { { "mylist", list } } };

        var result = await new ExpressionDynamic("ListCombine(mylist, null)", _scriptContext).ExecuteAsync(c);
        var resultList = result.ShouldBeAssignableTo<QuestList<string>>()!;
        resultList.Count.ShouldBe(2);
        resultList[0].ShouldBe("a");
        resultList[1].ShouldBe("b");
    }

    [TestMethod]
    public async Task TestListExcludeWithNullItemInList()
    {
        // ListExclude used to throw NullReferenceException if the list contained a null item -
        // see issue #2243.
        var list = new QuestList<string>(["a", null!, "b"]);
        var c = new Context { Parameters = new Parameters { { "mylist", list } } };

        var result = await new ExpressionDynamic("ListExclude(mylist, \"a\")", _scriptContext).ExecuteAsync(c);
        var resultList = result.ShouldBeAssignableTo<QuestList<string>>()!;
        resultList.Count.ShouldBe(2);
        resultList[0].ShouldBeNull();
        resultList[1].ShouldBe("b");
    }

    [TestMethod]
    public async Task TestCustomStringListFunction()
    {
        var result = await RunExpressionGeneric("CustomStringListFunction(\"a\", \"b\")");
        var resultList = result.ShouldBeAssignableTo<QuestList<string>>()!;
        resultList.Count.ShouldBe(2);
        resultList[0].ShouldBe("a");
        resultList[1].ShouldBe("b");
    }

    [TestMethod]
    public async Task TestListIndexingSyntax()
    {
        var list = new QuestList<string>(["alpha", "beta", "gamma"]);
        var expr = new Expression<string>("mylist[0]", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "mylist", list } } };
        (await expr.ExecuteAsync(c)).ShouldBe("alpha");

        expr = new Expression<string>("mylist[2]", _scriptContext);
        (await expr.ExecuteAsync(c)).ShouldBe("gamma");
    }

    [TestMethod]
    public async Task TestListIndexingWithVariableIndex()
    {
        var list = new QuestList<string>(["alpha", "beta", "gamma"]);
        var expr = new Expression<string>("mylist[idx]", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "mylist", list }, { "idx", 1 } } };
        (await expr.ExecuteAsync(c)).ShouldBe("beta");
    }

    [TestMethod]
    public async Task TestDictionaryIndexingSyntax()
    {
        var dict = new QuestDictionary<string> { { "foo", "bar" }, { "baz", "qux" } };
        var expr = new Expression<string>("mydict[\"foo\"]", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "mydict", dict } } };
        (await expr.ExecuteAsync(c)).ShouldBe("bar");
    }

    [TestMethod]
    public async Task TestDictionaryIndexingWithVariableKey()
    {
        var dict = new QuestDictionary<string> { { "foo", "bar" }, { "baz", "qux" } };
        var expr = new Expression<string>("mydict[k]", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "mydict", dict }, { "k", "baz" } } };
        (await expr.ExecuteAsync(c)).ShouldBe("qux");
    }

    [TestMethod]
    public async Task TestInOperatorOnDictionary()
    {
        var dict = new QuestDictionary<string> { { "foo", "bar" }, { "baz", "qux" } };
        var c = new Context { Parameters = new Parameters { { "mydict", dict } } };

        (await new Expression<bool>("\"foo\" in mydict", _scriptContext).ExecuteAsync(c)).ShouldBe(true);
        (await new Expression<bool>("\"missing\" in mydict", _scriptContext).ExecuteAsync(c)).ShouldBe(false);
        (await new Expression<bool>("\"foo\" not in mydict", _scriptContext).ExecuteAsync(c)).ShouldBe(false);
        (await new Expression<bool>("\"missing\" not in mydict", _scriptContext).ExecuteAsync(c)).ShouldBe(true);
    }

    [TestMethod]
    public async Task TestInOperatorOnDictionary_NullLeftOperand()
    {
        // A null left operand (e.g. an unset attribute or variable) should evaluate to "not
        // contained" rather than throwing - see issue #2250.
        var dict = new QuestDictionary<string> { { "foo", "bar" } };
        var c = new Context { Parameters = new Parameters { { "mydict", dict }, { "nullvar", null } } };

        (await new Expression<bool>("nullvar in mydict", _scriptContext).ExecuteAsync(c)).ShouldBe(false);
        (await new Expression<bool>("nullvar not in mydict", _scriptContext).ExecuteAsync(c)).ShouldBe(true);
    }

    [TestMethod]
    public async Task TestMethodCallSyntax()
    {
        (await RunExpressionGeneric("\"hello world\".StartsWith(\"hello\")")).ShouldBe(true);
        (await RunExpressionGeneric("\"hello world\".EndsWith(\"world\")")).ShouldBe(true);
        (await RunExpressionGeneric("\"hello world\".Contains(\"lo wo\")")).ShouldBe(true);
        (await RunExpressionGeneric("\"hello world\".ToUpper()")).ShouldBe("HELLO WORLD");
    }

    [TestMethod]
    public async Task TestMethodCallWithNullArg()
    {
        // When a method arg is null, NCalc's GetMethod(name, [typeof(object)]) won't find
        // List<Element>.Contains(Element), so the null-arg fallback must kick in.
        // AllObjects() as receiver avoids dot-notation parsing since the receiver is a function call.
        var expr = new Expression<bool>("AllObjects().Contains(nullobj)", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "nullobj", null } } };
        (await expr.ExecuteAsync(c)).ShouldBeFalse();
    }

    [TestMethod]
    public async Task TestSplitFunction()
    {
        var result = await RunExpressionGeneric("Split(\"a,b,c\", \",\")");
        var resultList = result.ShouldBeAssignableTo<QuestList<string>>()!;
        resultList.Count.ShouldBe(3);
        resultList[0].ShouldBe("a");
        resultList[1].ShouldBe("b");
        resultList[2].ShouldBe("c");
    }

    [TestMethod]
    public async Task TestJoinFunction()
    {
        var list = new QuestList<string>(["x", "y", "z"]);
        var expr = new Expression<string>("Join(mylist, \",\")", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "mylist", list } } };
        (await expr.ExecuteAsync(c)).ShouldBe("x,y,z");
    }

    [TestMethod]
    [DataRow("cast(3.7, int)", 3)]
    [DataRow("cast(3, double)", 3.0)]
    [DataRow("cast(3, single)", 3.0f)]
    [DataRow("1 + cast(2.9, int)", 3)]
    public async Task TestCastFunction(string expression, object expectedResult)
    {
        (await RunExpressionGeneric(expression)).ShouldBe(expectedResult);
    }

    [TestMethod]
    [DataRow("if(true, \"yes\", \"no\")", "yes")]
    [DataRow("if(false, \"yes\", \"no\")", "no")]
    [DataRow("if(1 = 1, \"yes\", \"no\")", "yes")]
    [DataRow("if(1 = 2, \"yes\", \"no\")", "no")]
    public async Task TestIfFunction(string expression, string expectedResult)
    {
        (await RunExpression<string>(expression)).ShouldBe(expectedResult);
    }

    // The conditional operator: like the "if" function, but accepted by authors who know it from
    // other languages. Core uses it too (English.aslx's TranscriptEnabledMessage).
    [TestMethod]
    [DataRow("true ? \"yes\" : \"no\"", "yes")]
    [DataRow("false ? \"yes\" : \"no\"", "no")]
    [DataRow("true?\"yes\":\"no\"", "yes")]
    [DataRow("true ? \"a:b\" : \"c?d\"", "a:b")]
    [DataRow($"{ObjectName}.{IntAttributeName} > 40 and not false ? \"yes\" : \"no\"", "yes")]
    [DataRow($"HasString({ObjectName}, \"{AttributeName}\") ? {ObjectName}.{AttributeName} : \"none\"", AttributeValue)]
    [DataRow($"HasString({ObjectName}, \"unset\") ? {ObjectName}.unset : \"none\"", "none")]
    [DataRow("\"Hello, \" + (false ? \"you\" : \"Adventurer\") + \"!\"", "Hello, Adventurer!")]
    [DataRow("true ? 1 + 2 : 3 * 4", 3)]
    [DataRow("false ? 1 + 2 : 3 * 4", 12)]
    [DataRow("false ? 1 : (true ? 2 : 3)", 2)]
    [DataRow("true ? (false ? 1 : 2) : 3", 2)]
    public async Task TestConditionalOperator(string expression, object expectedResult)
    {
        (await RunExpressionGeneric(expression)).ShouldBe(expectedResult);
    }

    [TestMethod]
    [DataRow("true ? 1 : 1 / 0")]
    [DataRow("false ? 1 / 0 : 1")]
    [DataRow("if(true, 1, 1 / 0)")]
    [DataRow("if(false, 1 / 0, 1)")]
    public async Task TestConditionalsOnlyEvaluateTheChosenValue(string expression)
    {
        (await RunExpression<int>(expression)).ShouldBe(1);
    }

    // Unlike an "if" statement, which gives an error for an unset attribute
    [TestMethod]
    [DataRow($"{ObjectName}.unset ? \"yes\" : \"no\"")]
    [DataRow($"if({ObjectName}.unset, \"yes\", \"no\")")]
    public async Task TestConditionalsTreatUnsetAttributeAsFalse(string expression)
    {
        (await RunExpression<string>(expression)).ShouldBe("no");
    }

    [TestMethod]
    [DataRow("1 == 1", true)]
    [DataRow("1 == 2", false)]
    [DataRow("1 != 2", true)]
    [DataRow("1 != 1", false)]
    [DataRow($"{ObjectName}.parent == null", true)]
    [DataRow($"{ChildName} != {ObjectName}", true)]
    [DataRow("true && false", false)]
    [DataRow("true && true", true)]
    [DataRow("false || true", true)]
    [DataRow("!true", false)]
    [DataRow($"!{ObjectName}.{BoolAttributeName}", false)]
    [DataRow("!(1 = 2)", true)]
    // As for "not", a comparison comes first
    [DataRow("!1 = 2", true)]
    public async Task TestAlternativeOperatorSpellings(string expression, bool expectedResult)
    {
        (await RunExpression<bool>(expression)).ShouldBe(expectedResult);
    }

    [TestMethod]
    [DataRow("2 in (1, 2, 3)", true)]
    [DataRow("4 in (1, 2, 3)", false)]
    [DataRow("4 not in (1, 2, 3)", true)]
    [DataRow("2 not in (1, 2, 3)", false)]
    [DataRow("not 4 in (1, 2, 3)", true)]
    [DataRow("\"b\" in Split(\"a;b\", \";\")", true)]
    [DataRow("\"c\" not in Split(\"a;b\", \";\")", true)]
    [DataRow($"\"key1\" not in {ObjectName}.{DictAttributeName}", false)]
    [DataRow($"\"missing\" not in {ObjectName}.{DictAttributeName}", true)]
    [DataRow("\"ell\" in \"hello\"", true)]
    [DataRow("\"ELL\" in \"hello\"", false)]
    [DataRow("\"xyz\" not in \"hello\"", true)]
    public async Task TestInAndNotInOperators(string expression, bool expectedResult)
    {
        (await RunExpression<bool>(expression)).ShouldBe(expectedResult);
    }

    [TestMethod]
    [DataRow("-2 ^ 2", -4.0)]
    [DataRow("2 ^ 3 ^ 2", 512.0)]
    [DataRow("2 * 3 ^ 2", 18.0)]
    [DataRow("1e3", 1000.0)]
    [DataRow("1.5e-3", 0.0015)]
    [DataRow(".5", 0.5)]
    [DataRow("Log(8, 2)", 3.0)]
    [DataRow("Log2(8)", 3.0)]
    [DataRow("Cbrt(27)", 3.0)]
    [DataRow("Clamp(1.5, 2.0, 3.0)", 2.0)]
    [DataRow("Atan2(1, 1)", Math.PI / 4)]
    [DataRow("tau", Math.Tau)]
    [DataRow("Clamp(15, 1, 10)", 10)]
    [DataRow("Clamp(-5, 1, 10)", 1)]
    [DataRow("Clamp(5, 1, 10)", 5)]
    public async Task TestNumberSyntaxAndMathsFunctions(string expression, object expectedResult)
    {
        var result = await RunExpressionGeneric(expression);
        if (expectedResult is double expected)
        {
            result.ShouldBeOfType<double>().ShouldBe(expected, 1e-9);
        }
        else
        {
            result.ShouldBe(expectedResult);
        }
    }

    [TestMethod]
    public async Task TestIsDefinedFunction()
    {
        var expr = new Expression<bool>("IsDefined(\"myvar\")", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "myvar", 42 } } };
        (await expr.ExecuteAsync(c)).ShouldBeTrue();

        var c2 = new Context { Parameters = [] };
        (await expr.ExecuteAsync(c2)).ShouldBeFalse();

        // Parameters is null when an expression is evaluated outside a running script - see
        // issue #2248. Should evaluate to false rather than throw.
        var c3 = new Context();
        (await expr.ExecuteAsync(c3)).ShouldBeFalse();
    }

    [TestMethod]
    public async Task TestCallingAllObjectsFunction()
    {
        var result = await RunExpressionGeneric("AllObjects()");
        var resultList = result.ShouldBeAssignableTo<QuestList<Element>>()!;
        resultList.Count.ShouldBe(3);
    }

    [TestMethod]
    public async Task TestChangingTypes()
    {
        var expression = "a + b";
        var expr = new ExpressionDynamic(expression, _scriptContext);
        var c = new Context
        {
            Parameters = new Parameters
            {
                {"a", 1},
                {"b", 2}
            }
        };

        var result = await expr.ExecuteAsync(c);
        result.ShouldBe(3);

        c.Parameters["a"] = "A";
        c.Parameters["b"] = "B";

        result = await expr.ExecuteAsync(c);
        result.ShouldBe("AB");
    }

    [TestMethod]
    public async Task TestCurrentDateUTC()
    {
        const string expression = "CurrentDateUTC()";
        var result = await RunExpression<int>(expression);
        var now = DateTimeOffset.UtcNow;
        var expected = (int) now.ToUnixTimeSeconds();
        Math.Abs(result - expected).ShouldBeLessThan(2);
    }

    [TestMethod]
    public async Task TestUnicodeIdentifiers()
    {
        var expr = new Expression<int>("sérgio + fósforo", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "sérgio", 10 }, { "fósforo", 5 } } };
        (await expr.ExecuteAsync(c)).ShouldBe(15);
    }

    [TestMethod]
    [DataRow("0xFF", 255)]
    [DataRow("0x10", 16)]
    [DataRow("0xABCDEF", 11259375)]
    [DataRow("0xFF + 1", 256)]
    public async Task TestFleeCompatHexLiterals(string expression, int expectedResult)
    {
        (await RunExpression<int>(expression)).ShouldBe(expectedResult);
    }

    [TestMethod]
    [DataRow("0x10u", 16)]
    [DataRow("42u", 42)]
    [DataRow("100L", 100)]
    public async Task TestFleeCompatIntegerSuffixes(string expression, int expectedResult)
    {
        (await RunExpression<int>(expression)).ShouldBe(expectedResult);
    }

    [TestMethod]
    [DataRow("1.5f", 1.5)]
    [DataRow("3.14d", 3.14)]
    public async Task TestFleeCompatRealSuffixes(string expression, double expectedResult)
    {
        var result = await RunExpression<double>(expression);
        Math.Abs(result - expectedResult).ShouldBeLessThan(0.000001);
    }

    [TestMethod]
    public async Task TestFleeCompatDecimalSuffix()
    {
        var result = await RunExpression<double>("2.0m");
        Math.Abs(result - 2.0).ShouldBeLessThan(0.000001);
    }

    [TestMethod]
    public async Task TestListMinusElement()
    {
        // QuestList<T> defines operator-, which FLEE resolves via IL compilation.
        // NCalc needs the EvaluateBinary hook to dispatch to the C# operator overload.
        var list = new QuestList<Element>([_object, _child]);
        var expr = new ExpressionDynamic("mylist - myobj", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "mylist", list }, { "myobj", _object } } };
        var result = (await expr.ExecuteAsync(c)).ShouldBeAssignableTo<QuestList<Element>>()!;
        result.Count.ShouldBe(1);
        result[0].ShouldBe(_child);
    }

    [TestMethod]
    public async Task TestListPlusElement()
    {
        var list = new QuestList<Element>([_object]);
        var expr = new ExpressionDynamic("mylist + myobj", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "mylist", list }, { "myobj", _child } } };
        var result = (await expr.ExecuteAsync(c)).ShouldBeAssignableTo<QuestList<Element>>()!;
        result.Count.ShouldBe(2);
    }

    [TestMethod]
    public async Task TestListPlusList()
    {
        var list1 = new QuestList<string>(["a", "b"]);
        var list2 = new QuestList<string>(["c", "d"]);
        var expr = new ExpressionDynamic("list1 + list2", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "list1", list1 }, { "list2", list2 } } };
        var result = (await expr.ExecuteAsync(c)).ShouldBeAssignableTo<QuestList<string>>();
        result.ShouldBe(["a", "b", "c", "d"]);
    }

    [TestMethod]
    public async Task TestElementPlusList()
    {
        var list = new QuestList<Element>([_child]);
        var expr = new ExpressionDynamic("myobj + mylist", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "mylist", list }, { "myobj", _object } } };
        var result = (await expr.ExecuteAsync(c)).ShouldBeAssignableTo<QuestList<Element>>()!;
        result.Count.ShouldBe(2);
        result[0].ShouldBe(_object);
        result[1].ShouldBe(_child);
    }

    [TestMethod]
    public async Task TestListTimesListUnionDedup()
    {
        var list1 = new QuestList<string>(["a", "b", "c"]);
        var list2 = new QuestList<string>(["b", "c", "d"]);
        var expr = new ExpressionDynamic("list1 * list2", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "list1", list1 }, { "list2", list2 } } };
        var result = (await expr.ExecuteAsync(c)).ShouldBeAssignableTo<QuestList<string>>();
        result.ShouldBe(["a", "b", "c", "d"]);
    }

    [TestMethod]
    [DataRow("5 / 2", 2)]
    [DataRow("6 / 2", 3)]
    [DataRow("7 / 2", 3)]
    [DataRow("100 / 10", 10)]
    [DataRow("-7 / 2", -3)]
    public async Task TestIntegerDivision(string expression, int expectedResult)
    {
        (await RunExpression<int>(expression)).ShouldBe(expectedResult);
    }

    [TestMethod]
    public async Task TestIntegerDivisionWithVariables()
    {
        // Exercises the NumberToWords pattern: int attribute / int literal
        var expr = new ExpressionDynamic("number / 100", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "number", 342 } } };
        var result = await expr.ExecuteAsync(c);
        result.ShouldBe(3);
    }

    [TestMethod]
    public async Task TestIntegerDivisionThenModulo()
    {
        // Mirrors the tens = (number / 10) % 10 pattern in NumberToWords
        var expr = new ExpressionDynamic("(number / 10) % 10", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "number", 42 } } };
        var result = await expr.ExecuteAsync(c);
        result.ShouldBe(4);
    }

    [TestMethod]
    public async Task TestUnsetAttribute_ComparedToNull_ReturnsExpectedBoolean()
    {
        // A truly-unset attribute must keep working with null comparisons (unaffected by the
        // arithmetic guard below).
        (await RunExpression<bool>($"{ObjectName}.unsetattribute = null")).ShouldBeTrue();
        (await RunExpression<bool>($"{ObjectName}.unsetattribute <> null")).ShouldBeFalse();
    }

    [TestMethod]
    public async Task TestUnsetAttribute_UsedInArithmetic_ThrowsFriendlyErrorInsteadOfNullReferenceException()
    {
        // Regression test for https://github.com/textadventures/quest/issues/2096 - using a
        // truly-unset attribute (never assigned) in arithmetic used to leak a raw
        // NullReferenceException all the way up to the player/author instead of a clear message.
        var ex = await Should.ThrowAsync<Exception>(() => RunExpression<int>($"{ObjectName}.unsetattribute + 5"));
        ex.Message.ShouldNotContain("Object reference not set");
        ex.Message.ShouldContain($"'{ObjectName}.unsetattribute' is null");

        var ex2 = await Should.ThrowAsync<Exception>(() => RunExpression<int>($"5 - {ObjectName}.unsetattribute"));
        ex2.Message.ShouldNotContain("Object reference not set");
        ex2.Message.ShouldContain($"'{ObjectName}.unsetattribute' is null");
    }

    [TestMethod]
    [DataRow("{0} << 1")]
    [DataRow("1 << {0}")]
    [DataRow("{0} >> 1")]
    [DataRow("1 >> {0}")]
    [DataRow("{0} & 1")]
    [DataRow("true & {0}")]
    [DataRow("{0} | 1")]
    [DataRow("true | {0}")]
    [DataRow("~{0}")]
    public async Task TestUnsetAttribute_UsedInBitwiseOperators_ThrowsFriendlyError(string expression)
    {
        var ex = await Should.ThrowAsync<Exception>(() =>
            RunExpressionGeneric(string.Format(expression, $"{ObjectName}.unsetattribute")));
        ex.Message.ShouldContain($"'{ObjectName}.unsetattribute' is null");
        ex.Message.ShouldContain("cannot be used in this calculation");
    }

    [TestMethod]
    [DataRow("1 << 3")]
    [DataRow("8 >> 1")]
    [DataRow("5 & 4")]
    [DataRow("5 | 4")]
    [DataRow("~5")]
    public async Task TestBitwiseOperators_GiveAnInt(string expression)
    {
        (await RunExpressionGeneric(expression)).ShouldBeOfType<int>();
        (await RunExpression<string>($"TypeOf({expression})")).ShouldBe("int");
    }

    [TestMethod]
    public async Task TestShiftAsListIndex()
    {
        var expr = new Expression<string>("mylist[1 << 1]", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "mylist", new QuestList<string>(["a", "b", "c"]) } } };
        (await expr.ExecuteAsync(c)).ShouldBe("c");
    }

    [TestMethod]
    public async Task TestUnsetAttribute_UsedAsBoolean_ThrowsFriendlyErrorInsteadOfNullReferenceException()
    {
        // Regression test for https://github.com/textadventures/quest/issues/2381 - the boolean
        // equivalent of the arithmetic case above: 'if (obj.flag)' for a flag that hasn't been set.
        var ex = await Should.ThrowAsync<Exception>(() => RunExpression<bool>($"{ObjectName}.unsetattribute"));
        ex.Message.ShouldNotContain("Object reference not set");
        ex.Message.ShouldContain($"'{ObjectName}.unsetattribute' is null");
    }

    [TestMethod]
    public async Task TestUnsetAttribute_InLogicalOperators_TreatedAsFalse()
    {
        // Unlike a bare 'if (obj.flag)', the logical operators have always treated an unset
        // operand as false, and 'if (not obj.flag)' for a flag that's never been set is common.
        (await RunExpression<bool>($"not {ObjectName}.unsetattribute")).ShouldBeTrue();
        (await RunExpression<bool>($"{ObjectName}.unsetattribute and true")).ShouldBeFalse();
        (await RunExpression<bool>($"{ObjectName}.unsetattribute or true")).ShouldBeTrue();
    }

    [TestMethod]
    public async Task TestUnsetAttribute_ConcatenatedWithString_TreatedAsEmptyString()
    {
        // '+' with a string on either side is concatenation, not arithmetic, so an unset attribute
        // is an empty string here - the arithmetic guard above must not fire. Core's own
        // FormatStatusAttribute relies on this: with no format string it builds
        // 'CapFirst(attr) + ": " + value' with no null check, so guarding it would turn any status
        // bar listing a not-yet-set attribute into a script error.
        (await RunExpression<string>($"\"prefix\" + {ObjectName}.unsetattribute")).ShouldBe("prefix");
        (await RunExpression<string>($"{ObjectName}.unsetattribute + \"suffix\"")).ShouldBe("suffix");
        (await RunExpression<string>($"\"a\" + {ObjectName}.unsetattribute + \"b\"")).ShouldBe("ab");
    }

    [TestMethod]
    public async Task TestObjectEqualToStringReturnsFalse()
    {
        // Cross-type equality (Element vs string) must return false, not throw IConvertible.
        var expr = new Expression<bool>("myobj = \"somestring\"", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "myobj", _object } } };
        (await expr.ExecuteAsync(c)).ShouldBe(false);
    }

    [TestMethod]
    public async Task TestRandomFunctionsDrawFromWorldModelRandom()
    {
        // Separate expressions must share one sequence, or SetRandomSeed can't make a game's
        // transcript reproducible: each expression used to build its own unseeded ExpressionOwner.
        const int seed = 1234;
        _worldModel.SetRandomSeed(seed);

        var reference = new Random(seed);
        for (var i = 0; i < 3; i++)
        {
            (await RunExpression<int>("GetRandomInt(1, 1000000)")).ShouldBe(reference.Next(1, 1000001));
        }

        (await RunExpressionGeneric("GetRandomDouble()")).ShouldBe(reference.NextDouble());
    }

    [TestMethod]
    public async Task TestEvaluateAsyncReturnsExpressionValue()
    {
        (await _worldModel.EvaluateAsync("1 + 2")).ShouldBe(3);
        (await _worldModel.EvaluateAsync("\"a\" + \"b\"")).ShouldBe("ab");
    }

    [TestMethod]
    public async Task TestStringEqualToObjectReturnsFalse()
    {
        // Cross-type equality (string vs Element) must return false, not throw IConvertible.
        var expr = new Expression<bool>("mystr = myobj", _scriptContext);
        var c = new Context { Parameters = new Parameters { { "mystr", "somestring" }, { "myobj", _object } } };
        (await expr.ExecuteAsync(c)).ShouldBe(false);
    }
}
