using Shouldly;

namespace QuestViva.EngineTests;

// ALL part-way through a list of names (#2375). In alllisttest.aslx the player holds a hat, and
// the hall has a lamp and a rope.
[TestClass]
public class AllInNameListTests
{
    private static async Task<GameDriver> LoadAsync() => await GameDriver.LoadAsync("alllisttest.aslx");

    private static object? Parent(GameDriver driver, string element) =>
        driver.Model.Elements.Get(element).Fields.Get("parent");

    [TestMethod]
    public async Task NamesBeforeAll_AreKept()
    {
        var driver = await LoadAsync();

        var output = await driver.SendCommandAsync("take hat and all");

        // The hat is not in TAKE's scope, so only naming it gets it a reply
        output.ShouldContain(line => line.StartsWith("hat: "));
        Parent(driver, "lamp").ShouldBe(driver.Model.Elements.Get("player"));
        Parent(driver, "rope").ShouldBe(driver.Model.Elements.Get("player"));
    }

    [TestMethod]
    public async Task NamesAfterAll_AreKept()
    {
        var driver = await LoadAsync();

        var output = await driver.SendCommandAsync("take all and hat");

        output.ShouldContain(line => line.StartsWith("hat: "));
        Parent(driver, "lamp").ShouldBe(driver.Model.Elements.Get("player"));
        Parent(driver, "rope").ShouldBe(driver.Model.Elements.Get("player"));
    }

    [TestMethod]
    public async Task AnObjectNamedAndInAll_IsDoneOnce()
    {
        var driver = await LoadAsync();

        var output = await driver.SendCommandAsync("take lamp, all and rope");

        output.Count(line => line.StartsWith("lamp: ")).ShouldBe(1);
        output.Count(line => line.StartsWith("rope: ")).ShouldBe(1);
        output.ShouldNotContain(line => line.StartsWith("hat: "));
    }

    [TestMethod]
    public async Task AnObjectChosenFromTheMenuAfterAll_IsDoneOnce()
    {
        var driver = await LoadAsync();

        await driver.SendCommandAsync("take all and book");
        // The menu is a numbered list, answered by typing the number; 1 is the red book
        var output = await driver.SendCommandAsync("1");

        output.Count(line => line.StartsWith("red book: ")).ShouldBe(1);
        Parent(driver, "red_book").ShouldBe(driver.Model.Elements.Get("player"));
    }

    [TestMethod]
    public async Task AnUnknownNameWithAll_StopsTheWholeCommand()
    {
        var driver = await LoadAsync();

        var output = await driver.SendCommandAsync("take all and xyzzy");

        output.ShouldContain("I can't see that.");
        Parent(driver, "lamp").ShouldBe(driver.Model.Elements.Get("hall"));
    }
}
