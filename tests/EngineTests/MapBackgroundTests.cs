using Moq;
using QuestViva.Common;
using QuestViva.Engine.GameLoader;
using Shouldly;

namespace QuestViva.EngineTests;

// 610 CoreGrid passes the game's background picture for the map (mapbackgroundimage, #3205) to
// QuestUI.map.setBackground, with its URL through GetFileURL, where it goes in grid squares and
// its level: when the map starts, and again whenever one of those attributes changes.
[TestClass]
public class MapBackgroundTests
{
    private static List<(string Name, object[] Args)> MapCalls(GameDriver driver) =>
        driver.PlayerMock.Invocations
            .Where(i => i.Method.Name == nameof(IPlayer.RunScriptAsync)
                        && ((string)i.Arguments[0]!).StartsWith("QuestUI.map."))
            .Select(i => (((string)i.Arguments[0]!)["QuestUI.map.".Length..], (object[])i.Arguments[1]!))
            .ToList();

    private static List<string[]> SetBackgroundCalls(GameDriver driver) =>
        MapCalls(driver).Where(c => c.Name == "setBackground").Select(c => c.Args.Select(Text).ToArray()).ToList();

    private static string Text(object value) => Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture)!;

    private static Task<GameDriver> LoadAsync(string filename) =>
        GameDriver.LoadAsync(filename, setUpPlayer: player => player
            .Setup(p => p.GetUrlAsync(It.IsAny<string>()))
            .ReturnsAsync((string file) => $"https://resources.example.test/{file}"));

    [TestMethod]
    public async Task TheMap_StartsWithTheBackground_BeforeTheRooms()
    {
        var driver = await LoadAsync("mapbackgroundtest.aslx");
        var calls = MapCalls(driver);

        var background = calls.FindIndex(c => c.Name == "setBackground");
        background.ShouldBeGreaterThan(calls.FindIndex(c => c.Name == "setScale"));
        background.ShouldBeLessThan(calls.FindIndex(c => c.Name == "drawBox"));
        SetBackgroundCalls(driver).ShouldHaveSingleItem()
            .ShouldBe(["https://resources.example.test/island.png", "-2.5", "-3", "8", "6", "0"]);
    }

    [TestMethod]
    public async Task AGameWithoutABackground_PassesAnEmptyString_WithTheDefaults()
    {
        var driver = await LoadAsync("mapplayerimagetest.aslx");

        SetBackgroundCalls(driver).ShouldHaveSingleItem().ShouldBe(["", "-5", "-5", "10", "10", "0"]);
    }

    [TestMethod]
    public async Task ChangingTheBackground_DrawsItAgain()
    {
        var driver = await LoadAsync("mapbackgroundtest.aslx");

        await driver.SendCommandAsync("movebackground");
        SetBackgroundCalls(driver).Last()[5].ShouldBe("-1");

        await driver.SendCommandAsync("changebackground");
        SetBackgroundCalls(driver).Last().ShouldBe(["https://resources.example.test/cave.png", "-2.5", "-3", "8", "6", "-1"]);

        await driver.SendCommandAsync("removebackground");
        SetBackgroundCalls(driver).Last()[0].ShouldBe("");
    }

    [TestMethod]
    public async Task ASavedGame_StartsWithTheBackgroundItHad()
    {
        var driver = await LoadAsync("mapbackgroundtest.aslx");
        await driver.SendCommandAsync("changebackground");

        var tempFilename = Path.GetTempFileName();
        try
        {
            await File.WriteAllTextAsync(tempFilename, driver.Model.Save(SaveMode.SavedGame, html: null));
            var restored = await LoadAsync(tempFilename);
            SetBackgroundCalls(restored).ShouldHaveSingleItem()[0].ShouldBe("https://resources.example.test/cave.png");
        }
        finally
        {
            File.Delete(tempFilename);
        }
    }
}
