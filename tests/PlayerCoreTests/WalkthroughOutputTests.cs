using System.Reflection;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.PlayerCore;

namespace QuestViva.PlayerCoreTests;

// A walkthrough's recorded output (#3320): how it's kept, how `qv walkthrough` (HeadlessWalkthrough)
// compares a run with it, and that the editor's Play (WalkthroughRunner, as WasmPlayerBridge runs
// it) gets the same output, so either can accept output the other then checks.
[TestClass]
public class WalkthroughOutputTests
{
    private static async Task<WalkthroughResult> RunHeadlessAsync(string name, bool checkOutput = true)
    {
        var session = await HeadlessSession.StartAsync(
            new GameData(File.ReadAllBytes("headless.aslx"), "headless.aslx"));
        return await HeadlessWalkthrough.RunAsync(session, name, checkOutput: checkOutput);
    }

    [TestMethod]
    public void EntryIsTheStepThenItsText()
    {
        var entry = WalkthroughOutput.Entry("look", "> look\nA room.");
        Assert.AreEqual("look\n> look\nA room.", entry);
        Assert.AreEqual(("look", "> look\nA room."), WalkthroughOutput.ParseEntry(entry));
        Assert.AreEqual("assert:x", WalkthroughOutput.Entry("assert:x", ""));
        Assert.AreEqual(("assert:x", ""), WalkthroughOutput.ParseEntry("assert:x"));
    }

    [TestMethod]
    public void OutputIsComparedWithItsWhitespaceCollapsed()
    {
        Assert.IsTrue(WalkthroughOutput.Same("> look\nA room.", "> look A room.  "));
        Assert.IsFalse(WalkthroughOutput.Same("> look\nA room.", "> look\nA hall."));
    }

    [TestMethod]
    public void EntriesMatchStepsUntilTheFirstEditedStep()
    {
        var recorded = WalkthroughOutput.Recorded(
            ["look", "take lamp", "east", "west"],
            ["look\nA room.", "take lump\nYou can't see that.", "east\nA hall."]);
        CollectionAssert.AreEqual(new[] { "A room.", null, null, null }, recorded);
    }

    [TestMethod]
    public void TextComesFromTheGamesHtml()
    {
        Assert.AreEqual("> look\nA room.\n\nIt's dark.",
            WalkthroughOutput.FromHtml(["&gt; look<br/>", "A room.  <br/><br/><br/>", "It&#39;s <b>dark</b>.<br/>"]));
    }

    [TestMethod]
    public async Task RunWithTheRecordedOutputPasses()
    {
        var result = await RunHeadlessAsync("recorded");
        Assert.IsTrue(result.Passed, result.Failure);
        Assert.IsNotNull(result.Output);
        Assert.IsTrue(result.Output.HasRecordedOutput);
        Assert.AreEqual(0, result.Output.Unrecorded);
    }

    [TestMethod]
    public async Task ChangedOutputFailsAtItsStepAfterRunningEveryStep()
    {
        var result = await RunHeadlessAsync("recordedchanged");
        Assert.IsFalse(result.Passed);
        Assert.AreEqual(HeadlessWalkthrough.OutputChanged, result.Failure);
        Assert.AreEqual(4, result.FailedStep);
        Assert.AreEqual(4, result.StepsRun);
        var check = result.Output!;
        Assert.AreEqual(3, check.ChangedStep);
        StringAssert.Contains(check.RecordedText(3), "You drop the lamp.");
        StringAssert.Contains(check.ActualText(3), "You drop it.");
        // What --accept keeps
        Assert.AreEqual("drop lamp\n> drop lamp\nYou drop it.", check.Entries[3]);
    }

    [TestMethod]
    public async Task LaterFailureIsReportedRatherThanAnEarlierChangedOutput()
    {
        // The run didn't get to the end, so its output can't be accepted: the failure says why.
        var result = await RunHeadlessAsync("recordedthenfails");
        Assert.AreEqual(2, result.FailedStep);
        StringAssert.Contains(result.Failure, "Assert failed");
        Assert.AreEqual(0, result.Output!.ChangedStep);
    }

    [TestMethod]
    public async Task EditedStepHasNoRecordedOutputAndPasses()
    {
        var result = await RunHeadlessAsync("recordededited");
        Assert.IsTrue(result.Passed, result.Failure);
        Assert.AreEqual(1, result.Output!.Unrecorded);
    }

    [TestMethod]
    public async Task SubWalkthroughChecksOnlyItsOwnSteps()
    {
        var result = await RunHeadlessAsync("recordedchild");
        Assert.IsTrue(result.Passed, result.Failure);
        Assert.HasCount(1, result.Output!.Entries);
        Assert.AreEqual(0, result.Output.Unrecorded);
    }

