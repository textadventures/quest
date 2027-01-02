using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Legacy;

namespace QuestViva.PlayerCore;

public enum HeadlessOutputKind
{
    Text,
    Error,
    ClearScreen
}

// One chunk of output, in the order the game produced it. Text is already converted to plain text;
// Error is the message of a script error the engine logged; ClearScreen, with no text, is where the
// game cleared the screen.
public sealed record HeadlessOutput(HeadlessOutputKind Kind, string Text);

// A pane of the game's own that lists objects as the Inventory pane does (AddObjectPane in
// CoreOutput.aslx): its ID, its heading, and its objects as display names.
public sealed record HeadlessObjectPane(string Id, string Title, IReadOnlyList<string> Objects);

// What the host can do that a headless session otherwise says isn't available. With Saving, a save
// command sets HeadlessStep.SaveRequested for the host to call SaveAsync. With Transcripts, the
// session tracks whether the game wants a transcript kept (TranscriptOn, TranscriptName) and
// HeadlessStep.TranscriptViewRequested says the player asked to see it; the host keeps it.
// ShowLoadedOutput says whether a session started from a save begins with the end of what the player
// had seen when it was saved. With KeyWaits, a step ends when the game waits for a key press, with
// HeadlessStep.PendingWait set, and the host calls FinishWaitAsync once the player has pressed one.
public sealed record HeadlessOptions
{
    public bool Saving { get; init; }
    public bool Transcripts { get; init; }
    public bool ShowLoadedOutput { get; init; } = true;
    public bool KeyWaits { get; init; }
}

// Everything one call produced, and what the game is waiting for afterwards.
public sealed class HeadlessStep
{
    public required IReadOnlyList<HeadlessOutput> Output { get; init; }
    public MenuData? PendingMenu { get; init; }
    public string? PendingQuestion { get; init; }

    // True when the game has already drawn the question in its text (v600+), as MenuData.Inline is
    // for a menu.
    public bool PendingQuestionInline { get; init; }

    // With HeadlessOptions.KeyWaits: the game is waiting for a key press, part of the way through a
    // script, and only FinishWaitAsync carries on.
    public bool PendingWait { get; init; }
    public bool Finished { get; init; }

    // True when the game restarted during this step, as Core's restart command does once the player
    // says yes. The output then ends with the restarted game's opening text.
    public bool Restarted { get; init; }

    // With HeadlessOptions.Saving or Transcripts, see there. If the step ended at a wait, they're left
    // for the step that ends it, as a game can't be saved part of the way through a script.
    public bool SaveRequested { get; init; }
    public bool TranscriptViewRequested { get; init; }

    // What a browser player shows in its compass and side panes, as display names: the exits (both
    // compass directions and named places), the visible objects, and the inventory. CompassVisible and
    // PanesVisible say whether the game shows them at all.
    public IReadOnlyList<string> Exits { get; init; } = [];
    public IReadOnlyList<string> Objects { get; init; } = [];
    public IReadOnlyList<string> Inventory { get; init; } = [];

    // The status attributes' lines, such as "Score: 5", if the game has any, whether or not it
    // shows them. PinnedStatus has the ones it keeps in the location bar.
    public IReadOnlyList<string> Status { get; init; } = [];
    public IReadOnlyList<string> PinnedStatus { get; init; } = [];

    // Whether the game shows the status pane.
    public bool StatusPaneVisible { get; init; }

    // The lines a browser player shows: the location bar's stay even with no panes.
    public IReadOnlyList<string> VisibleStatus => StatusPaneVisible ? Status : PinnedStatus;

    // The game's own object panes, in the order it added them, leaving out any it has hidden with
    // SetPaneVisible. A pane's title is on one line, or is its ID if it has none. A game with an object pane may hide its objects from the inventory, so this
    // can be the only place a player sees them.
    public IReadOnlyList<HeadlessObjectPane> ObjectPanes { get; init; } = [];
    public bool PanesVisible { get; init; }
    public bool CompassVisible { get; init; }

    public IEnumerable<string> Errors =>
        Output.Where(o => o.Kind == HeadlessOutputKind.Error).Select(o => o.Text);

    // The text output as one normalised string, errors left out.
    public string Text => HeadlessSession.JoinText(
        Output.Where(o => o.Kind == HeadlessOutputKind.Text).Select(o => o.Text));
}

