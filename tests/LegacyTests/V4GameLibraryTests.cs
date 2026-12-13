using System.Text;
using QuestViva.Common;
using QuestViva.Legacy;

namespace QuestViva.LegacyTests;

[TestClass]
public class V4GameLibraryTests
{
    private const string Game = """
        !include <stdverbs.lib>
        !include <own.lib>

        define game <Own Library Test>
        	asl-version <410>
        	start <room>
        end define

        define room <room>
        	script do <greet>
        end define
        """;

    private const string Library = """
        !library
        !asl-version <410>

        define procedure <greet>
        	msg <Hello from the game's own library.>
        end define
        """;

    // A library the game includes from its own folder comes from the adjacent files the host gives it
    [TestMethod]
    public async Task TestOwnLibraryIsIncludedFromAdjacentFiles()
    {
        var player = new TestPlayer();
        var adjacent = new Dictionary<string, byte[]> { ["own.lib"] = Encoding.ASCII.GetBytes(Library) };
        IGame game = new V4Game(new GameData(Encoding.ASCII.GetBytes(Game), "game.asl", adjacent), null);
        game.PrintText += player.PrintText;

        Assert.IsTrue(await game.Initialise(player));
        Assert.IsEmpty(game.Errors);
        await game.Begin();

        Assert.IsTrue(Enumerable.Range(0, player.BufferLength).Select(player.Buffer)
            .Any(text => text.Contains("Hello from the game's own library.")));
    }

    // Without it, the game fails with an error that names the library, for the player to show
    [TestMethod]
    public async Task TestMissingLibraryIsReportedInErrors()
    {
        IGame game = new V4Game(new GameData(Encoding.ASCII.GetBytes(Game), "game.asl"), null);

        Assert.IsFalse(await game.Initialise(new TestPlayer()));
        CollectionAssert.AreEqual(new[] { "Library 'own.lib' not found." }, game.Errors);
    }
}
