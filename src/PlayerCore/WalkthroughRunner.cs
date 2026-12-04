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
    public record Step(string Text, int ElapsedTime = 0, Dictionary<string, string>? Metadata = null);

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
    private bool _waiting;

    // Runs a walkthrough from the game file.
    public WalkthroughRunner(IGameDebug game, string walkthrough)
    {
        _gameDebug = game;
        _game = (IGame) game;
        _walkthrough = walkthrough;
    }

    // Runs a list of steps that isn't in the game file: the editor Preview's Replay to here
    // (docs/preview-pane-and-replay.md, decision 6). As well as a walkthrough's steps, a step
    // list can have tick:N, which passes N seconds of game time, as the player's clock did
    // between two inputs.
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
        var delay = 0;
        var dateStart = DateTime.Now;

        // The game can already be holding the turn when the walkthrough starts: a start script's
        // wait, say, which the player calls BeginWait for before Run. Click it through first, as
        // after any step - running steps alongside the suspended script would leave the rest of
        // that script to run whenever something next finished a wait, if at all (#3042). A menu
        // or question already showing needs no help here: the first step answers it.
        if (_waiting || _pausing)
        {
            await FinishStep();
        }

        var steps = _steps ?? _gameDebug.Walkthroughs.Walkthroughs[_walkthrough!].Steps.Select(s => new Step(s)).ToList();
        for (var index = 0; index < steps.Count; index++)
        {
            if (_cancelled)
            {
                break;
            }

            var step = steps[index];
            var cmd = step.Text;
            if (StepStarting != null)
            {
                await StepStarting.Invoke(index);
            }

            if (_showingMenu)
            {
                await SetMenuResponse(cmd);
            }
            else if (_showingQuestion)
            {
                await SetQuestionResponse(cmd);
            }
            else if (cmd.StartsWith("menu:"))
            {
                await SetBlockMenuResponse(cmd[5..]);
            }
            else if (cmd.StartsWith("answer:"))
            {
                // Ask (...) { } is a menu underneath, which IPlayer.ShowQuestion never hears about.
                throw new Exception("No question is waiting for an answer: " +
                                    "for Ask (...) { }, use event:ShowMenuResponse;<key>");
            }
            else if (cmd.StartsWith("assert:"))
            {
                var expr = cmd.Substring(7);
                WriteLine("<br><b>Assert:</b> " + expr);
                if (await _gameDebug.AssertAsync(expr))
                {
                    WriteLine("<br><span style=\"color:green\"><b>Pass</b></span>");
                }
                else
                {
                    WriteLine("<br><span style=\"color:red\"><b>Failed</b></span>");
                    return;
                }
            }
            else if (cmd.StartsWith("label:"))
            {
                // ignore
            }
            else if (cmd.StartsWith("delay:"))
            {
                delay = int.Parse(cmd[6..].Trim());
            }
            else if (cmd.StartsWith("event:"))
            {
                var eventData = cmd.Substring(6).Split(';', 2);
                var eventName = eventData[0];
                var param = eventData[1];
                await _game.SendEvent(eventName, param);
            }
            else if (cmd.StartsWith("runtime:"))
            {
                var dateEnd = DateTime.Now;
                var diff = dateEnd.Subtract(dateStart);
                var res = $"{diff.Hours}:{diff.Minutes}:{diff.Seconds}";
                WriteLine("Walkthrough Runtime: " + res);
            }
            else if (_steps != null && cmd.StartsWith("tick:"))
            {
                await _gameDebug.TickUntilSuspended(int.Parse(cmd[5..].Trim()));
            }
            else if (_steps != null)
            {
                await _game.SendCommand(cmd, step.ElapsedTime, step.Metadata ?? []);
            }
            else
            {
                await _game.SendCommand(cmd);
            }

            await FinishStep();

            if (StepFinished != null && !_cancelled)
            {
                await StepFinished.Invoke(index);
            }

            if (_cancelled)
            {
                break;
            }

            await Task.Delay(delay);
        }

        // Runs any tick that arrived during the last step, which would otherwise be dropped - and
        // the player's timer only restarts once the engine asks for the next tick.
        if (!_cancelled)
        {
            await FinishStep();
        }
    }

    // The player's real-time timer keeps running during a walkthrough, since the steps don't go
    // through its own sendCommand (which stops the timer until a turn ends). A tick arriving while
    // a step is still running would run timer scripts in the middle of it, so the player queues
    // ticks here instead, and FinishStep runs them once the step's command has finished.
    public void QueueTick(int elapsedTime)
    {
        Interlocked.Add(ref _queuedTickSeconds, elapsedTime);
    }

    // Runs queued ticks and clicks through any wait/pause the step or a timer script opened.
    private async Task FinishStep()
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