// The value of an expression, and anything the game printed or logged while evaluating it, such
// as the error from a function it called: a script error makes that call return null instead of
// failing the expression.
public sealed record HeadlessEvaluation(object? Value, IReadOnlyList<HeadlessOutput> Output)
{
    public IEnumerable<string> Errors =>
        Output.Where(o => o.Kind == HeadlessOutputKind.Error).Select(o => o.Text);

    // The text output as one normalised string, errors left out, or "" if there was none.
    public string Text => Output.Any(o => o.Kind == HeadlessOutputKind.Text)
        ? HeadlessSession.JoinText(Output.Where(o => o.Kind == HeadlessOutputKind.Text).Select(o => o.Text))
        : "";
}

// Plays a game with no UI: a command goes in, and that turn's plain text comes back, along with
// any menu or question the game is now waiting on. Waits, pauses and synchronous sounds are
// advanced automatically (except waits for a key with HeadlessOptions.KeyWaits), and SetTimeout
// timers that come due are drained after every step, so a step returns once the game is waiting for
// the player again.
//
// SendAsync, AnswerMenuAsync and AnswerQuestionAsync are what a player could do. Tick, SendEvent,
// Assert and Evaluate reach past that - an agent playing the game should not be given them.
public sealed partial class HeadlessSession
{
    public const int DefaultSeed = 1234;

    private readonly GameData _gameData;
    private readonly int _seed;
    private readonly HeadlessOptions _options;

    // The game's output so far as HTML, which a save keeps so that loading it shows where the
    // player was, as a browser player's save does.
    private readonly StringBuilder _outputHtml = new();

    // While a loaded game prints what the player has already seen (HeadlessOptions.ShowLoadedOutput).
    private bool _hideText;

    // _world is the same game as _game for Quest 5 and later, and null for a Quest 1–4 game, which
    // V4Game plays. All three are replaced when the game restarts.
    private IGame _game = null!;
    private WorldModel? _world;
    private HeadlessPlayer _player = null!;
    private bool _finished;
    private List<HeadlessOutput> _output = [];
    private int _pendingTick;

    // Whether the last text the game printed left its line unfinished.
    private bool _midLine;
    private List<ListData> _exits = [];
    private List<ListData> _objects = [];
    private List<ListData> _inventory = [];

    // Each object pane's objects by its ID, as the engine last raised them.
    private Dictionary<string, List<ListData>> _objectPanes = [];

    private HeadlessSession(GameData gameData, int seed, HeadlessOptions options)
    {
        _gameData = gameData;
        _seed = seed;
        _options = options;
    }

    // Every chunk of output as it is produced, including any from Assert/Evaluate, which return
    // no HeadlessStep.
    public event Action<HeadlessOutput>? OutputWritten;

    // The opening text, up to the first point the game waits for the player.
    public HeadlessStep Opening { get; private set; } = null!;

    public MenuData? PendingMenu => _player.PendingMenu;
    public string? PendingQuestion => _player.PendingQuestion;
    public bool PendingQuestionInline => _player.PendingQuestionInline;
    public bool PendingWait => _options.KeyWaits && !Finished && _player is { IsWaiting: true, IsKeyWait: true };
    public GameState State => _world?.State ?? (_finished ? GameState.Finished : GameState.Running);
    public bool Finished => State == GameState.Finished;

    // With HeadlessOptions.Transcripts: whether the game wants a transcript kept, and the name the
    // player gave it, if any. Core turns a loaded game's transcript back on without its name, which
    // the game keeps in game.transcriptname.
    public bool TranscriptOn => _player.TranscriptOn;
    public string? TranscriptName => _player.TranscriptName ?? _world?.Game.Fields.GetString("transcriptname");

    // Turns the transcript on under this name, without the game printing anything, for a host that
    // was already keeping one when it loaded a save. The game is told as Core's EnableTranscript
    // would, so "transcript off" works afterwards.
    public void ContinueTranscript(string name)
    {
        _player.TranscriptOn = true;
        _player.TranscriptName = name;
        _world?.Game.Fields.Set("savetranscript", true);
        _world?.Game.Fields.Set("transcriptname", name);
    }

    // What a saved game of this one is usually called: .quest-save, or .qsg for Quest 1–4.
    public string SaveExtension => _world != null ? ".quest-save" : ".qsg";

