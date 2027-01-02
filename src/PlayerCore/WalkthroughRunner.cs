using QuestViva.Common;

namespace QuestViva.PlayerCore;

public class WalkthroughRunner
{
    public delegate Task ClearBufferEventHandler();

    public delegate Task OutputEventHandler(string text);

    public delegate Task StepEventHandler(int index);

    /// <summary>
    /// One step of a step list: a walkthrough step, plus what the player sent with a command when
    /// it was recorded - the seconds of game time since the last turn, and the command's metadata
    /// (an object link's names, say) - so that a replay passes the same.
    /// </summary>
    /// <param name="Command">
    /// Whether the step is something the player typed (or a link sent) as a command, which is sent
    /// as it is, however it starts. Other steps are a walkthrough's (menu:, answer:, assert:,
    /// event: and so on), including the ones Replay to here records: tick:N (N seconds of game
    /// time), wait: and pause: (the player ended a wait or pause) and cancel: (the player cancelled
    /// a menu). A walkthrough in the game file can have those too (see FromWalkthrough).
    /// </param>
    public record Step(
        string Text,
        int ElapsedTime = 0,
        Dictionary<string, string>? Metadata = null,
        bool Command = false);

    private readonly IGameDebug _gameDebug;
    private readonly IGame _game;
    private readonly string? _walkthrough;
    private readonly IReadOnlyList<Step>? _steps;
    private bool _cancelled;
    private MenuData? _menu;
    private bool _pausing;
    private int _queuedTickSeconds;
    private bool _showingMenu;
    private bool _showingQuestion;
    private bool _questionInline;
    private string _questionCaption = "";
    private bool _waiting;
    private int _delay;

    // Runs a walkthrough from the game file.
    public WalkthroughRunner(IGameDebug game, string walkthrough)
    {
        _gameDebug = game;
        _game = (IGame) game;
        _walkthrough = walkthrough;
    }

    // Runs a list of steps that isn't in the game file: the editor Preview's Replay to here
    // (docs/preview-pane-and-replay.md, decision 6). Unlike a walkthrough's lines, its steps say
    // which are commands, and carry each command's elapsed time and metadata.
    public WalkthroughRunner(IGameDebug game, IReadOnlyList<Step> steps)
    {
        _gameDebug = game;
        _game = (IGame) game;
        _steps = steps;
    }

    public int Steps => _steps?.Count ?? _gameDebug.Walkthroughs.Walkthroughs[_walkthrough!].Steps.Length;

    // Whether the runner writes its own lines (a menu's caption and the option chosen, an
    // assert's result) to the output. A replay leaves them out, so the output is the game's own,
    // as when it was played.
    public bool Echo { get; init; } = true;

    public event OutputEventHandler? Output;

    public event ClearBufferEventHandler? ClearBuffer;

    // Before each step runs, and once it has finished (with any waits it opened clicked through),
    // with the step's index.
    public event StepEventHandler? StepStarting;

    public event StepEventHandler? StepFinished;

    public async Task Run()
    {
        await RunStepList(_steps ?? _gameDebug.Walkthroughs.Walkthroughs[_walkthrough!].Steps.Select(FromWalkthrough).ToList());
    }

    // Whether every step ran: the walkthrough wasn't cancelled, and no assert failed. A step that
    // couldn't run throws from Run instead.
    public bool Completed { get; private set; }

    // The steps a walkthrough's own lines can start with. Anything else is a command.
    private static readonly string[] StepPrefixes =
        ["menu:", "answer:", "assert:", "label:", "delay:", "event:", "runtime:", "tick:"];

    // A line of a walkthrough in the game file, as a step. As well as commands and the steps that
    // answer menus and questions, a walkthrough can have the steps Replay to here records (see
    // Step): tick:N, wait:, pause: and cancel:, so a Preview saved as a walkthrough plays the same.
    public static Step FromWalkthrough(string line) =>
        new(line, Command: !(line is "wait:" or "pause:" or "cancel:" || StepPrefixes.Any(line.StartsWith)));

    // The player's real-time timer keeps running during a walkthrough, since the steps don't go
    // through its own sendCommand (which stops the timer until a turn ends). A tick arriving while
    // a step is still running would run timer scripts in the middle of it, so the player queues
    // ticks here instead, and FinishStep runs them once the step's command has finished.
    public void QueueTick(int elapsedTime)
    {
        Interlocked.Add(ref _queuedTickSeconds, elapsedTime);
    }

