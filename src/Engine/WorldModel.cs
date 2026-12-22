using System.Collections.ObjectModel;
using System.Diagnostics;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using QuestViva.Common;
using QuestViva.Engine.Functions;
using QuestViva.Engine.GameLoader;
using QuestViva.Engine.Scripts;

namespace QuestViva.Engine;

public partial class WorldModel : IGame, IGameDebug
{
    private static readonly Dictionary<string, Type> TypeNamesToTypes = new()
    {
        {"string", typeof(string)},
        {"script", typeof(IScript)},
        {"boolean", typeof(bool)},
        {"int", typeof(int)},
        {"double", typeof(double)},
        {"object", typeof(Element)},
        {"stringlist", typeof(QuestList<string>)},
        {"objectlist", typeof(QuestList<Element>)},
        {"stringdictionary", typeof(QuestDictionary<string>)},
        {"objectdictionary", typeof(QuestDictionary<Element>)},
        {"scriptdictionary", typeof(QuestDictionary<IScript>)},
        {"dictionary", typeof(QuestDictionary<object>)},
        {"list", typeof(QuestList<object>)}
    };

    private static readonly Dictionary<Type, string> TypesToTypeNames = [];
    private readonly List<string> _attributeNames = [];
    private readonly Dictionary<string, ElementType> _debuggerElementTypes = [];
    private readonly Dictionary<string, ObjectType> _debuggerObjectTypes = [];
    private readonly Dictionary<ElementType, IElementFactory> _elementFactories = [];
    private readonly GameData? _gameData;
    private readonly Dictionary<string, int> _nextUniqueId = [];
    private readonly Stream? _saveData;

    internal bool _commandOverride;

    private LegacyOutputLogger? _legacyOutputLogger;

    private bool _loadedFromSaved;
    private IPlayer? _playerUi;

    private GameSaver? _saver;
    private TimerRunner? _timerRunner;

    // Guards against re-entering the engine while the initial InitInterface/
    // StartGame sequence (kicked off by BeginAsync but not yet complete) is
    // still running. Games can trigger this via a JS-raised event mid-startup
    // (e.g. a device-detection script that calls ASLEvent(...), which schedules
    // a real `setTimeout` a few ms out) — WasmPlayer's cooperative single-
    // threaded scheduling lets that fire and call back into SendEvent/Tick
    // while, say, InitVerbsList hasn't run yet. Blazor Server's synchronization
    // context doesn't allow that interleaving, which is why this only bites
    // WasmPlayer. Tick can just be dropped (Begin() reschedules the next one
    // itself); SendEvent has real one-time semantics so it's queued in
    // _deferredEvents and replayed once Begin() completes instead.
    private bool _beginInProgress;
    private readonly Queue<(string eventName, string param)> _deferredEvents = new();

    internal TaskCompletionSource? _waitTcs;
    internal TaskCompletionSource<string?>? _menuTcs;
    internal TaskCompletionSource<bool>? _questionTcs;
    internal TaskCompletionSource<string>? _commandInputTcs;
    internal TaskCompletionSource? _pauseTcs;
    private TaskCompletionSource _turnSuspendedTcs = new();

    // The menu/question currently rendered inline in the transcript, if any - see
    // ShowInlinePromptAsync. Only ever set for v600+ games; earlier ones keep going through
    // PlayerUi.ShowMenu/ShowQuestion's dialog, where the player has no way to type at all.
    private InlinePrompt? _inlinePrompt;

    // The command the player typed to dismiss a cancellable inline prompt, held back until the
    // script the prompt resumes has finished the turn - see SendCommand.
    private (string Command, IDictionary<string, string> Metadata)? _cancellingCommand;

    // Every prompt (wait/menu/ask/get input) reuses a single TCS field, replacing it each time
    // it's shown. If a new prompt is triggered before a previous one resolves (e.g. via 'on ready'
    // reentrancy), the old field gets silently overwritten and whatever was awaiting it - along
    // with its _scriptExecutionDepth increment - is orphaned forever, permanently wedging the
    // depth guard for the rest of the session. Cancelling the outgoing TCS before replacing it
    // ensures every prompt is resolved one way or another; callers already handle
    // OperationCanceledException from these awaits (see FinishGame, which does the same thing).
    internal static TaskCompletionSource BeginPrompt(ref TaskCompletionSource? field)
    {
        field?.TrySetCanceled();
        return field = new TaskCompletionSource();
    }

    internal static TaskCompletionSource<T> BeginPrompt<T>(ref TaskCompletionSource<T>? field)
    {
        field?.TrySetCanceled();
        return field = new TaskCompletionSource<T>();
    }

    // Tracks show menu / ask / get input callbacks that fire-and-forget their response handling.
    // Stays elevated for the whole span from Begin (suspension starts) through the matching End
    // (the resumed callback script, if any, has finished running), so it only returns to zero at
    // the true end of a turn - which is what makes it the right trigger for turn-pending
    // reporting, for FinishTurn deferral, and for flushing _deferredOnReadyQueue. See
    // _awaitingResolutionCount below for the narrower count that decides, at registration time,
    // whether an 'on ready' has to be deferred in the first place.
    private int _pendingCallbackCount;

    // 'on ready' scripts registered while a wait/get input/ask/show menu was genuinely dormant.
    // This is the direct equivalent of Quest 5.10.2's CallbackManager.m_onReadyCallbacks: there,
    // AddOnReady queues whenever m_callbacks.AnyOutstanding(), and the queue is flushed in exactly
    // one place - TryRunOnFinallyScripts, reached from TryFinishTurn at the end of
    // RunCallbackAndFinishTurn, i.e. once per resolved suspension, after that suspension's whole
    // callback script has run. See FlushDeferredOnReadyQueueAsync.
    private readonly List<(IScript Script, Context Context)> _deferredOnReadyQueue = [];

    // 'on ready' scripts encountered *inside* another 'on ready' callback while nothing was
    // dormant. Quest 5 simply recursed into these on the spot; Viva queues them instead, to avoid
    // a native stack overflow on deeply nested chains (#1779) - so they are a trampoline, not a
    // deferral. They belong to the on-ready chain currently executing and run at the end of it
    // (see RunNestedOnReadyQueueAsync), long before the turn boundary that flushes
    // _deferredOnReadyQueue. Keeping the two apart is what stops a stale item queued back when an
    // older suspension was dormant from being dragged forward into the middle of an unrelated
    // cascade (#2179).
    private readonly List<(IScript Script, Context Context)> _nestedOnReadyQueue = [];

    // Counts wait/get input/ask/show menu suspensions that are still genuinely dormant - awaiting
    // a real external event (player keypress, response, menu choice) - as opposed to
    // _pendingCallbackCount, which stays elevated through the resumed callback's own synchronous
    // execution too. 'on ready' only needs to defer while something is genuinely dormant: once a
    // suspension resolves and its callback starts running, an 'on ready' triggered from inside it
    // (e.g. a MoveObject that fires changedparent -> OnEnterRoom -> 'on ready') should run
    // immediately, matching Quest 5's fully-synchronous 'on ready' - not queue behind whatever the
    // callback's own script goes on to do next, which is what let a second MoveObject in the same
    // wait{} callback run before the first one's on-ready (room map placement) had a chance to,
    // leaving the second room's coordinates unset (#2176). Each Begin increments this alongside
    // _pendingCallbackCount; call SignalCallbackResolving() exactly once, right when a suspension's
    // own callback is about to run (or is skipped, e.g. on cancellation), to bring it back down -
    // EndPendingCallbackAsync deliberately leaves it alone.
    private int _awaitingResolutionCount;

    // Set when a pre-v580 command's (or event's) automatic FinishTurn call is pushed past a
    // wait/ask/get input/show menu it triggered - see HandleCommandAsyncInternal. Real Quest 5
    // has the equivalent check (m_callbacks.AnyOutstanding()) inline in its own TryFinishTurn;
    // ported here as a deferred flag instead, discharged from EndPendingCallbackAsync once
    // _pendingCallbackCount actually returns to zero (so a wait nested inside another wait's
    // callback correctly holds the deferral open until both have resolved, not just the first).
    private bool _finishTurnDeferred;

    private async Task RunDeferredFinishTurnAsync()
    {
        if (!_finishTurnDeferred) return;
        _finishTurnDeferred = false;
        await TryFinishTurnAsync();
        if (State != GameState.Finished)
        {
            await UpdateListsAsync();
        }
    }

    // Guards FlushDeferredOnReadyQueueAsync against re-entry: a flushed script can itself run a
    // Begin/EndPendingCallback pair (a directly-run 'on ready', a synchronous "play sound", or the
    // GetInput()/Ask()/ShowMenu() expression forms), and that inner End can see
    // _pendingCallbackCount back at zero and try to start a second flush from within the first
    // one's own call stack. When that happens the inner call must just return, leaving the outer
    // loop (still on the stack) to keep going.
    private bool _isFlushingOnReadyQueue;

    // Guards specifically against 'on ready' recursing into itself (AddOnReady -> RunScriptAsync
    // -> nested 'on ready' -> AddOnReady -> ...), which is what actually risks a native stack
    // overflow for deeply-nested 'on ready' chains (see #1779). This is deliberately separate from
    // _pendingCallbackCount: a wait/get input/ask/show menu callback that itself calls MoveObject
    // (triggering changedparent -> OnEnterRoom -> 'on ready') is not on-ready recursion, and
    // deferring it just because _pendingCallbackCount is still elevated from the outer wait/etc.
    // means the deferred callback runs after, not before, whatever the surrounding script does
    // next - e.g. a second MoveObject in the same wait{} callback would run before the first
    // MoveObject's on-ready (map placement) had a chance to, leaving the second room unplaced.
    private bool _isRunningOnReadyCallback;

    // The context of the script running now, for a script it calls to note as its caller
    // (Context.Caller), so a runtime error can say what called the script that failed. An
    // AsyncLocal, so a script run that interleaves with another (a timer during a wait) sees its
    // own.
    private readonly AsyncLocal<Context?> _runningContext = new();

    private bool _reportingScriptError;

    // Guards against unbounded script recursion (e.g. a "changed<field>" script that sets the
    // field it's watching) blowing the stack with a StackOverflowException, which cannot be
    // caught and kills the whole process/all connected players in WebPlayer.
    private const int MaxScriptExecutionDepth = 200;
    private int _scriptExecutionDepth;

    private Walkthroughs? _walkthroughs;

    static WorldModel()
    {
        foreach (var kvp in TypeNamesToTypes)
        {
            TypesToTypeNames.Add(kvp.Value, kvp.Key);
        }
    }

    internal WorldModel()
        // ReSharper disable once IntroduceOptionalParameters.Global
        : this(null, null)
    {
    }

    public WorldModel(GameData? gameData, Stream? saveData)
    {
        ExpressionOwner = new ExpressionOwner(this);
        RegexCache = new RegexCache(() => RegexCacheFollowsPatternChanges);
        Template = new Template(this);
        InitialiseElementFactories();
        ObjectFactory = (ObjectFactory) _elementFactories[ElementType.Object];

        InitialiseDebuggerObjectTypes();
        _gameData = gameData;
        _saveData = saveData;
        Elements = new Elements();
        UndoLogger = new UndoLogger(this);
        Game = ObjectFactory.CreateObject("game", ObjectType.Game);
    }