    // The underlying game, for privileged inspection such as IGameDebug.GetObjects.
    public IGameDebug Game => (IGameDebug) _game;

    // saveData is a saved game of this one to carry on from: a .quest-save, or a .qsg for Quest 1–4.
    public static async Task<HeadlessSession> StartAsync(GameData gameData, int seed = DefaultSeed,
        Action<HeadlessOutput>? onOutput = null, HeadlessOptions? options = null, byte[]? saveData = null)
    {
        var session = new HeadlessSession(gameData, seed, options ?? new HeadlessOptions());
        if (onOutput != null)
        {
            session.OutputWritten += onOutput;
        }

        await session.LoadAsync(saveData);
        // Before ASL 540, a loaded game prints its earlier output again as it begins, as if it were new.
        session._hideText = saveData != null && !session._options.ShowLoadedOutput
            && session._world is { Version: < WorldModelVersion.v540 };
        session.Opening = await session.RunStepAsync(async () =>
        {
            await session.BeginAsync();
            session._hideText = false;
        });
        return session;
    }

    // Loads a fresh copy of the game, or a saved game of it, with a fresh player, ready to Begin.
    private async Task LoadAsync(byte[]? saveData = null)
    {
        // Loading reads the game's stream to the end, so each load, the first and every restart,
        // gets its own.
        var gameData = _gameData.Reopen();
        var save = saveData == null ? null : new MemoryStream(saveData);
        var game = GameLauncher.IsQuest4File(gameData.Filename)
            ? (IGame) new V4Game(gameData, save)
            : new WorldModel(gameData, save);
        game.SetRandomSeed(_seed);
        // A game left behind by a restart is never run again, but ignore it all the same.
        game.LogError += ex =>
        {
            if (game == _game)
            {
                Write(new HeadlessOutput(HeadlessOutputKind.Error, ex.Message));
            }
        };
        game.PrintText += html => // output path for Quest 1–4 and ASL < v540
        {
            if (game == _game && !_hideText)
            {
                WriteHtml(html);
            }
        };
        game.RequestNextTimerTick += seconds =>
        {
            if (game == _game)
            {
                _pendingTick = seconds;
            }
        };
        game.UpdateList += (listType, items) =>
        {
            if (game == _game)
            {
                OnUpdateList(listType, items);
            }
        };
        game.UpdatePaneList += (paneId, items) =>
        {
            if (game == _game)
            {
                _objectPanes[paneId] = items;
            }
        };
        game.Finished += () =>
        {
            if (game == _game)
            {
                _finished = true;
            }
        };

        var player = new HeadlessPlayer(
            html =>
            {
                if (game == _game)
                {
                    WriteHtml(html);
                }
            },
            () =>
            {
                if (game == _game)
                {
                    _midLine = false;
                    Write(new HeadlessOutput(HeadlessOutputKind.ClearScreen, ""));
                }
            },
            html =>
            {
                if (game == _game && _options.ShowLoadedOutput)
                {
                    ShowLoadedOutput(html);
                }
                else if (game == _game)
                {
                    _outputHtml.Clear().Append(html);
                }
            },
            _options);

        _game = game;
        _world = game as WorldModel;
        _outputHtml.Clear();
        _player = player;
        _finished = false;
        _pendingTick = 0;
        _midLine = false;
        _exits = [];
        _objects = [];
        _inventory = [];
        _objectPanes = [];

        if (!await game.Initialise(player))
        {
            throw new InvalidOperationException(saveData == null
                ? $"Game '{_gameData.GameId}' failed to load: {string.Join("; ", game.Errors)}"
                : $"The saved game couldn't be loaded into '{_gameData.GameId}': {string.Join("; ", game.Errors)}");
        }
    }

    // Returns once the game's start has finished or is waiting on the player, whichever is first,
    // like WasmPlayerBridge.Begin. A Quest 4 game's Begin() doesn't return until its start script
    // has finished, so awaiting it would never reach AutoAdvanceAsync to answer a "press a key" in
    // the start script or the intro text.
    private async Task BeginAsync()
    {
        var suspended = new TaskCompletionSource();
        void OnSuspended() => suspended.TrySetResult();
        _game.TurnSuspended += OnSuspended;
        try
        {
            var begin = _game.Begin();
            if (await Task.WhenAny(begin, suspended.Task) == begin)
            {
                await begin;
            }
        }
        finally
        {
            _game.TurnSuspended -= OnSuspended;
        }
    }

