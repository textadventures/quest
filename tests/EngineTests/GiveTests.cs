using Shouldly;

namespace QuestViva.EngineTests;

// GIVE x TO y needs the player to be carrying x, and to be able to reach it, as DROP and PUT do (#3601).
[TestClass]
public class GiveTests
{
    private const string NotAllowed = "You had better hold on to that.";

    private static Task<GameDriver> LoadAsync() => GameDriver.LoadAsync("givetest.aslx");

    // What a command prints after its echo
    private static async Task<IEnumerable<string>> ReplyAsync(GameDriver driver, string command) =>
        (await driver.SendCommandAsync(command)).Skip(1);

    [TestMethod]
    // A response on the character, for this object or for any object, or as a message
    [DataRow("give flowers to susan", "You are not carrying them.")]
    [DataRow("give white rose to susan", "You are not carrying it.")]
    [DataRow("give note to bob", "You are not carrying it.")]
    // A response on the object
    [DataRow("give note to susan", "You are not carrying it.")]
    // Carried, but in a closed container that the player can see into
    [DataRow("give marble to susan", "The jar is not open.")]
    public async Task Refused(string command, string expected)
    {
        var driver = await LoadAsync();

        (await ReplyAsync(driver, command)).ShouldBe([expected]);
    }

    [TestMethod]
    [DataRow("give letter to susan", "Susan looks at the letter.")]
    [DataRow("give letter to bob", "Bob nods.")]
    [DataRow("give coin to susan", "Susan looks at the coin.")]
    public async Task CarriedObjectIsGiven(string command, string expected)
    {
        var driver = await LoadAsync();

        (await ReplyAsync(driver, command)).ShouldBe([expected]);
    }

    [TestMethod]
    public async Task ObjectCanBeGivenOnceTaken()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("take flowers");

        (await ReplyAsync(driver, "give flowers to susan")).ShouldBe(["Susan takes the flowers."]);
    }

    [TestMethod]
    public async Task AmbiguousNameMeansTheCarriedObject()
    {
        var driver = await LoadAsync();

        (await ReplyAsync(driver, "give rose to susan")).ShouldBe(["Susan looks at the red rose."]);
    }

    [TestMethod]
    public async Task MenuOfPeopleToGiveToRefusesAnObjectNotCarried()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("give flowers");

        (await driver.SendCommandAsync("susan")).ShouldContain("You are not carrying them.");
    }

    [TestMethod]
    [DataRow("give letter to susan", NotAllowed)]
    [DataRow("give flowers to susan", "You are not carrying them.")]
    public async Task NotAllowedToDropAppliesOnlyToCarriedObjects(string command, string expected)
    {
        var driver = await LoadAsync();
        driver.Model.Elements.Get("player").Fields.Set("notallowedtodrop", NotAllowed);

        (await ReplyAsync(driver, command)).ShouldBe([expected]);
    }
}