    public Func<string, Stream?>? ResourceGetter { get; internal set; }
    public Func<IEnumerable<string>>? GetResourceNames { get; internal set; }

    internal static Dictionary<ObjectType, string> DefaultTypeNames { get; } = new()
    {
        {ObjectType.Object, "defaultobject"},
        {ObjectType.Exit, "defaultexit"},
        {ObjectType.Command, "defaultcommand"},
        {ObjectType.Game, "defaultgame"},
        {ObjectType.TurnScript, "defaultturnscript"}
    };

    public Element Game { get; }

    public ObjectFactory ObjectFactory { get; }

    public IEnumerable<Element> Objects => Elements.Objects;

    public string Filename => _gameData?.Filename ?? string.Empty;

    internal Template Template { get; }

    public UndoLogger UndoLogger { get; }

    public GameState State { get; private set; } = GameState.NotStarted;

    public Elements Elements { get; }

    // GameChecker sets this to false while it parses an edit-mode game's scripts, to parse them as
    // playing the game would.
    public bool EditMode { get; internal set; }

    // Called with every expression as it's created, for GameChecker to check them.
    internal Action<string>? ExpressionCreated { get; set; }

    // Called with every function call statement as it's created, with the function's name and how
    // many arguments it's given (counting a script argument in braces), for GameChecker.
    internal Action<string, int>? FunctionCallCreated { get; set; }

    internal ExpressionOwner ExpressionOwner { get; }

    // The game's random numbers. A saved game stores the seed and how far through it the game has got
    // (GameSaver), and loading one carries on from there (GameLoader).
    internal GameRandom Random { get; } = new();

    public int RandomSeed => Random.Seed;

    public void SetRandomSeed(int seed) => Random.Reseed(seed);

    internal IPlayer PlayerUi
    {
        get
        {
            if (_playerUi == null)
            {
                throw new Exception("Player UI not set");
            }

            return _playerUi;
        }
        private set => _playerUi = value;
    }

    public IEnumerable<string> GetAllAttributeNames => _attributeNames.AsReadOnly();

    internal RegexCache RegexCache { get; }

    // From 620, a cache entry is rebuilt when it's asked for with a different regular
    // expression, so a game that assigns a new cmd.pattern during play gets the new pattern
    // (#2373). Before 620 the first regular expression cached under an ID was kept for good, and
    // assigning cmd.pattern silently did nothing. That's C# rather than Core, so a published game
    // doesn't carry it, and gating it keeps those games playing as they did.
    private bool RegexCacheFollowsPatternChanges => Version >= WorldModelVersion.v620;

    // From 620, an object list that belongs to an attribute refuses a null as soon as it's added
    // or stored (QuestList.CheckNullAllowed), so the error points at the line that added it. Before
    // 620 the null went in, and the game failed only when it saved. That's C# rather than Core, so
    // a published game doesn't carry it, and gating it keeps those games playing until they save,
    // where ObjectListSaver refuses the save and says why.
    internal bool ObjectListsRefuseNull => Version >= WorldModelVersion.v620;

    // The version the editor saves every game as. Older Quest versions can't open a game once
    // it's saved, so the editor warns before it upgrades one.
    public const WorldModelVersion EditorSaveVersion = WorldModelVersion.v620;

    public WorldModelVersion Version { get; internal set; }

    internal string? VersionString { get; set; }

    internal IOutputLogger? OutputLogger { get; private set; }

    public int ASLVersion => int.Parse(VersionString!);

    public string? Category => Game.Fields[FieldDefinitions.Category];
    public string? Description => Game.Fields[FieldDefinitions.Description];
    public string? Cover => Game.Fields[FieldDefinitions.Cover];
    public bool IsGamebook => Game.Fields[FieldDefinitions.EditorStyle] == "gamebook";
    public string? LanguageId => Template.GetText("LanguageId", false);
    public string? GetTemplateText(string name) => Template.GetText(name, false);
    public event Action<int>? RequestNextTimerTick;
    public event PrintTextHandler? PrintText;
    public event UpdateListHandler? UpdateList;
    public event UpdatePaneListHandler? UpdatePaneList;
    public event FinishedHandler? Finished;
    public event ErrorHandler? LogError;

    // Raised after a script's error is printed as "Error running script: ...", saying where it
    // happened, for the Editor's play-test to link to.
    public event Action<RuntimeError>? RuntimeErrorPrinted;
    public event Action? TurnSuspended;

    public async Task SetMenuResponse(string? response)
    {
        await _turnSuspendedTcs.Task;
        var tcs = _menuTcs;
        if (tcs is not { Task.IsCompleted: false }) return;
        _turnSuspendedTcs = new();
        tcs?.TrySetResult(response);
        await _turnSuspendedTcs.Task;
        if (State != GameState.Finished) await UpdateListsAsync();
        SendNextTimerRequest();
    }

    public async Task<bool> Initialise(IPlayer player)
    {
        EditMode = false;
        PlayerUi = player;
        var loader = new GameLoader.GameLoader(this, GameLoader.GameLoader.LoadMode.Play);
        var result = await InitialiseInternal(loader);
        if (result)
        {
            _walkthroughs = new Walkthroughs(this);
        }

        return result;
    }

    public Task Begin() => BeginAsync();

    public Task BeginAsync()
    {
        _ = BeginInternalAsync();
        SendNextTimerRequest();
        return _turnSuspendedTcs.Task;
    }

    private async Task BeginInternalAsync()
    {
        _turnSuspendedTcs = new();
        _beginInProgress = true;
        try
        {
            _timerRunner = new TimerRunner(this, !_loadedFromSaved);
            if (Version <= WorldModelVersion.v540)
            {
                PlayerUi.Show("Panes");
                PlayerUi.Show("Location");
                PlayerUi.Show("Command");
            }

            if (Elements.ContainsKey(ElementType.Function, "InitInterface"))
            {
                await RunProcedureAsync("InitInterface");
            }

            if (!_loadedFromSaved)
            {
                if (Elements.ContainsKey(ElementType.Function, "StartGame"))
                {
                    await RunProcedureAsync("StartGame");
                }
            }

            await TryRunOnFinallyScriptsAsync();
            await UpdateListsAsync();

            if (_loadedFromSaved)
            {
                var output = Elements.GetSingle(ElementType.Output);
                if (output == null)
                {
                    await PrintAsync("Loaded saved game");
                }
                else if (Version >= WorldModelVersion.v540)
                {
                    await PlayerUi.RunScriptAsync("loadHtml", [output.Fields.GetString("html")!]);
                    await PlayerUi.RunScriptAsync("markScrollPosition", null);
                    ScrollToEnd();
                }
                else if (_legacyOutputLogger != null)
                {
                    await _legacyOutputLogger.DisplayOutputAsync(output.Fields.GetString("text"));
                }
            }

            SendNextTimerRequest();
        }
        catch (Exception ex)
        {
            LogException(ex);
            Finish();
        }
        finally
        {
            _beginInProgress = false;
            while (_deferredEvents.Count > 0)
            {
                var (eventName, param) = _deferredEvents.Dequeue();
                await SendEventCore(eventName, param);
            }

            SignalTurnSuspended();
        }
    }

    /// <summary>
    /// Sets up a player UI that has just been swapped in afresh, as restoring a save does
    /// (BeginInternalAsync): runs InitInterface, sends the lists, and puts back the output so far.
    /// Unlike a restore it doesn't reload the game, so the editor's Preview can show Interface tab
    /// changes while the game carries on where it was. Only while no turn is suspended mid-script,
    /// since the fresh UI has none of a wait's or menu's prompt.
    /// </summary>
    public async Task ReapplyInterfaceAsync(string html)
    {
        if (_beginInProgress || _pendingCallbackCount > 0) return;
        try
        {
            if (Elements.ContainsKey(ElementType.Function, "InitInterface"))
            {
                await RunProcedureAsync("InitInterface");
            }

            if (State != GameState.Finished) await UpdateListsAsync();
            await PlayerUi.RunScriptAsync("loadHtml", [html]);
            await PlayerUi.RunScriptAsync("markScrollPosition", null);
            ScrollToEnd();
        }
        catch (Exception ex)
        {
            LogException(ex);
        }

        // Tells the fresh UI the turn isn't pending, as the end of Begin does.
        SignalTurnSuspended();
        SendNextTimerRequest();
    }

    /// <summary>
    /// Sets one of the game's attributes from a value the editor sent (ReapplyInterfaceAsync):
    /// null removes the game's own value, so it inherits again. A whole number becomes a double
    /// when the attribute already is one, since JSON doesn't tell 1 from 1.0.
    /// Changing the game's starting font or text colours also forgets the ones 610 Core recorded
    /// when the game started (InitTextDefaults' uidefaults), so ReapplyInterfaceAsync records the
    /// new ones. Otherwise a text colour set in the editor would still count as the default, and a
    /// Preview in dark mode would keep the player's dark colours.
    /// </summary>
    private static readonly HashSet<string> TextDefaultAttributes =
        ["defaultforeground", "defaultlinkforeground", "defaultfont", "defaultwebfont", "defaultfontsize"];

    public void SetGameAttributeFromEditor(string name, object? value)
    {
        if (TextDefaultAttributes.Contains(name) && Game.Fields.GetAttributeNames(false).Contains("uidefaults"))
        {
            Game.Fields.RemoveField("uidefaults");
        }

        if (value == null)
        {
            if (Game.Fields.GetAttributeNames(false).Contains(name)) Game.Fields.RemoveField(name);
            return;
        }

        if (value is int i && Game.Fields.Get(name) is double)
        {
            value = (double)i;
        }

        Game.Fields.Set(name, value);
    }

    public List<string> Errors { get; private set; } = [];

    public async Task SendCommand(string command, int elapsedTime, IDictionary<string, string> metadata)
    {
        if (_timerRunner == null)
        {
            throw new Exception("Begin() has not been called");
        }

        // The input can be there while Begin() or a turn is still running, and starting this
        // command now would replace the turn signal that one is about to resolve: it would run
        // alongside it, and each later turn would be taken as over when the one before it ended.
        await _turnSuspendedTcs.Task;

        if (elapsedTime > 0)
        {
            _timerRunner.IncrementTime(elapsedTime);
            // Run any timer scripts the elapsed time triggers to completion before starting the
            // command, rather than racing them via fire-and-forget: both this and
            // HandleCommandAsyncInternal read/mutate the same Elements/Fields collections, and running
            // them concurrently can corrupt that state (observed as "Operations that change
            // non-concurrent collections must have exclusive access" on WebPlayer, where commands can
            // genuinely run on separate threads - WasmPlayer's single-threaded runtime masked this).
            await Tick(0);
        }
        else
        {
            SendNextTimerRequest();
        }

        // HandleCommandAsyncInternal sets _turnSuspendedTcs synchronously before its first real await,
        // so capturing .Task after the fire-and-forget start is safe.
        _ = HandleCommandAsyncInternal(command, metadata);

        await _turnSuspendedTcs.Task;

        // A command that dismissed a cancellable inline prompt runs as an ordinary turn of its
        // own, like CoreParser.aslx's HandleCommand does once ClearMenu has dismissed a
        // game.menucallback menu. It can't run from the intercept itself: resolving the prompt
        // resumes a suspended script that goes on to finish the original turn, so this is the
        // first safe point, once that turn is over. If the resumed script suspended again
        // instead (another menu, a wait), the game is waiting on the player once more, and the
        // command is dropped, as an option-less answer to that new prompt would be.
        if (_cancellingCommand is { } cancelling)
        {
            _cancellingCommand = null;
            if (_pendingCallbackCount == 0 && _inlinePrompt == null && !_commandOverride &&
                State != GameState.Finished)
            {
                _ = HandleCommandAsyncInternal(cancelling.Command, cancelling.Metadata);
                await _turnSuspendedTcs.Task;
            }
        }
    }