    // Input as a player would type it: the answer to a pending menu or question, or else a command.
    // A menu answer may be an option's key, its text, or its 1-based number; a question answer is
    // yes if it is "yes", "y", "true" or "1". An answer that matches no menu option cancels the menu
    // if it can be cancelled, and otherwise does nothing, leaving the menu pending.
    public Task<HeadlessStep> SendAsync(string input)
    {
        if (PendingMenu != null)
        {
            return AnswerMenuAsync(input);
        }

        if (PendingQuestion != null)
        {
            return AnswerQuestionAsync(input.Trim().ToLowerInvariant() is "yes" or "y" or "true" or "1");
        }

        return SendCommandAsync(input);
    }

    public Task<HeadlessStep> SendCommandAsync(string command) =>
        RunStepAsync(() => _game.SendCommand(command));

    public Task<HeadlessStep> AnswerMenuAsync(string choice)
    {
        var menu = PendingMenu ?? throw new InvalidOperationException("No menu is pending.");
        var key = ResolveMenuKey(menu, choice);
        if (key == null && !menu.AllowCancel)
        {
            // Cancelling a menu that can't be cancelled leaves its script waiting forever. A player
            // can't do it either: the engine ignores anything but an option while such a menu is up.
            return Task.FromResult(CurrentStep([]));
        }

        _player.PendingMenu = null;
        return RunStepAsync(() => _game.SetMenuResponse(key));
    }

    // Dismisses a menu that can be cancelled, as the player's Cancel does.
    public Task<HeadlessStep> CancelMenuAsync()
    {
        var menu = PendingMenu ?? throw new InvalidOperationException("No menu is pending.");
        if (!menu.AllowCancel)
        {
            throw new InvalidOperationException("The menu can't be cancelled.");
        }

        _player.PendingMenu = null;
        return RunStepAsync(() => _game.SetMenuResponse(null));
    }

    public Task<HeadlessStep> AnswerQuestionAsync(bool answer)
    {
        if (PendingQuestion == null)
        {
            throw new InvalidOperationException("No question is pending.");
        }

        _player.PendingQuestion = null;
        return RunStepAsync(() => _game.SetQuestionResponse(answer));
    }

    // Carries on from a wait for a key press, which only HeadlessOptions.KeyWaits leaves pending. The
    // step can end at another one.
    public Task<HeadlessStep> FinishWaitAsync()
    {
        if (!PendingWait)
        {
            throw new InvalidOperationException("No wait is pending.");
        }

        _player.IsWaiting = false;
        return RunStepAsync(() => _game.FinishWait());
    }

    // The game as it is now, as a browser player saves it: a .quest-save's XML, or for a Quest 1–4
    // game a .qsg. StartAsync's saveData carries on from it.
    public Task<byte[]> SaveAsync() => _game.SaveAsync(_outputHtml.ToString());

    // Advances the game clock, firing any timers that come due - the stand-in for a browser
    // player's one-second interval, for games gated on real-time timers. SetTimeout timers are
    // already drained after every step.
    public Task<HeadlessStep> TickAsync(int seconds) =>
        RunStepAsync(async () =>
        {
            _pendingTick = 0;
            if (_world != null)
            {
                await _world.Tick(seconds);
                return;
            }

            // A Quest 1–4 timer skips the first tick after it's turned on, however long that tick is,
            // so a single Tick(seconds) would never fire it. Tick a second at a time, as a browser
            // player does, stopping at anything the player has to answer.
            for (var i = 0; i < seconds && !Finished && !PendingWait && PendingMenu == null && PendingQuestion == null; i++)
            {
                await TickGameAsync(1);
                await AutoAdvanceAsync();
            }
        });

    // Fires an event a game's own JavaScript would normally send with ASLEvent.
    public Task<HeadlessStep> SendEventAsync(string eventName, string param) =>
        RunStepAsync(() => _game.SendEvent(eventName, param));

    // For a Quest 1–4 game the expression is a condition in that syntax, such as "got <lamp>".
    public Task<bool> AssertAsync(string expression) => Game.AssertAsync(expression);

