using Shouldly;

namespace QuestViva.EngineTests;

// Answering the parser's "Please choose which 'bob' you mean" menu by typing some of the words in
// an option's name, in disambiguationanswertest.aslx.
[TestClass]
public class DisambiguationAnswerTests
{
    private const string ChooseOption = "Please choose one of the options above.";
    private const string Unrecognised = "I don't understand your command.";

    private static async Task<GameDriver> LoadAsync() =>
        await GameDriver.LoadAsync("disambiguationanswertest.aslx");

    private static async Task<IReadOnlyList<string>> AnswerAsync(string command, string answer)
    {
        var driver = await LoadAsync();
        var menu = await driver.SendCommandAsync(command);
        menu.ShouldContain(line => line.StartsWith("Please choose which"));
        return await driver.SendCommandAsync(answer);
    }

    [TestMethod]
    [DataRow("x bob", "hope", "You see the comedian.")]
    [DataRow("x bob", " HOPE ", "You see the comedian.")]
    [DataRow("x bob", "barker", "You see the host.")]
    [DataRow("x bob", "the barker", "You see the host.")]
    [DataRow("x bob", "hope bob", "You see the comedian.")]
    // Alt names, whole and in part
    [DataRow("x bob", "comedian", "You see the comedian.")]
    [DataRow("x bob", "host", "You see the host.")]
    // What already worked
    [DataRow("x bob", "2", "You see the comedian.")]
    [DataRow("x bob", "bob hope", "You see the comedian.")]
    [DataRow("x key", "green", "You see the blue-green key.")]
    // A whole alt name beats a word in another option's name
    [DataRow("x key", "crimson", "You see the dark red key.")]
    // As does a whole alias, once "the" has gone
    [DataRow("x key", "the red key", "You see the red key.")]
    public async Task WordsFromOneOption_ChooseIt(string command, string answer, string expected)
    {
        var output = await AnswerAsync(command, answer);

        output.ShouldContain(expected);
        output.Count(line => line == "turn script ran").ShouldBe(1);
    }

    [TestMethod]
    public async Task WordsFromSeveralOptions_KeepTheMenu()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("x bob");

        var output = await driver.SendCommandAsync("bob");
        output.ShouldContain(ChooseOption);
        output.ShouldNotContain("turn script ran");

        (await driver.SendCommandAsync("hope")).ShouldContain("You see the comedian.");
    }

    [TestMethod]
    public async Task PartOfAWord_IsNotAnAnswer()
    {
        (await AnswerAsync("x bob", "hop")).ShouldContain(Unrecognised);
    }

    [TestMethod]
    public async Task ACommand_StillReplacesTheMenu()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("x door");

        await driver.SendCommandAsync("n");

        driver.Model.Elements.Get("player").Fields.Get("parent").ShouldBe(driver.Model.Elements.Get("yard"));
    }

    [TestMethod]
    public async Task EachMenuInOneCommand_CanBeAnswered()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("join bob to door");
        await driver.SendCommandAsync("hope");

        (await driver.SendCommandAsync("south")).ShouldContain("joined hope to southdoor");
    }

    [TestMethod]
    public async Task AnAuthorsMenu_IsNotAnsweredByOneWord()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("authormenu");

        (await driver.SendCommandAsync("curtain")).ShouldContain(Unrecognised);
    }

    [TestMethod]
    public async Task ACancelledMenu_DoesNotAffectAnAuthorsMenu()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("x bob");
        await driver.SendCommandAsync("authormenu");

        var output = await driver.SendCommandAsync("1");

        output.ShouldContain("author menu: Behind the curtain");
        // Turn scripts were skipped here while game.disambiguating was left set
        output.ShouldContain("turn script ran");
    }
}
