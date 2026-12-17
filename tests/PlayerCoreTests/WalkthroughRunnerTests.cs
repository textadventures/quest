using System.Reflection;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.PlayerCore;

namespace QuestViva.PlayerCoreTests;

// The player's walkthrough runner (the Debugger's Walkthrough tab and the editor's Play
// Walkthrough), run against headless.aslx's walkthroughs with an IPlayer that hands its prompts to
// the runner, as WasmPlayerBridge does while a walkthrough is running.
[TestClass]
public class WalkthroughRunnerTests
{
    private static async Task<string> RunAsync(string name)
    {
        var game = new WorldModel(new GameData(File.ReadAllBytes("headless.aslx"), "headless.aslx"), null);
        var player = DispatchProxy.Create<IPlayer, RunnerPlayer>();
        Assert.IsTrue(await game.Initialise(player));
        await game.Begin();

        var runner = new WalkthroughRunner(game, name);
        ((RunnerPlayer) (object) player).Runner = runner;
        var output = new List<string>();
        runner.Output += text =>
        {
            output.Add(text);
            return Task.CompletedTask;
        };
        await runner.Run();

        var transcript = string.Join("\n", output);
        Assert.DoesNotContain("Failed", transcript);
        return transcript;
    }

    [TestMethod]
    public async Task MenuStepAnswersAScriptBlockMenu()
    {
        // A menu: step used to go to the parser, where the menu swallowed it and every step after
        // it, so the walkthrough finished without running (#2377). blockmenu's asserts would fail.
        var transcript = await RunAsync("blockmenu");
        Assert.AreEqual(3, transcript.Split("Pass").Length - 1);
    }

    [TestMethod]
    public async Task InlineMenuAndQuestionAcceptTheNumberALinkSends()
    {
        // What recording captures when the player clicks a v600+ menu or question's links (#2377).
        var transcript = await RunAsync("inlinenumbers");
        Assert.AreEqual(2, transcript.Split("Pass").Length - 1);
    }

    [TestMethod]
    public async Task CommandDismissesAnInlineMenuThatCanBeCancelledAndRuns()
    {
        var transcript = await RunAsync("inlinecancel");
        Assert.AreEqual(2, transcript.Split("Pass").Length - 1);
    }

    [TestMethod]
    [DataRow("inlinewrongnumber", "not an option")]
    [DataRow("blockmenuwrongkey", "not an option")]
    [DataRow("menuwithnomenu", "No menu")]
    [DataRow("answerwithnoquestion", "event:ShowMenuResponse")]
    [DataRow("unansweredmenu", "not an option")]
    public async Task StepThatDoesntAnswerWhatIsWaitingThrows(string name, string message)
    {
        var ex = await Assert.ThrowsAsync<Exception>(() => RunAsync(name));
        StringAssert.Contains(ex.Message, message);
    }

    [TestMethod]
    public async Task WalkthroughCanHaveTheStepsAPreviewRecords()
    {
        // A Preview saved as a walkthrough: the clock ticked while the wait was on screen, so the
        // timer's script runs before the rest of the waiting script, as it did when it was played.
        var game = new WorldModel(new GameData(File.ReadAllBytes("headless.aslx"), "headless.aslx"), null);
        var player = DispatchProxy.Create<IPlayer, RunnerPlayer>();
        var runnerPlayer = (RunnerPlayer) (object) player;
        Assert.IsTrue(await game.Initialise(player));
        await game.Begin();

        var runner = new WalkthroughRunner(game, "savedpreview");
        runnerPlayer.Runner = runner;
        var runnerOutput = new List<string>();
        runner.Output += text =>
        {
            runnerOutput.Add(text);
            return Task.CompletedTask;
        };
        await runner.Run();

        Assert.IsTrue(runner.Completed);
        Assert.Contains("Pass", string.Join("\n", runnerOutput));
        var output = runnerPlayer.Output.ToString();
        var tock = output.IndexOf("tock", StringComparison.Ordinal);
        var afterWait = output.IndexOf("after wait", StringComparison.Ordinal);
        Assert.IsTrue(tock >= 0 && afterWait > tock, output);
    }

    [TestMethod]
    [DataRow("look", true)]
    [DataRow("tick:5", false)]
    [DataRow("wait:", false)]
    [DataRow("pause:", false)]
    [DataRow("cancel:", false)]
    [DataRow("assert:true", false)]
    [DataRow("label: here", false)]
    [DataRow("waiting", true)]
    public void WalkthroughLineIsACommandUnlessItIsAStep(string line, bool command)
    {
        Assert.AreEqual(command, WalkthroughRunner.FromWalkthrough(line).Command);
    }

    [TestMethod]
    public async Task FailedAssertStopsTheWalkthroughUncompleted()
    {
        var game = new WorldModel(new GameData(File.ReadAllBytes("headless.aslx"), "headless.aslx"), null);
        var player = DispatchProxy.Create<IPlayer, RunnerPlayer>();
        Assert.IsTrue(await game.Initialise(player));
        await game.Begin();

        var runner = new WalkthroughRunner(game, "failsassert");
        ((RunnerPlayer) (object) player).Runner = runner;
        await runner.Run();
        Assert.IsFalse(runner.Completed);
    }