    // An assert, with what the game printed or logged while evaluating it. A script error in a
    // function the expression calls makes the call return null rather than throw, so the error is
    // often the only sign of why an assert failed.
    internal Task<(bool Passed, IReadOnlyList<HeadlessOutput> Output)> AssertWithOutputAsync(string expression) =>
        CaptureAsync(() => Game.AssertAsync(expression));

    // The expression's value. Anything the game prints or logs while evaluating it is left for the
    // next step's output; EvaluateWithOutputAsync returns it with the value instead.
    public Task<object?> EvaluateAsync(string expression) => World.EvaluateAsync(expression);

    public async Task<HeadlessEvaluation> EvaluateWithOutputAsync(string expression)
    {
        var (value, output) = await CaptureAsync(() => World.EvaluateAsync(expression));
        return new HeadlessEvaluation(value, output);
    }

    private WorldModel World => _world ?? throw new NotSupportedException(
        "Games from Quest 4 and earlier can't evaluate expressions. Use assert with a condition in their syntax, such as \"got <lamp>\", instead.");

    // Runs action and takes the output it produced, so it comes back with the result instead of
    // turning up in the next step's output.
    private async Task<(T Result, IReadOnlyList<HeadlessOutput> Output)> CaptureAsync<T>(Func<Task<T>> action)
    {
        var start = _output.Count;
        var result = await action();
        var output = _output.GetRange(start, _output.Count - start);
        _output.RemoveRange(start, output.Count);
        return (result, output);
    }

    // V4Game's Tick doesn't return until a prompt one of its timers opens has been answered, which
    // only the caller can do once this returns.
    private Task TickGameAsync(int seconds) =>
        _world?.Tick(seconds) ?? Game.TickUntilSuspended(seconds);

    private async Task<HeadlessStep> RunStepAsync(Func<Task> action)
    {
        if (Finished)
        {
            throw new InvalidOperationException("The game has finished.");
        }

        if (PendingWait)
        {
            throw new InvalidOperationException("The game is waiting for a key press.");
        }

        await action();
        await AutoAdvanceAsync();
        await DrainTimersAsync();

        // The same game data and seed, so a restart begins exactly as the session did, as it would
        // in a browser player.
        var restarted = false;
        if (_player.RestartRequested)
        {
            restarted = true;
            await LoadAsync();
            await BeginAsync();
            await AutoAdvanceAsync();
            await DrainTimersAsync();
        }

        // Taken here rather than cleared before the action, so errors logged while the game loads
        // land in Opening.
        var output = _output;
        _output = [];
        return CurrentStep(output, restarted);
    }

    private HeadlessStep CurrentStep(IReadOnlyList<HeadlessOutput> output, bool restarted = false)
    {
        var saveRequested = false;
        var transcriptViewRequested = false;
        if (!PendingWait)
        {
            saveRequested = _player.SaveRequested;
            transcriptViewRequested = _player.TranscriptViewRequested;
            _player.SaveRequested = false;
            _player.TranscriptViewRequested = false;
        }

        // The objects list includes the exits too; a browser player draws those in the compass.
        var exitKeys = _exits.Select(ListKey).ToHashSet();
        // Quest 1–4 games have only the one setting, for all the panes.
        var panesVisible = _world?.Game.Fields.GetAsType<bool>("showpanes") ?? _player.PanesVisible;
        return new HeadlessStep
        {
            Output = output,
            PendingMenu = PendingMenu,
            PendingQuestion = PendingQuestion,
            PendingQuestionInline = PendingQuestionInline,
            PendingWait = PendingWait,
            Finished = Finished,
            Restarted = restarted,
            SaveRequested = saveRequested,
            TranscriptViewRequested = transcriptViewRequested,
            Exits = DisplayNames(_exits),
            Objects = DisplayNames(_objects.Where(o => !exitKeys.Contains(ListKey(o)))),
            Inventory = DisplayNames(_inventory),
            Status = _player.Status,
            PinnedStatus = _player.PinnedStatus,
            StatusPaneVisible = panesVisible && _world?.Game.Fields.GetAsType<bool>("turnoffstatus") != true,
            ObjectPanes = ObjectPanes(),
            PanesVisible = panesVisible,
            CompassVisible = panesVisible && _world?.Game.Fields.GetAsType<bool>("turnoffcompass") != true
        };
    }

