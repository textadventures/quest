using Shouldly;

namespace QuestViva.EngineTests;

// Answering the parser's "Please choose which 'ronnie' you mean" menu by typing some of the words in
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
    [DataRow("x ronnie", "corbett", "You see the comedian.")]
    [DataRow("x ronnie", " CORBETT ", "You see the comedian.")]
    [DataRow("x ronnie", "barker", "You see the shop owner.")]
    [DataRow("x ronnie", "the barker", "You see the shop owner.")]
    [DataRow("x ronnie", "corbett ronnie", "You see the comedian.")]
    // Alt names, whole and in part
    [DataRow("x ronnie", "comedian", "You see the comedian.")]
    [DataRow("x ronnie", "owner", "You see the shop owner.")]
    // What already worked
    [DataRow("x ronnie", "2", "You see the comedian.")]
    [DataRow("x ronnie", "ronnie corbett", "You see the comedian.")]
    [DataRow("x key", "green", "You see the blue-green key.")]
    // Punctuation isn't part of a word
    [DataRow("x person", "smith", "You see Smith.")]
    [DataRow("x person", "dr watson", "You see Watson.")]
    [DataRow("x person", "old", "You see Watson.")]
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
        await driver.SendCommandAsync("x ronnie");

        var output = await driver.SendCommandAsync("ronnie");
        output.ShouldContain(ChooseOption);
        output.ShouldNotContain("turn script ran");

        (await driver.SendCommandAsync("corbett")).ShouldContain("You see the comedian.");
    }

    [TestMethod]
    public async Task PartOfAWord_IsNotAnAnswer()
    {
        (await AnswerAsync("x ronnie", "corb")).ShouldContain(Unrecognised);
    }

    // Clicking the compass sends the direction's full name, so that isn't an answer either
    [TestMethod]
    [DataRow("n")]
    [DataRow("north")]
    public async Task ADirection_StillMovesThePlayer(string command)
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("x door");

        await driver.SendCommandAsync(command);

        driver.Model.Elements.Get("player").Fields.Get("parent").ShouldBe(driver.Model.Elements.Get("yard"));
    }

    [TestMethod]
    public async Task EachMenuInOneCommand_CanBeAnswered()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("join ronnie to door");
        await driver.SendCommandAsync("corbett");

        (await driver.SendCommandAsync("the south")).ShouldContain("joined corbett to southdoor");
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
        await driver.SendCommandAsync("x ronnie");
        await driver.SendCommandAsync("authormenu");

        var output = await driver.SendCommandAsync("1");

        output.ShouldContain("author menu: Behind the curtain");
        // Turn scripts were skipped here while game.disambiguating was left set
        output.ShouldContain("turn script ran");
    }

    [TestMethod]
    public async Task AMenuClosedByAScript_DoesNotAffectAnAuthorsMenu()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("x ronnie");
        await driver.SendEventAsync("CloseMenu", "");
        await driver.SendCommandAsync("authormenu");

        (await driver.SendCommandAsync("1")).ShouldContain("turn script ran");
    }

    [TestMethod]
    public async Task AnAuthorsMenuThatReplacesTheParsers_IsNotAnsweredByOneWord()
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync("x ronnie");
        await driver.SendEventAsync("ReplaceMenu", "");

        (await driver.SendCommandAsync("small")).ShouldContain(Unrecognised);
    }
}
