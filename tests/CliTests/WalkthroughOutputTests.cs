using QuestViva.Cli;

namespace QuestViva.CliTests;

// `qv walkthrough` compares a walkthrough's output with the output it recorded, and fails when a
// step's output changed; --accept keeps a run's output in the game file instead (#3320).
[TestClass]
public class WalkthroughOutputTests
{
    private const string Game = """
        <?xml version="1.0"?>
        <asl version="610">
          <include ref="English.aslx" />
          <include ref="Core.aslx" />
          <game name="Walkthrough output test" />
          <!-- A comment that stays -->
          <object name="room">
            <isroom />
            <description>A plain room.</description>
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
