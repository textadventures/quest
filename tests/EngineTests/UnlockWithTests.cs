using Shouldly;

namespace QuestViva.EngineTests;

// UNLOCK x WITH y and LOCK x WITH y, where y is one of the keys set on x's Container tab.
[TestClass]
public class UnlockWithTests
{
    private const string NotAKey = "That doesn't work.";

    private static Task<GameDriver> LoadAsync() => GameDriver.LoadAsync("unlockwithtest.aslx");

    // What a command prints after its echo
    private static async Task<IEnumerable<string>> ReplyAsync(GameDriver driver, string command) =>
        (await driver.SendCommandAsync(command)).Skip(1);

    [TestMethod]
    [DataRow("unlock chest with brass key", "Unlocked.")]
    [DataRow("unlock chest using brass key", "Unlocked.")]
    [DataRow("unlock chest", "Unlocked.")]
    [DataRow("unlock cupboard with brass key", "Unlocked.")]
    public async Task ItsKeyUnlocksIt(string command, string expected)
    {
        var driver = await LoadAsync();

        (await ReplyAsync(driver, command)).ShouldBe([expected]);
    }

    [TestMethod]
    // Not one of its keys
    [DataRow("unlock chest with spoon", NotAKey)]
    [DataRow("unlock chest with iron key", NotAKey)]
    // One of its keys, but the player isn't carrying it, even if they have another that would do
    [DataRow("unlock safe with iron key", "You are not carrying it.")]
    [DataRow("unlock cupboard with iron key", "You are not carrying it.")]
    // It needs both keys
    [DataRow("unlock safe with brass key", "You do not have the key.")]
    // Not a lockable container
    [DataRow("unlock phone with brass key", NotAKey)]
    public async Task Refused(string command, string expected)
    {
        var driver = await LoadAsync();

        (await ReplyAsync(driver, command)).ShouldBe([expected]);
    }

    [TestMethod]
    public async Task AnyOfItsKeysWillDoOnceThePlayerHasThemAll()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("take iron key");

        (await ReplyAsync(driver, "unlock safe with brass key")).ShouldBe(["Unlocked."]);
    }

    [TestMethod]
    public async Task ItsKeyLocksItAgain()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("unlock chest");

        (await ReplyAsync(driver, "lock chest with spoon")).ShouldBe([NotAKey]);
        (await ReplyAsync(driver, "lock chest with brass key")).ShouldBe(["Locked."]);
    }

    [TestMethod]
    public async Task AuthorsOwnResponsesStillWork()
    {
        var driver = await LoadAsync();

        (await ReplyAsync(driver, "unlock gate with spoon")).ShouldBe(["You jemmy the gate."]);
    }
}
