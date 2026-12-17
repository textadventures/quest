using System.Text;
using QuestViva.Common;
using QuestViva.EditorCore;

namespace QuestViva.EditorCoreTests;

// Branch from here (#3320, part 3): splits a walkthrough after one of its steps into a sub-walkthrough
// with the steps after it and a new, empty branch, as one undo step.
[TestClass]
public class BranchWalkthroughTests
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

    // The walkthroughs as a run sees them, from the saved game
    private async Task<IDictionary<string, IWalkthrough>> Walkthroughs()
    {
        var game = new QuestViva.Engine.WorldModel(new GameData(Encoding.UTF8.GetBytes(_controller.Save()), "test.aslx"), null);
        Assert.IsTrue(await game.InitialiseEdit());
        return ((IWalkthroughs) new QuestViva.Engine.Walkthroughs(game)).Walkthroughs;
    }

    private static string Entry(string step) => $"{step}\n> {step}\nText for {step}.";

    [TestMethod]
    public async Task SplitsTheStepsAndMovesTheSubWalkthroughsAsOneUndoStep()
    {
        _controller.CreateNewWalkthrough("route", null, ["look", "n", "take lamp", "s"], 7);
        _controller.CreateNewWalkthrough("ending", "route", ["x lamp"], null);
        _controller.CreateNewWalkthrough("other", "route", ["x me"], 99);
        var before = _controller.Save();

        var (moved, branch) = _controller.BranchWalkthrough("route", 1);
        Assert.AreEqual("route_1", moved);
        Assert.AreEqual("route_2", branch);

        var walkthroughs = await Walkthroughs();
        CollectionAssert.AreEqual(new[] { "look", "n" }, walkthroughs["route"].Steps);
        CollectionAssert.AreEqual(new[] { "take lamp", "s" }, walkthroughs["route_1"].OwnSteps);
        CollectionAssert.AreEqual(new[] { "look", "n", "take lamp", "s" }, walkthroughs["route_1"].Steps);
        CollectionAssert.AreEqual(new[] { "look", "n" }, walkthroughs["route_2"].Steps);
        Assert.IsEmpty(walkthroughs["route_2"].OwnSteps);
        // The sub-walkthroughs play the same steps as before, now under the moved steps
        CollectionAssert.AreEqual(new[] { "look", "n", "take lamp", "s", "x lamp" }, walkthroughs["ending"].Steps);
        CollectionAssert.AreEqual(new[] { "look", "n", "take lamp", "s", "x me" }, walkthroughs["other"].Steps);

        // Children have no seed of their own, so play with the walkthrough's random numbers
        Assert.AreEqual(7, walkthroughs["route_1"].Seed);
        Assert.AreEqual(7, walkthroughs["route_2"].Seed);
        Assert.AreEqual(7, walkthroughs["ending"].Seed);
        Assert.AreEqual(99, walkthroughs["other"].Seed);
        Assert.AreEqual(7, _controller.GetWalkthroughSeed("route_2"));
        Assert.DoesNotContain("<seed", _controller.Save().Split("name=\"route_1\"")[1].Split("</walkthrough>")[0]);

        await _controller.Undo();
        Assert.AreEqual(before, _controller.Save());
        Assert.IsFalse(_controller.IsWalkthrough("route_1"));
        Assert.IsFalse(_controller.IsWalkthrough("route_2"));
    }

    [TestMethod]
    public async Task SplitsTheRecordedOutputAtTheSameStep()
    {
        _controller.CreateNewWalkthrough("route", null, ["look", "n", "take lamp", "s"], null);
        _controller.SetWalkthroughOutput("route", new[] { "look", "n", "take lamp", "s" }.Select(Entry));

        _controller.BranchWalkthrough("route", 1);

        var walkthroughs = await Walkthroughs();
        CollectionAssert.AreEqual(new[] { Entry("look"), Entry("n") },
            walkthroughs["route"].Output.Select(e => e.Replace("\r\n", "\n")).ToArray());
        CollectionAssert.AreEqual(new[] { Entry("take lamp"), Entry("s") },
            walkthroughs["route_1"].Output.Select(e => e.Replace("\r\n", "\n")).ToArray());
        Assert.IsEmpty(walkthroughs["route_2"].Output);

        await _controller.Undo();
        CollectionAssert.AreEqual(new[] { "look", "n", "take lamp", "s" }.Select(Entry).ToArray(),
            (await Walkthroughs())["route"].Output.Select(e => e.Replace("\r\n", "\n")).ToArray());
    }

    [TestMethod]
    public async Task MovesOnlyTheOutputARunComparesWith()
    {
        // The third step was edited since the output was kept, so its entry and the ones after it
        // are stale, and the moved steps get none
        _controller.CreateNewWalkthrough("route", null, ["look", "n", "take box", "s"], null);
        _controller.SetWalkthroughOutput("route", new[] { "look", "n", "take lamp", "s" }.Select(Entry));

        _controller.BranchWalkthrough("route", 1);

        var walkthroughs = await Walkthroughs();
        Assert.HasCount(2, walkthroughs["route"].Output);
        Assert.IsEmpty(walkthroughs["route_1"].Output);
        Assert.DoesNotContain("recordedoutput", _controller.Save().Split("name=\"route_1\"")[1].Split("</walkthrough>")[0]);
    }

    [TestMethod]
    public async Task DropsTheOutputOfAWaitThatTheMovedStepsEnd()
    {
        // What the game prints after a wait: is recorded with the step that began the wait ("read
        // note"), skipping ticks. Branching between them leaves "read note" with output its own
        // runs no longer print, so it and the entries after it go.
        string[] steps = ["look", "read note", "tick:5", "wait:", "n"];
        _controller.CreateNewWalkthrough("route", null, steps, null);
        _controller.SetWalkthroughOutput("route", steps.Select(Entry));

        _controller.BranchWalkthrough("route", 1);

        var walkthroughs = await Walkthroughs();
        CollectionAssert.AreEqual(new[] { Entry("look") },
            walkthroughs["route"].Output.Select(e => e.Replace("\r\n", "\n")).ToArray());
        CollectionAssert.AreEqual(new[] { Entry("tick:5"), Entry("wait:"), Entry("n") },
            walkthroughs["route_1"].Output.Select(e => e.Replace("\r\n", "\n")).ToArray());
    }

    [TestMethod]
    public async Task KeepsTheOutputWhenTheWaitBeganInTheParent()
    {
        // The wait began in the parent walkthrough's steps, so its output was never this one's
        _controller.CreateNewWalkthrough("start", null, ["read note"], null);
        _controller.CreateNewWalkthrough("route", "start", ["tick:5", "wait:", "n"], null);
        _controller.SetWalkthroughOutput("route", new[] { "tick:5", "wait:", "n" }.Select(Entry));

        _controller.BranchWalkthrough("route", 0);

        var walkthroughs = await Walkthroughs();
        CollectionAssert.AreEqual(new[] { Entry("tick:5") },
            walkthroughs["route"].Output.Select(e => e.Replace("\r\n", "\n")).ToArray());
        Assert.HasCount(2, walkthroughs["route_1"].Output);
    }

    [TestMethod]
    public async Task RemovesTheRecordedOutputWhenNoneIsLeft()
    {
        // "read note" began a wait that the moved steps end, so its entry goes, and it was the only one
        _controller.CreateNewWalkthrough("route", null, ["read note", "wait:", "n"], null);
        _controller.SetWalkthroughOutput("route", new[] { "read note", "wait:", "n" }.Select(Entry));

        _controller.BranchWalkthrough("route", 0);

        var saved = _controller.Save();
        Assert.DoesNotContain("recordedoutput", saved.Split("name=\"route\"")[1].Split("<walkthrough")[0]);
        Assert.HasCount(2, (await Walkthroughs())["route_1"].Output);
        await _controller.Undo();
        Assert.HasCount(3, (await Walkthroughs())["route"].Output);
    }

    [TestMethod]
    public void TakesTheNextFreeNames()
    {
        _controller.CreateNewWalkthrough("route", null, ["look", "n", "s"], null);
        _controller.CreateNewWalkthrough("route_1", null, ["x me"], null);

        Assert.AreEqual(("route_2", "route_3"), _controller.BranchWalkthrough("route", 0));
        // Branching a branch names its children after it
        Assert.AreEqual(("route_2_1", "route_2_2"), _controller.BranchWalkthrough("route_2", 0));
    }

    [TestMethod]
    public void BranchesOnlyAfterAStepButTheLast()
    {
        _controller.CreateNewWalkthrough("route", null, ["look", "n"], null);
        Assert.ThrowsExactly<InvalidOperationException>(() => _controller.BranchWalkthrough("route", 1));
        Assert.ThrowsExactly<InvalidOperationException>(() => _controller.BranchWalkthrough("route", -1));
        Assert.ThrowsExactly<InvalidOperationException>(() => _controller.BranchWalkthrough("player", 0));
        Assert.IsFalse(_controller.IsWalkthrough("route_1"));
    }
}
