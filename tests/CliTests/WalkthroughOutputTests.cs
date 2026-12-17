using QuestViva.Cli;

namespace QuestViva.CliTests;

// `qv walkthrough` compares a walkthrough's output with the output it recorded, and fails when a
// step's output changed; --accept keeps a run's output in the game file instead (#3320).
[TestClass]
public class WalkthroughOutputTests
{
    private const string Game = """
        <?xml version="1.0"?>
        <!--Saved by Quest Viva-->
        <asl version='610'>
          <include ref="English.aslx" />
          <include ref="Core.aslx" />
          <game name="Walkthrough output test" />
          <!-- A comment that stays -->
          <object name="room">
            <isroom />
            <description>A plain room.</description>
            <alias>caf&#233;</alias>
            <object name="player" />
          </object>
          <walkthrough name="route">
            <steps>
              look
              assert:true
            </steps>
            <walkthrough name="child">
              <steps>look</steps>
            </walkthrough>
          </walkthrough>
        </asl>

        """;

    private FileInfo _game = null!;

    [TestInitialize]
    public void WriteGame()
    {
        _game = new FileInfo(Path.Combine(Path.GetTempPath(), $"qv-walkthrough-output-{Guid.NewGuid()}.aslx"));
        File.WriteAllText(_game.FullName, Game);
    }

    [TestCleanup]
    public void DeleteGame() => _game.Delete();

    [TestMethod]
    public async Task AcceptKeepsTheOutputAndLeavesTheRestOfTheFile()
    {
        Assert.AreEqual(0, await WalkthroughCommand.RunAsync(_game, null, null, quiet: true, accept: true));

        var text = File.ReadAllText(_game.FullName);
        Assert.AreEqual(Game, text.Replace(RecordedOutput(text, 0), "").Replace(RecordedOutput(text, 1), ""));
        StringAssert.Contains(text, "A plain room.");
        // Each walkthrough keeps only its own steps' output.
        Assert.AreEqual(2, RecordedOutput(text, 0).Split("<value>").Length - 1);
        Assert.AreEqual(1, RecordedOutput(text, 1).Split("<value>").Length - 1);

        Assert.AreEqual(0, await WalkthroughCommand.RunAsync(_game, null, null, quiet: true));
    }

    [TestMethod]
    public async Task AcceptKeepsTheFilesLineEndingsAndByteOrderMark()
    {
        var crlf = Game.Replace("\n", "\r\n");
        File.WriteAllBytes(_game.FullName, [0xEF, 0xBB, 0xBF, ..System.Text.Encoding.UTF8.GetBytes(crlf)]);
        Assert.AreEqual(0, await WalkthroughCommand.RunAsync(_game, "route", null, quiet: true, accept: true));

        var bytes = File.ReadAllBytes(_game.FullName);
        CollectionAssert.AreEqual(new byte[] { 0xEF, 0xBB, 0xBF }, bytes[..3]);
        var text = System.Text.Encoding.UTF8.GetString(bytes[3..]);
        StringAssert.DoesNotMatch(text, new System.Text.RegularExpressions.Regex("[^\r]\n"));
        // RecordedOutput starts at the \n of the line break before the element
        Assert.AreEqual(crlf, text.Replace("\r" + RecordedOutput(text, 0), ""));
        Assert.AreEqual(0, await WalkthroughCommand.RunAsync(_game, "route", null, quiet: true));
    }

    [TestMethod]
    public async Task WalkthroughFromALibraryCantBeAccepted()
    {
        var library = Path.Combine(_game.DirectoryName!, $"qv-walkthrough-library-{Guid.NewGuid()}.aslx");
        File.WriteAllText(library, """
            <library>
              <walkthrough name="fromlibrary">
                <steps>look</steps>
              </walkthrough>
            </library>
            """);
        try
        {
            File.WriteAllText(_game.FullName, Game.Replace("<include ref=\"Core.aslx\" />",
                $"<include ref=\"Core.aslx\" />\n  <include ref=\"{Path.GetFileName(library)}\" />"));
            var before = File.ReadAllText(_game.FullName);
            Assert.AreEqual(1, await WalkthroughCommand.RunAsync(_game, null, null, quiet: true, accept: true));
            // The game's own walkthroughs are still kept
            var after = File.ReadAllText(_game.FullName);
            Assert.AreNotEqual(before, after);
            Assert.DoesNotContain("fromlibrary", after);
        }
        finally
        {
            File.Delete(library);
        }
    }

    [TestMethod]
    public async Task ChangedOutputFailsUntilItsAccepted()
    {
        Assert.AreEqual(0, await WalkthroughCommand.RunAsync(_game, "route", null, quiet: true, accept: true));
        File.WriteAllText(_game.FullName,
            File.ReadAllText(_game.FullName).Replace("<description>A plain room.", "<description>A grand room."));

        Assert.AreEqual(1, await WalkthroughCommand.RunAsync(_game, "route", null, quiet: true));
        Assert.AreEqual(0, await WalkthroughCommand.RunAsync(_game, "route", null, quiet: true, accept: true));
        Assert.AreEqual(0, await WalkthroughCommand.RunAsync(_game, "route", null, quiet: true));
    }

    [TestMethod]
    public async Task AnotherSeedDoesntCheckTheOutput()
    {
        Assert.AreEqual(0, await WalkthroughCommand.RunAsync(_game, "route", null, quiet: true, accept: true));
        File.WriteAllText(_game.FullName,
            File.ReadAllText(_game.FullName).Replace("<description>A plain room.", "<description>A grand room."));

        Assert.AreEqual(0, await WalkthroughCommand.RunAsync(_game, "route", 5, quiet: true));
        Assert.AreEqual(1, await WalkthroughCommand.RunAsync(_game, "route", 5, quiet: true, accept: true));
    }

    // The nth <recordedoutput> element in the file, with the line break and indent before it.
    private static string RecordedOutput(string text, int n)
    {
        var start = -1;
        for (var i = 0; i <= n; i++)
        {
            start = text.IndexOf("<recordedoutput", start + 1, StringComparison.Ordinal);
        }

        Assert.IsGreaterThanOrEqualTo(0, start);
        var end = text.IndexOf("</recordedoutput>", start, StringComparison.Ordinal) + "</recordedoutput>".Length;
        start = text.LastIndexOf('\n', start);
        return text[start..end];
    }
}
