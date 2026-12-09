using System.Text;
using Moq;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Engine.GameLoader;

namespace QuestViva.EngineTests;

// Issue #3415: a parent's children are listed in the order they arrived in it: the game file's
// order to start with, and a moved object goes to the end. Setting an object's parent to the one
// it already has, as WearGarment does, must not move it, and a saved game keeps the order.
[TestClass]
public class ChildOrderTests
{
    [TestMethod]
    public async Task RunWalkthrough()
    {
        var gameData = new GameData(File.ReadAllBytes("childordertest.aslx"), "childordertest.aslx");
        var worldModel = Helpers.CreateWorldModel(gameData);

        worldModel.LogError += ex => throw ex;

        var player = new Mock<IPlayer>();
        var success = await worldModel.Initialise(player.Object);
        Assert.IsTrue(success, "Initialisation failed");

        await worldModel.Begin();

        foreach (var cmd in worldModel.Walkthroughs.Walkthroughs["verify"].Steps)
        {
            if (cmd.StartsWith("assert:"))
            {
                var expr = cmd.Substring(7);
                Assert.IsTrue(await worldModel.AssertAsync(expr), expr);
            }
            else
            {
                await worldModel.SendCommand(cmd);
            }
        }
    }

    [TestMethod]
    public async Task LoadingASavedGameKeepsTheOrder()
    {
        var driver = await GameDriver.LoadAsync("childordertest.aslx");
        await driver.SendCommandAsync("drop ball");
        await driver.SendCommandAsync("take stone");
        await driver.SendCommandAsync("take ball");
        Assert.AreEqual("gi,box,food,stone,ball", Inventory(driver.Model));

        var saveData = driver.Model.Save(SaveMode.SavedGame);
        var restored = await GameDriver.LoadAsync(
            new GameData(File.ReadAllBytes("childordertest.aslx"), "childordertest.aslx"),
            saveData: new MemoryStream(Encoding.UTF8.GetBytes(saveData)));

        Assert.AreEqual("gi,box,food,stone,ball", Inventory(restored.Model));
    }

    [TestMethod]
    public async Task UndoingAMoveIsSavedInTheListedOrder()
    {
        var driver = await GameDriver.LoadAsync("childordertest.aslx");
        await driver.SendCommandAsync("drop ball");
        await driver.SendCommandAsync("undo");
        var listed = Inventory(driver.Model);
        Assert.AreEqual("gi,ball,box,food", listed);

        var restored = await RestoreAsync(driver);

        Assert.AreEqual(listed, Inventory(restored.Model));
    }

    // Issue #3418: undoing a move puts the object back in its old place, not at the end
    [TestMethod]
    public async Task UndoingAMovePutsTheObjectBackInItsPlace()
    {
        var driver = await GameDriver.LoadAsync("childordertest.aslx");
        await driver.SendCommandAsync("drop ball");
        Assert.AreEqual("gi,box,food", Inventory(driver.Model));

        await driver.SendCommandAsync("undo");

        Assert.AreEqual("gi,ball,box,food", Inventory(driver.Model));
        Assert.AreEqual("player,hum,stone", DirectChildren(driver.Model, "room"));
    }

    [TestMethod]
    public async Task UndoingSeveralMovesInOneTurnGivesBackTheOrder()
    {
        var driver = await GameDriver.LoadAsync("childordertest.aslx");
        await driver.SendCommandAsync("shuffle");
        Assert.AreEqual("player,hum,stone,box,gi", DirectChildren(driver.Model, "room"));
        Assert.AreEqual("food", DirectChildren(driver.Model, "player"));

        await driver.SendCommandAsync("undo");

        Assert.AreEqual("gi,ball,box,food", DirectChildren(driver.Model, "player"));
        Assert.AreEqual("player,hum,stone", DirectChildren(driver.Model, "room"));
        Assert.AreEqual("", DirectChildren(driver.Model, "box"));
    }