    private async Task HandleCommandAsyncInternal(string command, IDictionary<string, string> metadata)
    {
        _turnSuspendedTcs = new();
        var commandWasOverridden = false;
        try
        {
            if (_inlinePrompt != null)
            {
                // The same intercept CoreParser.aslx's HandleCommand does for game.menucallback,
                // for the C#-side equivalent: a valid option number or an option's text picks
                // that option, and anything else either dismisses a cancellable prompt or is
                // swallowed with a hint. A command that dismisses one is kept, and SendCommand
                // runs it once the resumed script has finished the turn.
                var prompt = _inlinePrompt;
                var chosen = prompt.KeyFor(command);
                if (chosen != null || prompt.AllowCancel)
                {
                    commandWasOverridden = true;
                    if (chosen == null) _cancellingCommand = (command, metadata);
                    // Take the links away before resolving, not after: resolving resumes the
                    // suspended script synchronously, and anything it goes on to print should
                    // appear below the menu it replaces, not above it. ClearMenu-before-invoke in
                    // CoreFunctions.aslx's ShowMenuResponse does the same thing for the same
                    // reason. This also clears _inlinePrompt, so a second command arriving before
                    // the resumed script settles is handled as an ordinary command rather than
                    // being swallowed by a prompt that has already been answered.
                    await EndInlinePromptAsync(answered: chosen != null);
                    prompt.Resolve(chosen);
                }

                else
                {
                    // The prompt stays up and the command is ignored, matching the ASLX form.
                    await PrintAsync("");
                    await PrintAsync(Template.GetText("PageDialogueChooseOption", false)
                                     ?? "Please choose one of the options above.");
                }
            }
            else if (!_commandOverride)
            {
                if (Version < WorldModelVersion.v520)
                {
                    await PrintAsync("");
                    await PrintAsync("> " + Utility.SafeXML(command));
                }

                await RunProcedureAsync("HandleCommand", new Parameters(new Dictionary<string, object>
                {
                    {"command", command},
                    {"metadata", new QuestDictionary<string>(metadata)}
                }), false);

                if (Version < WorldModelVersion.v580 && _pendingCallbackCount > 0)
                {
                    // A wait/ask/get input/show menu triggered by this command hasn't resolved
                    // yet - defer FinishTurn until it does (see _finishTurnDeferred), rather than
                    // running it now against state the command's own callback hasn't reached.
                    _finishTurnDeferred = true;
                }
                else
                {
                    if (Version < WorldModelVersion.v580)
                    {
                        await TryFinishTurnAsync();
                    }

                    if (State != GameState.Finished)
                    {
                        await UpdateListsAsync();
                    }
                }
            }
            else
            {
                commandWasOverridden = true;
                _commandOverride = false;
                _commandInputTcs?.TrySetResult(command);
            }
        }
        catch (Exception ex)
        {
            LogException(ex);
        }
        finally
        {
            // Send the timer request BEFORE signalling turn suspended, so that Bridge.FlushBuffer()
            // (which runs synchronously inside TrySetResult) sees the correct post-command timer state
            // rather than the stale value from Tick(0) which ran before the command script executed.
            SendNextTimerRequest();
            // When command was overridden (get input / GetInput function), the callback fires
            // asynchronously via AwaitResponseAndRunCallbackAsync, which calls SignalTurnSuspended()
            // in its own finally after the callback script runs. Signaling here would complete the
            // turn before the callback output is produced, causing it to appear only on the next turn.
            if (!commandWasOverridden) SignalTurnSuspended();
        }
    }

    public Task SendCommand(string command)
    {
        return SendCommand(command, 0, ReadOnlyDictionary<string, string>.Empty);
    }

    public Task SendEvent(string eventName, string param)
    {
        if (_beginInProgress)
        {
            _deferredEvents.Enqueue((eventName, param));
            return Task.CompletedTask;
        }

        return SendEventAndScrollAsync(eventName, param);
    }

    // As SignalIfResumedAsync, and an event that resumed nothing still scrolls to its output as
    // the end of a turn does: a ShowMenu option's response, say, which would otherwise be left
    // below the window. Quest 5 scrolled whenever the engine went back to waiting for the
    // player, events included.
    private async Task SendEventAndScrollAsync(string eventName, string param)
    {
        var turn = _turnSuspendedTcs;
        await SendEventCore(eventName, param);
        if (_turnSuspendedTcs != turn)
        {
            SignalTurnSuspended();
        }
        else if (Version >= WorldModelVersion.v540)
        {
            ScrollToEnd();
            MarkScrollPosition();
        }
    }

    private async Task SendEventCore(string eventName, string param)
    {
        Elements.TryGetValue(ElementType.Function, eventName, out var handler);

        if (handler == null)
        {
            await PrintAsync($"Error - no handler for event '{eventName}'");
            return;
        }

        // A handler that takes no parameters is called without one, rather than failing on the
        // missing parameter name.
        var paramNames = handler.Fields[FieldDefinitions.ParamNames]!;
        var parameters = paramNames.Count > 0 ? new Parameters {{(string) paramNames[0]!, param}} : null;

        await RunProcedureAsync(eventName, parameters, false);

        if (Version < WorldModelVersion.v540)
        {
            return;
        }

        if (Version < WorldModelVersion.v580 && _pendingCallbackCount > 0)
        {
            // See HandleCommandAsyncInternal - a wait/ask/get input/show menu triggered by this
            // event hasn't resolved yet, so defer FinishTurn until it does.
            _finishTurnDeferred = true;
        }
        else
        {
            if (Version < WorldModelVersion.v580)
            {
                await TryFinishTurnAsync();
            }

            if (State != GameState.Finished)
            {
                await UpdateListsAsync();
            }
        }

        SendNextTimerRequest();
    }

    public void Finish()
    {
        FinishGame();
    }

    public async Task FinishWait()
    {
        if (State == GameState.Finished) return;
        await _turnSuspendedTcs.Task;
        var tcs = _waitTcs;
        if (tcs is not { Task.IsCompleted: false }) return;
        _turnSuspendedTcs = new();
        tcs?.TrySetResult();
        await _turnSuspendedTcs.Task;
        if (State != GameState.Finished) await UpdateListsAsync();
        SendNextTimerRequest();
    }

    public async Task FinishPause()
    {
        await _turnSuspendedTcs.Task;
        var tcs = _pauseTcs;
        if (tcs is not { Task.IsCompleted: false }) return;
        _turnSuspendedTcs = new();
        tcs?.TrySetResult();
        await _turnSuspendedTcs.Task;
        if (State != GameState.Finished) await UpdateListsAsync();
        SendNextTimerRequest();
    }

    public IEnumerable<string> GetExternalScripts()
    {
        var result = new List<string>();
        foreach (var jsRef in Elements.GetElements(ElementType.Javascript))
        {
            var src = jsRef.Fields[FieldDefinitions.Src]!;
            if (Version == WorldModelVersion.v500)
            {
                // v500 games used Frame.js functions for static panel feature. This is now implemented natively
                // in Player and WebPlayer.
                if (src.Equals("frame.js", StringComparison.CurrentCultureIgnoreCase))
                {
                    continue;
                }
            }

            result.Add(src);
        }

        return result;
    }

    // TO DO: This could actually be removed now, as we can dynamically load stylesheets. Core.aslx InitInterface
    // should simply be able to use the SetWebFontName function to load game.defaultwebfont
    public IEnumerable<string> GetExternalStylesheets()
    {
        if (Version < WorldModelVersion.v530)
        {
            return [];
        }

        var webFontsInUse = new List<string>();
        var defaultWebFont = Game.Fields[FieldDefinitions.DefaultWebFont];
        if (!string.IsNullOrEmpty(defaultWebFont))
        {
            webFontsInUse.Add(defaultWebFont);
        }

        var result = webFontsInUse.Select(f => "https://fonts.googleapis.com/css?family=" + f.Replace(' ', '+'));

        return result;
    }

    // From 610, game.stylesheet is the game's own CSS, edited on the game's Interface tab. An older
    // game may use that attribute name for something of its own.
    public string? GetGameStylesheet() =>
        Version >= WorldModelVersion.v610 ? Game.Fields.GetString("stylesheet") : null;

    // A game refuses saving by setting game.cansave to false, e.g. while the player is in a dungeon,
    // and can say why in game.cansavemessage. Null when saving is allowed. Only an explicit false
    // refuses: a published .quest file carries its own frozen copy of Core, so an older game has no
    // default for cansave at all, and that has to mean "allowed". Every way of saving checks this:
    // the save command (RequestSaveAsync), the player's Save button and saves dialog, and qv.
    public string? GetSaveRefusal()
    {
        if (Game.Fields.Get("cansave") is not false) return null;
        var message = Game.Fields.GetString("cansavemessage");
        if (!string.IsNullOrWhiteSpace(message)) return message;
        return Template.GetText("SaveRefused", false) ?? "You can't save right now.";
    }

    // request (RequestSave, "") and requestsave: asks the player to save, unless the game is
    // refusing saves right now, in which case it says why instead.
    internal async Task RequestSaveAsync()
    {
        var refusal = GetSaveRefusal();
        if (refusal != null)
        {
            await PrintAsync(refusal);
            return;
        }
        PlayerUi.RequestSave(null);
    }

    public Task<byte[]> SaveAsync(string html)
    {
        var saveData = Save(SaveMode.SavedGame, html: html);
        return Task.FromResult(Encoding.UTF8.GetBytes(saveData));
    }