    // The player's ends of waits and pauses are steps of their own (in Replay to here's record, and
    // in a walkthrough saved from it), so a timer that ticked while a wait was on screen runs before
    // the rest of the waiting script, as it did. A wait or pause is only clicked through by the
    // runner when no such step is coming: when an edit has added one, say, or in a walkthrough
    // written by hand.
    private async Task RunStepList(IReadOnlyList<Step> steps)
    {
        var dateStart = DateTime.Now;

        // The game can already be holding the turn when the walkthrough starts: a start script's
        // wait, say, which the player calls BeginWait for before Run. Click it through first, as
        // after any step - running steps alongside the suspended script would leave the rest of
        // that script to run whenever something next finished a wait, if at all (#3042). A menu
        // or question already showing needs no help here: the first step answers it.
        if (_waiting || _pausing)
        {
            await FinishStep(PromptEndsLater(steps, 0));
        }

        for (var index = 0; index < steps.Count && !_cancelled; index++)
        {
            if (StepStarting != null)
            {
                await StepStarting.Invoke(index);
            }

            if (!await RunListStep(steps[index], dateStart))
            {
                return;
            }

            await FinishStep(PromptEndsLater(steps, index + 1));

            if (_cancelled)
            {
                break;
            }

            if (StepFinished != null)
            {
                await StepFinished.Invoke(index);
            }

            if (_delay > 0)
            {
                await Task.Delay(_delay);
            }
        }

        // Runs any tick that arrived during the last step, which would otherwise be dropped - and
        // the player's timer only restarts once the engine asks for the next tick.
        if (!_cancelled)
        {
            await FinishStep();
            // Cancel can come while that last step's ticks run
            Completed = !_cancelled;
        }
    }

    // Whether the next step that isn't a tick ends a wait or pause.
    private static bool PromptEndsLater(IReadOnlyList<Step> steps, int from)
    {
        foreach (var step in steps.Skip(from))
        {
            if (step.Command)
            {
                return false;
            }

            // Steps that don't run a turn don't end the prompt either.
            if (!step.Text.StartsWith("tick:") && !step.Text.StartsWith("label:") &&
                !step.Text.StartsWith("delay:") && !step.Text.StartsWith("runtime:"))
            {
                return step.Text is "wait:" or "pause:";
            }
        }

        return false;
    }

    // Runs one step, and returns false if the walkthrough stops here: an assert failed.
    private async Task<bool> RunListStep(Step step, DateTime dateStart)
    {
        var text = step.Text;
        if (step.Command)
        {
            // An inline menu or question's link sends its number as a command.
            if (_showingMenu)
            {
                await SetMenuResponse(text);
            }
            else if (_showingQuestion)
            {
                await SetQuestionResponse(text);
            }
            else
            {
                await _game.SendCommand(text, step.ElapsedTime, step.Metadata ?? []);
            }
        }
        else if (text.StartsWith("tick:"))
        {
            if (!int.TryParse(text[5..].Trim(), out var seconds) || seconds < 0)
            {
                throw new Exception("A tick must be a whole number of seconds");
            }

            await _gameDebug.TickUntilSuspended(seconds);
        }
        else if (text == "wait:")
        {
            if (_waiting)
            {
                _waiting = false;
                await FinishWait();
            }
        }
        else if (text == "pause:")
        {
            if (_pausing)
            {
                _pausing = false;
                await FinishPause();
            }
        }
        else if (text == "cancel:")
        {
            if (!_showingMenu)
            {
                throw new Exception("No menu is waiting to be cancelled");
            }

            _showingMenu = false;
            WriteLine("  - (cancelled)");
            await _game.SetMenuResponse(null);
        }
        else if (text.StartsWith("menu:"))
        {
            if (_showingMenu)
            {
                await SetMenuResponse(text);
            }
            else
            {
                await SetBlockMenuResponse(text[5..]);
            }
        }
        else if (text.StartsWith("answer:"))
        {
            if (_showingQuestion)
            {
                await SetQuestionResponse(text);
            }
            else if (_showingMenu)
            {
                await SetMenuResponse(text);
            }
            else
            {
                // Ask (...) { } is a menu underneath, which IPlayer.ShowQuestion never hears about.
                throw new Exception("No question is waiting for an answer: " +
                                    "for Ask (...) { }, use event:ShowMenuResponse;<key>");
            }
        }
        else if (text.StartsWith("assert:"))
        {
            var expr = text[7..];
            WriteLine("<br><b>Assert:</b> " + expr);
            if (!await _gameDebug.AssertAsync(expr))
            {
                WriteLine("<br><span style=\"color:red\"><b>Failed</b></span>");
                return false;
            }

            WriteLine("<br><span style=\"color:green\"><b>Pass</b></span>");
        }
        else if (text.StartsWith("label:"))
        {
            // A note for the reader
        }
        else if (text.StartsWith("delay:"))
        {
            _delay = int.Parse(text[6..].Trim());
        }
        else if (text.StartsWith("event:"))
        {
            var eventData = text[6..].Split(';', 2);
            await _game.SendEvent(eventData[0], eventData.Length > 1 ? eventData[1] : "");
        }
        else if (text.StartsWith("runtime:"))
        {
            var diff = DateTime.Now.Subtract(dateStart);
            WriteLine($"Walkthrough Runtime: {diff.Hours}:{diff.Minutes}:{diff.Seconds}");
        }
        else
        {
            throw new Exception($"The step \"{text}\" can't be run here");
        }

        return true;
    }