    private void OnUpdateList(ListType listType, List<ListData> items)
    {
        switch (listType)
        {
            case ListType.ExitsList:
                _exits = items;
                break;
            case ListType.ObjectsList:
                _objects = items;
                break;
            case ListType.InventoryList:
                _inventory = items;
                break;
        }
    }

    // Only Quest 5 and later games have object panes. AddObjectPane keeps them in game.objectpanes,
    // and AddPane keeps every pane's title in game.custompanes, in the order the player shows them;
    // SetPaneVisible keeps the hidden ones in game.hiddenparts. A pane whose function has failed
    // still shows, empty, as it does in a browser player, though the engine never raised its list.
    private List<HeadlessObjectPane> ObjectPanes()
    {
        if (_world?.Game.Fields.Get("objectpanes") is not IDictionary<string, string> { Count: > 0 } objectPanes
            || _world.Game.Fields.Get("custompanes") is not IDictionary<string, string> titles)
        {
            return [];
        }

        var hidden = _world.Game.Fields.Get("hiddenparts") is QuestList<string> parts ? parts : [];
        return titles
            .Where(p => objectPanes.ContainsKey(p.Key) && !hidden.Contains(p.Key))
            .Select(p => new HeadlessObjectPane(p.Key, PaneTitle(p.Key, p.Value),
                DisplayNames(_objectPanes.GetValueOrDefault(p.Key) ?? [])))
            .ToList();
    }

    // A pane's title on one line, or its ID if it has none.
    private static string PaneTitle(string id, string html)
    {
        var title = WhitespaceRegex().Replace(HtmlToText(html), " ").Trim();
        return title.Length > 0 ? title : id;
    }

    [GeneratedRegex(@"\s+")]
    private static partial Regex WhitespaceRegex();

    // Quest 1–4 list items have no element id, only a name.
    private static string ListKey(ListData item) => item.ElementId ?? "name:" + item.ElementName;

    // A game's GetListDisplayAlias can return null, despite ListData.Text's type.
    private static List<string> DisplayNames(IEnumerable<ListData> items) =>
        items.Select(i => HtmlToText((string?) i.Text ?? i.ElementName ?? ""))
            .Where(name => name.Length > 0)
            .ToList();

    private async Task AutoAdvanceAsync()
    {
        while (!Finished && ((_player.IsWaiting && !PendingWait) || _player.IsPausing))
        {
            if (_player.IsWaiting && !PendingWait)
            {
                _player.IsWaiting = false;
                await _game.FinishWait();
            }

            if (_player.IsPausing)
            {
                _player.IsPausing = false;
                await _game.FinishPause();
            }
        }
    }

    private bool HasPendingTimeout() =>
        _world != null && _world.Elements.GetElements(ElementType.Timer)
            .Any(t => t.Name.StartsWith("timeout", StringComparison.Ordinal) && t.Fields.GetAsType<bool>("enabled"));

    // SetTimeout creates "timeout*" timers. Fire them until none are left, so a step's delayed
    // text arrives with the step. Other timers only run on TickAsync.
    private async Task DrainTimersAsync()
    {
        var guard = 0;
        while (!Finished && !PendingWait && guard++ < 500 && HasPendingTimeout())
        {
            var seconds = _pendingTick;
            _pendingTick = 0;
            await TickGameAsync(seconds > 0 ? seconds : 1);
            await AutoAdvanceAsync();
        }
    }

    private void WriteHtml(string html)
    {
        // PrintText (Quest 1–4 and ASL < v540) wraps each piece of text in <output>, which ends
        // with a line break unless it's <output nobr="true">. Text from JS.addText (v540+) carries
        // its own <br/> instead.
        var output = OutputElementRegex().Match(html);
        if (output.Success)
        {
            html = output.Groups["nobr"].Success ? output.Groups["text"].Value : output.Groups["text"].Value + "<br/>";
        }

        _outputHtml.Append(html);
        var text = HtmlToText(html, ref _midLine);
        if (text.Length > 0)
        {
            Write(new HeadlessOutput(HeadlessOutputKind.Text, text));
        }
    }

