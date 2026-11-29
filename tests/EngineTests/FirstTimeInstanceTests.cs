using QuestViva.Engine;
using QuestViva.Engine.Scripts;
using Shouldly;

namespace QuestViva.EngineTests;

// A firsttime script remembers whether it has run, so each object must get its own copy of one
[TestClass]
public class FirstTimeInstanceTests
{
    private WorldModel _worldModel = null!;
    private ScriptContext _scriptContext = null!;
    private ScriptFactory _scriptFactory = null!;
    private Element _counter = null!;

    [TestInitialize]
    public void Setup()
    {
        _worldModel = Helpers.CreateWorldModel();
        _worldModel.LogError += ex => throw ex;
        _scriptContext = new ScriptContext(_worldModel);
        _scriptFactory = new ScriptFactory(_worldModel);
        _counter = CreateObject("counter");
        _counter.Fields.Set("count", 0);
        AddFunction("Arm",
            """
            o.open => {
                firsttime {
                    counter.count = counter.count + 1
                }
            }
            """, "o");
    }

    private Element CreateObject(string name)
    {
        return _worldModel.GetElementFactory(ElementType.Object).Create(name);
    }

    private void AddFunction(string name, string script, params string[] paramNames)
    {
        var function = _worldModel.GetElementFactory(ElementType.Function).Create(name);
        function.Fields[FieldDefinitions.ParamNames] = [.. paramNames];
        function.Fields[FieldDefinitions.Script] = _scriptFactory.CreateScript(script, _scriptContext);
    }

    private async Task Run(string script)
    {
        AddFunction("Test", script);
        await _worldModel.RunProcedureAsync("Test", null, false);
    }

    [TestMethod]
    public async Task TestScriptLiteralIsNotSharedBetweenObjects()
    {
        CreateObject("chest1");
        CreateObject("chest2");
        await Run(
            """
            Arm (chest1)
            Arm (chest2)
            do (chest1, "open")
            do (chest2, "open")
            do (chest1, "open")
            """);
        _counter.Fields.GetAsType<int>("count").ShouldBe(2);
    }

    [TestMethod]
    public async Task TestScriptLiteralIsNotSharedWithLocalVariable()
    {
        CreateObject("chest1");
        await Run(
            """
            for (i, 1, 2) {
                s => {
                    firsttime {
                        counter.count = counter.count + 1
                    }
                }
                invoke (s)
                invoke (s)
            }
            """);
        _counter.Fields.GetAsType<int>("count").ShouldBe(2);
    }
}
