using Moq;
using QuestViva.Common;
using QuestViva.Engine;

namespace QuestViva.EngineTests;

// A game refuses saves with game.cansave = false, usually through PreventSaving/AllowSaving (#3026).
// Every save request then prints the reason instead of asking the player to save, and the player's
// Save button asks GetSaveRefusal before saving.
[TestClass]
public class PreventSavingTests
{
    private Mock<IPlayer> _player = null!;
    private List<string> _output = null!;

    private async Task<WorldModel> StartAsync()
    {
        var gameData = new GameData(File.ReadAllBytes("preventsavingtest.aslx"), "preventsavingtest.aslx");
        var worldModel = Helpers.CreateWorldModel(gameData);
        worldModel.LogError += ex => throw ex;
        _output = [];
        _player = new Mock<IPlayer>();
        // v580+ output reaches the player through addText (see GameDriver in CallbackTests).
        _player.Setup(p => p.RunScriptAsync(It.IsAny<string>(), It.IsAny<object[]>()))
            .Callback<string, object[]>((fn, args) =>
            {
                if (fn is "addText" or "QuestUI.addText" && args?.Length > 0 && args[0] is string html) _output.Add(html);
            })
            .Returns(Task.CompletedTask);
        Assert.IsTrue(await worldModel.Initialise(_player.Object), "Initialisation failed");
        await worldModel.Begin();
        return worldModel;
    }

    private async Task<string> SendAsync(WorldModel worldModel, string command)
    {
        _output.Clear();
        await worldModel.SendCommand(command);
        return string.Concat(_output);
    }

    [TestMethod]
    public async Task SavingIsAllowedUntilTheGameSaysOtherwise()
    {
        var worldModel = await StartAsync();
        Assert.IsNull(worldModel.GetSaveRefusal());

        await SendAsync(worldModel, "save");
        _player.Verify(p => p.RequestSave(null), Times.Once);
    }

    [TestMethod]
    public async Task PreventSaving_RefusesWithItsMessage()
    {
        var worldModel = await StartAsync();
        await SendAsync(worldModel, "dungeon");
        Assert.AreEqual("Not in the dungeon.", worldModel.GetSaveRefusal());

        StringAssert.Contains(await SendAsync(worldModel, "save"), "Not in the dungeon.");
        StringAssert.Contains(await SendAsync(worldModel, "old request"), "Not in the dungeon.");
        _player.Verify(p => p.RequestSave(It.IsAny<string?>()), Times.Never);

        await SendAsync(worldModel, "leave");
        Assert.IsNull(worldModel.GetSaveRefusal());
        await SendAsync(worldModel, "save");
        _player.Verify(p => p.RequestSave(null), Times.Once);
    }

    [TestMethod]
    public async Task PreventSaving_WithNoMessage_UsesTheDefault()
    {
        var worldModel = await StartAsync();
        await SendAsync(worldModel, "dungeon default");
        Assert.AreEqual("You can't save right now.", worldModel.GetSaveRefusal());
        StringAssert.Contains(await SendAsync(worldModel, "save"), "You can't save right now.");
    }

    // A published game carries its own copy of Core, so an older one has no default for cansave:
    // only an explicit false refuses.
    [TestMethod]
    public async Task OnlyAnExplicitFalseRefuses()
    {
        var worldModel = await StartAsync();
        Assert.IsNull(worldModel.Game.Fields.Get("cansave"));
        worldModel.Game.Fields.Set("cansave", true);
        Assert.IsNull(worldModel.GetSaveRefusal());
        worldModel.Game.Fields.Set("cansave", false);
        Assert.AreEqual("You can't save right now.", worldModel.GetSaveRefusal());
    }
}
