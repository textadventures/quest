using Shouldly;

namespace QuestViva.EngineTests;

/// <summary>
/// Core library fixes from the code review in #3217.
/// </summary>
[TestClass]
public class CoreReviewFixesTests
{
    private static string Joined(IEnumerable<string> output) => string.Join("\n", output);

    /// <summary>
    /// #3234: wearing clothes added 1 to maxobjects even when it was 0 (no limit), so the player could
    /// then carry only one thing.
    /// </summary>
    [TestMethod]
    public async Task WearingClothes_WithNoCarryLimit_KeepsNoLimit()
    {
        var driver = await GameDriver.LoadAsync("corereviewfixestest.aslx");
        await driver.SendCommandAsync("take hat");
        await driver.SendCommandAsync("wear hat");
        Joined(await driver.SendCommandAsync("showlimit")).ShouldContain("limit: 0");

        Joined(await driver.SendCommandAsync("take apple")).ShouldContain("You pick it up.");

        await driver.SendCommandAsync("remove hat");
        Joined(await driver.SendCommandAsync("showlimit")).ShouldContain("limit: 0");
    }

    /// <summary>
    /// #3234: with a carry limit, worn clothes still don't count towards it.
    /// </summary>
    [TestMethod]
    public async Task WearingClothes_WithCarryLimit_RaisesAndRestoresIt()
    {
        var driver = await GameDriver.LoadAsync("corereviewfixestest.aslx");
        await driver.SendCommandAsync("setlimit 3");
        await driver.SendCommandAsync("take hat");
        await driver.SendCommandAsync("wear hat");
        Joined(await driver.SendCommandAsync("showlimit")).ShouldContain("limit: 4");

        await driver.SendCommandAsync("remove hat");
        Joined(await driver.SendCommandAsync("showlimit")).ShouldContain("limit: 3");
    }

    /// <summary>
    /// #3234: taking clothes off counted everything inside bags too, unlike TAKE, so a player within
    /// their limit couldn't take a hat off.
    /// </summary>
    [TestMethod]
    public async Task RemovingClothes_CountsOnlyWhatIsCarriedDirectly()
    {
        var driver = await GameDriver.LoadAsync("corereviewfixestest.aslx");
        await driver.SendCommandAsync("setlimit 3");
        await driver.SendCommandAsync("take hat");
        await driver.SendCommandAsync("wear hat");
        await driver.SendCommandAsync("take bag");

        // Carried directly: hat and bag, so 3 after the hat comes off. The bag's two coins don't count.
        var output = Joined(await driver.SendCommandAsync("remove hat"));
        output.ShouldNotContain("can't carry");
        Joined(await driver.SendCommandAsync("showlimit")).ShouldContain("limit: 3");
    }

    /// <summary>
    /// #3232: OOPS ran the corrected command with "" as its text, so AGAIN straight afterwards had
    /// nothing to repeat.
    /// </summary>
    [TestMethod]
    [DataRow("x lmap", "oops lamp")]
    [DataRow("x the lmap", "oops lamp")]
    [DataRow("x LMAP", "oops lamp")]
    public async Task Again_AfterOops_RepeatsTheCorrectedCommand(string command, string oops)
    {
        var driver = await GameDriver.LoadAsync("corereviewfixestest.aslx");
        Joined(await driver.SendCommandAsync(command)).ShouldContain("can't see");
        Joined(await driver.SendCommandAsync(oops)).ShouldContain("A brass lamp.");

        var output = Joined(await driver.SendCommandAsync("again"));
        output.ShouldContain("A brass lamp.");
        output.ShouldNotContain("understand");
    }

    /// <summary>
    /// #3232: a second OOPS, after the corrected command couldn't be understood either, then AGAIN.
    /// </summary>
    [TestMethod]
    public async Task Again_AfterTwoOopses_RepeatsTheLastCorrection()
    {
        var driver = await GameDriver.LoadAsync("corereviewfixestest.aslx");
        await driver.SendCommandAsync("x lmap");
        Joined(await driver.SendCommandAsync("oops lpma")).ShouldContain("can't see");
        Joined(await driver.SendCommandAsync("oops lamp")).ShouldContain("A brass lamp.");
        Joined(await driver.SendCommandAsync("again")).ShouldContain("A brass lamp.");
    }

    /// <summary>
    /// #3235: {either} split at the first |, even inside a nested section.
    /// </summary>
    [TestMethod]
    [DataRow("on", "result: a")]
    [DataRow("off", "result: c")]
    public async Task Either_IgnoresSeparatorInNestedSection(string flag, string expected)
    {
        var driver = await GameDriver.LoadAsync("corereviewfixestest.aslx");
        var output = await driver.SendCommandAsync("eithertest " + flag);
        output.ShouldContain(line => line.Contains(expected) && !line.Contains('{') && !line.Contains('|'));
    }

    /// <summary>
    /// #3236: {command:} put the command into data-command without escaping it, so a " ended the attribute.
    /// </summary>
    [TestMethod]
    public async Task CommandLink_EscapesTheCommandInItsAttribute()
    {
        var driver = await GameDriver.LoadAsync("corereviewfixestest.aslx");
        await driver.SendCommandAsync("commandlinktest");
        var html = (string)driver.Model.Game.Fields.Get("commandlinkhtml")!;
        html.ShouldContain("data-command=\"say &quot;a &amp; b&quot;\"");
    }

    /// <summary>
    /// #3231: ObjectListCompact now uses ListContains; it must still remove duplicates and keep the order.
    /// </summary>
    [TestMethod]
    public async Task ObjectListCompact_RemovesDuplicatesInOrder()
    {
        var driver = await GameDriver.LoadAsync("corereviewfixestest.aslx");
        Joined(await driver.SendCommandAsync("compacttest")).ShouldContain("compact: apple;lamp;hat;");
    }
}
