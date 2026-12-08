using System.Text;
using Moq;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Engine.GameLoader;

namespace QuestViva.EngineTests;

// Issue #3415: a parent's children are listed in the order the objects were created (the
// game file's order), as in Quest 5. 6.0's parent index put a moved object at the end of its
// new parent's children instead, and also when its parent was set to the one it already had,
// as WearGarment does. A saved game keeps the order.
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
        Assert.AreEqual("gi,ball,box,food,stone", Inventory(driver.Model));

        var saveData = driver.Model.Save(SaveMode.SavedGame);
        var restored = await GameDriver.LoadAsync(
            new GameData(File.ReadAllBytes("childordertest.aslx"), "childordertest.aslx"),
            saveData: new MemoryStream(Encoding.UTF8.GetBytes(saveData)));

        Assert.AreEqual("gi,ball,box,food,stone", Inventory(restored.Model));
    }

    // Everything the player holds, in the order ScopeInventory and the inventory pane use
    private static string Inventory(WorldModel worldModel) =>
        string.Join(",", worldModel.Elements.GetChildElements(worldModel.Elements.Get("player"))
            .Where(e => e.ElemType == ElementType.Object).Select(e => e.Name));
}
