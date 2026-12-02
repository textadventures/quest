using QuestViva.Common;
using Shouldly;

namespace QuestViva.EngineTests;

// Issue #3128 (https://github.com/textadventures/quest/issues/3128): Grid_GetRoomX and friends say
// where a room is on the map, for the Drawing commands, including a room the player hasn't
// reached yet, which is worked out the way the map will place it without changing the map.
[TestClass]
public class GridRoomPositionTests
{
    private static async Task<string> WhereAsync(GameDriver driver, string room)
    {
        var output = await driver.SendCommandAsync($"where {room}");
        return output.Single(line => line.Contains("At "));
    }

    [TestMethod]
    public async Task StartRoom_IsAtTheOrigin()
    {
        var driver = await GameDriver.LoadAsync("gridroompositiontest.aslx");

        (await WhereAsync(driver, "hall")).ShouldContain("At 0,0, middle 0.5,0.5");
    }

    [TestMethod]
    public async Task RoomOnTheMap_IsWhereTheMapPutIt()
    {
        var driver = await GameDriver.LoadAsync("gridroompositiontest.aslx");

        // The garden is 3 wide, centred on the exit from the hall's middle, with the exit 1 long
        (await WhereAsync(driver, "garden")).ShouldContain("At -1,-2, middle 0.5,-1.5");
    }

    [TestMethod]
    public async Task RoomNotOnTheMapYet_IsWhereTheMapWillPutIt()
    {
        var driver = await GameDriver.LoadAsync("gridroompositiontest.aslx");

        (await WhereAsync(driver, "attic")).ShouldContain("At 0,-6, middle 0.5,-5.5");

        await driver.SendCommandAsync("north");
        await driver.SendCommandAsync("north");
        await driver.SendCommandAsync("north");
        (await driver.Model.AssertAsync("game.pov.parent = attic")).ShouldBeTrue();
        (await driver.Model.AssertAsync("Grid_GetGridCoordinateForPlayer(player, attic, \"x\") = 0")).ShouldBeTrue();
        (await driver.Model.AssertAsync("Grid_GetGridCoordinateForPlayer(player, attic, \"y\") = -6")).ShouldBeTrue();
    }

    [TestMethod]
    public async Task RoomNotOnTheMapYet_LeavesTheMapAsItWas()
    {
        var driver = await GameDriver.LoadAsync("gridroompositiontest.aslx");

        await WhereAsync(driver, "attic");

        // Nothing placed for the player, and nothing left on the game object
        (await driver.Model.AssertAsync("not DictionaryContains(Grid_GetPlayerCoordinatesForRoom(player, tower), \"y\")")).ShouldBeTrue();
        (await driver.Model.AssertAsync("not HasAttribute(game, \"grid_coordinates\")")).ShouldBeTrue();
        // Placing the tower's rooms passes its invisible exit down to the hall, which would stop
        // the map drawing the hall again
        (await driver.Model.AssertAsync("hall.grid_render")).ShouldBeTrue();
        (await driver.Model.AssertAsync("not GetBoolean(tower, \"grid_render\")")).ShouldBeTrue();
    }

    [TestMethod]
    public async Task RoomNoExitLeadsTo_IsAnError()
    {
        var driver = await GameDriver.LoadAsync("gridroompositiontest.aslx");

        var ex = await Should.ThrowAsync<Exception>(() => driver.SendCommandAsync("where island"));
        ex.ToString().ShouldContain("Can't find where island is on the map");
        (await driver.Model.AssertAsync("not HasAttribute(game, \"grid_coordinates\")")).ShouldBeTrue();
    }

    [TestMethod]
    public async Task ArrowBetweenRooms_GoesFromMiddleToMiddle()
    {
        var driver = await GameDriver.LoadAsync("gridroompositiontest.aslx");

        await driver.SendCommandAsync("route");

        var arrow = driver.PlayerMock.Invocations
            .Where(i => i.Method.Name == nameof(IPlayer.RunScriptAsync) && (string)i.Arguments[0]! == "QuestUI.map.drawArrow")
            .ShouldHaveSingleItem();
        ((object[])arrow.Arguments[1]!)
            .Select(a => Convert.ToString(a, System.Globalization.CultureInfo.InvariantCulture))
            .ShouldBe(["route", "0.5", "0.5", "0.5", "-1.5", "red", "2"]);
    }

    [TestMethod]
    public async Task ArrowToRoomNoExitLeadsTo_IsAnErrorAndDrawsNothing()
    {
        var driver = await GameDriver.LoadAsync("gridroompositiontest.aslx");

        var ex = await Should.ThrowAsync<Exception>(() => driver.SendCommandAsync("islandroute"));
        ex.ToString().ShouldContain("Can't find where island is on the map");
        driver.PlayerMock.Invocations.ShouldNotContain(i =>
            i.Method.Name == nameof(IPlayer.RunScriptAsync) && (string)i.Arguments[0]! == "QuestUI.map.drawArrow");
    }
}
