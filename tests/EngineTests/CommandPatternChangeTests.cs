using Shouldly;

namespace QuestViva.EngineTests;

// From ASL 620, assigning to a command's pattern during play takes effect (#2373). The parser
// caches each command's regex under the command's name, and before 620 keeps matching the first
// pattern it saw.
[TestClass]
public class CommandPatternChangeTests
{
    private static async Task<GameDriver> LoadAsync() => await GameDriver.LoadAsync("commandpatternchangetest.aslx");

    [TestMethod]
    public async Task OriginalPattern_Matches()
    {
        var driver = await LoadAsync();

        var output = await driver.SendCommandAsync("zap");

        output.ShouldContain("Zapped.");
    }

    [TestMethod]
    public async Task ChangedPattern_ReplacesTheCachedOne()
    {
        var driver = await LoadAsync();
        // Match once first, so the original pattern is in the cache
        (await driver.SendCommandAsync("zap")).ShouldContain("Zapped.");
        await driver.SendCommandAsync("rename zap");

        (await driver.SendCommandAsync("frob")).ShouldContain("Zapped.");
        (await driver.SendCommandAsync("zap")).ShouldNotContain("Zapped.");
    }

    [TestMethod]
    public async Task Before620_TheCachedPatternIsKept()
    {
        var driver = await GameDriver.LoadAsync("commandpatternchange610test.aslx");
        (await driver.SendCommandAsync("zap")).ShouldContain("Zapped.");
        await driver.SendCommandAsync("rename zap");

        (await driver.SendCommandAsync("frob")).ShouldNotContain("Zapped.");
        (await driver.SendCommandAsync("zap")).ShouldContain("Zapped.");
    }
}