    // A loaded save replays the output the player had seen. Only the end of it is shown, from the
    // last command that printed anything, so the player sees where they were without the whole
    // game scrolling past: usually the save command itself prints nothing.
    private void ShowLoadedOutput(string html)
    {
        _outputHtml.Clear().Append(html);
        // A line of a table can start with "> " without being a command.
        var lines = Normalise(HtmlToText(BlockEndRegex().Replace(html, "$0<br/>"), midLine: false, markTables: true))
            .TrimEnd('\n').Split('\n');
        var last = lines.Length;
        do
        {
            last = Array.FindLastIndex(lines, last - 1, l => l.StartsWith("> ", StringComparison.Ordinal));
        } while (last > 0 && lines.Skip(last + 1).All(l => l.Length == 0 || l.StartsWith("> ", StringComparison.Ordinal)));

        var text = string.Join('\n', lines.Skip(Math.Max(last, 0))).Replace(TableLine.ToString(), "");
        if (text.Trim().Length > 0)
        {
            Write(new HeadlessOutput(HeadlessOutputKind.Text, text + "\n"));
        }
    }

    // A browser player's output is in <div>s and <p>s, which end lines without a <br/>.
    [GeneratedRegex("</(div|p)>", RegexOptions.IgnoreCase)]
    private static partial Regex BlockEndRegex();

    private void Write(HeadlessOutput output)
    {
        _output.Add(output);
        OutputWritten?.Invoke(output);
    }

    private static string? ResolveMenuKey(MenuData menu, string choice)
    {
        if (menu.Options.ContainsKey(choice))
        {
            return choice;
        }

        foreach (var option in menu.Options)
        {
            if (string.Equals(option.Value, choice, StringComparison.OrdinalIgnoreCase))
            {
                return option.Key;
            }
        }

        if (int.TryParse(choice, out var n) && n >= 1 && n <= menu.Options.Count)
        {
            return menu.Options.Keys.ElementAt(n - 1);
        }

        return null;
    }

    [GeneratedRegex("""^<output(?<nobr> nobr="true")?>(?<text>.*)</output>$""", RegexOptions.Singleline)]
    private static partial Regex OutputElementRegex();

    // Output chunks joined as the game wrote them: a chunk only ends a line if its text ends with
    // a line break, as in a browser player, so OutputTextNoBr and msg's nobr run on.
    public static string JoinText(IEnumerable<string> chunks) => Normalise(string.Concat(chunks));

    // Strips the constrained HTML Quest emits down to plain text. A picture becomes a marker
    // saying what it shows, so a player in a terminal knows it's there: its alt text if it has
    // some, or else its file name. A picture with alt="" is decorative and is left out. Each row of
    // a table goes on its own line.
    public static string HtmlToText(string html) => HtmlToText(html, midLine: false);

    // The text of one piece of output after another. midLine says whether the text before it left
    // its line unfinished, which a table that comes next ends, and is updated for the piece after.
    internal static string HtmlToText(string html, ref bool midLine)
    {
        var text = HtmlToText(html, midLine);
        if (text.Length > 0)
        {
            midLine = text[^1] != '\n';
        }

        return text;
    }

    // With markTables, each line of a table starts with TableLine.
    private static string HtmlToText(string html, bool midLine, bool markTables = false)
    {
        var text = ImgTagRegex().Replace(html, m => PictureMarker(m.Value));
        var hasTable = text.Contains("<table", StringComparison.OrdinalIgnoreCase);
        if (hasTable)
        {
            // Not shown by a browser: comments, which can have a table in them, and the line breaks
            // and indentation of the table's own HTML.
            text = Regex.Replace(text, "<!--.*?-->", "", RegexOptions.Singleline);
            text = SpaceAroundTableTagRegex().Replace(text, "${tag}");
        }

        text = Regex.Replace(text, "<br\\s*/?>", "\n");
        // TablesToLines takes out the other tags too, before it joins the cells: a stray < in one cell
        // and > in another aren't a tag.
        text = hasTable ? TablesToLines(text, midLine, markTables) : Regex.Replace(text, "<[^>]+>", "");
        return WebUtility.HtmlDecode(text);
    }

