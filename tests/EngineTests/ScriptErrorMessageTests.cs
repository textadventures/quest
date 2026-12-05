using QuestViva.Engine;
using QuestViva.Engine.Scripts;
using Shouldly;

namespace QuestViva.EngineTests;

// Common script mistakes that used to give the author a raw .NET error, which says nothing about
// the script, and in the trimmed WASM build is only a resource key such as
// "Arg_AddingDuplicateWithKey" (#3223, #3224, #3225, #3229, #3230).
[TestClass]
public class ScriptErrorMessageTests
{
    private Element _object = null!;
    private ScriptContext _scriptContext = null!;
    private ScriptFactory _scriptFactory = null!;
    private WorldModel _worldModel = null!;

    [TestInitialize]
    public void Setup()
    {
        _worldModel = Helpers.CreateWorldModel();
        _worldModel.Version = WorldModel.EditorSaveVersion;
        _scriptContext = new ScriptContext(_worldModel);
        _scriptFactory = new ScriptFactory(_worldModel);

        _object = _worldModel.GetElementFactory(ElementType.Object).Create("object");

        var function = _worldModel.GetElementFactory(ElementType.Function).Create("Add");
        function.Fields[FieldDefinitions.ReturnType] = "int";
        function.Fields[FieldDefinitions.ParamNames] = ["a", "b"];
        function.Fields[FieldDefinitions.Script] = CreateScript("return (a + b)");
    }

    private IScript CreateScript(string script) => _scriptFactory.CreateScript(script, _scriptContext);

    private async Task<Context> Run(string script)
    {
        var c = new Context { Parameters = new Parameters() };
        await CreateScript(script).ExecuteAsync(c);
        return c;
    }

    private async Task<string> RunExpectingError(string script)
    {
        var ex = await Should.ThrowAsync<Exception>(() => Run(script));
        return ex.Message;
    }

    // #3223

    [TestMethod]
    public async Task FunctionCalledFromExpression_WithTooManyArguments_SaysSo()
    {
        (await RunExpectingError("x = Add(1, 2, 3)"))
            .ShouldContain("Too many parameters passed to Add function - 3 passed, but only 2 expected");
    }

    [TestMethod]
    public async Task FunctionCalledFromExpression_WithTooFewArguments_StillRuns()
    {
        // The missing parameter is undefined: that's how functions such as QuickParams take
        // optional arguments
        var function = _worldModel.GetElementFactory(ElementType.Function).Create("OneOrTwo");
        function.Fields[FieldDefinitions.ReturnType] = "int";
        function.Fields[FieldDefinitions.ParamNames] = ["a", "b"];
        function.Fields[FieldDefinitions.Script] = CreateScript("if (IsDefined(\"b\")) {\n return (a + b)\n}\nreturn (a)");

        var c = await Run("x = OneOrTwo(5)\ny = OneOrTwo(5, 1)");

        c.Parameters!["x"].ShouldBe(5);
        c.Parameters!["y"].ShouldBe(6);
    }

    [TestMethod]
    public async Task FunctionCalledFromExpression_WithTheRightArguments_Runs()
    {
        var c = await Run("x = Add(1, 2)");

        c.Parameters!["x"].ShouldBe(3);
    }

    [TestMethod]
    public async Task RunDelegateFunction_WithTooManyArguments_SaysSo()
    {
        var definition = _worldModel.GetElementFactory(ElementType.Delegate).Create("adder");
        definition.Fields[FieldDefinitions.ParamNames] = ["a", "b"];
        var implementation = _worldModel.GetElementFactory(ElementType.Delegate).Create("adderimpl");
        implementation.Fields[FieldDefinitions.Script] = CreateScript("return (a + b)");
        _object.Fields.Set("add", new DelegateImplementation("adder", definition, implementation));

        (await RunExpectingError("x = RunDelegateFunction(object, \"add\", 1, 2, 3)"))
            .ShouldContain("Too many parameters passed to object.add function - 3 passed, but only 2 expected");
    }

    // #3224

    [TestMethod]
    public async Task SettingAnAttributeOnNull_NamesTheExpression()
    {
        (await RunExpectingError("o = null\no.x = 1"))
            .ShouldBe("Cannot set 'o.x', as 'o' is null");
    }

    [TestMethod]
    public async Task SettingAScriptAttributeOnNull_NamesTheExpression()
    {
        (await RunExpectingError("o = null\no.x => {\n msg (\"hi\")\n}"))
            .ShouldBe("Cannot set 'o.x', as 'o' is null");
    }

    [TestMethod]
    public async Task AddingADuplicateDictionaryKey_NamesTheKey()
    {
        (await RunExpectingError("d = NewStringDictionary()\ndictionary add (d, \"k\", \"one\")\ndictionary add (d, \"k\", \"two\")"))
            .ShouldBe("Cannot add key 'k' to dictionary 'd', as it already has that key");
    }

