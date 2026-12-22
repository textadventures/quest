using System.Text.RegularExpressions;
using Moq;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Engine.GameLoader;
using Shouldly;

namespace QuestViva.EngineTests;

/// <summary>
/// Drives a v600 WorldModel and captures output one interaction step at a time, so tests can
/// assert that specific text appeared before vs. after a wait / get-input / etc. v600 is used
/// (rather than v580) because this fixture also exercises the GetInput()/Ask()/ShowMenu()
/// expression-function forms, which are gated off for v540-v580 games (see V540UndeprecationTests).
/// For v580+ games, text reaches the player via IPlayer.RunScriptAsync("addText", [html]) (or
/// "QuestUI.addText" with current Core) rather than
/// the PrintText event, so we intercept the mock player to capture it.
/// </summary>
internal sealed class GameDriver
{
    private readonly WorldModel _worldModel;
    private List<string> _batch = [];
    private Exception? _scriptError;
    public List<int> RequestedTimerTicks { get; } = [];
    public GameState State => _worldModel.State;
    public WorldModel Model => _worldModel;
    public Mock<IPlayer> PlayerMock { get; private set; }

    // What BeginAsync printed, and any script error it raised - LoadAsync clears both so that
    // the first step's output starts empty.
    public IReadOnlyList<string> StartOutput { get; private set; } = [];
    public Exception? StartError { get; private set; }

    private static readonly Regex StripTags = new(@"<[^>]+>", RegexOptions.Compiled);

    private GameDriver(WorldModel worldModel, Mock<IPlayer> playerMock, bool yieldInRunScript)
    {
        _worldModel = worldModel;
        PlayerMock = playerMock;
        playerMock
            .Setup(p => p.RunScriptAsync(It.IsAny<string>(), It.IsAny<object[]>()))
            .Callback<string, object[]>((fn, args) =>
            {
                if (fn is "addText" or "QuestUI.addText" && args?.Length > 0 && args[0] is string html)
                {
                    var text = StripTags.Replace(html, "").Trim();
                    if (!string.IsNullOrEmpty(text))
                        _batch.Add(text);
                }
            })
            .Returns(() => yieldInRunScript ? YieldAsync() : Task.CompletedTask);
        worldModel.LogError += ex => _scriptError = ex;
        worldModel.RequestNextTimerTick += seconds => RequestedTimerTicks.Add(seconds);
    }

    private static async Task YieldAsync() => await Task.Yield();

    // yieldInRunScript makes RunScriptAsync genuinely yield, as WasmPlayer's does to keep the
    // browser responsive, so a command can be left suspended mid-script rather than always
    // running to completion synchronously.
    public static Task<GameDriver> LoadAsync(string filename, bool yieldInRunScript = false,
        Action<Mock<IPlayer>>? setUpPlayer = null)
    {
        return LoadAsync(new GameData(File.ReadAllBytes(filename), filename), yieldInRunScript, setUpPlayer: setUpPlayer);
    }

    // setUpPlayer adds to the player mock before the game starts, e.g. to answer GetUrlAsync.
    public static async Task<GameDriver> LoadAsync(GameData data, bool yieldInRunScript = false, Stream? saveData = null,
        Action<Mock<IPlayer>>? setUpPlayer = null)
    {
        var model = new WorldModel(data, saveData);
        var playerMock = new Mock<IPlayer>();
        var driver = new GameDriver(model, playerMock, yieldInRunScript);
        setUpPlayer?.Invoke(playerMock);
        var success = await model.Initialise(playerMock.Object);
        if (!success)
            throw new Exception($"Game failed to load: {string.Join("; ", model.Errors)}");
        await model.BeginAsync();
        driver.StartOutput = driver._batch;
        driver.StartError = driver._scriptError;
        driver._batch = [];
        driver._scriptError = null;
        return driver;
    }

    private IReadOnlyList<string> TakeBatch()
    {
        var result = _batch;
        _batch = [];
        if (_scriptError != null)
        {
            var err = _scriptError;
            _scriptError = null;
            throw new Exception("Script error", err);
        }
        return result;
    }