    // A step list, as the editor Preview's Replay to here runs (WasmPlayerBridge.RunSteps): the
    // game's output for each step, and the runner's own output.
    private static async Task<(List<string> StepOutputs, List<string> RunnerOutput)> RunStepsAsync(
        params WalkthroughRunner.Step[] steps)
    {
        var game = new WorldModel(new GameData(File.ReadAllBytes("headless.aslx"), "headless.aslx"), null);
        var player = DispatchProxy.Create<IPlayer, RunnerPlayer>();
        var runnerPlayer = (RunnerPlayer) (object) player;
        Assert.IsTrue(await game.Initialise(player));
        await game.Begin();

        var runner = new WalkthroughRunner(game, steps) { Echo = false };
        runnerPlayer.Runner = runner;
        var stepOutputs = new List<string>();
        var runnerOutput = new List<string>();
        var started = -1;
        runner.Output += text =>
        {
            runnerOutput.Add(text);
            return Task.CompletedTask;
        };
        runner.StepStarting += index =>
        {
            Assert.AreEqual(stepOutputs.Count, index);
            started = index;
            runnerPlayer.Output.Clear();
            return Task.CompletedTask;
        };
        runner.StepFinished += index =>
        {
            Assert.AreEqual(started, index);
            stepOutputs.Add(runnerPlayer.Output.ToString());
            return Task.CompletedTask;
        };
        await runner.Run();
        return (stepOutputs, runnerOutput);
    }

    private static WalkthroughRunner.Step Cmd(string text, int elapsedTime = 0) => new(text, elapsedTime, Command: true);

    private static WalkthroughRunner.Step Internal(string text) => new(text);

    [TestMethod]
    public async Task TickStepPassesGameTime()
    {
        var (outputs, _) = await RunStepsAsync(Cmd("testclock"), Internal("tick:9"), Internal("tick:1"), Cmd("look"));
        Assert.HasCount(4, outputs);
        Assert.DoesNotContain("tock", outputs[1]);
        Assert.Contains("tock", outputs[2]);
        Assert.DoesNotContain("tock", outputs[3]);
    }

    [TestMethod]
    public async Task CommandStepSendsItsElapsedTime()
    {
        // As the player's sendCommand does: the seconds the clock counted before the command.
        var (outputs, _) = await RunStepsAsync(Cmd("testtimeout"), Cmd("look", 3));
        Assert.DoesNotContain("timeout fired", outputs[0]);
        Assert.Contains("timeout fired", outputs[1]);

        (outputs, _) = await RunStepsAsync(Cmd("testtimeout"), Cmd("look"));
        Assert.DoesNotContain("timeout fired", outputs[1]);
    }

    [TestMethod]
    public async Task WaitWithNoRecordedEndIsClickedThroughWithinItsStep()
    {
        // An edit added the wait: nothing in the record ends it.
        var (outputs, _) = await RunStepsAsync(Cmd("testwait"), Cmd("look"));
        Assert.Contains("before wait", outputs[0]);
        Assert.Contains("after wait", outputs[0]);
    }

    [TestMethod]
    public async Task RecordedEndOfAWaitComesAfterTheTicksBeforeIt()
    {
        // The clock ticked while the wait was on screen, as it did when it was played: the timer's
        // script runs before the rest of the waiting script.
        var (outputs, _) = await RunStepsAsync(
            Cmd("testclock"), Cmd("testwait"), Internal("tick:10"), Internal("wait:"), Cmd("look"));
        Assert.Contains("before wait", outputs[1]);
        Assert.DoesNotContain("after wait", outputs[1]);
        Assert.Contains("tock", outputs[2]);
        Assert.Contains("after wait", outputs[3]);
    }

    [TestMethod]
    public async Task CommandIsSentAsItIsHoweverItStarts()
    {
        // Typed by the player: not a walkthrough directive.
        var (outputs, _) = await RunStepsAsync(Cmd("event:foo"), Cmd("label: x"), Cmd("look"));
        Assert.HasCount(3, outputs);
        Assert.IsTrue(outputs.Take(2).All(o => o.Length > 0), "The commands got no response");
    }

    [TestMethod]
    public async Task CancelStepCancelsTheMenu()
    {
        var (outputs, _) = await RunStepsAsync(Cmd("testmenu"), Internal("cancel:"), Cmd("look"));
        Assert.HasCount(3, outputs);
        // A cancelled menu's script runs with no result.
        Assert.Contains("chose </span>", outputs[1]);
        Assert.Contains("You are in a room.", outputs[2]);
    }

    [TestMethod]
    public async Task WithoutEchoTheRunnerWritesNothingOfItsOwn()
    {
        var (outputs, runnerOutput) = await RunStepsAsync(Cmd("testmenu"), Cmd("1"));
        Assert.HasCount(2, outputs);
        Assert.Contains("chose", outputs[1]);
        Assert.IsEmpty(runnerOutput);
    }

    [TestMethod]
    public async Task StepThatCantBeReplayedThrows()
    {
        var ex = await Assert.ThrowsAsync<Exception>(() => RunStepsAsync(Cmd("testmenunocancel"), Cmd("9")));
        StringAssert.Contains(ex.Message, "not an option");
    }

    // Every IPlayer member is a no-op except the prompts, which go to the runner, and the game's
    // output, which is kept in Output.
    public class RunnerPlayer : DispatchProxy
    {
        public WalkthroughRunner? Runner { get; set; }

        public System.Text.StringBuilder Output { get; } = new();

        protected override object? Invoke(MethodInfo? method, object?[]? args)
        {
            switch (method?.Name)
            {
                case nameof(IPlayer.WriteHTML):
                    Output.Append((string) args![0]!);
                    break;
                case nameof(IPlayer.RunScriptAsync):
                    foreach (var arg in (object?[]?) args![1] ?? []) Output.Append(arg);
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