    public async Task Tick(int elapsedTime)
    {
        if (_timerRunner == null)
        {
            throw new Exception("Begin() has not been called");
        }

        if (State == GameState.Finished)
        {
            return;
        }

        if (_beginInProgress)
        {
            // A stale/early tick raced the still-running Begin() sequence (see
            // _beginInProgress). Drop it — BeginInternalAsync calls
            // SendNextTimerRequest() itself once it completes, so the next tick
            // gets scheduled correctly from actual post-startup state.
            return;
        }

        // SendNextTimerRequest() must run after TickAsyncInternal fully completes, not
        // right after starting it: a timer's own script can genuinely suspend mid-execution
        // (any msg()/JS.* call goes through IPlayer.RunScriptAsync, which real players are
        // free to implement as a genuine async yield back to the browser) after disabling
        // itself but before enabling the next timer in the chain - a common EnableTimer/
        // SetTimeout pattern. Computing "next due" before that point sees no enabled timers
        // and requests 0 - and since nothing else re-requests a tick afterwards, the JS-side
        // interval never gets re-armed and every timer after this one in the chain silently
        // stops firing. This is the "game just stops" bug reported for Timer/SetTimeout
        // chains: every other entry point here (FinishWait, FinishPause,
        // SetQuestionResponse, SetMenuResponse, HandleCommandAsyncInternal, SendEventCore,
        // BeginInternalAsync) already requests the next tick only after its work completes;
        // Tick() was the one exception.
        await SignalIfResumedAsync(() => TickAsyncInternal(elapsedTime));
        SendNextTimerRequest();
    }

    public async Task TickUntilSuspended(int elapsedTime)
    {
        // Don't replace a turn signal that a still-running turn's caller is waiting on - see
        // SignalTurnSuspended.
        await _turnSuspendedTcs.Task;
        var turn = new TaskCompletionSource();
        _turnSuspendedTcs = turn;
        _ = TickAndSignalAsync(elapsedTime, turn);
        await turn.Task;
    }

    private async Task TickAndSignalAsync(int elapsedTime, TaskCompletionSource turn)
    {
        await Tick(elapsedTime);
        // If a timer script's prompt was answered, the answer replaced the turn signal and Tick
        // has already resolved that one - and something may since have started a new turn of
        // its own, which this mustn't resolve.
        if (_turnSuspendedTcs == turn) SignalTurnSuspended();
    }

    // Tick and SendEvent are awaited directly rather than through _turnSuspendedTcs, so unlike a
    // command they don't end in a turn signal of their own. If their script stopped at a blocking
    // prompt and was answered, the answer (FinishWait etc.) is awaiting the _turnSuspendedTcs it
    // started - which only the rest of this script finishing can resolve, since the prompt no
    // longer signals as it resumes.
    private async Task SignalIfResumedAsync(Func<Task> run)
    {
        var turn = _turnSuspendedTcs;
        await run();
        if (_turnSuspendedTcs != turn) SignalTurnSuspended();
    }

    private async Task TickAsyncInternal(int elapsedTime)
    {
        try
        {
            var scripts = _timerRunner!.TickAndGetScripts(elapsedTime);
            foreach (var timerScript in scripts)
            {
                // An earlier timer's script may have destroyed this one (e.g. with CancelTimeout).
                if (!Elements.TryGetValue(ElementType.Timer, timerScript.Key.Name, out var current)
                    || current != timerScript.Key)
                {
                    continue;
                }
                await RunScriptAsync(timerScript.Value, timerScript.Key);
            }
            await UpdateListsAsync();
        }
        catch (Exception ex)
        {
            LogException(ex);
        }
    }

    public async Task SetQuestionResponse(bool response)
    {
        await _turnSuspendedTcs.Task;
        var tcs = _questionTcs;
        if (tcs is not { Task.IsCompleted: false }) return;
        _turnSuspendedTcs = new();
        tcs?.TrySetResult(response);
        await _turnSuspendedTcs.Task;
        if (State != GameState.Finished) await UpdateListsAsync();
        SendNextTimerRequest();
    }

    public Stream? GetResourceStream(string filename)
    {
        return ResourceGetter != null
            ? ResourceGetter.Invoke(filename)
            : _gameData?.GetAdjacentFile(filename);
    }

    public string? GameID => Game.Fields[FieldDefinitions.GameID];

    public string? GameName => Game.Fields[FieldDefinitions.GameName];

    IEnumerable<string> IGame.GetResourceNames()
    {
        return GetResourceNames == null ? [] : GetResourceNames();
    }

    public bool DebugEnabled { get; private set; }
    public event EventHandler<ObjectsUpdatedEventArgs>? ObjectsUpdated;

    public IWalkthroughs Walkthroughs => _walkthroughs!;

    public List<string> DebuggerObjectTypes => [.._debuggerObjectTypes.Keys.Union(_debuggerElementTypes.Keys)];

    public List<string> GetObjects(string type)
    {
        IEnumerable<Element> elements;

        if (_debuggerObjectTypes.TryGetValue(type, out var objectType))
        {
            elements = Elements.ObjectsFiltered(o => o.Type == objectType);
        }
        else
        {
            var filterType = _debuggerElementTypes[type];
            elements = Elements.GetElements(filterType);
        }

        return elements.Select(obj => obj.Name).ToList();
    }

    public DebugData GetDebugData(string _, string el)
    {
        return Elements.Get(el).GetDebugData();
    }

    public Task<bool> AssertAsync(string expr)
    {
        var expression = new Expression<bool>(expr, new ScriptContext(this));
        var c = new Context();
        return expression.ExecuteAsync(c);
    }

    public async Task<object?> EvaluateAsync(string expr)
    {
        var expression = new ExpressionDynamic(expr, new ScriptContext(this));
        return await expression.ExecuteAsync(new Context());
    }