    // The prompt the game is holding the turn on, which the runner took from the player and hasn't
    // answered: a walkthrough that stopped part way (it failed, or was cancelled) hands it back.
    public MenuData? OpenMenu => _showingMenu ? _menu : null;

    public (string Caption, bool Inline)? OpenQuestion => _showingQuestion ? (_questionCaption, _questionInline) : null;

    public bool OpenWait => _waiting;

    public bool OpenPause => _pausing;

    // Runs queued ticks and clicks through any wait/pause the step or a timer script opened,
    // unless keepPrompt: a later step ends it.
    private async Task FinishStep(bool keepPrompt = false)
    {
        do
        {
            var elapsedTime = Interlocked.Exchange(ref _queuedTickSeconds, 0);
            if (elapsedTime > 0)
            {
                await _gameDebug.TickUntilSuspended(elapsedTime);
            }

            if (ClearBuffer != null)
            {
                await ClearBuffer.Invoke();
            }

            if (_cancelled)
            {
                return;
            }

            if (keepPrompt)
            {
                return;
            }

            if (_waiting)
            {
                _waiting = false;
                await FinishWait();
            }

            if (_pausing)
            {
                _pausing = false;
                await FinishPause();
            }
        } while ((_waiting || _pausing) && !_cancelled);
    }

    public void ShowMenu(MenuData menu)
    {
        _showingMenu = true;
        WriteLine("Menu: " + menu.Caption);
        _menu = menu;
    }

    private async Task SetMenuResponse(string response)
    {
        var menu = _menu!;
        if (response.StartsWith("menu:"))
        {
            _showingMenu = false;
            var menuResponse = response[5..];
            WriteLine("  - " + menuResponse);
            if (menu.Options.ContainsKey(menuResponse))
            {
                await _game.SetMenuResponse(menuResponse);
            }
            else
            {
                throw new Exception("Menu response was not an option");
            }
        }
        else if (menu.Inline)
        {
            // A v600+ menu is drawn as numbered links that send their number as a command, which
            // is what Record captures - so the step is the option's number (or text), or else a
            // command that dismisses a menu that can be cancelled, as typing one does.
            var key = WalkthroughPrompts.InlineMenuKey(menu, response);
            if (key == null && !menu.AllowCancel)
            {
                throw new Exception("Menu response was not an option");
            }

            _showingMenu = false;
            WriteLine("  - " + response);
            if (key != null)
            {
                await _game.SetMenuResponse(key);
            }
            else
            {
                await _game.SendCommand(response);
            }
        }
        else
        {
            throw new Exception("No menu response defined in walkthrough");
        }
    }

    // menu:<key> with no menu shown through IPlayer.ShowMenu: a ShowMenu (...) { } menu, which
    // prints its own links. Without this the step went to the parser as a command, which the menu
    // swallowed - as it did every step after it, so the walkthrough "passed" without running.
    private async Task SetBlockMenuResponse(string key)
    {
        if (!await WalkthroughPrompts.IsBlockMenuWaitingAsync(_gameDebug))
        {
            throw new Exception("No menu is waiting for an answer");
        }

        WriteLine("Menu");
        WriteLine("  - " + key);
        if (!await WalkthroughPrompts.IsBlockMenuOptionAsync(_gameDebug, key))
        {
            throw new Exception("Menu response was not an option");
        }

        await _game.SendEvent("ShowMenuResponse", key);
    }

    public void ShowQuestion(string question, bool inline)
    {
        _showingQuestion = true;
        _questionInline = inline;
        _questionCaption = question;
        WriteLine("Question: " + question);
    }

    private async Task SetQuestionResponse(string response)
    {
        if (response.StartsWith("answer:"))
        {
            _showingQuestion = false;
            var questionResponse = response.Substring(7);
            WriteLine("  - " + questionResponse);
            switch (questionResponse)
            {
                case "yes":
                    await _game.SetQuestionResponse(true);
                    break;
                case "no":
                    await _game.SetQuestionResponse(false);
                    break;
                default:
                    throw new Exception("Question response was invalid");
            }
        }
        else if (_questionInline && WalkthroughPrompts.InlineQuestionAnswer(response) is { } answer)
        {
            // A v600+ question's Yes/No links send 1 or 2 as a command, which is what Record captures.
            _showingQuestion = false;
            WriteLine("  - " + response);
            await _game.SetQuestionResponse(answer);
        }
        else
        {
            throw new Exception("Question response not defined in walkthrough");
        }
    }

    public void BeginWait()
    {
        _waiting = true;
    }

    private async Task FinishWait()
    {
        await _game.FinishWait();
    }

    public void BeginPause()
    {
        _pausing = true;
    }

    private async Task FinishPause()
    {
        await _game.FinishPause();
    }

    private void WriteLine(string text)
    {
        if (!Echo)
        {
            return;
        }

        Output?.Invoke(text);
    }

    public void Cancel()
    {
        _cancelled = true;
    }
}