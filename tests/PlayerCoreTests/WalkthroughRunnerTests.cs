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

    // Every IPlayer member is a no-op except the prompts, which go to the runner.
    public class RunnerPlayer : DispatchProxy
    {
        public WalkthroughRunner? Runner { get; set; }

        protected override object? Invoke(MethodInfo? method, object?[]? args)
        {
            switch (method?.Name)
            {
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
