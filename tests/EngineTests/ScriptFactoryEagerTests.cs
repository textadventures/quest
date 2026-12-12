using QuestViva.Engine;
using QuestViva.Engine.Scripts;
using Shouldly;

namespace QuestViva.EngineTests;

// Code view parses an edit eagerly, nested blocks included, so a command whose arguments are wrong
// is reported rather than becoming an "@failed" script later (#3432). The factory goes back to
// parsing lazily afterwards, for the scripts that keep it.
[TestClass]
public class ScriptFactoryEagerTests
{
    private ScriptFactory _scriptFactory = null!;
    private ScriptContext _scriptContext = null!;
    private readonly List<string> _errors = [];

    [TestInitialize]
    public void Setup()
    {
        var worldModel = Helpers.CreateWorldModel();
        _scriptFactory = new ScriptFactory(worldModel);
        _scriptContext = new ScriptContext(worldModel);
        _scriptFactory.ErrorHandler += (_, e) => _errors.Add(e.Error);
    }

    private IScript Create(string code) => _scriptFactory.CreateScript(code, _scriptContext, false);

    [TestMethod]
    public void WhileEagerAWrongCommandInABlockIsReported()
    {
        using (_scriptFactory.Eager())
        {
            Create("if (true) {\n  msg (\"a\", \"b\")\n}");
        }

        _errors.ShouldHaveSingleItem().ShouldContain("msg (\"a\", \"b\")");
    }

    [TestMethod]
    public void AfterwardsTheFactoryIsLazyAgain()
    {
        using (_scriptFactory.Eager())
        {
        }

        var script = (IMultiScript) Create("msg (\"a\", \"b\")");

        _errors.ShouldBeEmpty();
        script.Scripts.Single().ShouldBeOfType<LazyLoadScript>();
    }

    [TestMethod]
    [DataRow("if (true)) {\n  msg (\"a\")\n}\nelse {\n  msg (\"b\")\n}")]
    [DataRow("if (true)) {\n  msg (\"a\")\n}\nelse if (true) {\n  msg (\"b\")\n}")]
    public void ABlockThatFailsIsNotReportedAgainByItsElse(string code)
    {
        using (_scriptFactory.Eager())
        {
            Create(code);
        }

        _errors.Count.ShouldBe(1, string.Join(" | ", _errors));
    }

    [TestMethod]
    public void AnElseWithNoIfIsStillReported()
    {
        using (_scriptFactory.Eager())
        {
            Create("msg (\"a\")\nelse {\n  msg (\"b\")\n}");
        }

        _errors.ShouldHaveSingleItem().ShouldContain("Unexpected 'else'");
    }
}