    // Replaces the tags of tables with line breaks between rows and spaces between cells. Only
    // whitespace, as recorded walkthrough output is compared with its whitespace collapsed
    // (WalkthroughOutput): the layout can change without every recorded table differing.
    private static string TablesToLines(string html, bool midLine, bool markTables)
    {
        var result = new StringBuilder();
        var position = 0;
        var lineBreak = false;
        var cells = 0;
        var depth = 0;
        foreach (Match match in TableTagRegex().Matches(html))
        {
            AppendText(html[position..match.Index]);
            position = match.Index + match.Length;
            if (match.Groups["table"].Success)
            {
                depth += match.Groups["end"].Success ? -1 : 1;
            }

            if (!match.Groups["cell"].Success)
            {
                lineBreak = true;
                cells = 0;
            }
            else if (!match.Groups["end"].Success)
            {
                cells++;
            }
        }

        AppendText(html[position..]);
        if (lineBreak && result.Length > 0 && result[^1] != '\n')
        {
            result.Append('\n');
        }

        return result.ToString();

        void AppendText(string text)
        {
            // Other tags, such as a cell's <b> or the end of a <span> around the table, take no space.
            text = Regex.Replace(text, "<[^>]+>", "");
            if (text.Length == 0)
            {
                return;
            }

            if (lineBreak && (result.Length > 0 ? result[^1] != '\n' : midLine) && !text.StartsWith('\n'))
            {
                result.Append('\n');
            }

            if (markTables && depth > 0)
            {
                text = text.Replace("\n", "\n" + TableLine);
                if (result.Length == 0 || result[^1] == '\n')
                {
                    result.Append(TableLine);
                }
            }

            // Two spaces for each cell before this one that hasn't had them yet, so an empty cell
            // still leaves a gap.
            if (cells > 0)
            {
                result.Append(' ', 2 * (lineBreak ? cells - 1 : cells));
            }

            lineBreak = false;
            cells = 0;
            result.Append(text);
        }
    }

    // A private use character, so it isn't in a game's own text.
    private const char TableLine = '\uE000';

    private const string TableTagPattern =
        """<(?<end>/)?(?:(?<cell>td|th)|(?<table>table)|caption|colgroup|col|thead|tbody|tfoot|tr)(?=[\s/>])(?:"[^"]*"|'[^']*'|[^>"'])*>""";

    [GeneratedRegex(TableTagPattern, RegexOptions.IgnoreCase)]
    private static partial Regex TableTagRegex();

    [GeneratedRegex(@"\s*(?<tag>" + TableTagPattern + @")\s*", RegexOptions.IgnoreCase)]
    private static partial Regex SpaceAroundTableTagRegex();

    private static string PictureMarker(string tag)
    {
        var alt = ImgAttributeRegex("alt").Match(tag);
        if (alt.Success)
        {
            var altText = WebUtility.HtmlDecode(alt.Groups["value"].Value).Trim();
            return altText.Length > 0 ? $"[Picture: {WebUtility.HtmlEncode(altText)}]" : "";
        }

        var src = ImgAttributeRegex("src").Match(tag);
        if (!src.Success || src.Groups["value"].Value.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
        {
            return "[Picture]";
        }

        // The file name without any path, query string or fragment, which a URL from the host may
        // carry.
        var path = WebUtility.HtmlDecode(src.Groups["value"].Value).Split('?', '#')[0];
        var name = Uri.UnescapeDataString(path[(path.LastIndexOfAny(['/', '\\']) + 1)..]);
        return name.Length > 0 ? $"[Picture: {WebUtility.HtmlEncode(name)}]" : "[Picture]";
    }

    [GeneratedRegex("""<img\b(?:"[^"]*"|'[^']*'|[^>"'])*>""", RegexOptions.IgnoreCase)]
    private static partial Regex ImgTagRegex();

    private static Regex ImgAttributeRegex(string name) =>
        new($"""\s{name}\s*=\s*(?:"(?<value>[^"]*)"|'(?<value>[^']*)'|(?<value>[^\s>"']+))""", RegexOptions.IgnoreCase);

    // Stable for diffing: strips trailing whitespace from each line, collapses runs of blank lines
    // to one, and ends with a single newline.
    public static string Normalise(string text)
    {
        var result = new StringBuilder();
        var blank = 0;
        foreach (var line in text.Replace("\r\n", "\n").Split('\n').Select(l => l.TrimEnd()))
        {
            if (line.Length == 0)
            {
                blank++;
                if (blank > 1)
                {
                    continue;
                }
            }
            else
            {
                blank = 0;
            }

            result.Append(line).Append('\n');
        }

        return result.ToString().Trim('\n') + "\n";
    }
}
