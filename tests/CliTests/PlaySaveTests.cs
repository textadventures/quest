using System.Diagnostics;
using QuestViva.Cli;

namespace QuestViva.CliTests;

// `qv play` saves games and keeps transcripts as files in the current folder. It reads the console
// and writes files relative to the current folder, both process-wide, so each test runs qv in a
// process of its own.
[TestClass]
public class PlaySaveTests
{
    private const string Game = """
        <asl version="610">
          <include ref="English.aslx" />
          <include ref="Core.aslx" />
          <game name="Play save test" />
          <object name="room">
            <isroom />
            <object name="player" />
            <object name="lamp">
              <take />
            </object>
          </object>
        </asl>
        """;

    private DirectoryInfo _folder = null!;

    [TestInitialize]
    public void MakeFolder()
    {
        _folder = Directory.CreateTempSubdirectory("qv-play-save-");
        File.WriteAllText(Path.Combine(_folder.FullName, "game.aslx"), Game);
    }

    [TestCleanup]
    public void DeleteFolder() => _folder.Delete(recursive: true);

    private async Task<string> PlayAsync(string input, params string[] args)
    {
        var start = new ProcessStartInfo("dotnet")
        {
            WorkingDirectory = _folder.FullName,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };
        start.ArgumentList.Add(typeof(PlayCommand).Assembly.Location);
        start.ArgumentList.Add("play");
        foreach (var arg in args)
        {
            start.ArgumentList.Add(arg);
        }

        using var process = Process.Start(start)!;
        await process.StandardInput.WriteAsync(input);
        process.StandardInput.Close();
        var output = process.StandardOutput.ReadToEndAsync();
        var error = process.StandardError.ReadToEndAsync();
        await process.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(60));
        Assert.AreEqual(0, process.ExitCode, await error);
        return await output;
    }

    [TestMethod]
    public async Task SavesToTheNameGivenAndCarriesOnFromIt()
    {
        var output = await PlayAsync("take lamp\nsave\nmine\n", "game.aslx");
        StringAssert.Contains(output, "Save as (game.quest-save): ");
        StringAssert.Contains(output, "[Saved to mine.quest-save. To carry on from it later: qv play mine.quest-save]");

        // The save says which game it's of.
        output = await PlayAsync("inventory\n", "mine.quest-save");
        StringAssert.Contains(output, "[Carrying on from mine.quest-save.]");
        StringAssert.Contains(output, "You are carrying a lamp.");
    }

    [TestMethod]
    public async Task SavingAgainOffersTheSameFileAndAsksBeforeReplacingAnother()
    {
        File.WriteAllText(Path.Combine(_folder.FullName, "game.quest-save"), "not a save");
        var output = await PlayAsync("save\n\nno\n", "game.aslx");
        StringAssert.Contains(output, "game.quest-save already exists. Replace it? (yes/no) [Not saved.]");
        Assert.AreEqual("not a save", File.ReadAllText(Path.Combine(_folder.FullName, "game.quest-save")));

        // A file it saved to or loaded from is the one it offers next, and isn't asked about.
        output = await PlayAsync("save\nmine\nsave\n\n", "game.aslx");
        Assert.AreEqual(2, output.Split("[Saved to mine.quest-save.").Length - 1);
        output = await PlayAsync("save\n\n", "game.aslx", "--load", "mine.quest-save");
        StringAssert.Contains(output, "Save as (mine.quest-save): [Saved to mine.quest-save.");
    }

    [TestMethod]
    public async Task WritesTheTranscriptToTheNameGiven()
    {
        var output = await PlayAsync("transcript on\nmine\ntake lamp\ntranscript off\ninventory\n", "game.aslx");
        StringAssert.Contains(output, "[Writing the transcript to mine.txt.]");
        StringAssert.Contains(output, "[The transcript is in mine.txt.]");

        var transcript = File.ReadAllText(Path.Combine(_folder.FullName, "mine.txt"));
        StringAssert.Contains(transcript, "> take lamp\nYou pick it up.\n");
        StringAssert.Contains(transcript, "> transcript off\n");
        Assert.DoesNotContain("inventory", transcript);
    }

    private async Task<(List<string> Status, string Output)> PlayStatusAsync(string input, string game = "")
    {
        File.WriteAllText(Path.Combine(_folder.FullName, "status.aslx"), $"""
            <asl version="610">
              <include ref="English.aslx" />
              <include ref="Core.aslx" />
              <game name="Play status test">
                <points type="int">0</points>
                <mood>calm</mood>
                <tone>calm</tone>
                <statusattributes type="stringdictionary">
                  <item><key>points</key><value>Points: !</value></item>
                  <item><key>mood</key><value>!</value></item>
                  <item><key>tone</key><value>!</value></item>
                </statusattributes>
                {game}
              </game>
              <object name="room">
                <isroom />
                <object name="player" />
              </object>
              <command name="gain"><pattern>gain</pattern><script>game.points = game.points + 5</script></command>
              <command name="anger"><pattern>anger</pattern><script>game.mood = "angry"</script></command>
              <command name="soothe"><pattern>soothe</pattern><script>game.mood = ""</script></command>
              <command name="nostatus"><pattern>nostatus</pattern><script>game.statusattributes = NewStringDictionary()</script></command>
              <command name="hide"><pattern>hide</pattern><script>game.showpanes = false</script></command>
              <command name="hidestatus"><pattern>hidestatus</pattern><script>SetPaneVisible ("status", false)</script></command>
              <command name="show"><pattern>show</pattern><script>game.showpanes = true</script></command>
              <command name="win"><pattern>win</pattern><script>
                game.points = 100
                finish
              </script></command>
            </asl>
            """);
        var output = await PlayAsync(input, "status.aslx");
        return (output.Split('\n').Where(l => l.EndsWith(']')).Select(l => l[l.IndexOf('[')..])
            .Where(l => !l.Contains("ranscript")).ToList(), output);
    }

    [TestMethod]
    public async Task ShowsStatusAttributesAtTheStartAndWhenTheyChange()
    {
        // All of it at the start and after a restart, otherwise only what changed.
        var (status, output) = await PlayStatusAsync(
            "transcript on\nmine\ngain\nlook\nanger\nrestart\nyes\nwin\n");
        CollectionAssert.AreEqual(new[]
        {
            "[Points: 0 | calm | calm]", "[Points: 5]", "[angry]", "[Points: 0 | calm | calm]", "[Points: 100]"
        }, status, output);
        Assert.DoesNotContain("Points:", File.ReadAllText(Path.Combine(_folder.FullName, "mine.txt")));
    }

    [TestMethod]
    public async Task ShowsTheStatusAgainWhenSomeOfItGoes()
    {
        var (status, output) = await PlayStatusAsync("soothe\nnostatus\nlook\n");
        CollectionAssert.AreEqual(new[] { "[Points: 0 | calm | calm]", "[Points: 0 | calm]", "[Status: none]" }, status, output);
    }

    [TestMethod]
    public async Task DoesNotShowAHiddenStatusPane()
    {
        var (status, output) = await PlayStatusAsync("hide\ngain\nshow\nhidestatus\ngain\n");
        CollectionAssert.AreEqual(new[] { "[Points: 0 | calm | calm]", "[Points: 5 | calm | calm]" }, status, output);
    }

    [TestMethod]
    public async Task ShowsPinnedStatusAttributesWithNoPanes()
    {
        var (status, output) = await PlayStatusAsync("gain\nanger\n",
            "<showpanes type=\"boolean\">false</showpanes><pinnedstatusattributes type=\"stringlist\"><value>points</value></pinnedstatusattributes>");
        CollectionAssert.AreEqual(new[] { "[Points: 0]", "[Points: 5]" }, status, output);
    }

    [TestMethod]
    public async Task FollowsAQuest4GamesPanes()
    {
        File.WriteAllText(Path.Combine(_folder.FullName, "old.asl"), """
            define game <Old>
                asl-version <410>
                start <room>
                command <gain> inc <money; 5>
                command <spend> set numeric <money; 0>
                command <hide> panes off
                command <show> panes on

                define variable <money>
                    type numeric
                    value <5>
                    display nozero <Money: !>
                end define
            end define

            define room <room>
            end define
            """);
        var output = await PlayAsync("gain\nspend\ngain\nhide\ngain\nshow\n", "old.asl");
        var status = output.Split('\n').Where(l => l.EndsWith(']')).Select(l => l[l.IndexOf('[')..]).ToList();
        CollectionAssert.AreEqual(
            new[] { "[Money: 5]", "[Money: 10]", "[Status: none]", "[Money: 5]", "[Money: 10]" }, status, output);
    }

    [TestMethod]
    public async Task AQuest4SaveNeedsItsGame()
    {
        File.WriteAllText(Path.Combine(_folder.FullName, "old.qsg"), "QUEST300");
        var start = new ProcessStartInfo("dotnet")
        {
            WorkingDirectory = _folder.FullName,
            RedirectStandardError = true
        };
        start.ArgumentList.Add(typeof(PlayCommand).Assembly.Location);
        start.ArgumentList.Add("play");
        start.ArgumentList.Add("old.qsg");
        using var process = Process.Start(start)!;
        var error = await process.StandardError.ReadToEndAsync();
        await process.WaitForExitAsync();
        Assert.AreEqual(1, process.ExitCode);
        StringAssert.Contains(error, "qv play <game> --load old.qsg");
    }
}
