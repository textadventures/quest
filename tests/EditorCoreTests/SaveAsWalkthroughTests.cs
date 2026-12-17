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

    [TestMethod]
    public async Task KeepsAWalkthroughsOutputAsOneUndoStepAndSavesIt()
    {
        // The walkthrough's Accept after its Play (#3320, part 2)
        _controller.CreateNewWalkthrough("saved", null, ["look", "x me"], null);
        _controller.SetWalkthroughOutput("saved", ["look\n> look\nA room.\n\nYou can see a lamp.", "x me\n> x me\nLooking good."]);

        var saved = _controller.Save();
        StringAssert.Contains(saved, "<recordedoutput type=\"stringlist\">");
        StringAssert.Contains(saved, "A room.\n\nYou can see a lamp.".Replace("\n", Environment.NewLine));

        // Read back as it was kept
        var game = new QuestViva.Engine.WorldModel(new GameData(Encoding.UTF8.GetBytes(saved), "test.aslx"), null);
        Assert.IsTrue(await game.InitialiseEdit());
        var walkthrough = ((IWalkthroughs) new QuestViva.Engine.Walkthroughs(game)).Walkthroughs["saved"];
        CollectionAssert.AreEqual(new[] { "look\n> look\nA room.\n\nYou can see a lamp.", "x me\n> x me\nLooking good." },
            walkthrough.Output.Select(e => e.Replace("\r\n", "\n")).ToArray());

        await _controller.Undo();
        Assert.DoesNotContain("recordedoutput", _controller.Save());
    }

    [TestMethod]
    public async Task OutputIsLeftOutOfAPublishedGame()
    {
        _controller.CreateNewWalkthrough("saved", null, ["look"], null);
        _controller.SetWalkthroughOutput("saved", ["look\n> look"]);
        var game = new QuestViva.Engine.WorldModel(new GameData(Encoding.UTF8.GetBytes(_controller.Save()), "test.aslx"), null);
        Assert.IsTrue(await game.InitialiseEdit());
        Assert.DoesNotContain("recordedoutput", game.Save(QuestViva.Engine.GameLoader.SaveMode.Package));
    }

    [TestMethod]
    public void OutputCanOnlyBeKeptForAWalkthrough()
    {
        Assert.ThrowsExactly<InvalidOperationException>(() => _controller.SetWalkthroughOutput("player", ["look"]));
    }
}