    [TestMethod]
    public async Task OutputIsntCheckedWhenAskedNotTo()
    {
        var result = await RunHeadlessAsync("recordedchanged", checkOutput: false);
        Assert.IsTrue(result.Passed, result.Failure);
        Assert.IsNull(result.Output);
    }

    [TestMethod]
    public async Task WalkthroughWithNoRecordedOutputPasses()
    {
        var result = await RunHeadlessAsync("passes");
        Assert.IsTrue(result.Passed, result.Failure);
        Assert.IsFalse(result.Output!.HasRecordedOutput);
        Assert.AreEqual(7, result.Output.Unrecorded);
    }

    // The editor's Play: WalkthroughRunner, with each step's output taken from the game's HTML as
    // WasmPlayerBridge.RunWalkthrough takes it.
    private static async Task<WalkthroughOutputCheck> RunInPlayerAsync(string name)
    {
        var game = new WorldModel(new GameData(File.ReadAllBytes("headless.aslx"), "headless.aslx"), null);
        var player = DispatchProxy.Create<IPlayer, TextPlayer>();
        var textPlayer = (TextPlayer) (object) player;
        Assert.IsTrue(await game.Initialise(player));
        await game.Begin();

        var runner = new WalkthroughRunner(game, name);
        textPlayer.Runner = runner;
        var check = new WalkthroughOutputCheck(((IGameDebug) game).Walkthroughs.Walkthroughs[name]);
        runner.StepStarting += _ =>
        {
            textPlayer.Html.Clear();
            return Task.CompletedTask;
        };
        runner.StepFinished += index =>
        {
            check.Step(index, WalkthroughOutput.FromHtml(textPlayer.Html));
            return Task.CompletedTask;
        };
        await runner.Run();
        Assert.IsTrue(runner.Completed);
        return check;
    }

    [TestMethod]
    [DataRow("passes")]
    [DataRow("savedpreview")]
    [DataRow("inlinenumbers")]
    [DataRow("recorded")]
    [DataRow("recordedchild")]
    public async Task PlayerAndHeadlessRunsGiveTheSameOutput(string name)
    {
        var player = await RunInPlayerAsync(name);
        var headless = (await RunHeadlessAsync(name)).Output!;

        Assert.HasCount(headless.Entries.Count, player.Entries);
        for (var i = 0; i < headless.Entries.Count; i++)
        {
            Assert.IsTrue(WalkthroughOutput.Same(headless.Entries[i], player.Entries[i]),
                $"Step {i + 1}: \"{headless.Entries[i]}\" headless, \"{player.Entries[i]}\" in the player");
        }

        Assert.IsNull(player.ChangedStep);
    }

    [TestMethod]
    public async Task PlayerRunFindsTheChangedStep()
    {
        var check = await RunInPlayerAsync("recordedchanged");
        Assert.AreEqual(3, check.ChangedStep);
        Assert.AreEqual(3, check.ChangedIndex);
    }

    // Every IPlayer member is a no-op except the prompts, which go to the runner, and the game's
    // text, kept in Html.
    public class TextPlayer : DispatchProxy
    {
        public WalkthroughRunner? Runner { get; set; }

        public List<string> Html { get; } = [];

        protected override object? Invoke(MethodInfo? method, object?[]? args)
        {
            switch (method?.Name)
            {
                case nameof(IPlayer.WriteHTML):
                    Html.Add((string) args![0]!);
                    break;
                case nameof(IPlayer.RunScriptAsync)
                    when args![0] is "addText" or "QuestUI.addText" && args[1] is object?[] { Length: > 0 } p:
                    Html.Add(p[0]?.ToString() ?? "");
                    break;
                case nameof(IPlayer.ShowMenu):
                    Runner?.ShowMenu((MenuData) args![0]!);
                    break;
                case nameof(IPlayer.ShowQuestion):
                    Runner?.ShowQuestion((string) args![0]!, (bool) args[1]!);
                    break;
                case nameof(IPlayer.DoWait):
                    Runner?.BeginWait();
                    break;
                case nameof(IPlayer.DoPause):
                    Runner?.BeginPause();
                    break;
            }

            var returnType = method?.ReturnType;
            if (returnType == null || returnType == typeof(void)) return null;
            if (returnType == typeof(Task)) return Task.CompletedTask;
            if (returnType.IsGenericType && returnType.GetGenericTypeDefinition() == typeof(Task<>))
            {
                var resultType = returnType.GetGenericArguments()[0];
                return typeof(Task).GetMethod(nameof(Task.FromResult))!.MakeGenericMethod(resultType)
                    .Invoke(null, [resultType.IsValueType ? Activator.CreateInstance(resultType) : null]);
            }

            return returnType.IsValueType ? Activator.CreateInstance(returnType) : null;
        }
    }
}
