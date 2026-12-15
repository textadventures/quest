using QuestViva.Common;
using QuestViva.Engine.GameLoader;
using Shouldly;

namespace QuestViva.EngineTests;

// CoreGrid records what a game draws on the map, and a saved game draws it again on the layer it
// went on (#3124). The map's own exit lines aren't recorded: Grid_Redraw draws those.
[TestClass]
public class MapDrawingTests
{
    private static List<(string Name, object[] Args)> MapCalls(GameDriver driver) =>
        driver.PlayerMock.Invocations
            .Where(i => i.Method.Name == nameof(IPlayer.RunScriptAsync)
                        && ((string)i.Arguments[0]!).StartsWith("QuestUI.map."))
            .Select(i => (((string)i.Arguments[0]!)["QuestUI.map.".Length..], (object[])i.Arguments[1]!))
            .ToList();

    private static async Task<GameDriver> SaveAndRestoreAsync(GameDriver driver)
    {
        var tempFilename = Path.GetTempFileName();
        try
        {
            await File.WriteAllTextAsync(tempFilename, driver.Model.Save(SaveMode.SavedGame, html: null));
            return await GameDriver.LoadAsync(tempFilename);
        }
        finally
        {
            File.Delete(tempFilename);
        }
    }

    private static string Text(object value) => Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture)!;

    [TestMethod]
    public async Task DrawingsOnALevel_AreDrawnAgainOnThatLevel_AfterRestoring()
    {
        var driver = await GameDriver.LoadAsync("mapdrawingtest.aslx");
        await driver.SendCommandAsync("drawlevel");

        var restored = await SaveAndRestoreAsync(driver);
        var calls = MapCalls(restored);

        var line = calls.FindIndex(c => c.Name == "drawLine" && Text(c.Args[4]) == "red");
        line.ShouldBeGreaterThan(0);
        calls[line].Args.Select(Text).ShouldBe(["0", "0", "2", "2", "red", "3"]);
        calls[line - 1].Name.ShouldBe("setLevel");
        Text(calls[line - 1].Args[0]).ShouldBe("0");

        var arrow = calls.Single(c => c.Name == "drawArrow");
        arrow.Args.Select(Text).ShouldBe(["arrow", "1", "1", "3", "3", "blue", "2"]);

        // The custom layer stays hidden, and the player is drawn last, which makes their level current
        calls.Last(c => c.Name == "showCustomLayer").Args[0].ShouldBe(false);
        calls.FindLastIndex(c => c.Name == "drawPlayer").ShouldBeGreaterThan(calls.FindIndex(c => c.Name == "drawArrow"));
    }

    [TestMethod]
    public async Task ExitLines_AreNotRecorded()
    {
        var driver = await GameDriver.LoadAsync("mapdrawingtest.aslx");
        MapCalls(driver).ShouldContain(c => c.Name == "drawLine");

        (await driver.Model.AssertAsync("not HasAttribute(game, \"grid_drawings\")")).ShouldBeTrue();
    }

    [TestMethod]
    public async Task DrawingWithTheSameId_ReplacesTheEarlierOne()
    {
        var driver = await GameDriver.LoadAsync("mapdrawingtest.aslx");
        await driver.SendCommandAsync("drawlevel");
        await driver.SendCommandAsync("movearrow");

        var restored = await SaveAndRestoreAsync(driver);

        var arrow = MapCalls(restored).Where(c => c.Name == "drawArrow").ShouldHaveSingleItem();
        arrow.Args.Select(Text).ShouldBe(["arrow", "5", "5", "6", "6", "green", "1"]);
    }

    [TestMethod]
    public async Task DrawingsOnTheCustomLayer_AreDrawnAgainThere_AndTheLayerShown()
    {
        var driver = await GameDriver.LoadAsync("mapdrawingtest.aslx");
        await driver.SendCommandAsync("drawcustom");

        var restored = await SaveAndRestoreAsync(driver);
        var calls = MapCalls(restored);

        var shown = calls.FindIndex(c => c.Name == "showCustomLayer" && Equals(c.Args[0], true));
        var square = calls.FindIndex(c => c.Name == "drawSquare");
        shown.ShouldBeGreaterThan(0);
        square.ShouldBeGreaterThan(shown);
        calls[square].Args.Select(Text).ShouldBe(["square", "4", "4", "2", "1", "X", "pink"]);

        var points = calls.Where(c => c.Name == "addShapePoint").Select(c => string.Join(",", c.Args.Select(Text)));
        points.ShouldBe(["0,0", "1,0", "1,1"]);
        calls.Single(c => c.Name == "drawShape").Args.Select(Text).ShouldBe(["shape", "black", "yellow", "0.5"]);

        var loadSvg = calls.FindIndex(c => c.Name == "loadSvg");
        var drawSvg = calls.FindIndex(c => c.Name == "drawSvg");
        loadSvg.ShouldBeGreaterThanOrEqualTo(0);
        drawSvg.ShouldBeGreaterThan(loadSvg);
        Text(calls[loadSvg].Args[1]).ShouldBe("sym");
        calls[drawSvg].Args.Select(Text).ShouldBe(["svg1", "sym", "2", "2", "1", "1"]);

        calls.Single(c => c.Name == "drawImage").Args.Select(Text)
            .ShouldBe(["img1", "https://example.test/i.png", "3", "3", "1", "1"]);
        calls.Single(c => c.Name == "drawGridLines").Args.Select(Text).ShouldBe(["0", "0", "4", "4", "grey"]);

        // None of the custom drawings is put on a level, and the layer is left showing
        calls.Skip(shown).TakeWhile(c => c.Name != "drawPlayer").ShouldNotContain(c => c.Name == "setLevel");
        calls.Last(c => c.Name == "showCustomLayer").Args[0].ShouldBe(true);
    }

    [TestMethod]
    public async Task ClearingTheCustomLayer_ForgetsItsDrawings_ButNotTheLevels()
    {
        var driver = await GameDriver.LoadAsync("mapdrawingtest.aslx");
        await driver.SendCommandAsync("drawlevel");
        await driver.SendCommandAsync("drawcustom");
        await driver.SendCommandAsync("clearcustom");

        var restored = await SaveAndRestoreAsync(driver);
        var calls = MapCalls(restored);

        calls.ShouldNotContain(c => c.Name == "drawSquare");
        calls.ShouldNotContain(c => c.Name == "drawShape");
        calls.ShouldContain(c => c.Name == "drawArrow");
        calls.ShouldContain(c => c.Name == "drawLine" && Text(c.Args[4]) == "red");
    }

    [TestMethod]
    public async Task LinesWithAnId_AreDrawnAgainWithIt_AndReplaceEarlierOnes()
    {
        var driver = await GameDriver.LoadAsync("mapdrawingtest.aslx");
        await driver.SendCommandAsync("idlines");

        var restored = await SaveAndRestoreAsync(driver);
        var calls = MapCalls(restored);

        calls.Where(c => c.Name == "drawLine" && Text(c.Args[4]) == "green").ShouldHaveSingleItem()
            .Args.Select(Text).ShouldBe(["0", "0", "3", "3", "green", "2", "edge"]);
        calls.Where(c => c.Name == "drawGridLines").ShouldHaveSingleItem()
            .Args.Select(Text).ShouldBe(["0", "0", "2", "2", "grey", "grid"]);
    }

    [TestMethod]
    public async Task RemovingADrawing_ForgetsIt_AndNothingElse()
    {
        var driver = await GameDriver.LoadAsync("mapdrawingtest.aslx");
        await driver.SendCommandAsync("drawlevel");
        await driver.SendCommandAsync("idlines");
        await driver.SendCommandAsync("removedrawings");
        MapCalls(driver).Where(c => c.Name == "removeDrawing").Select(c => Text(c.Args[0])).ShouldBe(["edge", "arrow"]);

        var restored = await SaveAndRestoreAsync(driver);
        var calls = MapCalls(restored);

        calls.ShouldNotContain(c => c.Name == "drawArrow");
        calls.ShouldNotContain(c => c.Name == "drawLine" && Text(c.Args[4]) == "green");
        calls.ShouldContain(c => c.Name == "drawLine" && Text(c.Args[4]) == "red");
        calls.ShouldContain(c => c.Name == "drawGridLines");
    }

    [TestMethod]
    public async Task TheMap_StartsAtTheGamesZoom_AfterItsScale()
    {
        var driver = await GameDriver.LoadAsync("mapdrawingtest.aslx");
        var calls = MapCalls(driver);

        var zoom = calls.FindIndex(c => c.Name == "setZoom");
        zoom.ShouldBeGreaterThan(0);
        calls[zoom - 1].Name.ShouldBe("setScale");
        Text(calls[zoom].Args[0]).ShouldBe("2.5");
        calls.Count(c => c.Name == "setZoom").ShouldBe(1);
    }

    [TestMethod]
    public async Task ChangingMapzoom_ZoomsTheMap_AndASavedGameStartsThere()
    {
        var driver = await GameDriver.LoadAsync("mapdrawingtest.aslx");
        await driver.SendCommandAsync("zoomout");
        Text(MapCalls(driver).Last(c => c.Name == "setZoom").Args[0]).ShouldBe("0.5");

        var restored = await SaveAndRestoreAsync(driver);

        Text(MapCalls(restored).Single(c => c.Name == "setZoom").Args[0]).ShouldBe("0.5");
    }

    [TestMethod]
    public async Task GridSetZoom_ZoomsTheMap_AndASavedGameStartsThere()
    {
        var driver = await GameDriver.LoadAsync("mapdrawingtest.aslx");
        await driver.SendCommandAsync("setzoom");
        Text(MapCalls(driver).Last(c => c.Name == "setZoom").Args[0]).ShouldBe("3");

        // Again, with game.mapzoom already 3: the player may have zoomed since
        await driver.SendCommandAsync("setzoom");
        MapCalls(driver).Count(c => c.Name == "setZoom" && Text(c.Args[0]) == "3").ShouldBeGreaterThanOrEqualTo(2);

        var restored = await SaveAndRestoreAsync(driver);

        Text(MapCalls(restored).Single(c => c.Name == "setZoom").Args[0]).ShouldBe("3");
    }
}