    // Completes once the engine has registered a blocking prompt and signalled that the turn is
    // suspended. IPlayer.DoWait fires earlier than that - before the prompt's own completion
    // source exists and before the signal - so a test that answers on DoWait races the engine:
    // FinishWait can find nothing to resume, or have its own turn signal resolved by the
    // prompt's late one and return before the rest of the script has run. Tick and SendEvent
    // start no turn of their own, so FinishWait has no unresolved signal to wait on here.
    // This completes on a thread-pool thread, so the answer can run while the engine is still
    // inside the signal; the engine resolves the turn it was signalling rather than the
    // answer's, so that's safe (BlockingWait_AnsweredDuringItsOwnSignal_... pins it down).
    public Task NextTurnSuspension()
    {
        var suspended = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        void OnSuspended()
        {
            _worldModel.TurnSuspended -= OnSuspended;
            suspended.TrySetResult();
        }
        _worldModel.TurnSuspended += OnSuspended;
        return suspended.Task;
    }

    public async Task<IReadOnlyList<string>> SendCommandAsync(string command)
    {
        _batch = [];
        _scriptError = null;
        RequestedTimerTicks.Clear();
        await _worldModel.SendCommand(command);
        return TakeBatch();
    }

    public async Task<IReadOnlyList<string>> SendCommandAsync(string command, int elapsedTime)
    {
        _batch = [];
        _scriptError = null;
        RequestedTimerTicks.Clear();
        await _worldModel.SendCommand(command, elapsedTime, new Dictionary<string, string>());
        return TakeBatch();
    }

    public async Task<IReadOnlyList<string>> FinishWaitAsync()
    {
        _batch = [];
        _scriptError = null;
        RequestedTimerTicks.Clear();
        await _worldModel.FinishWait();
        return TakeBatch();
    }

    public async Task<IReadOnlyList<string>> FinishPauseAsync()
    {
        _batch = [];
        _scriptError = null;
        RequestedTimerTicks.Clear();
        await _worldModel.FinishPause();
        return TakeBatch();
    }

    public async Task<IReadOnlyList<string>> SetQuestionResponseAsync(bool response)
    {
        _batch = [];
        _scriptError = null;
        RequestedTimerTicks.Clear();
        await _worldModel.SetQuestionResponse(response);
        return TakeBatch();
    }

    public async Task<IReadOnlyList<string>> SetMenuResponseAsync(string response)
    {
        _batch = [];
        _scriptError = null;
        RequestedTimerTicks.Clear();
        await _worldModel.SetMenuResponse(response);
        return TakeBatch();
    }

    public async Task<IReadOnlyList<string>> TickUntilSuspendedAsync(int elapsedTime)
    {
        _batch = [];
        _scriptError = null;
        RequestedTimerTicks.Clear();
        await _worldModel.TickUntilSuspended(elapsedTime);
        return TakeBatch();
    }

    public async Task<IReadOnlyList<string>> SendEventAsync(string eventName, string param)
    {
        _batch = [];
        _scriptError = null;
        await _worldModel.SendEvent(eventName, param);
        return TakeBatch();
    }

    public async Task<IReadOnlyList<string>> TickAsync(int elapsedTime)
    {
        _batch = [];
        _scriptError = null;
        RequestedTimerTicks.Clear();
        await _worldModel.Tick(elapsedTime);
        return TakeBatch();
    }
}

[TestClass]
public class CallbackTests
{
    // GetInput() suspends the script until the user responds, so callback output ("got: …")
    // must not appear until after the response command.
    [TestMethod]
    public async Task GetInputFunction_OutputAppearsInResponseTurn()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");

        var phase1 = await driver.SendCommandAsync("getinput");
        phase1.ShouldContain("before input");
        phase1.ShouldNotContain("got: John");

