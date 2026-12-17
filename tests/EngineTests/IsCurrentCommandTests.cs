using Shouldly;

namespace QuestViva.EngineTests;

// IsCurrentCommand. In iscurrentcommandtest.aslx the start script and a turn script add to
// game.log whether the latest command is Listen (and, in the turn script, Choose and Become).
[TestClass]
public class IsCurrentCommandTests
{
    private static async Task<GameDriver> LoadAsync() => await GameDriver.LoadAsync("iscurrentcommandtest.aslx");

    private static object? Log(GameDriver driver) => driver.Model.Elements.Get("game").Fields.Get("log");

    [TestMethod]
    public async Task IsFalse_BeforeTheFirstCommand()
    {
        var driver = await LoadAsync();

        driver.StartError.ShouldBeNull();
        Log(driver).ShouldBe("start:False;");
    }

    [TestMethod]
    public async Task TurnScripts_SeeTheCommandThatJustRan()
    {
        var driver = await LoadAsync();

        await driver.SendCommandAsync("listen");
        await driver.SendCommandAsync("smell");
        await driver.SendCommandAsync("listen");

        Log(driver).ShouldBe("start:False;True/False/False;False/False/False;True/False/False;");
    }

    [TestMethod]
    public async Task AfterAMenuAnswer_TheTurnScriptsStillSeeTheCommandThatAsked()
    {
        var driver = await LoadAsync();

        await driver.SendCommandAsync("choose");
        var output = await driver.SendCommandAsync("2");

        output.ShouldContain("You chose Blue.");
        Log(driver).ShouldBe("start:False;False/True/False;");
    }

    [TestMethod]
    public async Task AfterACommandThatChangesThePlayer_TheTurnScriptsStillSeeIt()
    {
        var driver = await LoadAsync();

        await driver.SendCommandAsync("listen");
        await driver.SendCommandAsync("become");

        Log(driver).ShouldBe("start:False;True/False/False;False/False/True;");
    }
}
