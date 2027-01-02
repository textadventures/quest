using Moq;
using QuestViva.Common;

namespace QuestViva.EngineTests;

// PreventPlayerLeaving/AllowPlayerLeaving back the "Prevent player leaving" script blocks (#2330).
// An empty message falls back to the NotAllowedToExit template rather than blocking silently.
[TestClass]
public class PreventLeavingTests
{
    [TestMethod]
    public async Task RunWalkthrough()
    {
        var gameData = new GameData(File.ReadAllBytes("preventleavingtest.aslx"), "preventleavingtest.aslx");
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