        var phase2 = await driver.SendCommandAsync("John");
        phase2.ShouldContain("got: John");
    }

    // get input { callback } is fire-and-forget: the script continues past the block immediately,
    // and the callback runs after the response. So "after input block" appears in phase 1.
    [TestMethod]
    public async Task GetInputScript_ScriptContinuesPastBlock()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");

        var phase1 = await driver.SendCommandAsync("getinputscript");
        phase1.ShouldContain("before input");
        phase1.ShouldContain("after input block");
        phase1.ShouldNotContain("got: John");

        var phase2 = await driver.SendCommandAsync("John");
        phase2.ShouldContain("got: John");
    }

    // wait { callback } is fire-and-forget: the script continues past the block and on ready is
    // queued. The callback and on ready only run after the player presses a key.
    [TestMethod]
    public async Task Wait_ScriptContinuesPastBlock_CallbackRunsOnKeyPress()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");

        var phase1 = await driver.SendCommandAsync("testwait");
        phase1.ShouldContain("before wait");
        phase1.ShouldContain("after wait block");
        phase1.ShouldNotContain("wait done");
        phase1.ShouldNotContain("on ready");

        var phase2 = await driver.FinishWaitAsync();
        phase2.ShouldContain("wait done");
        phase2.ShouldContain("on ready");
    }

    // The script forms of wait/get input/ask/show menu don't block, so the command isn't done
    // when the prompt opens - SendCommand must not return until the rest of the script has run.
    // When the player yielded mid-script, it used to return at the prompt instead: a walkthrough
    // then answered the prompt and sent its next step while this command was still running, and
    // every step's output landed one step late from then on.
    [TestMethod]
    [DataRow("testwait", "after wait block")]
    [DataRow("getinputscript", "after input block")]
    [DataRow("askscript", "after ask block")]
    [DataRow("menuscript", "after menu block")]
    public async Task NonBlockingPrompt_PlayerYieldsMidScript_SendCommandWaitsForRestOfScript(string command, string afterBlock)
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx", yieldInRunScript: true);

        var output = await driver.SendCommandAsync(command);
        output.ShouldContain(afterBlock);
    }

    // A non-blocking prompt is on screen before the script that opened it has finished, so the
    // player can answer it while that command is still running. Answering it used to replace the
    // turn signal the command's SendCommand was awaiting, so SendCommand never returned and the
    // player's input stayed locked.
    // Once the wait is on screen, every RunScriptAsync call is held until the wait has been
    // answered. Without that, the rest of the command's script only has a few yields to get
    // through, and on a busy machine it can finish before the test answers the wait.
    [TestMethod]
    public async Task Wait_AnsweredWhileCommandStillRunning_BothComplete()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx", yieldInRunScript: true);
        var waitShown = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        driver.PlayerMock.Setup(p => p.DoWait()).Callback(() => waitShown.TrySetResult());
        driver.PlayerMock
            .Setup(p => p.RunScriptAsync(It.IsAny<string>(), It.IsAny<object[]>()))
            .Returns(async () =>
            {
                if (waitShown.Task.IsCompleted)
                    await release.Task;
                else
                    await Task.Yield();
            });

        var send = driver.Model.SendCommand("testwait");
        await waitShown.Task.WaitAsync(TimeSpan.FromSeconds(5));
        send.IsCompleted.ShouldBeFalse();
        var finish = driver.Model.FinishWait();
        release.SetResult();

        await Task.WhenAll(send, finish).WaitAsync(TimeSpan.FromSeconds(5));
    }

    // A blocking prompt's script carries on once the prompt is answered, so answering it must not
    // return until the rest of that script has run - it used to return as the prompt resumed,
    // before any of it. GetInput() is answered with a command rather than its own entry point.
    [TestMethod]
    [DataRow("blockwait", "after blocking wait")]
    [DataRow("blockpause", "after blocking pause")]
    [DataRow("blockask", "after blocking ask")]
    [DataRow("blockmenu", "after blocking menu")]
    [DataRow("getinput", "got: John")]
    public async Task BlockingPrompt_PlayerYieldsMidScript_AnswerWaitsForRestOfScript(string command, string afterPrompt)
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx", yieldInRunScript: true);

        var beforeAnswer = await driver.SendCommandAsync(command);
        beforeAnswer.ShouldNotContain(afterPrompt);

        var afterAnswer = command switch
        {
            "blockwait" => await driver.FinishWaitAsync(),
            "blockpause" => await driver.FinishPauseAsync(),
            "blockask" => await driver.SetQuestionResponseAsync(true),
            "blockmenu" => await driver.SetMenuResponseAsync("Red"),
            _ => await driver.SendCommandAsync("John"),
        };
        afterAnswer.ShouldContain(afterPrompt);
    }

    // Restarting, or loading a save, ends the game while its script is still waiting. The script is
    // abandoned, and that's not an error to report (#3504).
    [TestMethod]
    [DataRow("blockwait")]
    [DataRow("blockpause")]
    [DataRow("blockask")]
    [DataRow("blockmenu")]
    [DataRow("getinput")]
    [DataRow("blockpauseinfunction")]
    public async Task BlockingPrompt_GameEndsWhileWaiting_IsNotAnError(string command)
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");
        await driver.SendCommandAsync(command);
        var errors = new List<string>();
        driver.Model.LogError += ex => errors.Add(ex.Message);
        driver.PlayerMock.Invocations.Clear();

        driver.Model.Finish();

        errors.ShouldBeEmpty();
        // Neither an error nor the rest of the script
        var printed = string.Join("\n", driver.PlayerMock.Invocations
            .SelectMany(i => i.Arguments.OfType<object?[]>())
            .SelectMany(args => args));
        printed.ShouldNotContain("Error running script");
        printed.ShouldNotContain("after blocking");
        printed.ShouldNotContain("got: ");
    }

    // An answer can reach the engine after its prompt is over: a sound can end twice, for one.
    // Nothing is left to run, so nothing would resolve a new turn signal, and the next command,
    // which waits for the turn before it, would never start.
    [TestMethod]
    [DataRow("blockwait")]
    [DataRow("blockpause")]
    [DataRow("blockask")]
    [DataRow("blockmenu")]
    public async Task BlockingPrompt_AnsweredTwice_NextCommandStillRuns(string command)
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx", yieldInRunScript: true);
        await driver.SendCommandAsync(command);

        Func<Task> answer = command switch
        {
            "blockwait" => driver.Model.FinishWait,
            "blockpause" => driver.Model.FinishPause,
            "blockask" => () => driver.Model.SetQuestionResponse(true),
            _ => () => driver.Model.SetMenuResponse("Red"),
        };
        await answer().WaitAsync(TimeSpan.FromSeconds(5));
        await answer().WaitAsync(TimeSpan.FromSeconds(5));

        await driver.Model.SendCommand("blockwait").WaitAsync(TimeSpan.FromSeconds(5));
    }

    // Tick doesn't end in a turn signal of its own, unlike a command, so a blocking prompt that a
    // timer script opens has to rely on Tick to signal once that script finishes.
    [TestMethod]
    public async Task BlockingWait_InTimerScript_FinishWaitWaitsForRestOfTimerScript()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx", yieldInRunScript: true);
        await driver.SendCommandAsync("enableblockwaittimer");
        var waitShown = driver.NextTurnSuspension();

        var tick = driver.Model.Tick(1);
        await waitShown.WaitAsync(TimeSpan.FromSeconds(5));

        var afterAnswer = await driver.FinishWaitAsync().WaitAsync(TimeSpan.FromSeconds(5));
        afterAnswer.ShouldContain("timer after wait");
        await tick.WaitAsync(TimeSpan.FromSeconds(5));
    }

    // An answer can arrive while the engine is still inside the signal that showed the prompt,
    // between telling TurnSuspended's handlers and resolving the turn - as it can from another
    // thread, or from a handler itself. The engine must resolve the turn it was signalling, not
    // the one the answer has just started, or the answer returns before the rest of the script
    // has run. Answering from inside the handler makes that interleaving certain.
    [TestMethod]
    public async Task BlockingWait_AnsweredDuringItsOwnSignal_FinishWaitWaitsForRestOfScript()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");
        await driver.SendCommandAsync("enableblockwaittimer");
        Task<IReadOnlyList<string>>? answered = null;
        void AnswerNow()
        {
            driver.Model.TurnSuspended -= AnswerNow;
            answered = driver.FinishWaitAsync();
        }
        driver.Model.TurnSuspended += AnswerNow;

        var tick = driver.Model.Tick(1);

        Assert.IsNotNull(answered, "Answering inside the handler should have started FinishWait");
        var afterAnswer = await answered.WaitAsync(TimeSpan.FromSeconds(5));
        afterAnswer.ShouldContain("timer after wait");
        await tick.WaitAsync(TimeSpan.FromSeconds(5));
    }

    // The same for a blocking wait in an ASLEvent handler, since SendEvent doesn't signal either.
    [TestMethod]
    public async Task BlockingWait_InEventHandler_FinishWaitWaitsForRestOfHandler()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx", yieldInRunScript: true);
        var waitShown = driver.NextTurnSuspension();

        var sendEvent = driver.Model.SendEvent("BlockWaitEvent", "");
        await waitShown.WaitAsync(TimeSpan.FromSeconds(5));

        var afterAnswer = await driver.FinishWaitAsync().WaitAsync(TimeSpan.FromSeconds(5));
        afterAnswer.ShouldContain("event after wait");
        await sendEvent.WaitAsync(TimeSpan.FromSeconds(5));
    }

    [TestMethod]
    public async Task SendEvent_HandlerWithOneParameter_ReceivesTheValue()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");

        var output = await driver.SendEventAsync("OneParamEvent", "hello");
        output.ShouldContain("one param: hello");
    }

    // ASLEvent aimed at a function with no parameters used to throw IndexOutOfRangeException
    // reading the first parameter name.
    [TestMethod]
    public async Task SendEvent_HandlerWithNoParameters_IsCalledWithoutTheValue()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");

        var output = await driver.SendEventAsync("NoParamEvent", "ignored");
        output.ShouldContain("no param event ran");
    }

    // TickUntilSuspended returns as soon as a timer script stops at a blocking prompt, like
    // SendCommand does, so the walkthrough runner can answer it - Tick itself waits for the answer.
    [TestMethod]
    public async Task TickUntilSuspended_BlockingWaitInTimerScript_ReturnsAtThePrompt()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx", yieldInRunScript: true);
        await driver.SendCommandAsync("enableblockwaittimer");

        await driver.Model.TickUntilSuspended(1).WaitAsync(TimeSpan.FromSeconds(5));

        var afterAnswer = await driver.FinishWaitAsync().WaitAsync(TimeSpan.FromSeconds(5));
        afterAnswer.ShouldContain("timer after wait");
    }

    [TestMethod]
    public async Task TickUntilSuspended_NoPrompt_ReturnsOnceTimerScriptsHaveRun()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx", yieldInRunScript: true);
        await driver.SendCommandAsync("enablechaintimer");

        var output = await driver.TickUntilSuspendedAsync(2);
        output.ShouldContain("chain1 ran");
    }

    // Regression test for #2176: a wait{} callback that chains two MoveObjects back to back
    // (room_a then room_b) must let room_a's changedparent -> OnEnterRoom -> 'on ready' cascade
    // - including its 'enter' script - run to completion (as if it were fully synchronous, like
    // Quest 5) before the second MoveObject fires. Before the fix, both MoveObjects (and both
    // top-level 'on ready' registrations) ran back to back before either room's cascade drained,
    // so room_a's cascade actually executed once game.pov.parent already pointed at room_b, and
    // room_b's cascade could run before room_a's - exactly the interleaving that left the real
    // reported game's Inescapable Cage without map coordinates when it was teleported into via
    // the same wait{ MoveObject; MoveObject } pattern.
    [TestMethod]
    public async Task Wait_ChainedMoveObjectsInSameCallback_EachRoomsCascadeCompletesBeforeTheNextMove()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");

        await driver.SendCommandAsync("trap");
        await driver.FinishWaitAsync();

        var game = driver.Model.Object("game");
        game.Fields.GetString("trap_a_seen_parent").ShouldBe("room_a");
        game.Fields.GetString("trap_b_seen_parent").ShouldBe("room_b");
        game.Fields.GetAsType<bool>("trap_b_saw_a_entered").ShouldBeTrue();
    }

    // A timer created inside a wait callback (e.g. via SetTimeout) must cause the host
    // to be told when to next call Tick(), otherwise the timer never fires. Regression
    // test for a bug where FinishWait didn't re-request the next timer tick after running
    // its callback, so a timer created there would silently never run on WebPlayer/WasmPlayer
    // (which rely on the RequestNextTimerTick event, unlike a desktop player polling a clock).
    [TestMethod]
    public async Task Wait_CallbackCreatesTimer_RequestsNextTimerTick()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");

        await driver.SendCommandAsync("testwaittimer");

        var phase2 = await driver.FinishWaitAsync();
        phase2.ShouldContain("wait done");
        driver.RequestedTimerTicks.ShouldContain(5);
    }

    // SendCommand(elapsedTime > 0) must run the elapsed-time-triggered timer script to
    // completion before running the command script, not launch both concurrently. Regression
    // test for a bug where the two ran as a fire-and-forget race, both reading/mutating the
    // same Elements/Fields collections — on a real thread pool (WebPlayer) this could corrupt
    // a collection ("Operations that change non-concurrent collections must have exclusive
    // access"), permanently breaking that game session until the process restarted.
    [TestMethod]
    public async Task SendCommand_ElapsedTimeTriggersTimer_TimerRunsBeforeCommand()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");

        var output = await driver.SendCommandAsync("testtimerrace", 5);

        output.ShouldContain("timer ran");
        output.ShouldContain("command ran");
        var list = output.ToList();
        list.IndexOf("timer ran").ShouldBeLessThan(list.IndexOf("command ran"));
    }

    // A timer that fell behind (a long gap between ticks) runs once and then waits a whole
    // interval again. It used to move on by one interval per run, so the next delay came back
    // negative, the host's clock stopped, and the timer ran once per command until it caught up.
    [TestMethod]
    public async Task Tick_TimerFarBehind_RunsOnceAndAsksForAPositiveDelay()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");

        var output = await driver.TickAsync(600);

        output.Count(o => o == "timer ran").ShouldBe(1);
        driver.RequestedTimerTicks.ShouldBe([5]);

        (await driver.SendCommandAsync("testtimerrace")).ShouldNotContain("timer ran");
        (await driver.TickAsync(4)).ShouldNotContain("timer ran");
        (await driver.TickAsync(1)).ShouldContain("timer ran");
    }

    // An 'on ready' encountered inside another 'on ready' callback should be queued
    // and run after the outer callback completes — not nested inside it.
    // Without the AddOnReady fix, the old code ran inner callbacks immediately (nested),
    // producing "outer before" → "inner" → "outer after". The fix makes it sequential:
    // "outer before" → "outer after" → "inner". Unbounded nesting without the fix also
    // risks a stack overflow.
    [TestMethod]
    public async Task OnReady_NestedCallback_RunsAfterOuterCompletes()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");

        var output = await driver.SendCommandAsync("nestedonready");
        output.ShouldContain("outer before");
        output.ShouldContain("outer after");
        output.ShouldContain("inner");
        output.ShouldContain("after block");
        // Key ordering assertion: inner on ready must run after the outer callback
        // finishes ("outer after"), not nested inside it.
        var list = output.ToList();
        list.IndexOf("outer after").ShouldBeLessThan(list.IndexOf("inner"));
    }

    // Regression test for a bug (reported against Giantkiller Too's Indoor Market partition
    // puzzle) where an on-ready queued mid-loop never ran: the loop's "get input" reopens the
    // next prompt from inside the current callback, before that callback's own finally block
    // decrements _pendingCallbackCount, so the count never returns to 0 while the loop is
    // running. The old drain condition (_pendingCallbackCount == 0) meant anything queued during
    // any round was stuck forever. Each round's on-ready must run in that same round.
    [TestMethod]
    public async Task OnReady_QueuedInsideRecursiveGetInputLoop_RunsEachRound()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");

        var phase1 = await driver.SendCommandAsync("puzzleloop");
        phase1.ShouldContain("prompt");

        var phase2 = await driver.SendCommandAsync("first");
        phase2.ShouldContain("deferred: first");
        phase2.ShouldContain("prompt");

        var phase3 = await driver.SendCommandAsync("second");
        phase3.ShouldContain("deferred: second");
        phase3.ShouldContain("prompt");

        var phase4 = await driver.SendCommandAsync("stop");
        phase4.ShouldContain("deferred: stop");
        phase4.ShouldContain("stopped");
    }

    // Regression test for #2179 (a gap left by #2177). An 'on ready' registered while a wait{}
    // was still dormant must run at the *end* of that wait's callback script, not part-way
    // through it. Viva used to attempt a drain from every Begin/End pair that completed, so an
    // unrelated 'on ready' cascade inside the callback (here, and in the real reported game, a
    // MoveObject's OnEnterRoom chain) dragged the older queued item forward and ran it before the
    // statements still pending above it on the callback's own stack - which is how "The Mouse Who
    // Woke Up For Christmas" lost a room description entirely: the queued callback re-ran
    // ShowRoomDescription while game.autodescription_* were still zeroed, instead of after the
    // wait callback had restored them. Quest 5.10.2 flushes its on-ready queue exactly once, from
    // TryFinishTurn at the end of RunCallbackAndFinishTurn.
    [TestMethod]
    public async Task OnReady_QueuedBeforeWait_RunsAfterTheWholeWaitCallback()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");

        var phase1 = await driver.SendCommandAsync("staleonready");
        phase1.ShouldNotContain("callback end");

        var phase2 = (await driver.FinishWaitAsync()).ToList();
        phase2.ShouldContain("inner cascade");
        phase2.ShouldContain("callback end");
        // The queued 'on ready' must see the state the callback script left behind...
        phase2.ShouldContain("stale: flag=1");
        // ...because it ran after the callback finished, not reentrantly inside it.
        phase2.IndexOf("callback end").ShouldBeLessThan(phase2.IndexOf("stale: flag=1"));
    }

    // Sibling 'on ready' scripts queued inside one outer 'on ready' are a trampoline for what
    // Quest 5 did with native recursion, so they normally all run before control returns to the
    // statement after the block. When one of them opens a wait{}, the rest have to hold until it
    // resolves - but must not be stranded: they move to the same queue as anything else deferred
    // by a dormant suspension, and are flushed at the end of the wait's callback.
    [TestMethod]
    public async Task OnReady_SiblingQueuedBehindNestedWait_RunsWhenTheWaitResolves()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");

        var phase1 = await driver.SendCommandAsync("nestedwaitsibling");
        phase1.ShouldContain("sibling1 before");
        phase1.ShouldNotContain("sibling2");

        var phase2 = (await driver.FinishWaitAsync()).ToList();
        phase2.ShouldContain("sibling1 wait done");
        phase2.ShouldContain("sibling2");
        phase2.IndexOf("sibling1 wait done").ShouldBeLessThan(phase2.IndexOf("sibling2"));
    }

    // Tick() used to call SendNextTimerRequest() right after *starting* (not awaiting)
    // TickAsyncInternal, unlike every other entry point (FinishWait, FinishPause,
    // SetQuestionResponse, SetMenuResponse, HandleCommandAsyncInternal, SendEventCore,
    // BeginInternalAsync), which all correctly request the next tick only after their
    // work fully completes. On a real player, a timer's own script can genuinely suspend
    // mid-execution (msg()/JS.* calls go through interop that can yield) - so if
    // chaintimer1 disables itself, then yields, then enables chaintimer2, the premature
    // request captures a stale snapshot with chaintimer1 already disabled and
    // chaintimer2 not yet enabled: GetTimeUntilNextTimerRuns() sees no enabled timers and
    // requests 0, and nothing ever re-requests afterwards - chaintimer2 silently never
    // fires again. This is exactly the WasmPlayer-only "game just stops" bug reported for
    // Timer/SetTimeout chains: WasmPlayer's RunScriptAsync genuinely yields via a
    // throttled JS interop call; WebPlayer's happens not to hit the same race in practice.
    [TestMethod]
    public async Task Tick_TimerScriptYieldsBeforeEnablingNextTimer_RequestsCorrectNextTick()
    {
        var driver = await GameDriver.LoadAsync("callbacktest.aslx");

        // chaintimer1 starts disabled and is enabled here (rather than from game start)
        // so it can't collide with other tests' timers (e.g. racetimer's interval=5).
        await driver.SendCommandAsync("enablechaintimer");
        driver.RequestedTimerTicks.Clear();

        // Simulate a real player's interop call (msg() -> JS.addText) genuinely suspending
        // mid-script - a plain TaskCompletionSource rather than Task.Yield(), since
        // Task.Yield()'s continuation runs on the CLR thread pool and can race the calling
        // thread; this instead matches WasmPlayer's single-threaded JS event loop exactly,
        // where nothing else can possibly run until this is explicitly completed below.
        var addTextTcs = new TaskCompletionSource();
        driver.PlayerMock
            .Setup(p => p.RunScriptAsync("QuestUI.addText", It.IsAny<object[]>()))
            .Returns(addTextTcs.Task);

        var tickTask = driver.Model.Tick(2);

        // chaintimer1 has run DisableTimer and is now suspended mid-msg(), before reaching
        // EnableTimer(chaintimer2). The buggy Tick() calls SendNextTimerRequest() right here
        // - before the timer's script has actually finished - so nothing should have been
        // requested yet.
        driver.RequestedTimerTicks.ShouldBeEmpty();

        addTextTcs.TrySetResult();
        await tickTask;

        driver.RequestedTimerTicks.ShouldNotContain(0);
        driver.RequestedTimerTicks.ShouldContain(3);
    }

    private const string TurnOrderGame = """
        <asl version="610">
          <include ref="English.aslx"/>
          <include ref="Core.aslx"/>
          <game name="TurnOrder">
            <start type="script"><![CDATA[
              msg ("start 1")
              msg ("start 2")
            ]]></start>
          </game>
          <object name="room">
            <object name="player">
              <inherit name="defaultplayer"/>
            </object>
          </object>
          <command>
            <pattern>first</pattern>
            <script><![CDATA[
              msg ("first 1")
              msg ("first 2")
            ]]></script>
          </command>
          <command>
            <pattern>second</pattern>
            <script><![CDATA[
              msg ("second 1")
            ]]></script>
          </command>
        </asl>
        """;

    private static readonly TimeSpan TurnTimeout = TimeSpan.FromSeconds(10);

    // Loads TurnOrderGame with a player whose output call stays suspended while gate() is
    // unfinished, which is what lets a command arrive while the engine is part way through a script.
    private static async Task<(WorldModel Model, List<string> Output)> LoadTurnOrderGame(Func<Task> gate)
    {
        var data = new GameData(System.Text.Encoding.UTF8.GetBytes(TurnOrderGame), "turnorder.aslx");
        var model = new WorldModel(data, null);
        var output = new List<string>();
        var player = new Mock<IPlayer>();
        player.Setup(p => p.RunScriptAsync(It.IsAny<string>(), It.IsAny<object[]>())).Returns(Task.CompletedTask);
        player.Setup(p => p.RunScriptAsync("QuestUI.addText", It.IsAny<object[]>()))
            .Callback<string, object[]>((_, args) => output.Add((string)args[0]))
            .Returns(gate);
        (await model.Initialise(player.Object)).ShouldBeTrue();
        return (model, output);
    }

    private static void ShouldBeInOrder(List<string> output, params string[] lines)
    {
        var positions = lines.Select(line => output.FindIndex(html => html.Contains(line))).ToList();
        positions.ShouldNotContain(-1);
        positions.ShouldBe(positions.Order().ToList(), string.Join("\n", output));
    }

    // The input can be there before the game has finished starting. A command that started
    // straight away would run alongside the start script, whose end would then be taken for the
    // end of that command's turn, and so on for each turn after it.
    [TestMethod]
    public async Task SendCommand_BeforeBeginFinishes_WaitsForIt()
    {
        var gate = new TaskCompletionSource();
        var (model, output) = await LoadTurnOrderGame(() => gate.Task);

        var begin = model.BeginAsync();
        var command = model.SendCommand("first");
        gate.SetResult();
        await begin.WaitAsync(TurnTimeout);
        await command.WaitAsync(TurnTimeout);

        ShouldBeInOrder(output, "start 1", "start 2", "first 1", "first 2");
    }

    [TestMethod]
    public async Task SendCommand_DuringAnotherTurn_WaitsForIt()
    {
        var gate = new TaskCompletionSource();
        gate.SetResult();
        var (model, output) = await LoadTurnOrderGame(() => gate.Task);
        await model.BeginAsync().WaitAsync(TurnTimeout);

        gate = new TaskCompletionSource();
        var first = model.SendCommand("first");
        var second = model.SendCommand("second");
        gate.SetResult();
        await first.WaitAsync(TurnTimeout);
        await second.WaitAsync(TurnTimeout);

        ShouldBeInOrder(output, "first 1", "first 2", "second 1");
    }
}
