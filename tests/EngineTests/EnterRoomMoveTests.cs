using Moq;
using QuestViva.Common;

namespace QuestViva.EngineTests;

// Issue #3233: when a room's firstenter (or beforefirstenter/beforeenter) moved the
// player on, OnEnterRoom carried on with the room the player had moved to: it ran
// that room's enter a second time and set its visited flag before its firstenter
// could run, and never set visited on the room that moved the player, so that
// room's firstenter ran again on every visit. The fix first checked only where the
// player was, which missed a round trip: a move from A to B and straight back to A
// left A's first entry running A's later scripts a second time.
[TestClass]
public class EnterRoomMoveTests
{
    [TestMethod]
    public async Task RunWalkthrough()
    {
        var gameData = new GameData(File.ReadAllBytes("enterroommovetest.aslx"), "enterroommovetest.aslx");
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
