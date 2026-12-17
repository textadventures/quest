using Moq;
using QuestViva.Common;
using Shouldly;

namespace QuestViva.EngineTests;

// Issue #3388: AddObjectPane, a pane of the game's own that lists the objects a function gives, as
// the Inventory pane lists what the player carries. The engine sends its objects with the other
// lists: after every turn, and after a timer.
[TestClass]
public class ObjectPaneTests
{
    private QuestViva.Engine.WorldModel _worldModel = null!;
    private readonly Dictionary<string, List<ListData>> _panes = [];
    private readonly List<string> _output = [];

    [TestInitialize]
    public async Task Init()
    {
        var gameData = new GameData(File.ReadAllBytes("objectpanetest.aslx"), "objectpanetest.aslx");
        _worldModel = Helpers.CreateWorldModel(gameData);
        _worldModel.LogError += ex => throw ex;
        _worldModel.UpdatePaneList += (paneId, items) => _panes[paneId] = items;

        var player = new Mock<IPlayer>();
        // Game text, which a 610 game sends as JS.QuestUI.addText
        player.Setup(p => p.RunScriptAsync(It.IsAny<string>(), It.IsAny<object?[]?>()))
            .Callback<string, object?[]?>((_, args) => _output.AddRange(args?.Select(a => a?.ToString() ?? "") ?? []))
            .Returns(Task.CompletedTask);
        Assert.IsTrue(await _worldModel.Initialise(player.Object), "Initialisation failed");
        await _worldModel.Begin();
    }

    private List<string?> PaneIds(string paneId) => _panes[paneId].Select(i => i.ElementId).ToList();

    [TestMethod]
    public void ListsTheFunctionsObjectsWithTheirVerbs()
    {
        PaneIds("holdall").ShouldBe(["comb"]);
        var comb = _panes["holdall"].Single();
        comb.Text.ShouldBe("comb");
        comb.ElementName.ShouldBe("comb");
        // The same verbs as the Inventory pane gives a carried object
        comb.Verbs.ShouldContain("Drop");
    }

    [TestMethod]
    public async Task RefreshesAfterATurn()
    {
        await _worldModel.SendCommand("pack");
        PaneIds("holdall").ShouldBe(["comb", "lamp"], ignoreOrder: true);
    }

    [TestMethod]
    public async Task RefreshesAfterATimer()
    {
        await _worldModel.Tick(5);
        PaneIds("holdall").ShouldContain("pen");
    }

    [TestMethod]
    public async Task SaysOnceWhenTheFunctionIsMissing()
    {
        await _worldModel.SendCommand("badpane");
        await _worldModel.SendCommand("look");
        _output.Count(t => t.Contains("NoSuchFunction")).ShouldBe(1);
        _panes.ShouldNotContainKey("other");
    }
}
