using Moq;
using QuestViva.Common;
using Shouldly;

namespace QuestViva.EngineTests;

// 610 CoreGrid passes the game's picture for the player (mapplayerimage, #3204) to
// QuestUI.map.drawPlayer as an eighth argument, its URL through GetFileURL or "" for the dot,
// followed by its size in pixels. Changing it draws the player again.
[TestClass]
public class MapPlayerPictureTests
{
    private static List<object[]> DrawPlayerCalls(GameDriver driver) =>
        driver.PlayerMock.Invocations
            .Where(i => i.Method.Name == nameof(IPlayer.RunScriptAsync)
                        && (string)i.Arguments[0]! == "QuestUI.map.drawPlayer")
            .Select(i => (object[])i.Arguments[1]!)
            .ToList();

    private static Task<GameDriver> LoadAsync(string filename) =>
        GameDriver.LoadAsync(filename, setUpPlayer: player => player
            .Setup(p => p.GetUrlAsync(It.IsAny<string>()))
            .ReturnsAsync((string file) => $"https://resources.example.test/{file}"));

    [TestMethod]
    public async Task AGameWithAPictureForThePlayer_PassesItsUrlAndSizeToDrawPlayer()
    {
        var driver = await LoadAsync("mapplayerimagetest.aslx");

        var call = DrawPlayerCalls(driver).Last();
        call.Length.ShouldBe(9);
        call[7].ShouldBe("https://resources.example.test/hero.png");
        Convert.ToInt32(call[8]).ShouldBe(24);
    }

    [TestMethod]
    public async Task AGameWithoutAPictureForThePlayer_PassesAnEmptyString()
    {
        var driver = await LoadAsync("mapimagetest.aslx");

        var call = DrawPlayerCalls(driver).Last();
        call.Length.ShouldBe(9);
        call[7].ShouldBe("");
    }

    [TestMethod]
    public async Task ChangingThePictureBeforeTheRoomIsOnTheMap_WaitsForTheMapToDrawIt()
    {
        var driver = await LoadAsync("mapplayerimagetest.aslx");
        var before = DrawPlayerCalls(driver).Count;
        await driver.SendCommandAsync("teleport");

        var calls = DrawPlayerCalls(driver).Skip(before).ToList();
        calls.ShouldHaveSingleItem()[7].ShouldBe("https://resources.example.test/ghost.png");
    }

    [TestMethod]
    public async Task ChangingThePicture_DrawsThePlayerAgainWithIt()
    {
        var driver = await LoadAsync("mapplayerimagetest.aslx");
        await driver.SendCommandAsync("changepicture");
        DrawPlayerCalls(driver).Last()[7].ShouldBe("https://resources.example.test/ghost.png");

        await driver.SendCommandAsync("removepicture");
        DrawPlayerCalls(driver).Last()[7].ShouldBe("");
    }
}