    public async Task<string?> SetAttributeAsync(string element, string attribute, string valueExpression)
    {
        try
        {
            // Call ExecuteAsync directly rather than going through the normal
            // RunScriptAsync(IScript) path — that one is designed for scripts
            // running as part of the game's own turn logic, so it deliberately
            // swallows exceptions (reporting them into the transcript instead of
            // faulting the whole turn over one bad script). AssertAsync (above)
            // takes the same direct route for the same reason: the debugger
            // needs the real exception back, to show inline instead of losing it
            // into the game's own output.
            var script = new ScriptFactory(this).CreateScript($"{element}.{attribute} = {valueExpression}");
            await script.ExecuteAsync(new Context());
            return null;
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
    }

    public event EventHandler<ElementFieldUpdatedEventArgs>? ElementFieldUpdated;
    public event EventHandler<ElementRefreshEventArgs>? ElementRefreshed;
    public event EventHandler<ElementFieldUpdatedEventArgs>? ElementMetaFieldUpdated;
    public event EventHandler<LoadStatusEventArgs>? LoadStatus;

    private void InitialiseElementFactories()
    {
        IElementFactory[] factories =
        [
            new ObjectFactory(),
            new ObjectTypeFactory(),
            new EditorFactory(),
            new EditorTabFactory(),
            new EditorControlFactory(),
            new FunctionFactory(),
            new DelegateFactory(),
            new TemplateFactory(),
            new DynamicTemplateFactory(),
            new WalkthroughFactory(),
            new IncludedLibraryFactory(),
            new ImpliedTypeFactory(),
            new JavascriptReferenceFactory(),
            new TimerFactory(),
            new ResourceFactory(),
            new OutputFactory(),
        ];
        foreach (var f in factories) AddElementFactory(f);
    }

    private void AddElementFactory(IElementFactory factory)
    {
        _elementFactories.Add(factory.CreateElementType, factory);
        factory.WorldModel = this;
        factory.ObjectsUpdated += ElementsUpdated;
    }

    private void ElementsUpdated(object? sender, ObjectsUpdatedEventArgs args)
    {
        ObjectsUpdated?.Invoke(this, args);
    }

    private void InitialiseDebuggerObjectTypes()
    {
        _debuggerObjectTypes.Add("Objects", ObjectType.Object);
        _debuggerObjectTypes.Add("Exits", ObjectType.Exit);
        _debuggerObjectTypes.Add("Commands", ObjectType.Command);
        _debuggerObjectTypes.Add("Game", ObjectType.Game);
        _debuggerObjectTypes.Add("Turn Scripts", ObjectType.TurnScript);
        _debuggerElementTypes.Add("Timers", ElementType.Timer);
    }

    public void FinishGame()
    {
        State = GameState.Finished;

        // Cancel all pending TCS so awaiting code can unblock
        _waitTcs?.TrySetCanceled();
        _menuTcs?.TrySetCanceled();
        _questionTcs?.TrySetCanceled();
        _commandInputTcs?.TrySetCanceled();
        _pauseTcs?.TrySetCanceled();
        _deferredOnReadyQueue.Clear();
        _nestedOnReadyQueue.Clear();

        RequestNextTimerTick?.Invoke(0);
        Finished?.Invoke();

        // Resolve last, matching SignalTurnSuspended's own ordering (side effects
        // before the commit) - TrySetResult runs its awaiter's continuation
        // synchronously/inline, so a caller awaiting SendCommand's turn-suspended
        // signal would otherwise resume - and could observe player state - before
        // Finished's own subscribers (e.g. WasmPlayer's IsFinished flag) have run.
        _turnSuspendedTcs.TrySetResult();
    }

    internal string GetUniqueId(string? prefix = null)
    {
        if (string.IsNullOrEmpty(prefix))
        {
            prefix = "k";
        }

        _nextUniqueId.TryAdd(prefix, 0);
        string newid;
        do
        {
            _nextUniqueId[prefix]++;
            newid = prefix + _nextUniqueId[prefix];
        } while (Elements.ContainsKey(newid));

        return newid;
    }

    public Element Object(string name)
    {
        return Elements.Get(ElementType.Object, name);
    }

    public IElementFactory GetElementFactory(ElementType t)
    {
        return _elementFactories[t];
    }

    public Task PrintTemplateAsync(string t)
    {
        return PrintAsync(Template.GetText(t)!);
    }

    public void Print(string text, bool linebreak = true)
    {
        if (EditMode) return;
        PrintText?.Invoke(linebreak ? "<output>" + text + "</output>" : "<output nobr=\"true\">" + text + "</output>");
        _legacyOutputLogger?.AddText(text, linebreak);
    }

    public async Task PrintAsync(string text, bool linebreak = true)
    {
        if (!EditMode && Version >= WorldModelVersion.v540 && Elements.ContainsKey(ElementType.Function, "OutputText"))
        {
            try
            {
                await RunProcedureAsync("OutputText", new Parameters(new Dictionary<string, string> {{"text", text}}), false);
            }
            catch (Exception ex)
            {
                LogException(ex);
            }
        }
        else if (!EditMode)
        {
            if (PrintText != null)
            {
                if (linebreak)
                {
                    PrintText("<output>" + text + "</output>");
                }
                else
                {
                    PrintText("<output nobr=\"true\">" + text + "</output>");
                }
            }

            _legacyOutputLogger?.AddText(text, linebreak);
        }
    }

    internal QuestList<Element> GetAllObjects()
    {
        return [.. Elements.Objects];
    }

    private async Task<QuestList<Element>> GetObjectsInScopeAsync(string scopeFunction)
    {
        if (Elements.ContainsKey(ElementType.Function, scopeFunction))
        {
            return (QuestList<Element>?) await RunProcedureAsync(scopeFunction, null, true) ?? [];
        }

        throw new Exception($"No function '{scopeFunction}'");
    }

    public static bool ObjectContains(Element parent, Element searchObj)
    {
        var visited = new HashSet<Element>();
        var current = searchObj.Parent;
        while (current != null)
        {
            if (current == parent) return true;
            if (!visited.Add(current)) return false;
            current = current.Parent;
        }
        return false;
    }


    public bool ObjectExists(string name)
    {
        return Elements.ContainsKey(ElementType.Object, name);
    }

    /// <summary>
    ///     Attempt to resolve an element name from elements which are eligible for expression,
    ///     i.e. objects and timers
    /// </summary>
    /// <param name="name"></param>
    /// <param name="element"></param>
    /// <returns></returns>
    public bool TryResolveExpressionElement(string name, out Element? element)
    {
        element = null;
        if (!Elements.ContainsKey(name))
        {
            return false;
        }

        var result = Elements.Get(name);
        if (result.ElemType != ElementType.Object && result.ElemType != ElementType.Timer)
        {
            return false;
        }

        element = result;
        return true;
    }

    internal void RemoveElement(ElementType type, string name)
    {
        Elements.Remove(type, name);
    }

    internal void SetGameName(string name)
    {
        _playerUi?.UpdateGameName(name);
    }

    public async Task<bool> InitialiseEdit()
    {
        EditMode = true;
        var loader = new GameLoader.GameLoader(this, GameLoader.GameLoader.LoadMode.Edit);
        return await InitialiseInternal(loader);
    }

    private async Task<bool> InitialiseInternal(GameLoader.GameLoader loader)
    {
        if (_gameData == null)
        {
            throw new Exception("Game data not set");
        }

        if (State != GameState.NotStarted)
        {
            throw new Exception("Game already initialised");
        }

        loader.FilenameUpdated += loader_FilenameUpdated;
        loader.LoadStatus += loader_LoadStatus;
        State = GameState.Loading;

        var success = await loader.Load(_gameData, _saveData);

        DebugEnabled = !loader.IsCompiledFile;
        State = success ? GameState.Running : GameState.Finished;
        Errors = loader.Errors;
        _saver = new GameSaver(this);
        if (Version <= WorldModelVersion.v530)
        {
            _legacyOutputLogger = new LegacyOutputLogger(this);
            OutputLogger = _legacyOutputLogger;
        }
        else
        {
            OutputLogger = new OutputLogger(this);
        }

        return success;
    }

    private void loader_LoadStatus(object? sender, GameLoader.GameLoader.LoadStatusEventArgs e)
    {
        LoadStatus?.Invoke(this, new LoadStatusEventArgs(e.Status));
    }

    private void loader_FilenameUpdated(string filename)
    {
        // Only raised for a saved game, whose root <asl> element names the original game file
        _loadedFromSaved = true;
    }

    private async Task UpdateStatusVariablesAsync()
    {
        if (!Elements.ContainsKey(ElementType.Function, "UpdateStatusAttributes"))
        {
            return;
        }

        try
        {
            await RunProcedureAsync("UpdateStatusAttributes");
        }
        catch (Exception ex)
        {
            LogException(ex);
        }
    }

    private async Task UpdateListsAsync()
    {
        await UpdateObjectsListAsync();
        await UpdateObjectPanesAsync();
        await UpdateExitsListAsync();
        await UpdateStatusVariablesAsync();
    }

    // Each object pane, with its function, whose function has failed (see UpdateObjectPanesAsync)
    private readonly HashSet<(string PaneId, string Function)> _reportedPaneErrors = [];

    // The game's own object panes (AddObjectPane in CoreOutput): game.objectpanes maps each
    // pane's ID to the function that gives its objects, called afresh with the other lists so the
    // pane keeps up after a turn and after a timer, as the Inventory pane does.
    private async Task UpdateObjectPanesAsync()
    {
        if (UpdatePaneList == null
            || Game.Fields.Get("objectpanes") is not QuestDictionary<string> panes
            || panes.Count == 0)
        {
            return;
        }

        foreach (var (paneId, functionName) in panes.ToList())
        {
            // A function that has failed isn't called again, so its error is said once, not after
            // every turn and timer. AddObjectPane with another function tries again.
            if (_reportedPaneErrors.Contains((paneId, functionName)))
            {
                continue;
            }

            if (!Elements.TryGetValue(ElementType.Function, functionName, out var function))
            {
                _reportedPaneErrors.Add((paneId, functionName));
                await PrintAsync($"Error: AddObjectPane: there is no function '{functionName}' to give the objects in pane '{paneId}'");
                continue;
            }

            try
            {
                // A script error has already been shown (RunScriptAsync), and gives null
                if (await RunProcedureAsync(function.Name, null, true) is not IEnumerable<object> list)
                {
                    _reportedPaneErrors.Add((paneId, functionName));
                    continue;
                }

                var objects = new List<ListData>();
                foreach (var obj in list.OfType<Element>().Where(e => e.ElemType == ElementType.Object))
                {
                    objects.Add(new ListData(await GetListDisplayAliasAsync(obj), await GetDisplayVerbsAsync(obj),
                        obj.Name, await GetDisplayAliasAsync(obj)));
                }

                UpdatePaneList(paneId, objects);
            }
            catch (Exception ex)
            {
                _reportedPaneErrors.Add((paneId, functionName));
                LogException(ex);
            }
        }
    }

    private async Task UpdateObjectsListAsync()
    {
        await UpdateObjectsListAsync("GetPlacesObjectsList", ListType.ObjectsList);
        // GetInventoryObjectsList filters out "hidefrominventory" objects for display only.
        // Games saved before it existed don't carry it, so fall back to the parser scope.
        await UpdateObjectsListAsync(
            Elements.ContainsKey(ElementType.Function, "GetInventoryObjectsList") ? "GetInventoryObjectsList" : "ScopeInventory",
            ListType.InventoryList);
        await UpdateElementMenuVerbsAsync();
    }

    // Unlike GetPlacesObjectsList (which excludes scenery so it isn't double-listed in the
    // room's auto-generated object list), this covers every object the player can currently
    // see or is carrying - including scenery - so that inline {object:} links in output text
    // always have "live" display verbs available for their pop-up menu, regardless of whether
    // the object also appears in the room's object list.
    private async Task UpdateElementMenuVerbsAsync()
    {
        if (UpdateList == null)
        {
            return;
        }

        var heldObjects = await GetObjectsInScopeAsync("ScopeInventory");
        var held = new HashSet<Element>(heldObjects);

        var visibleNotHeld = Elements.ContainsKey(ElementType.Function, "ScopeVisibleNotHeld")
            ? await GetObjectsInScopeAsync("ScopeVisibleNotHeld")
            : [];

        var objects = new List<ListData>();
        var seen = new HashSet<Element>();
        foreach (var obj in heldObjects.Concat(visibleNotHeld))
        {
            if (!seen.Add(obj))
            {
                continue;
            }

            IEnumerable<string> verbs;
            if (Version <= WorldModelVersion.v520 || !Elements.ContainsKey(ElementType.Function, "GetDisplayVerbs"))
            {
                verbs = held.Contains(obj)
                    ? obj.Fields[FieldDefinitions.InventoryVerbs]!
                    : obj.Fields[FieldDefinitions.DisplayVerbs]!;
            }
            else
            {
                verbs = await GetDisplayVerbsAsync(obj);
            }

            objects.Add(new ListData(await GetListDisplayAliasAsync(obj), verbs, obj.Name, await GetDisplayAliasAsync(obj)));
        }

        UpdateList(ListType.ElementMenuVerbs, objects);
    }

    private async Task UpdateObjectsListAsync(string scope, ListType listType)
    {
        if (UpdateList == null)
        {
            return;
        }

        var objects = new List<ListData>();
        foreach (var obj in await GetObjectsInScopeAsync(scope))
        {
            if (Version <= WorldModelVersion.v520 || !Elements.ContainsKey(ElementType.Function, "GetDisplayVerbs"))
            {
                if (listType == ListType.InventoryList)
                {
                    objects.Add(new ListData(await GetListDisplayAliasAsync(obj), obj.Fields[FieldDefinitions.InventoryVerbs]!,
                        obj.Name, await GetDisplayAliasAsync(obj)));
                }
                else
                {
                    objects.Add(new ListData(await GetListDisplayAliasAsync(obj), obj.Fields[FieldDefinitions.DisplayVerbs]!,
                        obj.Name, await GetDisplayAliasAsync(obj)));
                }
            }
            else
            {
                objects.Add(
                    new ListData(await GetListDisplayAliasAsync(obj), await GetDisplayVerbsAsync(obj), obj.Name, await GetDisplayAliasAsync(obj)));
            }
        }

        // The "Places and Objects" list is generated by function, so we also
        // need to add any exits. (The UI is responsible for filtering out the
        // directional exits so they only display in the compass)
        if (scope == "GetPlacesObjectsList")
        {
            objects.AddRange(await GetExitsListDataAsync());
        }

        UpdateList(listType, objects);
    }

    private async Task UpdateExitsListAsync()
    {
        UpdateList?.Invoke(ListType.ExitsList, await GetExitsListDataAsync());
    }

    private async Task<string> GetListDisplayAliasAsync(Element obj)
    {
        if (Elements.ContainsKey(ElementType.Function, "GetListDisplayAlias"))
        {
            return (string) (await RunProcedureAsync("GetListDisplayAlias", new Parameters("obj", obj), true))!;
        }

        return await GetDisplayAliasAsync(obj);
    }

    private async Task<string> GetDisplayAliasAsync(Element obj)
    {
        if (Elements.ContainsKey(ElementType.Function, "GetDisplayAlias"))
        {
            return (string) (await RunProcedureAsync("GetDisplayAlias", new Parameters("obj", obj), true))!;
        }

        return obj.Name;
    }

    private async Task<IEnumerable<string>> GetDisplayVerbsAsync(Element obj)
    {
        return (QuestList<string>) (await RunProcedureAsync("GetDisplayVerbs", new Parameters("object", obj), true))!;
    }

    private async Task<List<ListData>> GetExitsListDataAsync()
    {
        var exits = new List<ListData>();
        var scopeFunction = "ScopeExits";
        if (Version >= WorldModelVersion.v530 && Elements.ContainsKey(ElementType.Function, "GetExitsList"))
        {
            scopeFunction = "GetExitsList";
        }

        foreach (var exit in await GetObjectsInScopeAsync(scopeFunction))
        {
            IEnumerable<string> verbs;
            if (Version <= WorldModelVersion.v520 || !Elements.ContainsKey(ElementType.Function, "GetDisplayVerbs"))
            {
                verbs = exit.Fields[FieldDefinitions.DisplayVerbs]!;
            }
            else
            {
                verbs = await GetDisplayVerbsAsync(exit);
            }

            exits.Add(new ListData(await GetListDisplayAliasAsync(exit), verbs, exit.Name, await GetDisplayAliasAsync(exit)));
        }

        return exits;
    }

    public DebugData GetDebugData(string el)
    {
        return Elements.Get(el).GetDebugData();
    }

    public DebugData GetInheritedTypesDebugData(string el)
    {
        return Elements.Get(el).Fields.GetInheritedTypesDebugData();
    }

    // resolveTurn is false wherever the calling script carries straight on afterwards: a
    // non-blocking wait/get input/ask/show menu script that has just registered its prompt, or a
    // blocking prompt (request (Wait), Ask(), play sound with wait, ...) resuming once it's been
    // answered. Resolving there would let whoever awaits the turn (SendCommand, FinishWait, ...)
    // resume - synchronously, inside TrySetResult - and start the next command while this one is
    // still running. The script's execution still ends in an ordinary SignalTurnSuspended, which
    // resolves the turn then: HandleCommandAsyncInternal's or BeginInternalAsync's finally, the
    // finally of the callback it was running in, or SignalIfResumedAsync for Tick and
    // SendEventAndScrollAsync for SendEvent.
    // A non-blocking prompt is already showing before then, so it can be answered early:
    // FinishWait, FinishPause, SetMenuResponse and SetQuestionResponse each await the running
    // turn before starting their own, rather than replacing a _turnSuspendedTcs that turn's
    // caller is still waiting on (which would leave it waiting forever).
    // They do nothing if their prompt is already over: with no script left to resume, nothing
    // would resolve a new _turnSuspendedTcs, and the next command waits for the turn before it.
    // Seen as a debugger walkthrough whose output fell one step behind after a wait{} in a
    // beforeenter script, since the runner answers the wait the moment it's signalled.
    internal void SignalTurnSuspended(bool scroll = true, bool resolveTurn = true)
    {
        if (scroll && Version >= WorldModelVersion.v540)
        {
            // ScrollToEnd() must run first: it targets wherever MarkScrollPosition()
            // was last called (the *start* of this turn's own output, set either by
            // this method after the previous turn or by player.js/beginWait() for an
            // interactive command/mid-turn wait). Only once that's queued do we
            // record where this turn's output ends, ready as the target for
            // whichever turn comes next — interactive command, walkthrough step,
            // or wait/ask/menu resumption, since they all funnel through this
            // one hook (unlike the player.js/beginWait() JS-side calls, which only
            // cover interactive typing and mid-turn waits). A timer tick only comes
            // here if it resumed a prompt: the player decides whether to scroll to a
            // tick's output (v2 does if the player was already at the end).
            ScrollToEnd();
            MarkScrollPosition();
        }
        // Every wait()/get input()/ask/show menu call site pairs BeginPendingCallback/
        // EndPendingCallbackAsync 1:1 with a SignalTurnSuspended call, and the two
        // unconditional call sites (BeginInternalAsync/HandleCommandAsyncInternal's
        // finally blocks) always run once a turn's own script execution genuinely
        // stops - so this single hook reflects "is anything still suspended in a
        // TaskCompletionSource continuation that a save/reload can't reconstruct"
        // at every point that matters, including games that never hit any of these
        // constructs at all (count stays 0 throughout, correctly reported as idle).
        PlayerUi.SetTurnPending(_pendingCallbackCount > 0);
        // Taken before TurnSuspended fires: its handlers can answer the prompt this signal is for
        // (FinishWait etc.), from another thread or synchronously, and that replaces
        // _turnSuspendedTcs with the answer's own turn. Resolving the field afterwards would
        // resolve that new turn before the rest of the script had run.
        var turn = _turnSuspendedTcs;
        // Unlike turn.TrySetResult() below (a one-shot signal - only the first
        // call per command actually resolves anything), this fires every time, so a buffering
        // IPlayer can flush on every suspension boundary rather than only the first one a given
        // command reaches.
        TurnSuspended?.Invoke();
        if (resolveTurn) turn.TrySetResult();
    }

    // A menu or yes/no question drawn as numbered links in the transcript rather than as a
    // player-UI dialog. Keys are the values the awaiting caller expects back, in the same order
    // as the links the player sees, so a typed "2" resolves to Keys[1]. OptionTexts are what the
    // links say, so typing one, ignoring case, picks that option too.
    private sealed record InlinePrompt(
        IReadOnlyList<string> Keys,
        IReadOnlyList<string> OptionTexts,
        bool AllowCancel,
        string? OutputSection,
        Action<string?> Resolve)
    {
        public string? KeyFor(string input)
        {
            input = input.Trim();
            if (int.TryParse(input, out var number))
            {
                return number >= 1 && number <= Keys.Count ? Keys[number - 1] : null;
            }

            for (var i = 0; i < Keys.Count; i++)
            {
                if (input.Length > 0 && string.Equals(OptionTexts[i].Trim(), input, StringComparison.OrdinalIgnoreCase))
                {
                    return Keys[i];
                }
            }

            return null;
        }
    }

    // Renders a menu inline: the caption, then one numbered {command:N:text} link per option,
    // wrapped in an output section so the links can be taken away again once a choice is made.
    // This is deliberately the same shape as CoreFunctions.aslx's ShowMenu and CorePages.aslx's
    // option list - printing through PrintAsync means it goes via the game's own OutputText, so
    // the text processor, link colours, templates and transcript all behave exactly as they do
    // for those, which is the whole point: the synchronous forms should be indistinguishable
    // from the callback forms they sit alongside (#2287).
    //
    // A {command:} link sends its command as if the player had typed it, so clicking an option
    // and typing its number are the same path - both land in the intercept at the top of
    // HandleCommandAsyncInternal. That mirrors how CoreParser.aslx intercepts game.menucallback
    // and game.currentpage, except that this prompt's state lives in C# because what it has to
    // resolve is a TaskCompletionSource, not an ASLX callback script.
    internal async Task ShowInlinePromptAsync(string? caption, IReadOnlyList<string> keys,
        IReadOnlyList<string> optionTexts, bool allowCancel, Action<string?> resolve)
    {
        if (caption != null) await PrintAsync(caption);

        var section = await StartOutputSectionAsync();
        for (var i = 0; i < keys.Count; i++)
        {
            // The option text is the {command:} directive's own last segment, so a colon in it
            // is harmless (everything after the first colon is the text). Braces would be
            // reprocessed as a nested directive - exactly as they already are for the callback
            // forms, which print their options through msg() the same way.
            await PrintAsync($"{i + 1}: {{command:{i + 1}:{optionTexts[i]}}}");
        }

        await EndOutputSectionAsync(section);
        _inlinePrompt = new InlinePrompt(keys, optionTexts, allowCancel, section, resolve);
    }

    // Ask()'s inline form. CoreFunctions.aslx's Ask is literally ShowMenu with Yes/No options, so
    // this renders the same two numbered links - but it resolves _questionTcs rather than
    // _menuTcs, so SetQuestionResponse (and a walkthrough's "answer:yes" step) still works.
    // The template lookups are done here rather than printed as "[Yes]"/"[No]": template
    // references in ASLX text are substituted at load time by GameLoader, not by the output
    // pipeline, so text built at runtime has to resolve its own.
    internal Task ShowInlineQuestionAsync(string caption, Action<bool> resolve)
    {
        return ShowInlinePromptAsync(caption, ["yes", "no"], [QuestionOptionText(true), QuestionOptionText(false)],
            false, result => resolve(result == "yes"));
    }

    internal Task PrintInlineQuestionResponseAsync(bool answer) =>
        PrintInlinePromptResponseAsync(QuestionOptionText(answer), echoBefore620: false);

    private string QuestionOptionText(bool answer) => answer
        ? Template.GetText("Yes", false) ?? "Yes"
        : Template.GetText("No", false) ?? "No";

    // From 620, the synchronous menu and question forms follow the game's Display tab options,
    // "Keep a menu in the text after a choice is made" (donotclearmenus) and "Print the chosen
    // menu option" (showmenuresponses), as the block forms always have through
    // CoreFunctions.aslx's ShowMenuResponse (#2357). Before 620 they ignored both: the options
    // always went, and ShowMenu always printed " - " and the choice. That's C# rather than Core,
    // so a published game doesn't carry it, and gating it keeps those games' output as it was.
    private bool InlinePromptFollowsMenuOptions => Version >= WorldModelVersion.v620;

    // Prints the option the player chose, under the menu it was chosen from. echoBefore620 is
    // what that form did before 620: ShowMenu printed the choice, Ask didn't.
    internal async Task PrintInlinePromptResponseAsync(string optionText, bool echoBefore620)
    {
        if (!InlinePromptFollowsMenuOptions)
        {
            if (echoBefore620) await PrintAsync(" - " + optionText);
            return;
        }

        if (Game.Fields.GetAsType<bool>("showmenuresponses"))
        {
            await PrintAsync((Template.GetText("ShowMenuResponsePrompt", false) ?? ">> ") + optionText);
        }
    }

    // Takes the option links away again, whichever way the prompt was resolved - a click, a typed
    // number, a cancel, SetMenuResponse/SetQuestionResponse from a walkthrough, or the whole
    // prompt being cancelled by FinishGame. Callers pair this with ShowInlinePromptAsync in a
    // finally, so there is no path that leaves dead links in the transcript. answered says
    // whether the player chose an option: if so, and the game keeps its menus, the options stay
    // in the text but can no longer be clicked, as Core's DisableMenu leaves them. A cancelled
    // menu goes either way, as Core's ClearMenu does when the player types something else.
    internal async Task EndInlinePromptAsync(bool answered)
    {
        var prompt = _inlinePrompt;
        if (prompt == null) return;
        _inlinePrompt = null;
        if (prompt.OutputSection == null || State == GameState.Finished) return;

        if (answered && InlinePromptFollowsMenuOptions && Game.Fields.GetAsType<bool>("donotclearmenus") &&
            Elements.ContainsKey(ElementType.Function, "DisableMenuOutputSection"))
        {
            await RunProcedureAsync("DisableMenuOutputSection",
                new Parameters(new Dictionary<string, object> {{"section", prompt.OutputSection}}), false);
        }
        else if (Elements.ContainsKey(ElementType.Function, "HideOutputSection"))
        {
            await RunProcedureAsync("HideOutputSection",
                new Parameters(new Dictionary<string, object> {{"name", prompt.OutputSection}}), false);
        }
    }

    private async Task<string?> StartOutputSectionAsync()
    {
        if (!Elements.ContainsKey(ElementType.Function, "StartNewOutputSection")) return null;
        return await RunProcedureAsync("StartNewOutputSection", null, true) as string;
    }

    private async Task EndOutputSectionAsync(string? section)
    {
        if (section == null || !Elements.ContainsKey(ElementType.Function, "EndOutputSection")) return;
        await RunProcedureAsync("EndOutputSection",
            new Parameters(new Dictionary<string, object> {{"name", section}}), false);
    }

    internal async Task DoWaitAsync()
    {
        PlayerUi.DoWait();
        var tcs = BeginPrompt(ref _waitTcs);
        BeginPendingCallback();
        SignalTurnSuspended();
        try
        {
            await tcs.Task;
        }
        finally
        {
            await EndPendingCallbackAsync();
            SignalTurnSuspended(resolveTurn: false);
        }
    }

    internal async Task DoPauseAsync(int ms)
    {
        PlayerUi.DoPause(ms);
        var tcs = BeginPrompt(ref _pauseTcs);
        BeginPendingCallback();
        SignalTurnSuspended();
        try
        {
            await tcs.Task;
        }
        finally
        {
            await EndPendingCallbackAsync();
            SignalTurnSuspended(resolveTurn: false);
        }
    }

    public Task RunScriptAsync(IScript script)
    {
        return RunScriptAsync(script, (Parameters?) null, false);
    }

    /// <summary>
    ///     Use this version of RunScriptAsync when executing an object action. Set thisElement to the object whose action it is.
    /// </summary>
    public Task RunScriptAsync(IScript script, Element thisElement)
    {
        return RunScriptAsync(script, null, false, thisElement);
    }

    public Task RunScriptAsync(IScript script, Parameters parameters)
    {
        return RunScriptAsync(script, parameters, false);
    }

    public Task RunScriptAsync(IScript script, Parameters parameters, Element thisElement)
    {
        return RunScriptAsync(script, parameters, false, thisElement);
    }

    public Task<object?> RunDelegateScriptAsync(IScript script, Parameters parameters, Element thisElement)
    {
        return RunScriptAsync(script, parameters, true, thisElement);
    }

    private Task<object?> RunScriptAsync(IScript script, Parameters? parameters, bool expectResult,
        Element? thisElement = null)
    {
        var c = new Context();
        parameters ??= [];
        if (thisElement != null)
        {
            parameters.Add("this", thisElement);
        }

        c.Parameters = parameters;
        return RunScriptAsync(script, c, expectResult);
    }

    internal Task RunScriptAsync(IScript script, Context c)
    {
        return RunScriptAsync(script, c, false);
    }

    private async Task<object?> RunScriptAsync(IScript script, Context c, bool expectResult)
    {
        if (_scriptExecutionDepth >= MaxScriptExecutionDepth)
        {
            throw new Exception(
                $"Script execution depth exceeded {MaxScriptExecutionDepth} - this usually means a script is recursing infinitely (e.g. a \"changed<field>\" script that sets the field it's watching)");
        }

        if (c.Source == null)
        {
            // A new context's caller is whatever script is running now, at the statement it's on.
            // A callback (wait, on ready and so on) runs later with the context it started in, and
            // keeps that one's caller. The running context also flows into tasks a script started
            // and left running, such as a wait's, which can go on to run the engine's own scripts
            // once that script is done: those have no caller.
            c.Source = script;
            if (_runningContext.Value is { Running: > 0 } caller)
            {
                c.Caller = caller;
                c.CallerStatement = caller.CurrentStatement;
            }
        }

        // Setting it here only affects this run and what it calls: the caller's is restored when
        // this async method returns.
        _runningContext.Value = c;
        c.Running++;
        _scriptExecutionDepth++;
        try
        {
            await script.ExecuteAsync(c);
            if (expectResult && c.ReturnValue is NoReturnValue)
            {
                throw new Exception("Function did not return a value");
            }

            return c.ReturnValue;
        }
        catch (Exception ex) when (IsAbandonedByFinish(ex))
        {
            // Stop the script that called this one too, rather than let it run on in a game that's over
            if (c.Caller is { Running: > 0 }) throw;
        }
        catch (Exception ex)
        {
            LogException(ex);

            if (!_reportingScriptError)
            {
                _reportingScriptError = true;
                try
                {
                    await PrintAsync("Error running script: " + Utility.SafeXML(ex.Message));
                    RuntimeErrorPrinted?.Invoke(RuntimeError.Locate(this, ex, c));
                }
                finally
                {
                    _reportingScriptError = false;
                }
            }
        }
        finally
        {
            _scriptExecutionDepth--;
            c.Running--;
        }

        return null;
    }

    public Element AddProcedure(string name)
    {
        var proc = GetElementFactory(ElementType.Function).Create(name);
        return proc;
    }

    public Element AddDelegate(string name)
    {
        var del = GetElementFactory(ElementType.Delegate).Create(name);
        return del;
    }

    public Task RunProcedureAsync(string name)
    {
        return RunProcedureAsync(name, null, false);
    }

    public async Task<object?> RunProcedureAsync(string name, Parameters? parameters, bool expectResult)
    {
        if (Elements.ContainsKey(ElementType.Function, name))
        {
            var function = Elements.Get(ElementType.Function, name);

            // Only check for too few parameters for games for Quest 5.2 or later, as previous Quest versions
            // would ignore this (but would usually still fail when the function was run, as the required
            // variable wouldn't exist). For Quest 5.3, an additional check if parameters is non-null but empty.

            var paramNames = function.Fields[FieldDefinitions.ParamNames]!;
            var parametersInvalid = false;
            if (Version == WorldModelVersion.v520)
            {
                parametersInvalid = parameters == null && paramNames.Count > 0;
            }
            else if (Version >= WorldModelVersion.v530)
            {
                parametersInvalid = (parameters == null || parameters.Count == 0) &&
                                    paramNames.Count > 0;
            }

            if (parametersInvalid)
            {
                throw new Exception(string.Format("No parameters passed to {0} function - expected {1} parameters",
                    name,
                    paramNames.Count));
            }

            return await RunScriptAsync(function.Fields[FieldDefinitions.Script]!, parameters, expectResult);
        }

        await PrintAsync($"Error - no such procedure '{name}'");
        return null;
    }

    public Element? Procedure(string name)
    {
        return !Elements.ContainsKey(ElementType.Function, name) ? null : Elements.Get(ElementType.Function, name);
    }

    internal Element GetObjectType(string name)
    {
        return Elements.Get(ElementType.ObjectType, name);
    }

    public string Save(SaveMode mode, string? html = null)
    {
        if (_saver == null)
        {
            throw new Exception("Game not initialised");
        }

        return _saver.Save(mode, html);
    }

    public static Type? ConvertTypeNameToType(string name)
    {
        if (TypeNamesToTypes.TryGetValue(name, out var type))
        {
            return type;
        }

        if (name == "null")
        {
            return null;
        }

        // TO DO: type name could also be a DelegateImplementation
        //if (value is DelegateImplementation) return ((DelegateImplementation)value).TypeName;

        throw new ArgumentOutOfRangeException($"Unrecognised type name '{name}'");
    }

    public static string ConvertTypeToTypeName(Type type)
    {
        if (TypesToTypeNames.TryGetValue(type, out var name))
        {
            return name;
        }

        foreach (var kvp in TypesToTypeNames.Where(kvp => kvp.Key.IsAssignableFrom(type)))
        {
            return kvp.Value;
        }

        throw new ArgumentOutOfRangeException($"Unrecognised type '{type}'");
    }

    public Stream GetLibraryStream(string filename)
    {
        if (_gameData == null)
        {
            throw new Exception("Game data not set");
        }

        var stream = _gameData.GetAdjacentFile(filename);
        if (stream != null)
        {
            return stream;
        }

        stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("QuestViva.Engine.Core." + filename);
        if (stream != null)
        {
            return stream;
        }

        stream = Assembly.GetExecutingAssembly()
            .GetManifestResourceStream("QuestViva.Engine.Core.Languages." + filename);
        if (stream != null)
        {
            return stream;
        }

        throw new Exception("Library file not found: " + filename);
    }

    // True for any library shipped inside the Engine assembly itself (Core.aslx,
    // GamebookCore.aslx, and every per-language file such as English.aslx) as opposed to a
    // library the game author uploaded alongside the game — used to stop those from being
    // deleted via the editor, since the game can't load without them and there's no "re-add"
    // short of recreating the game from a template.
    public static bool IsBuiltInLibrary(string filename)
    {
        var resources = GetEmbeddedResources();
        return resources.Contains("QuestViva.Engine.Core." + filename, StringComparer.OrdinalIgnoreCase) ||
               resources.Contains("QuestViva.Engine.Core.Languages." + filename, StringComparer.OrdinalIgnoreCase);
    }

    internal async Task<string> GetExternalUrlAsync(string file)
    {
        if (file.Contains(".."))
        {
            throw new Exception("Invalid filename");
        }

        return await PlayerUi.GetUrlAsync(file);
    }

    internal void NotifyElementFieldUpdate(Element element, string attribute, object? newValue, bool isUndo)
    {
        if (!element.Initialised)
        {
            return;
        }

        ElementFieldUpdated?.Invoke(this, new ElementFieldUpdatedEventArgs(element, attribute, newValue, isUndo));
    }

    internal void NotifyElementMetaFieldUpdate(Element element, string attribute, object? newValue, bool isUndo)
    {
        if (!element.Initialised)
        {
            return;
        }

        ElementMetaFieldUpdated?.Invoke(this, new ElementFieldUpdatedEventArgs(element, attribute, newValue, isUndo));
    }

    internal void NotifyElementRefreshed(Element element)
    {
        ElementRefreshed?.Invoke(this, new ElementRefreshEventArgs(element));
    }

    private void ScrollToEnd()
    {
        _ = PlayerUi.RunScriptAsync("scrollToEnd", null);
    }

    private void MarkScrollPosition()
    {
        _ = PlayerUi.RunScriptAsync("markScrollPosition", null);
    }

    // Whether this is FinishGame cancelling the pause or other prompt a script was waiting on, for
    // example because the player restarted. That's not an error in the game. An expression that was
    // waiting (Ask, ShowMenu, GetInput) wraps the cancellation in an exception of its own.
    private bool IsAbandonedByFinish(Exception ex)
    {
        if (State != GameState.Finished) return false;
        for (var inner = ex; inner != null; inner = inner.InnerException)
        {
            if (inner is OperationCanceledException) return true;
        }
        return false;
    }

    internal void LogException(Exception ex)
    {
        if (IsAbandonedByFinish(ex)) return;
        LogError?.Invoke(ex);
    }

    public static ElementType GetElementTypeForTypeString(string typeString)
    {
        return Element.GetElementTypeForTypeString(typeString);
    }

    public static ObjectType GetObjectTypeForTypeString(string typeString)
    {
        return Element.GetObjectTypeForTypeString(typeString);
    }

    public static string GetTypeStringForObjectType(ObjectType type)
    {
        return Element.GetTypeStringForObjectType(type);
    }

    public static bool IsDefaultTypeName(string typeName)
    {
        return DefaultTypeNames.ContainsValue(typeName);
    }

    public Element? AddNewTemplate(string templateName)
    {
        return Template.AddTemplate(templateName, string.Empty, false);
    }

    public Element? TryGetTemplateElement(string templateName)
    {
        return !Template.TemplateExists(templateName) ? null : Template.GetTemplateElement(templateName);
    }

    [GeneratedRegex(@"\d*$")]
    private static partial Regex RemoveTrailingDigitsRegex();

    public string GetUniqueElementName(string elementName)
    {
        // If element name doesn't exist (element might have been Cut in the editor),
        // then just return the original name
        if (!Elements.ContainsKey(elementName))
        {
            return elementName;
        }

        // Otherwise get a uniquely numbered element
        var root = RemoveTrailingDigitsRegex().Replace(elementName, "");
        var elementAlreadyExists = true;
        var number = 0;
        string result = null!;

        while (elementAlreadyExists)
        {
            number++;
            result = root + number;
            elementAlreadyExists = Elements.ContainsKey(result);
        }

        return result!;
    }

    internal void AddAttributeName(string name)
    {
        if (!_attributeNames.Contains(name))
        {
            _attributeNames.Add(name);
        }
    }

    private void SendNextTimerRequest()
    {
        if (_timerRunner == null)
        {
            throw new Exception("Begin() has not been called");
        }

        if (State == GameState.Finished)
        {
            return;
        }

        var next = _timerRunner.GetTimeUntilNextTimerRuns();
        RequestNextTimerTick?.Invoke(next);
        Debug.Print("Request next timer in {0}", next);
    }

    private async Task TryFinishTurnAsync()
    {
        if (!Elements.ContainsKey(ElementType.Function, "FinishTurn")) return;
        try
        {
            await RunProcedureAsync("FinishTurn");
        }
        catch (Exception ex)
        {
            LogException(ex);
        }
    }

    private Task TryRunOnFinallyScriptsAsync()
    {
        return Task.CompletedTask;
    }

    public bool CreatePackage(string? filename, out string error,
        IEnumerable<PackageIncludeFile>? includeFiles, Stream? outputStream)
    {
        var packager = new Packager(this);
        return packager.CreatePackage(filename, out error, includeFiles, outputStream);
    }

    // Signatures (name + parameter names) for the built-in expression functions, reflected from
    // ExpressionOwner, StringFunctions and DateTimeFunctions — used to power the editor's
    // expression-insert helper. DeclaredOnly + !IsSpecialName excludes inherited object members
    // (ToString/Equals/...) and property accessors, which would otherwise show up as bogus
    // zero-arg "functions".
    public IEnumerable<(string Name, string[] Parameters)> GetBuiltInFunctionSignatures()
    {
        const BindingFlags flags = BindingFlags.Public | BindingFlags.Instance | BindingFlags.Static |
                                    BindingFlags.DeclaredOnly;

        // Each GetMethods() call is made directly on a typeof(...) constant (rather than via a
        // lambda over a Type variable) so the trimmer can see which type's members to preserve.
        var methods = typeof(ExpressionOwner).GetMethods(flags)
            .Concat(typeof(StringFunctions).GetMethods(flags))
            .Concat(typeof(DateTimeFunctions).GetMethods(flags));

        return methods
            .Where(m => !m.IsSpecialName)
            .Select(m => (m.Name, m.GetParameters().Select(p => p.Name ?? "").ToArray()))
            .DistinctBy(f => f.Name)
            .OrderBy(f => f.Name, StringComparer.Ordinal);
    }

    // Moves element so the game file lists it just before another element of the same type. Undoable,
    // as part of whatever transaction is open.
    internal void MoveElementBefore(Element element, Element before)
    {
        if (element.ElemType != before.ElemType)
        {
            throw new ArgumentException("Both elements must be of the same type");
        }

        var oldIndex = Elements.GetSaveOrderIndex(element);
        MoveBefore(element, before);
        UndoLogger.AddUndoAction(() => new UndoMoveElementBefore(element, before, oldIndex));
    }

    private void MoveBefore(Element element, Element before)
    {
        var beforeIndex = Elements.GetSaveOrderIndex(before);
        var index = Elements.GetSaveOrderIndex(element);
        // Taking element out first shifts everything after it down one
        Elements.MoveToSaveOrderIndex(element, index < beforeIndex ? beforeIndex - 1 : beforeIndex);
    }

    private class UndoMoveElementBefore(Element element, Element before, int oldIndex) : UndoLogger.IUndoAction
    {
        public void DoUndo(WorldModel worldModel) => worldModel.Elements.MoveToSaveOrderIndex(element, oldIndex);

        public void DoRedo(WorldModel worldModel) => worldModel.MoveBefore(element, before);
    }

    internal void UpdateElementSortOrder(Element movedElement)
    {
        // There's no need to worry about element sort order when playing the game, unless this is an element that can be seen by the
        // player
        if (!EditMode)
        {
            var doUpdate = movedElement.ElemType == ElementType.Object &&
                           (movedElement.Type == ObjectType.Exit || movedElement.Type == ObjectType.Object);
            if (!doUpdate)
            {
                return;
            }
        }

        // This function is called when an element is moved to a new parent.
        // When this happens, its SortIndex MetaField must be updated so that it
        // is at the end of the list of children.

        movedElement.MetaFields[MetaFieldDefinitions.SortIndex] = Elements.GetNextSortIndex(movedElement.Parent);
    }

    internal async Task AddOnReady(IScript callback, Context c)
    {
        // Check dormancy first: it wins over on-ready nesting, matching Quest 5.10.2's single
        // AnyOutstanding() test. An 'on ready' registered while a wait/get input/ask/show menu is
        // dormant belongs to the turn-boundary queue however deeply nested it is - it must not be
        // treated as part of the chain currently executing, which is free to finish long before
        // that suspension resolves.
        if (_awaitingResolutionCount > 0)
        {
            _deferredOnReadyQueue.Add((callback, c));
            return;
        }

        if (_isRunningOnReadyCallback)
        {
            _nestedOnReadyQueue.Add((callback, c));
            return;
        }

        // Set the flag before running so that any nested 'on ready' statements encountered
        // during execution are queued rather than recursed into.
        _isRunningOnReadyCallback = true;
        BeginPendingCallback();
        try
        {
            try
            {
                await RunScriptAsync(callback, c);
            }
            finally
            {
                // In the finally, so that a script error part-way through the callback still runs
                // whatever it managed to queue. Leaving items in _nestedOnReadyQueue would strand
                // them until some unrelated 'on ready' happened along - which, for the OnEnterRoom
                // cascade, means silently losing the rest of a room's arrival text.
                await RunNestedOnReadyQueueAsync();
            }
        }
        finally
        {
            _isRunningOnReadyCallback = false;
            await EndPendingCallbackAsync();
        }
    }

    // Trampolined stand-in for Quest 5's native recursion into a nested 'on ready' (see
    // _nestedOnReadyQueue). Runs the chain the outermost 'on ready' started out to its end, so
    // that - as in Quest 5 - the whole cascade has finished by the time control returns to the
    // statement after the 'on ready' block. Nested registrations made while this runs are
    // appended (_isRunningOnReadyCallback is still set), so the loop naturally follows the chain
    // however deep it goes, without growing the native stack.
    private async Task RunNestedOnReadyQueueAsync()
    {
        while (_nestedOnReadyQueue.Count > 0 && State != GameState.Finished)
        {
            if (_awaitingResolutionCount > 0)
            {
                // Something in this chain opened a new dormant wait/get input/ask/show menu (e.g.
                // a room's 'beforeenter' containing its own "press any key" wait{}). Whatever is
                // still queued has to hold until that resolves - which is exactly what
                // _deferredOnReadyQueue means. Hand them over rather than running ahead of the
                // suspension, or stranding them here where nothing would ever drain them again.
                _deferredOnReadyQueue.AddRange(_nestedOnReadyQueue);
                _nestedOnReadyQueue.Clear();
                return;
            }

            var (script, context) = _nestedOnReadyQueue[0];
            _nestedOnReadyQueue.RemoveAt(0);
            await RunScriptAsync(script, context);
        }
    }

    internal void BeginPendingCallback() => _pendingCallbackCount++;

    // Use instead of BeginPendingCallback() at the start of a wait/get input/ask/show menu
    // *script* command (the forms with a separate callback script that runs once a real external
    // event resolves) - pairs with a single SignalCallbackResolving() call made right when that
    // callback is about to run (or would have, had the suspension not been cancelled).
    internal void BeginDormantSuspension()
    {
        BeginPendingCallback();
        _awaitingResolutionCount++;
    }

    internal void SignalCallbackResolving() => _awaitingResolutionCount--;

    internal async Task EndPendingCallbackAsync()
    {
        _pendingCallbackCount--;

        // _pendingCallbackCount returning to zero is Viva's turn boundary: the outermost
        // wait/get input/ask/show menu of the current chain has now finished running its callback
        // script *including* everything that script went on to do, because every suspension holds
        // a count of its own from Begin right through to the end of its callback. That makes this
        // the counterpart of Quest 5.10.2's one and only flush point - TryFinishTurn ->
        // TryRunOnFinallyScripts at the end of RunCallbackAndFinishTurn.
        //
        // Draining from every intermediate Begin/End pair instead (what Viva did up to #2177) ran
        // items reentrantly, half-way through an unrelated cascade and ahead of statements still
        // pending higher up the callback's own stack - which silently swallowed a room
        // description in a real published game (#2179). Gating on _awaitingResolutionCount alone
        // isn't enough either: it drops to zero the moment a suspension resolves, before its
        // callback script has run a single statement.
        //
        // This also subsumes the old "_awaitingResolutionCount == 0" condition - a dormant
        // suspension holds a _pendingCallbackCount for at least as long as it is dormant, so the
        // count can only be zero when nothing is dormant either. And nothing gets stranded by
        // waiting for it: an item only ever reaches a queue while a suspension is outstanding,
        // and that suspension's own End is guaranteed to run (callbacks resolve, cancel, or
        // report an error, all through the same finally block) and to bring the count back down.
        if (_pendingCallbackCount == 0)
        {
            await FlushDeferredOnReadyQueueAsync();

            // Run any FinishTurn a command/event deferred past this callback (see
            // _finishTurnDeferred). Quest 5 orders these the same way round: TryFinishTurn flushes
            // the on-ready queue first, then runs FinishTurn.
            await RunDeferredFinishTurnAsync();
        }
    }

    private async Task FlushDeferredOnReadyQueueAsync()
    {
        if (_isFlushingOnReadyQueue)
        {
            return;
        }

        _isFlushingOnReadyQueue = true;
        try
        {
            // Stop (without discarding what's left) as soon as _awaitingResolutionCount goes above
            // zero part-way through: a flushed item can itself open a *new* dormant
            // wait/get input/ask/show menu (e.g. a room's 'beforeenter' containing its own wait{}
            // for "press any key"), and anything still queued has to hold until that resolves,
            // exactly like AddOnReady's registration-time check. Running ahead of it would let a
            // later stage's 'on ready' (e.g. Grid_CalculateMapCoordinates) fire before the wait it
            // was meant to follow - which left unset map coordinates in a real published game.
            // The new suspension's own End reaches the zero-count boundary above once it resolves,
            // resuming the flush from here. Quest 5's flush is a flat foreach with no such check;
            // this is a deliberate divergence, and the conservative direction to diverge in.
            while (_deferredOnReadyQueue.Count > 0 && _awaitingResolutionCount == 0 &&
                   State != GameState.Finished)
            {
                var (script, context) = _deferredOnReadyQueue[0];
                _deferredOnReadyQueue.RemoveAt(0);
                await RunScriptAsync(script, context);
            }
        }
        finally
        {
            _isFlushingOnReadyQueue = false;
        }
    }

    public string? GetResourceData(string filename)
    {
        if (filename.Contains(".."))
        {
            throw new Exception("Invalid filename");
        }

        var stream = GetResourceStream(filename);
        if (stream == null)
        {
            return null;
        }

        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }

    public static string[] GetEmbeddedResources()
    {
        return Assembly.GetExecutingAssembly().GetManifestResourceNames();
    }

    public static Stream? GetEmbeddedResourceStream(string name)
    {
        return Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
    }

    public class PackageIncludeFile
    {
        public required string Filename { get; set; }
        public required Stream Content { get; set; }
    }
}