    [TestMethod]
    public async Task AddingAValueOfTheWrongTypeToATypedDictionary_SaysWhichTypes()
    {
        (await RunExpectingError("d = NewObjectDictionary()\ndictionary add (d, \"k\", 5)"))
            .ShouldBe("Cannot add int 5 to a dictionary of type objectdictionary");
    }

    // #3225

    [TestMethod]
    public async Task IndexingAListWithAWholeNumberDouble_Works()
    {
        var c = await Run("l = Split(\"a;b;c\", \";\")\nx = l[4 / 2.0]");

        c.Parameters!["x"].ShouldBe("c");
    }

    [TestMethod]
    public async Task IndexingAListWithAFraction_SaysTheIndexMustBeAWholeNumber()
    {
        (await RunExpectingError("l = Split(\"a;b;c\", \";\")\nx = l[1.5]"))
            .ShouldContain("A list index must be a whole number, but got double 1.5.");
    }

    [TestMethod]
    public async Task IndexingAListWithAString_SaysTheIndexMustBeAWholeNumber()
    {
        (await RunExpectingError("l = Split(\"a;b;c\", \";\")\nx = l[\"1\"]"))
            .ShouldContain("A list index must be a whole number, but got string \"1\".");
    }

    [TestMethod]
    public async Task IndexingAListWithAnUnsetAttribute_NamesTheAttribute()
    {
        (await RunExpectingError("l = Split(\"a;b;c\", \";\")\nx = l[object.index]"))
            .ShouldContain("'object.index' is null (it has not been set) and cannot be used as a list index.");
    }

    [TestMethod]
    public async Task IndexingWithANullDictionaryKeyOrIntoANullCollection_NamesTheAttribute()
    {
        (await RunExpectingError("d = NewStringDictionary()\nx = d[object.key]"))
            .ShouldContain("'object.key' is null (it has not been set) and cannot be used as a dictionary key.");
        (await RunExpectingError("x = object.list[0]"))
            .ShouldContain("'object.list' is null (it has not been set) and cannot be indexed.");
    }

    // #3229

    [TestMethod]
    public async Task AddingAValueOfTheWrongTypeToATypedList_SaysWhichTypes()
    {
        (await RunExpectingError("l = NewStringList()\nlist add (l, 5)"))
            .ShouldContain("Cannot add int 5 to a list of type stringlist");
        (await RunExpectingError("l = NewObjectList()\nlist add (l, \"kitchen\")"))
            .ShouldContain("Cannot add string \"kitchen\" to a list of type objectlist");
    }

    [TestMethod]
    public async Task CheckingForOrRemovingAValueOfTheWrongTypeInATypedList_IsFalse()
    {
        var c = await Run(
            "l = NewObjectList()\nlist add (l, object)\nfound = ListContains(l, \"kitchen\")\nlist remove (l, \"kitchen\")\ncount = ListCount(l)");

        c.Parameters!["found"].ShouldBe(false);
        c.Parameters!["count"].ShouldBe(1);
    }

    [TestMethod]
    public async Task AnUntypedListStillTakesAnything()
    {
        var c = await Run("l = NewList()\nlist add (l, 5)\nlist add (l, \"a\")\nlist add (l, object)\ncount = ListCount(l)");

        c.Parameters!["count"].ShouldBe(3);
    }

    [TestMethod]
    public async Task AddingAListToATypedList_NamesItsType()
    {
        (await RunExpectingError("l = NewStringList()\nlist add (l, NewStringList())"))
            .ShouldContain("Cannot add a stringlist to a list of type stringlist");
        (await RunExpectingError("l = NewStringList()\nlist add (l, true)"))
            .ShouldContain("Cannot add boolean true to a list of type stringlist");
    }

    // #3230

    [TestMethod]
    public async Task RemovingFromAListInsideAForEachOverIt_RemovesTheItems()
    {
        var c = await Run("""
            l = Split("a;b;c;d", ";")
            foreach (s, l) {
              if (s <> "c") {
                list remove (l, s)
              }
            }
            count = ListCount(l)
            first = StringListItem(l, 0)
            """);

        c.Parameters!["count"].ShouldBe(1);
        c.Parameters!["first"].ShouldBe("c");
    }

    [TestMethod]
    public async Task RemovingFromADictionaryInsideAForEachOverIt_RemovesTheItems()
    {
        var c = await Run("""
            d = NewStringDictionary()
            dictionary add (d, "a", "1")
            dictionary add (d, "b", "2")
            foreach (k, d) {
              dictionary remove (d, k)
            }
            count = DictionaryCount(d)
            """);

        c.Parameters!["count"].ShouldBe(0);
    }
}