    [TestMethod]
    public async Task UndoingADestroyPutsTheObjectBackInItsPlace()
    {
        var driver = await GameDriver.LoadAsync("childordertest.aslx");
        await driver.SendCommandAsync("drop and destroy");
        Assert.AreEqual("box,food", DirectChildren(driver.Model, "player"));

        await driver.SendCommandAsync("undo");

        Assert.AreEqual("gi,ball,box,food", DirectChildren(driver.Model, "player"));
        Assert.AreEqual("player,hum,stone", DirectChildren(driver.Model, "room"));
    }

    // Issue #3427: an object with no parent attribute, as after RemoveObject, goes back to having
    // none when its move is undone
    [TestMethod]
    public async Task UndoingAMoveOfAnObjectWithNoParentPutsItBack()
    {
        var driver = await GameDriver.LoadAsync("childordertest.aslx");
        await driver.SendCommandAsync("remove ball");
        Assert.IsFalse(driver.Model.Object("ball").Fields.GetAttributeNames(false).Contains("parent"));
        var roots = DirectChildren(driver.Model, null);
        await driver.SendCommandAsync("restore ball");
        Assert.AreEqual("gi,box,food,ball", Inventory(driver.Model));

        await driver.SendCommandAsync("undo");

        Assert.IsNull(driver.Model.Object("ball").Parent);
        Assert.AreEqual("gi,box,food", Inventory(driver.Model));
        Assert.AreEqual(roots, DirectChildren(driver.Model, null));

        await driver.SendCommandAsync("undo");

        Assert.AreEqual("gi,ball,box,food", Inventory(driver.Model));
    }

    // The Editor removes an attribute with RemoveField, which takes the object out of its parent;
    // undoing that puts it back in its place
    [TestMethod]
    public async Task UndoingRemovingTheParentAttributePutsTheObjectBack()
    {
        var driver = await GameDriver.LoadAsync("childordertest.aslx");
        var model = driver.Model;

        model.UndoLogger.StartTransaction("remove parent");
        model.Object("ball").Fields.RemoveField("parent");
        model.UndoLogger.EndTransaction();
        Assert.IsNull(model.Object("ball").Parent);
        Assert.AreEqual("gi,box,food", DirectChildren(model, "player"));

        await model.UndoLogger.Undo();

        Assert.AreEqual("gi,ball,box,food", DirectChildren(model, "player"));

        model.UndoLogger.Redo();

        Assert.IsNull(model.Object("ball").Parent);
        Assert.AreEqual("gi,box,food", DirectChildren(model, "player"));
    }

    [TestMethod]
    public async Task AMovedCommandIsSavedInTheListedOrder()
    {
        var driver = await GameDriver.LoadAsync("childordertest.aslx");
        // A command's SortIndex doesn't change when it moves in a game, so hum keeps the 1 it had
        // in the room, which is the ball's place among the player's children
        await driver.SendCommandAsync("move hum command");
        var listed = DirectChildren(driver.Model, "player");
        Assert.AreEqual("gi,ball,box,food,hum", listed);

        var restored = await RestoreAsync(driver);

        Assert.AreEqual(listed, DirectChildren(restored.Model, "player"));
    }

    private static async Task<GameDriver> RestoreAsync(GameDriver driver) =>
        await GameDriver.LoadAsync(
            new GameData(File.ReadAllBytes("childordertest.aslx"), "childordertest.aslx"),
            saveData: new MemoryStream(Encoding.UTF8.GetBytes(driver.Model.Save(SaveMode.SavedGame))));

    private static string DirectChildren(WorldModel worldModel, string? parent) =>
        string.Join(",", worldModel.Elements.GetDirectChildren(parent == null ? null : worldModel.Elements.Get(parent))
            .Where(e => e.ElemType == ElementType.Object).Select(e => e.Name));

    // Everything the player holds, in the order ScopeInventory and the inventory pane use
    private static string Inventory(WorldModel worldModel) =>
        string.Join(",", worldModel.Elements.GetChildElements(worldModel.Elements.Get("player"))
            .Where(e => e.ElemType == ElementType.Object).Select(e => e.Name));
}
