using Shouldly;

namespace QuestViva.EngineTests;

// beforecommand scripts and StopCommand (#2838). In beforecommandtest.aslx each hook adds its
// object's name to game.hooklog, and "board" puts the player in a car in the hall.
[TestClass]
public class BeforeCommandTests
{
    private static async Task<GameDriver> LoadAsync() => await GameDriver.LoadAsync("beforecommandtest.aslx");

    private static object? Attr(GameDriver driver, string element, string attribute) =>
        driver.Model.Elements.Get(element).Fields.Get(attribute);

    [TestMethod]
    public async Task Hooks_AreAskedGamePlayerParentsThenObjectsIndirectFirst()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("board");

        var output = await driver.SendCommandAsync("hit troll with balloon");

        Attr(driver, "game", "hooklog").ShouldBe("game;player;car;hall;balloon;troll;");
        output.ShouldContain("You hit troll with balloon.");
    }

    [TestMethod]
    public async Task StopCommand_StopsLaterHooksAndTheCommand()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("board");
        await driver.SendCommandAsync("set car stops");

        var output = await driver.SendCommandAsync("hit troll with balloon");

        Attr(driver, "game", "hooklog").ShouldBe("game;player;car;");
        output.ShouldContain("car stops it.");
        output.ShouldNotContain("You hit troll with balloon.");
        Attr(driver, "game", "hitran").ShouldBeNull();
    }

    [TestMethod]
    public async Task AHookThatDoesNotStop_LetsTheCommandRun()
    {
        var driver = await LoadAsync();

        var output = await driver.SendCommandAsync("kick statue");

        output.ShouldBe(["&gt; kick statue", "The statue watches.", "You kick statue."]);
        Attr(driver, "statue", "angry").ShouldBe(true);
    }

    [TestMethod]
    public async Task AnObjectInTwoSlots_IsAskedOnce()
    {
        var driver = await LoadAsync();

        await driver.SendCommandAsync("hit troll with troll");

        Attr(driver, "game", "hooklog").ShouldBe("game;player;hall;troll;");
    }

    [TestMethod]
    public async Task TakeAll_StopsOnlyTheObjectWhoseHookStops()
    {
        var driver = await LoadAsync();

        var output = await driver.SendCommandAsync("take all");

        output.ShouldContain("photo: Linda won't let go of it.");
        Attr(driver, "photo", "parent").ShouldBe(driver.Model.Elements.Get("hall"));
        Attr(driver, "coin", "parent").ShouldBe(driver.Model.Elements.Get("player"));
        Attr(driver, "balloon", "parent").ShouldBe(driver.Model.Elements.Get("player"));
        // The game, player and room are asked once, before the objects, with the whole list
        Attr(driver, "game", "hooklog").ShouldBe("game;player;hall;balloon;");
        Attr(driver, "game", "hookobject").ShouldBe("objectlist:True");
    }

    [TestMethod]
    public async Task TakingOneObject_HasNoPrefix_AndTheGameSeesTheObjectItself()
    {
        var driver = await LoadAsync();

        var output = await driver.SendCommandAsync("take photo");

        output.ShouldBe(["&gt; take photo", "Linda won't let go of it."]);
        Attr(driver, "game", "hookobject").ShouldBe("object:False");
    }

    [TestMethod]
    public async Task TakingAllWhenEveryObjectStops_DoesNotSayThereIsNothingToTake()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("take coin");
        await driver.SendCommandAsync("take balloon");

        var output = await driver.SendCommandAsync("take all");

        output.ShouldBe(["&gt; take all", "photo: Linda won't let go of it."]);
    }

    [TestMethod]
    public async Task WearAll_StopsOnlyTheObjectWhoseHookStops()
    {
        var driver = await LoadAsync();

        var output = await driver.SendCommandAsync("wear all");

        output.ShouldContain("scarf: It's too itchy.");
        Attr(driver, "scarf", "worn").ShouldNotBe(true);
        Attr(driver, "gloves", "worn").ShouldBe(true);
    }

    [TestMethod]
    public async Task AStoppedCommand_IsStillATurn_AndCanBeUndone()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("set troll stops");
        var turns = (int)Attr(driver, "game", "turncount")!;

        await driver.SendCommandAsync("hit troll");
        Attr(driver, "game", "turncount").ShouldBe(turns + 1);
        Attr(driver, "game", "hooklog").ShouldBe("game;player;hall;troll;");

        await driver.SendCommandAsync("undo");
        Attr(driver, "game", "hooklog").ShouldBe("");
    }

    [TestMethod]
    public async Task AHookCanSuppressTurnScripts()
    {
        var driver = await LoadAsync();
        var turns = (int)Attr(driver, "game", "turncount")!;

        var output = await driver.SendCommandAsync("hit statue");

        output.ShouldBe(["&gt; hit statue", "The statue watches."]);
        Attr(driver, "game", "turncount").ShouldBe(turns);
    }

    [TestMethod]
    public async Task OutOfGameCommands_SkipTheHooks()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("set game stops");

        var output = await driver.SendCommandAsync("help");

        output.ShouldNotContain("The game stops it.");
        Attr(driver, "game", "hooklog").ShouldBe("");
    }

    [TestMethod]
    public async Task TheNextCommand_IsNotStoppedByTheLastOne()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("set troll stops");
        await driver.SendCommandAsync("hit troll");

        var output = await driver.SendCommandAsync("hit balloon");

        output.ShouldContain("You hit balloon.");
    }
}
