using Moq;
using QuestViva.Common;

namespace QuestViva.EngineTests;

// Issue #3415: a parent's children are listed in the order the objects were created (the
// game file's order), as in Quest 5. 6.0's parent index put a moved object at the end of its
// new parent's children instead, and also when its parent was set to the one it already had,
// as WearGarment does.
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
}
