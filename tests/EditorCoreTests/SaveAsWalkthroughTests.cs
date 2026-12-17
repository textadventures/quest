using System.Text;
using QuestViva.Common;
using QuestViva.EditorCore;

namespace QuestViva.EditorCoreTests;

// The editor Preview's Save as walkthrough (#3320): a new walkthrough with the Preview's steps and
// seed, made as one undo step.
[TestClass]
public class SaveAsWalkthroughTests
{
    private EditorController _controller = null!;

    [TestInitialize]
    public async Task Init()
    {
        var templates = EditorController.GetAvailableTemplates();
        var template = templates.Values.Single(t => t.TemplateName == "English");
        var initialFileText = EditorController.CreateNewGameFile(template.ResourceName, "Test");

        _controller = new EditorController();
        _controller.ClearTree += (_, _) => { };
        _controller.BeginTreeUpdate += (_, _) => { };
        _controller.EndTreeUpdate += (_, _) => { };
        _controller.AddedNode += (_, _) => { };
        _controller.RemovedNode += (_, _) => { };
        _controller.RenamedNode += (_, _) => { };
        _controller.RetitledNode += (_, _) => { };
        _controller.ElementsUpdated += (_, _) => { };
        _controller.Dirty += (_, _) => { };
        Assert.IsTrue(await _controller.Initialise(new GameData(Encoding.UTF8.GetBytes(initialFileText), "test.aslx")));
        _controller.UpdateTree();
    }

    [TestCleanup]
    public void Cleanup()
    {
        _controller.Uninitialise();
    }

    [TestMethod]
    public async Task CreatesTheWalkthroughWithItsStepsAndSeedAsOneUndoStep()
    {
        _controller.CreateNewWalkthrough("saved", null, ["look", "tick:10", "wait:", "x me"], 42);

        Assert.AreEqual(42, _controller.GetWalkthroughSeed("saved"));
        var saved = _controller.Save();
        StringAssert.Contains(saved, "tick:10");
        StringAssert.Contains(saved, "x me");

        await _controller.Undo();
        Assert.IsNull(_controller.GetWalkthroughSeed("saved"));
        Assert.DoesNotContain("tick:10", _controller.Save());
    }

    [TestMethod]
    public void SubWalkthroughWithNoSeedUsesItsParents()
    {
        _controller.CreateNewWalkthrough("route", null, ["look"], 7);
        _controller.CreateNewWalkthrough("ending", "route", ["x me"], null);
        Assert.AreEqual(7, _controller.GetWalkthroughSeed("ending"));
    }

    [TestMethod]
    public void ParentMustBeAWalkthrough()
    {
        Assert.ThrowsExactly<InvalidOperationException>(() => _controller.CreateNewWalkthrough("w", "player", ["look"], null));
        Assert.ThrowsExactly<InvalidOperationException>(() => _controller.CreateNewWalkthrough("w", "nosuch", ["look"], null));
        Assert.IsFalse(_controller.IsWalkthrough("player"));
    }
}
