using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices.JavaScript;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.Tasks;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.PlayerCore;

namespace QuestViva.WasmPlayer;

[SuppressMessage("ReSharper", "MemberCanBePrivate.Global")]
public partial class WasmPlayerBridge
{
    private static IGame? _game;
    private static PlayerHelper? _helper;
    private static WasmPlayerUi? _ui;

    // Set when Initialise/InitialiseWithSave fails so JS can surface the same
    // engine error text the Editor shows on load failure, instead of leaving the
    // start-screen spinner up indefinitely with no feedback. Cleared on success
    // (and never set when the failure happened before any load was attempted).
    private static string[] _initialiseErrors = [];

    // ── JS → C# exports ─────────────────────────────────────────────────────

    [JSExport]
    public static async Task<bool> Initialise(byte[] gameFileBytes, string filename)
    {
        var gameData = new GameData(gameFileBytes, filename, TakePendingAdjacentFiles());
        return await InitialiseCore(gameData, null);
    }

    // Loads a game with a save applied on top, for resuming a save-slot or an
    // imported .quest-save file — gameFileBytes/filename are always the
    // *original* game (never the save itself), so resource lookups (images,
    // sounds bundled in a .quest package) keep working; only saveBytes carries
    // the save's state overlay. See GameLauncher.GetGame(gameData, saveData).
    [JSExport]
    public static async Task<bool> InitialiseWithSave(byte[] gameFileBytes, string filename, byte[] saveBytes)
    {
        var gameData = new GameData(gameFileBytes, filename, TakePendingAdjacentFiles());
        using var saveStream = new MemoryStream(saveBytes);
        return await InitialiseCore(gameData, saveStream);
    }

    // An Included Library element only stores a filename (<include ref="lib.aslx"/> — see
    // IncludeSaver); a custom (non-built-in) library's actual content lives in whichever host
    // supplied the game bytes (the editor tab's adapter, an on-disk folder, ...), which this WASM
    // module has no access to itself — see editor-store.ts's previewInWasmPlayer /
    // local-play.ts's resolveAdjacentLibraryFiles. wasm-player.js stages each candidate's bytes
    // here, one at a time ([JSExport] can't marshal an array of blobs in one call — mirrors
    // WasmEditorBridge's identical AddAdjacentFile), before every Initialise/InitialiseWithSave
    // call (including a restart), which consumes and clears this regardless of outcome.
    private static readonly Dictionary<string, byte[]> PendingAdjacentFiles = [];

    [JSExport]
    public static void AddAdjacentFile(string filename, byte[] data)
    {
        PendingAdjacentFiles[filename] = data;
    }

    private static Dictionary<string, byte[]> TakePendingAdjacentFiles()
    {
        // Found whatever the case the game asks for them in, as on the Windows disk Quest 4 games
        // and most Quest 5 games were written on
        var files = new Dictionary<string, byte[]>(PendingAdjacentFiles, StringComparer.OrdinalIgnoreCase);
        PendingAdjacentFiles.Clear();
        return files;
    }

    // wasm-player.js's ?seed= and ?transcript= parameters. The editor's walkthrough Play and Record
    // pass ?seed= so a walkthrough replays with the same random numbers, and tests use both so a
    // browser run of a walkthrough can be diffed against the headless quest-e2e-tests harness's goldens.
    private static int? _randomSeed;
    private static List<TranscriptChunk>? _transcript;

    [JSExport]
    public static void SetRandomSeed(int seed) => _randomSeed = seed;

    // Back to letting each Initialise pick a seed of its own. Replay to here sets the seed of the
    // game it replays, and doesn't keep it for later Restarts.
    [JSExport]
    public static void ClearRandomSeed() => _randomSeed = null;

    // Set by wasm-player.js for the Editor's play-test (?source=editor), which follows each script
    // error with where it happened and a "Show in editor" link (see ScriptErrorLocationHtml).
    private static bool _editorPlayTest;

    [JSExport]
    public static void SetEditorPlayTest() => _editorPlayTest = true;

    // Set by wasm-player.js when the author is the one playing: the Editor's play-test, or an .aslx
    // (their source file) played with Debug on. Such a session also shows, in the game's output,
    // a <javascript> file that failed to load (see AddGameResourcesAsync).
    private static bool _authorSession;

    [JSExport]
    public static void SetAuthorSession() => _authorSession = true;

    // The <javascript> files this game session has already reported as failing to load, so a UI
    // rebuilt for an Interface change in the Preview doesn't report them again.
    private static readonly HashSet<string> ReportedScriptFailures = new(StringComparer.Ordinal);

    // "In talker › speak (for cindy), at: msg (x.alias) · Show in editor", the link carrying the
    // element and attribute for wasm-player.js to send to the Editor, then a line for each script
    // that called it: "called from greet › script, at: do (cindy, "speak") · Show in editor". Null
    // when none of it is known.
    internal static string? ScriptErrorLocationHtml(RuntimeError error)
    {
        var frames = error.CalledFrom ?? [];
        if (error.Element is null && frames.Length == 0) return null;

        var html = new StringBuilder("<span class=\"qv-error-location\">");
        var first = true;
        if (error.Element is { } element)
        {
            AppendLocation(html, "In", element, error.Attribute, error.Object, error.Filename, error.Statement);
            first = false;
        }

        foreach (var frame in frames)
        {
            if (!first) html.Append("<br/>");
            first = false;
            AppendLocation(html, "called from", frame.Element, frame.Attribute, frame.Object, frame.Filename,
                frame.Statement);
        }

        html.Append("</span><br/>");
        return html.ToString();
    }

    private static void AppendLocation(StringBuilder html, string lead, string element, string? attribute,
        string? obj, string? filename, string? statement)
    {
        static string Encode(string text) => WebUtility.HtmlEncode(text);
        var where = attribute is not null ? $"{element} › {attribute}" : element;
        html.Append($"{lead} <b>{Encode(where)}</b>");
        if (obj is not null) html.Append($" (for {Encode(obj)})");
        if (filename is not null) html.Append($" in {Encode(filename)}");
        if (statement is not null) html.Append($", at: <code>{Encode(statement)}</code>");
        html.Append($" · <a href=\"#\" class=\"qv-show-in-editor\" data-element=\"{Encode(element)}\"");
        if (attribute is not null) html.Append($" data-attribute=\"{Encode(attribute)}\"");
        html.Append(">Show in editor</a>");
    }

    // The errors this play session has reported, for the Debugger's Errors view. A restart starts
    // a new session, so InitialiseCore clears them.
    private static readonly RecentErrors SessionErrors = new();

    // For the Errors tab's label, which is redrawn after every turn while the Debugger is open.
    [JSExport]
    public static int GetRecentErrorCount() => SessionErrors.Total;

    [JSExport]
    public static string GetRecentErrorsJson() =>
        JsonSerializer.Serialize(new RecentErrorsData(SessionErrors.Total, SessionErrors.ToArray()),
            WasmJsonContext.Default.RecentErrorsData);

    [JSExport]
    public static void StartTranscriptCapture() => _transcript = [];

    [JSExport]
    public static string TakeTranscriptJson()
    {
        var chunks = _transcript?.ToArray() ?? [];
        _transcript?.Clear();
        return JsonSerializer.Serialize(chunks, WasmJsonContext.Default.TranscriptChunkArray);
    }

    [JSExport]
    public static async Task<string> EvaluateExpression(string expression)
    {
        var value = await RequireWorldModel().EvaluateAsync(expression);
        return Convert.ToString(value, CultureInfo.InvariantCulture) ?? "";
    }

    [JSExport]
    public static Task<bool> AssertExpression(string expression) => RequireWorldModel().AssertAsync(expression);

    private static WorldModel RequireWorldModel() =>
        _game as WorldModel
        ?? throw new InvalidOperationException("Expression evaluation needs a Quest 5 (.aslx or .quest) game");

    // Manual clock (?clock=manual) mirrors the headless harness, which only advances game time for a
    // walkthrough's tick:N lines and to fire SetTimeout timers after each step, instead of on
    // player.js's real 1-second interval.
    private static int _lastTimerRequest;

    [JSExport]
    public static async Task TickClock(int seconds)
    {
        _lastTimerRequest = 0;
        await Tick(seconds);
    }

    // SetTimeout creates timers named "timeout" + N. Returns false once none is pending, so the
    // caller can click through any wait a timer opened before firing the next one.
    [JSExport]
    public static async Task<bool> FireNextTimeout()
    {
        if (_game is not WorldModel world || world.State == GameState.Finished) return false;
        var pending = world.Elements.GetElements(ElementType.Timer)
            .Any(t => t.Name.StartsWith("timeout", StringComparison.Ordinal) && t.Fields.GetAsType<bool>("enabled"));
        if (!pending) return false;
        await TickClock(_lastTimerRequest > 0 ? _lastTimerRequest : 1);
        return true;
    }

    // Records what the engine emitted, before any player-side formatting, matching what the
    // headless harness's IPlayer sees.
    // A Preview also keeps the game's text for each step the player takes, which Replay to here
    // compares its own output with (wasm-player.js's captureOutput). It goes through the UI
    // buffer, so it reaches the player in order with the rest of the turn's calls.
    private static void CaptureTranscript(string type, string text)
    {
        _transcript?.Add(new TranscriptChunk(type, text));
        if (_editorPlayTest && type == "text") _ui?.BufferStepOutput(text);
        if (type == "text") _walkthroughStepHtml?.Add(text);
    }

    private static async Task<bool> InitialiseCore(GameData gameData, Stream? saveData)
    {
        _game?.Finish();
        // Cleared first: a file that isn't a game returns below without loading, and mustn't show
        // the last failed game's errors.
        _initialiseErrors = [];

        var launcher = new GameLauncher(new WorldModelFactory());
        try
        {
            _game = launcher.GetGame(gameData, saveData);
        }
        catch (NotSupportedException ex)
        {
            // A file no engine plays (a .zip): say so, rather than the start screen's bare
            // "Unknown error" (#3387).
            _game = null;
            _initialiseErrors = [ex.Message];
            return false;
        }

        if (_randomSeed is { } seed) _game.SetRandomSeed(seed);

        _ui = new WasmPlayerUi(gameData.GameId, _game);
        _helper = new PlayerHelper(_game, _ui);
        _ui.SetHelper(_helper);

        _game.PrintText += text => CaptureTranscript("text", text);
        SessionErrors.Clear();
        ReportedScriptFailures.Clear();
        _game.LogError += ex =>
        {
            SessionErrors.Add(new RuntimeError(ex.Message));
            CaptureTranscript("error", ex.Message);
            _ui.OutputText("[Sorry, an error occurred]");
            JsConsoleError(ex.Message);
        };
        if (_game is WorldModel worldModel)
        {
            worldModel.RuntimeErrorPrinted += error =>
            {
                SessionErrors.Locate(error);
                if (_editorPlayTest && ScriptErrorLocationHtml(error) is { } html) _ui.OutputText(html);
            };
        }

        _game.UpdateList += (listType, items) => _ui.HandleUpdateList(listType, items);
        _game.UpdatePaneList += (paneId, items) => _ui.HandleUpdatePaneList(paneId, items);
        _game.Finished += () => _ui.HandleFinished();
        _lastTimerRequest = 0;
        _game.RequestNextTimerTick += seconds =>
        {
            _lastTimerRequest = seconds;
            _ui.SetPendingTimerTick(seconds);
        };
        // A script can open its *next* suspension (e.g. a puzzle loop's next get input) before
        // the one currently resolving has finished draining deferred on-ready work (map redraws,
        // JS.updateLocation, etc.) - _turnSuspendedTcs only resolves once per command, on the
        // *first* such signal, so the FlushBufferAndYieldAsync call after `await _game.SendCommand`
        // can fire before that later output is buffered, and it then only shows up a turn late.
        // TurnSuspended fires on every occurrence (not just the first), so flush on each one -
        // FlushBuffer is a cheap no-op when nothing new is buffered.
        _game.TurnSuspended += () => _ui.FlushBuffer();

        var (ok, errors) = await _helper.Initialise(_ui);
        // A game that failed to load still gets a UI, to show its errors in.
        await JsPreparePlayerUi(ok ? ChoosePlayerUi(_game) : LegacyPlayerUi);
        if (!ok)
        {
            // Stash the errors for JS to fetch (GetInitialiseErrorsJson) so it can
            // display them on the start screen — outputting them to the game pane
            // alone leaves them hidden under the #qv-start overlay while the JS side
            // still thinks the game is loading.
            _initialiseErrors = errors.ToArray();
            // Encoded: they quote names and values from the game file, and the game hasn't been
            // let run anything, so markup in them mustn't (#3361).
            _ui.OutputText(string.Join("<br/>", errors.Select(WebUtility.HtmlEncode)) + "<br/>");
            await _ui.FlushBufferAndYieldAsync();
            return false;
        }
        await AddGameResourcesAsync(_game, _ui);
        return true;
    }

    // How long the game's <javascript> files may take to load, all together, before the game starts
    // without the ones still loading (#3349): a server that takes the request and then stalls fires
    // neither load nor error. A game's scripts are small (tens of KB; a big library is a few
    // hundred), and they load after the game file, which came over the same connection and is
    // usually bigger, so a connection that delivered the game delivers its scripts well inside
    // this. Each still gets ScriptLoadMinimum, so a script after a stalled one isn't given up on
    // before it has had a chance; a stalled host then costs ScriptLoadMinimum more for each script.
    private static readonly TimeSpan ScriptLoadBudget = TimeSpan.FromSeconds(30);
    private static readonly TimeSpan ScriptLoadMinimum = TimeSpan.FromSeconds(5);

    // The game's own scripts and stylesheets, added to a UI that has just been swapped in.
    private static async Task AddGameResourcesAsync(IGame game, WasmPlayerUi ui)
    {
        var scripts = game.GetExternalScripts();
        if (scripts != null)
        {
            var loading = Stopwatch.StartNew();
            foreach (var script in scripts)
            {
                var timeout = ScriptLoadBudget - loading.Elapsed;
                if (timeout < ScriptLoadMinimum) timeout = ScriptLoadMinimum;
                try
                {
                    await JsAddExternalScript(await ui.GetUrlAsync(script), (int)timeout.TotalMilliseconds);
                }
                catch (JSException ex)
                {
                    // A missing, broken or stalled file: the game starts without it, as it did in
                    // Quest 5, rather than staying on "Loading…" (#3346, #3349). wasm-player.js's
                    // addExternalScript says which.
                    ReportScriptLoadFailure(script, ui, timedOut: ex.Message.Contains("Timed out loading script"));
                }
            }
        }

        var stylesheets = game.GetExternalStylesheets();
        if (stylesheets != null)
        {
            foreach (var stylesheet in stylesheets)
                JsAddExternalStylesheet(stylesheet);
        }

        // Every Initialise, so a restart or a restored save gets it back, and a game without one
        // clears what the last game had.
        JsSetGameStylesheet(game.GetGameStylesheet() ?? "");
    }

    // Logs a <javascript> file that didn't load and lists it in the Debugger's Errors view. The
    // author also sees it in the game's output; a player gets only the console, as in Quest 5, which
    // went on without the script and said nothing.
    private static void ReportScriptLoadFailure(string script, WasmPlayerUi ui, bool timedOut)
    {
        if (!ReportedScriptFailures.Add(script)) return;
        // A file that timed out may still arrive, and then runs (see addExternalScript).
        var message = timedOut
            ? $"The JavaScript file \"{script}\" is taking too long to load. The game is running without it, and runs it if it arrives later."
            : $"Could not load the JavaScript file \"{script}\". The game is running without it.";
        SessionErrors.Add(new RuntimeError(message));
        // Not in the transcript: it's about the page the game runs in, not the game, and a
        // headless session, which never loads <javascript> files, has no such entry to compare.
        JsConsoleError(message);
        if (_authorSession)
        {
            ui.OutputText($"<span class=\"qv-script-load-error\">{WebUtility.HtmlEncode(message)}</span><br/>");
        }
    }

    // ── The editor's live Preview ────────────────────────────────────────────
    // Interface tab and stylesheet changes reach a running Preview without restarting it (see
    // wasm-player.js's applyInterfaceChanges): SetGameAttributes copies them onto the game, then,
    // unless only the stylesheet changed, RebuildPlayerUi swaps in a fresh UI and ReapplyInterface
    // sets it up as a restore would, with the output so far.

    // attributesJson is an object of the changed attributes' values, as
    // WasmEditorBridge.GetLiveInterfaceAttributes gives them.
    [JSExport]
    public static void SetGameAttributes(string attributesJson)
    {
        if (_game is not WorldModel worldModel) return;
        using var document = JsonDocument.Parse(attributesJson);
        foreach (var property in document.RootElement.EnumerateObject())
        {
            object? value = property.Value.ValueKind switch
            {
                JsonValueKind.String => property.Value.GetString(),
                JsonValueKind.True => true,
                JsonValueKind.False => false,
                JsonValueKind.Number when property.Value.TryGetInt32(out var i) => i,
                JsonValueKind.Number => property.Value.GetDouble(),
                // A list of strings, such as the game's font files
                JsonValueKind.Array => new QuestList<string>(property.Value.EnumerateArray()
                    .Select(item => item.GetString() ?? "")),
                _ => null,
            };
            worldModel.SetGameAttributeFromEditor(property.Name, value);
        }

        JsSetGameStylesheet(_game.GetGameStylesheet() ?? "");
    }

    [JSExport]
    public static async Task RebuildPlayerUi()
    {
        if (_game == null || _ui == null) return;
        // Choosing again lets the classic interface option switch UIs.
        await JsPreparePlayerUi(ChoosePlayerUi(_game));
        await AddGameResourcesAsync(_game, _ui);
        _ui.ResetLists();
    }

    [JSExport]
    public static async Task ReapplyInterface(string html)
    {
        if (_game is not WorldModel worldModel || _ui == null) return;
        await worldModel.ReapplyInterfaceAsync(html);
        // The fresh UI doesn't know a finished game has finished.
        if (_ui.IsFinished) _ui.HandleFinished();
        await _ui.FlushBufferAndYieldAsync();
    }

    private const string LegacyPlayerUi = "legacy";
    private const string V2PlayerUi = "v2";

    // Which player UI a game gets (docs/archive/ui-v2-plan.md, "How a game gets its UI"): v2 for a game
    // saved as ASL 610 or later, unless it opts out with game.classicinterface; legacy for
    // everything older, including Quest 4 games. ?ui= overrides it (wasm-player.js's
    // preparePlayerUi).
    private static string ChoosePlayerUi(IGame game) =>
        game is WorldModel { Version: >= WorldModelVersion.v610 } worldModel
        && !worldModel.Game.Fields.GetAsType<bool>("classicinterface")
            ? V2PlayerUi
            : LegacyPlayerUi;

    [JSExport]
    public static string GetGameId() => _ui?.GameId ?? string.Empty;

    // The engine's load/initialise errors from the most recent
    // Initialise/InitialiseWithSave call, if it failed (empty otherwise). JS
    // reads this when Initialise returns false to put the real reason on the
    // start screen rather than leaving the loading spinner spinning forever.
    [JSExport]
    public static string GetInitialiseErrorsJson() =>
        JsonSerializer.Serialize(_initialiseErrors, WasmJsonContext.Default.StringArray);

    // The game's own embedded identity (IFID, the <gameid> element in its
    // .aslx/save XML) — stable regardless of how/where the game was loaded
    // from, unlike GetGameId()/the loading filename, which for
    // textadventures.co.uk games is always "game.aslx" no matter which game
    // it actually is. Used to tell genuinely different games apart when
    // validating an uploaded save file.
    [JSExport]
    public static string GetGameIfid() => _game?.GameID ?? string.Empty;

    // For the Save/Load dialog's "Copy for a bug report": the seed the game's random numbers started
    // from (a loaded save's own), so an author can replay the player's commands with a walkthrough.
    [JSExport]
    public static int GetRandomSeed() => _game?.RandomSeed ?? 0;

    [JSExport]
    public static string GetPlayerVersion() => VersionInfo.Version;

    // Player-chrome Save/Load dialog strings, sourced from the game's own
    // per-language Core library templates when available (see
    // ChromeStrings.Resolve) - always returns every key, English by default,
    // so JS never needs its own fallback table.
    [JSExport]
    public static string GetChromeStringsJson() =>
        JsonSerializer.Serialize(ChromeStrings.Resolve(_game as WorldModel), WasmJsonContext.Default.DictionaryStringString);

    // The game's LanguageId template ("en", "de", ...), for the page's lang
    // attribute; empty for a V4 game, or one whose library doesn't set it.
    [JSExport]
    public static string GetLanguageId() => (_game as WorldModel)?.LanguageId ?? string.Empty;

    // The word to send for one of the game's built-in commands ("look", "inventory", "wait"), in
    // its own language, for gamepad.js's buttons; empty when there's none to use (a Quest 4 game).
    [JSExport]
    public static string GetCommandWord(string commandName) => CommandWords.Get(_game, commandName) ?? string.Empty;

    [JSExport]
    // Returns once the game's start has finished or is waiting on the player, whichever is first.
    // A Quest 5+ game's Begin() already does that, but a Quest 4 game's doesn't return until its
    // start script has finished, menus and "press a key" included - and wasm-player.js keeps the
    // start screen up until this returns.
    public static async Task Begin()
    {
        if (_game == null || _ui == null) return;
        var suspended = new TaskCompletionSource();
        void OnSuspended() => suspended.TrySetResult();
        _game.TurnSuspended += OnSuspended;
        try
        {
            var begin = _game.Begin();
            if (await Task.WhenAny(begin, suspended.Task) == begin) await begin;
        }
        finally
        {
            _game.TurnSuspended -= OnSuspended;
        }
        await _ui.FlushBufferAndYieldAsync();
    }

    [JSExport]
    public static async Task SendCommand(string command, int tickCount, string? metadataJson)
    {
        if (_game == null || _ui == null || _ui.IsFinished) return;
        IDictionary<string, string> metadata = string.IsNullOrEmpty(metadataJson)
            ? []
            : JsonSerializer.Deserialize(metadataJson, WasmJsonContext.Default.DictionaryStringString)
              ?? [];
        await _game.SendCommand(command, tickCount, metadata);
        await _ui.FlushBufferAndYieldAsync();
    }

    [JSExport]
    public static async Task SendEvent(string eventName, string param)
    {
        if (_game == null || _ui == null || _ui.IsFinished) return;
        await _game.SendEvent(eventName, param);
        await _ui.FlushBufferAndYieldAsync();
    }

    [JSExport]
    public static async Task FinishWait()
    {
        if (_game == null || _ui == null) return;
        _ui.PromptAnswered();
        await _game.FinishWait();
        await _ui.FlushBufferAndYieldAsync();
    }

    [JSExport]
    public static async Task FinishPause()
    {
        if (_game == null || _ui == null) return;
        _ui.PromptAnswered();
        await _game.FinishPause();
        await _ui.FlushBufferAndYieldAsync();
    }

    [JSExport]
    public static async Task SetMenuResponse(string? response)
    {
        if (_game == null || _ui == null) return;
        _ui.PromptAnswered();
        await _game.SetMenuResponse(response);
        await _ui.FlushBufferAndYieldAsync();
    }

    [JSExport]
    public static async Task SetQuestionResponse(bool response)
    {
        if (_game == null || _ui == null) return;
        _ui.PromptAnswered();
        await _game.SetQuestionResponse(response);
        await _ui.FlushBufferAndYieldAsync();
    }

    [JSExport]
    public static async Task Tick(int elapsedTime)
    {
        if (_game == null || _ui == null || _ui.IsFinished) return;
        if (_ui.Runner != null)
        {
            _ui.Runner.QueueTick(elapsedTime);
            return;
        }
        await _game.Tick(elapsedTime);
        await _ui.FlushBufferAndYieldAsync();
    }

    // Split in two because the JS interop source generator doesn't support
    // Task<byte[]> as a JSExport return type (only plain, synchronous byte[]
    // — see SYSLIB1072). PrepareSaveGame does the (possibly awaited) work and
    // stashes the result; GetSaveGameBytes hands it back synchronously.
    private static byte[]? _pendingSaveBytes;

    [JSExport]
    public static async Task PrepareSaveGame(string html)
    {
        _pendingSaveBytes = _game == null ? [] : await _game.SaveAsync(html);
    }

    [JSExport]
    public static byte[] GetSaveGameBytes() => _pendingSaveBytes ?? [];

    // Why the game won't be saved right now (game.cansave is false), or null when it can be. The
    // saves dialog asks before offering to save, and GameSaver again before it saves. Quest 1–4
    // games have no such attribute.
    [JSExport]
    public static string? GetSaveRefusal() => (_game as WorldModel)?.GetSaveRefusal();

    // ── Debugger ─────────────────────────────────────────────────────────────
    // Surfaces IGameDebug's data as JSON strings for a plain-JS dialog (see
    // wasm-player.js) to render, following the existing convention for
    // structured cross-boundary payloads (JsUpdateList etc).

    private static IGameDebug? GameDebug => _game as IGameDebug;

    [JSExport]
    public static bool IsDebugEnabled() => GameDebug?.DebugEnabled ?? false;

    [JSExport]
    public static string GetDebuggerObjectTypesJson() =>
        JsonSerializer.Serialize(GameDebug?.DebuggerObjectTypes.ToArray() ?? [], WasmJsonContext.Default.StringArray);

    [JSExport]
    public static string GetDebugObjectsJson(string type) =>
        JsonSerializer.Serialize(GameDebug?.GetObjects(type).ToArray() ?? [], WasmJsonContext.Default.StringArray);

    [JSExport]
    public static string GetDebugDataJson(string tab, string obj) =>
        JsonSerializer.Serialize(GameDebug?.GetDebugData(tab, obj) ?? DebugData.Empty, WasmJsonContext.Default.DebugData);

    [JSExport]
    public static string GetWalkthroughNamesJson() =>
        JsonSerializer.Serialize(GameDebug?.Walkthroughs.Walkthroughs.Keys.ToArray() ?? [], WasmJsonContext.Default.StringArray);

    [JSExport]
    public static string GetWalkthroughStepsJson(string name)
    {
        string[] steps = [];
        if (GameDebug != null && GameDebug.Walkthroughs.Walkthroughs.TryGetValue(name, out var walkthrough))
        {
            try
            {
                steps = walkthrough.Steps;
            }
            catch (InvalidOperationException)
            {
                // Its steps aren't a list. RunWalkthrough reports why.
            }
        }

        return JsonSerializer.Serialize(steps, WasmJsonContext.Default.StringArray);
    }

    [JSExport]
    public static async Task<string?> SetDebugAttribute(string element, string attribute, string valueExpression)
    {
        if (GameDebug == null) return "Debugging is not available for this game";
        return await GameDebug.SetAttributeAsync(element, attribute, valueExpression);
    }

    [JSExport]
    public static async Task<string?> RunWalkthrough(string name)
    {
        // Until this run's own: a walkthrough that can't run has none
        _lastWalkthroughOutput = null;
        if (_ui == null || GameDebug == null) return "Debugging is not available for this game";
        if (_ui.Runner != null) return "A walkthrough is already running";

        var runner = new WalkthroughRunner(GameDebug, name);
        WalkthroughOutputCheck check;
        try
        {
            if (runner.Steps == 0) return $"Walkthrough \"{name}\" was not found or has no steps";
            check = new WalkthroughOutputCheck(GameDebug.Walkthroughs.Walkthroughs[name]);
        }
        catch (InvalidOperationException ex)
        {
            return ex.Message;
        }

        // Each step's output, to compare with the walkthrough's recorded output (WalkthroughOutput).
        runner.StepStarting += _ =>
        {
            _walkthroughStepHtml = [];
            return Task.CompletedTask;
        };
        runner.StepFinished += index =>
        {
            check.Step(index, WalkthroughOutput.FromHtml(_walkthroughStepHtml ?? []));
            _walkthroughStepHtml = null;
            return Task.CompletedTask;
        };
        try
        {
            return await RunRunner(_ui, runner);
        }
        finally
        {
            _walkthroughStepHtml = null;
            _lastWalkthroughOutput = OutputData(name, check, _lastRunCompleted);
        }
    }

    // The HTML the game has printed during the walkthrough step that's running, while RunWalkthrough
    // collects it.
    private static List<string>? _walkthroughStepHtml;

    private static WalkthroughOutputData? _lastWalkthroughOutput;

    // How the output of the last walkthrough RunWalkthrough ran compares with its recorded output,
    // as JSON, or "null" (WalkthroughOutputData). The editor's Play shows it, and offers to keep the
    // new output when every step ran.
    [JSExport]
    public static string GetLastWalkthroughOutputJson() => _lastWalkthroughOutput == null
        ? "null"
        : JsonSerializer.Serialize(_lastWalkthroughOutput, WasmJsonContext.Default.WalkthroughOutputData);

    private static WalkthroughOutputData OutputData(string name, WalkthroughOutputCheck check, bool completed)
    {
        var changed = check.ChangedStep;
        return new WalkthroughOutputData(
            name,
            check.OwnStepLines,
            completed && check.AllStepsRan,
            check.HasRecordedOutput,
            changed,
            changed is { } c ? check.RecordedText(c) : null,
            changed is { } a ? check.ActualText(a) : null,
            check.Unrecorded,
            completed && check.AllStepsRan ? check.Entries.ToArray() : null);
    }

    // Replay to here in an editor Preview (docs/preview-pane-and-replay.md, decision 6): runs the
    // steps the player recorded, as a JSON array of { text, elapsedTime, metadata }, with tick:N
    // for the game time that passed between inputs. Tells the player when each step starts and
    // finishes (replayStep), so it can compare each step's output with the recorded output.
    // Returns null once every step has run, or why it stopped.
    [JSExport]
    public static async Task<string?> RunSteps(string stepsJson)
    {
        if (_ui == null || GameDebug == null) return "Replay is not available for this game";
        if (_ui.Runner != null) return "A walkthrough is already running";

        WalkthroughRunner.Step[] steps;
        try
        {
            steps = JsonSerializer.Deserialize(stepsJson, WasmJsonContext.Default.StepArray) ?? [];
        }
        catch (JsonException ex)
        {
            return ex.Message;
        }

        var ui = _ui;
        var runner = new WalkthroughRunner(GameDebug, steps) { Echo = false };
        runner.StepStarting += index =>
        {
            ui.FlushBuffer();
            JsReplayStep(index, false);
            return Task.CompletedTask;
        };
        runner.StepFinished += index =>
        {
            ui.FlushBuffer();
            JsReplayStep(index, true);
            return Task.CompletedTask;
        };
        return await RunRunner(ui, runner);
    }

    // Whether the last walkthrough or step list that ran ran every step: it wasn't cancelled, and
    // no assert failed. A Preview whose walkthrough Play ran to the end can replay on top of it.
    private static bool _lastRunCompleted;

    [JSExport]
    public static bool LastRunCompleted() => _lastRunCompleted;

    private static async Task<string?> RunRunner(WasmPlayerUi ui, WalkthroughRunner runner)
    {
        _lastRunCompleted = false;
        ui.Runner = runner;
        try
        {
            // A wait, pause, menu or question the game was already holding the turn on when the
            // walkthrough started (a start script's wait, say) is the runner's to answer first:
            // its steps would otherwise run alongside the suspended script (#3042).
            ui.HandPromptToRunner(runner);
            await runner.Run();
            _lastRunCompleted = runner.Completed;
            return null;
        }
        catch (Exception ex)
        {
            return ex.Message;
        }
        finally
        {
            ui.Runner = null;
            ui.ReturnPromptsFrom(runner);
            await ui.FlushBufferAndYieldAsync();
        }
    }

    [JSExport]
    public static void CancelWalkthrough() => _ui?.Runner?.Cancel();

    // ── C# → JS imports ─────────────────────────────────────────────────────

    [JSImport("addTextAndScroll", "wasm-player")]
    internal static partial void JsAddTextAndScroll(string html);

    [JSImport("createNewDiv", "wasm-player")]
    internal static partial void JsCreateNewDiv(string alignment);

    [JSImport("bindMenu", "wasm-player")]
    internal static partial void JsBindMenu(string linkId, string verbs, string text, string elementId);

    [JSImport("showMenu", "wasm-player")]
    internal static partial void JsShowMenu(string caption, string optionsJson, bool allowCancel);

    [JSImport("showQuestion", "wasm-player")]
    internal static partial void JsShowQuestion(string caption);

    [JSImport("beginWait", "wasm-player")]
    internal static partial void JsBeginWait();

    [JSImport("setTurnPending", "wasm-player")]
    internal static partial void JsSetTurnPending(bool pending);

    [JSImport("beginPause", "wasm-player")]
    internal static partial void JsBeginPause(int ms);

    [JSImport("stepOutput", "wasm-player")]
    internal static partial void JsStepOutput(string html);

    [JSImport("replayStep", "wasm-player")]
    internal static partial void JsReplayStep(int index, bool finished);

    [JSImport("dismissPrompt", "wasm-player")]
    internal static partial void JsDismissPrompt();

    [JSImport("updateLocation", "wasm-player")]
    internal static partial void JsUpdateLocation(string location);

    [JSImport("setGameName", "wasm-player")]
    internal static partial void JsSetGameName(string name);

    [JSImport("clearScreen", "wasm-player")]
    internal static partial void JsClearScreen();

    [JSImport("panesVisible", "wasm-player")]
    internal static partial void JsPanesVisible(bool visible);

    [JSImport("updateStatus", "wasm-player")]
    internal static partial void JsUpdateStatus(string text);

    [JSImport("setBackground", "wasm-player")]
    internal static partial void JsSetBackground(string colour);

    [JSImport("setForeground", "wasm-player")]
    internal static partial void JsSetForeground(string colour);

    [JSImport("updateList", "wasm-player")]
    internal static partial void JsUpdateList(string listName, string itemsJson);

    [JSImport("updatePaneList", "wasm-player")]
    internal static partial void JsUpdatePaneList(string paneId, string itemsJson);

    [JSImport("updateObjectLinks", "wasm-player")]
    internal static partial void JsUpdateObjectLinks(string verbsJson);

    [JSImport("updateCompass", "wasm-player")]
    internal static partial void JsUpdateCompass(string data);

    [JSImport("gameFinished", "wasm-player")]
    internal static partial void JsGameFinished();

    [JSImport("requestNextTimerTick", "wasm-player")]
    internal static partial void JsRequestNextTimerTick(int seconds);

    [JSImport("uiShow", "wasm-player")]
    internal static partial void JsUiShow(string element);

    [JSImport("uiHide", "wasm-player")]
    internal static partial void JsUiHide(string element);

    [JSImport("loadHtml", "wasm-player")]
    internal static partial void JsLoadHtml(string html);

    [JSImport("markScrollPosition", "wasm-player")]
    internal static partial void JsMarkScrollPosition();

    [JSImport("scrollToEnd", "wasm-player")]
    internal static partial void JsScrollToEnd();

    [JSImport("requestSave", "wasm-player")]
    internal static partial void JsRequestSave();

    // Loads the chosen player UI bundle (once per page) and swaps in a fresh copy of its markup.
    // Called between loading a game and running any of its own scripts, which commonly reach into
    // the UI's DOM. See wasm-player.js's preparePlayerUi.
    [JSImport("preparePlayerUi", "wasm-player")]
    internal static partial Task JsPreparePlayerUi(string ui);

    [JSImport("addExternalScript", "wasm-player")]
    internal static partial Task JsAddExternalScript(string url, int timeoutMs);

    [JSImport("setGameStylesheet", "wasm-player")]
    internal static partial void JsSetGameStylesheet(string css);

    [JSImport("addExternalStylesheet", "wasm-player")]
    internal static partial void JsAddExternalStylesheet(string url);

    [JSImport("playSound", "wasm-player")]
    internal static partial void JsPlaySound(string url, bool synchronous, bool looped);

    [JSImport("stopSound", "wasm-player")]
    internal static partial void JsStopSound();

    [JSImport("runScript", "wasm-player")]
    internal static partial void JsRunScript(string call);

    [JSImport("jsYield", "wasm-player")]
    internal static partial Task JsYield();

    [JSImport("setCompassDirections", "wasm-player")]
    internal static partial void JsSetCompassDirections(string dirsJson);

    [JSImport("setInterfaceString", "wasm-player")]
    internal static partial void JsSetInterfaceString(string name, string text);

    [JSImport("setPanelContents", "wasm-player")]
    internal static partial void JsSetPanelContents(string html);

    [JSImport("consoleError", "wasm-player")]
    internal static partial void JsConsoleError(string message);

    [JSImport("consoleLog", "wasm-player")]
    internal static partial void JsConsoleLog(string message);

    [JSImport("getResourceUrl", "wasm-player")]
    internal static partial Task<string> JsGetResourceUrl(string filename);

    // ── Inner UI class ───────────────────────────────────────────────────────

    private static readonly Dictionary<string, string> ElementMap = new()
    {
        { "Panes", "#gamePanes" },
        { "Location", "#location" },
        { "Command", "#txtCommandDiv" }
    };

    private sealed class WasmPlayerUi : IPlayerHelperUI
    {
        private readonly Dictionary<string, string> _resourceUrls = new(StringComparer.OrdinalIgnoreCase);
        private readonly ListHandler _listHandler;
        private readonly IGame _game;
        private PlayerHelper? _helper;

        // Buffered JS calls — flushed at turn end or before any interactive call.
        private readonly List<Action> _uiBuffer = [];
        // Only the last requestNextTimerTick per turn matters; older ones are stale.
        private int? _pendingTimerTick = null;

        public string GameId { get; }
        public bool IsFinished { get; private set; }

        // Non-null while a debugger walkthrough is running — see RunWalkthrough
        // JSExport. When set, IPlayer calls that would normally prompt the user
        // (menu/wait/pause/question/synchronous sound) are instead answered by
        // the runner's own recorded steps.
        private WalkthroughRunner? _runner;

        // The wait, pause or pre-600 menu/question dialog the player is being shown, as the call
        // that hands it to a walkthrough runner instead; null once the player has answered it.
        // v600+ inline menus and questions aren't tracked: they're answered by an ordinary
        // command (a typed or clicked number), which a walkthrough step already sends.
        private Action<WalkthroughRunner>? _promptOnScreen;

        public void PromptAnswered() => _promptOnScreen = null;

        // A walkthrough or replay that stopped part way (a step failed, or it was cancelled) may
        // leave the game holding the turn on a prompt the runner took from the player: show it to
        // the player again, or nothing could answer it.
        public void ReturnPromptsFrom(WalkthroughRunner runner)
        {
            var player = (IPlayer) this;
            if (runner.OpenMenu is { } menu) player.ShowMenu(menu);
            if (runner.OpenQuestion is { } question) player.ShowQuestion(question.Caption, question.Inline);
            if (runner.OpenWait) player.DoWait();
            if (runner.OpenPause) player.DoPause(0);
        }

        public void BufferStepOutput(string text) => _uiBuffer.Add(() => JsStepOutput(text));

        public void HandPromptToRunner(WalkthroughRunner runner)
        {
            var prompt = _promptOnScreen;
            if (prompt == null) return;
            _promptOnScreen = null;
            FlushBuffer();
            JsDismissPrompt();
            prompt(runner);
        }

        public WalkthroughRunner? Runner
        {
            get => _runner;
            set
            {
                if (_runner != null)
                {
                    _runner.Output -= RunnerOutput;
                    _runner.ClearBuffer -= RunnerClearBuffer;
                }

                _runner = value;
                if (_runner != null)
                {
                    _runner.Output += RunnerOutput;
                    _runner.ClearBuffer += RunnerClearBuffer;
                }
            }
        }

        private Task RunnerOutput(string text)
        {
            OutputText(text);
            return Task.CompletedTask;
        }

        private Task RunnerClearBuffer()
        {
            FlushBuffer();
            return Task.CompletedTask;
        }

        public WasmPlayerUi(string gameId, IGame game)
        {
            GameId = gameId;
            _game = game;
            _listHandler = new ListHandler((identifier, args) =>
            {
                if (identifier == "updateList"
                    && args?.Length == 2
                    && args[0] is string listName
                    && args[1] is Dictionary<string, string> items)
                {
                    var json = JsonSerializer.Serialize(items, WasmJsonContext.Default.DictionaryStringString);
                    _uiBuffer.Add(() => JsUpdateList(listName, json));
                }
                else if (identifier == "updatePaneList"
                         && args?.Length == 2
                         && args[0] is string paneId
                         && args[1] is Dictionary<string, string> paneItems)
                {
                    var json = JsonSerializer.Serialize(paneItems, WasmJsonContext.Default.DictionaryStringString);
                    _uiBuffer.Add(() => JsUpdatePaneList(paneId, json));
                }
                else if (identifier == "updateCompass"
                         && args?.Length == 1
                         && args[0] is string compassData)
                {
                    _uiBuffer.Add(() => JsUpdateCompass(compassData));
                }
                else if (identifier == "updateObjectLinks"
                         && args?.Length == 1
                         && args[0] is Dictionary<string, string> verbsData)
                {
                    var json = JsonSerializer.Serialize(verbsData, WasmJsonContext.Default.DictionaryStringString);
                    _uiBuffer.Add(() => JsUpdateObjectLinks(json));
                }
            });
        }

        public void SetHelper(PlayerHelper helper) => _helper = helper;

        public async Task<string> GetUrlAsync(string filename)
        {
            if (_resourceUrls.TryGetValue(filename, out var cached))
                return cached;

            var stream = _game.GetResourceStream(filename);
            if (stream != null)
            {
                using var ms = new MemoryStream();
                stream.CopyTo(ms);
                var mimeType = PlayerHelper.GetContentType(filename);
                var dataUrl = $"data:{mimeType};base64,{Convert.ToBase64String(ms.ToArray())}";
                _resourceUrls[filename] = dataUrl;
                return dataUrl;
            }

            var url = await JsGetResourceUrl(filename);
            _resourceUrls[filename] = url;
            return url;
        }

        // Flush accumulated PlayerHelper text into the buffer (preserving ordering
        // relative to other buffered calls), then execute every buffered call and
        // emit the pending timer tick if one exists.
        public void FlushBuffer()
        {
            if (_helper != null)
                OutputText(_helper.ClearBuffer());

            var actions = _uiBuffer.ToArray();
            _uiBuffer.Clear();

            // Isolate each call, matching Quest 5's one-call-at-a-time JS
            // bridge: a single throwing UI function (e.g. setBackground given a colour name
            // playercore.js doesn't know) must not skip every call queued after it - including
            // the turn's scroll and timer request - which leaves the session unable to accept
            // another command, with the exception lost inside a fire-and-forget turn task.
            foreach (var action in actions)
            {
                try
                {
                    action();
                }
                catch (Exception ex)
                {
                    JsConsoleError(ex.Message);
                }
            }

            if (_pendingTimerTick.HasValue)
            {
                JsRequestNextTimerTick(_pendingTimerTick.Value);
                _pendingTimerTick = null;
            }
        }

        // Flush the buffer before an interactive call that suspends C# waiting for
        // a JS response — the JS side must see all preceding output first.
        private void FlushBeforeInteraction()
        {
            FlushBuffer();
        }

        // Like FlushBuffer, but also gives the browser event loop a tick (throttled to
        // roughly once per 16ms/frame) after flushing — used at genuine turn boundaries
        // (SendCommand, Tick, etc.) rather than per JS.xxx(...) call, so CSS
        // transitions/layout have a chance to settle once per turn (originally added to
        // fix a game whose custom UI stayed hidden after a hide/show pair — see git
        // history on RunScriptAsync) without forcing a browser paint mid-turn for every
        // statement a script's custom refresh issues.
        public async Task FlushBufferAndYieldAsync()
        {
            FlushBuffer();
            var now = Environment.TickCount64;
            if (now - _lastYieldMs >= 16)
            {
                _lastYieldMs = now;
                await JsYield();
            }
        }

        public void SetPendingTimerTick(int seconds)
        {
            _pendingTimerTick = seconds;
        }

        public void FlushText()
        {
            if (_helper == null) return;
            OutputText(_helper.ClearBuffer());
        }

        public void HandleUpdateList(ListType listType, List<ListData> items) =>
            _listHandler.UpdateList(listType, items);

        public void HandleUpdatePaneList(string paneId, List<ListData> items) =>
            _listHandler.UpdatePaneList(paneId, items);

        public void ResetLists() => _listHandler.Reset();

        public void HandleFinished()
        {
            _uiBuffer.Add(JsGameFinished);
            IsFinished = true;
        }

        // IPlayerHelperUI
        public void OutputText(string text)
        {
            if (text.Length == 0) return;
            text = text.Replace("\n", "").Replace("\r", "");
            _uiBuffer.Add(() => JsAddTextAndScroll(text));
        }

        public void SetAlignment(string alignment)
        {
            if (alignment.Length == 0) alignment = "left";
            FlushText();
            _uiBuffer.Add(() => JsCreateNewDiv(alignment));
        }

        public void BindMenu(string linkid, string verbs, string text, string elementId) =>
            _uiBuffer.Add(() => JsBindMenu(linkid, verbs, text, elementId));

        // IPlayer
        void IPlayer.ShowMenu(MenuData menuData)
        {
            if (Runner != null)
            {
                Runner.ShowMenu(menuData);
                return;
            }

            // v600+ games have already had their options drawn into the transcript by the engine
            // (WorldModel.ShowInlinePromptAsync), so there is no dialog to open here.
            if (menuData.Inline) return;

            _promptOnScreen = runner => runner.ShowMenu(menuData);
            FlushBeforeInteraction();
            JsShowMenu(menuData.Caption,
                JsonSerializer.Serialize(
                    menuData.Options as Dictionary<string, string> ?? new Dictionary<string, string>(menuData.Options),
                    WasmJsonContext.Default.DictionaryStringString),
                menuData.AllowCancel);
        }

        void IPlayer.DoWait()
        {
            if (Runner != null)
            {
                Runner.BeginWait();
                return;
            }

            _promptOnScreen = runner => runner.BeginWait();
            FlushBeforeInteraction();
            JsBeginWait();
        }

        void IPlayer.DoPause(int ms)
        {
            if (Runner != null)
            {
                Runner.BeginPause();
                return;
            }

            _promptOnScreen = runner => runner.BeginPause();
            FlushBeforeInteraction();
            JsBeginPause(ms);
        }

        void IPlayer.ShowQuestion(string caption, bool inline)
        {
            if (Runner != null)
            {
                Runner.ShowQuestion(caption, inline);
                return;
            }

            if (inline) return;

            _promptOnScreen = runner => runner.ShowQuestion(caption, inline);
            FlushBeforeInteraction();
            JsShowQuestion(caption);
        }

        void IPlayer.SetWindowMenu(MenuData menuData) { }

        async Task IPlayer.PlaySoundAsync(string filename, bool synchronous, bool looped)
        {
            if (Runner != null && synchronous)
            {
                synchronous = false;
                Runner.BeginWait();
            }

            FlushBeforeInteraction();
            JsPlaySound(await GetUrlAsync(filename), synchronous, looped);
        }

        void IPlayer.StopSound() => JsStopSound();

        void IPlayer.WriteHTML(string html)
        {
            CaptureTranscript("text", html);
            OutputText(html);
        }

        Task<string> IPlayer.GetUrlAsync(string filename) => GetUrlAsync(filename);

        void IPlayer.LocationUpdated(string location) =>
            _uiBuffer.Add(() => JsUpdateLocation(location));

        void IPlayer.UpdateGameName(string name) =>
            _uiBuffer.Add(() => JsSetGameName(name));

        void IPlayer.ClearScreen()
        {
            FlushText();
            _uiBuffer.Add(JsClearScreen);
        }

        async Task IPlayer.ShowPictureAsync(string filename)
        {
            FlushText();
            var url = await GetUrlAsync(filename);
            _uiBuffer.Add(() => JsAddTextAndScroll($"<img src=\"{url}\" onload=\"window.scrollToEnd?.();\" /><br />"));
        }

        void IPlayer.SetPanesVisible(string data) =>
            _uiBuffer.Add(() => JsPanesVisible(data == "on"));

        void IPlayer.SetStatusText(string text) =>
            _uiBuffer.Add(() => JsUpdateStatus(text.Replace(System.Environment.NewLine, "<br />")));

        void IPlayer.SetBackground(string colour) =>
            _uiBuffer.Add(() => JsSetBackground(colour));

        void IPlayer.SetForeground(string colour)
        {
            _uiBuffer.Add(() => JsSetForeground(colour));
            _helper?.SetForeground(colour);
        }

        void IPlayer.SetLinkForeground(string colour) => _helper?.SetLinkForeground(colour);

        private static long _lastYieldMs = 0;

        // Buffered rather than run immediately,
        // so a turn issuing many JS.xxx(...) calls (e.g. a game's custom status/HUD refresh)
        // paints as one batch at end-of-turn (FlushBufferAndYieldAsync) instead of a browser
        // repaint per call. Still throttle-yields here (without flushing) so a turn/walkthrough
        // with many calls in a row doesn't monopolise the single WASM thread for its whole
        // duration — e.g. RunWalkthrough's loop never awaits anything else between steps, so
        // without this the browser couldn't process input or DevTools protocol calls until the
        // entire walkthrough finished.
        async Task IPlayer.RunScriptAsync(string function, object?[]? parameters)
        {
            // Game text arrives here as JS.addText(html) for v540+ games, and as
            // JS.QuestUI.addText(html) for games carrying 610 Core.
            if (function is "addText" or "QuestUI.addText" && parameters is { Length: > 0 })
                CaptureTranscript("text", parameters[0]?.ToString() ?? "");

            // Strip newlines from string parameters — some games depend on this (matching Quest 5 and the old WebPlayer)
            var processedParams = parameters?.Select(p =>
                p is string s ? (object)s.Replace("\r", "").Replace("\n", "") : p).ToArray();

            // The engine's own UI calls arrive here by name too (WorldModel: restoring a saved
            // game's output, and scrolling around turns). They're for whichever player UI the
            // game is on, so they go to its adapter rather than being evaluated as globals.
            if (function == "loadHtml" && processedParams is [string html])
            {
                _uiBuffer.Add(() => JsLoadHtml(html));
            }
            else if (function == "markScrollPosition" && processedParams is null or [])
            {
                _uiBuffer.Add(JsMarkScrollPosition);
            }
            else if (function == "scrollToEnd" && processedParams is null or [])
            {
                _uiBuffer.Add(JsScrollToEnd);
            }
            // When function is "eval", pass the code directly rather than wrapping it in eval(...)
            // so it runs in global scope (matching Quest 5 and the old WebPlayer; e.g. spondre defines global functions this way)
            else if (function == "eval" && processedParams is [string evalCode])
            {
                _uiBuffer.Add(() => JsRunScript(evalCode));
            }
            else
            {
                var serializedArgs = string.Join(',',
                    processedParams?.Select(p => SerializeJsArg(p, nested: function.StartsWith("QuestUI.", StringComparison.Ordinal)))
                    ?? System.Array.Empty<string>());
                _uiBuffer.Add(() => JsRunScript($"{function}({serializedArgs})"));
            }

            var now = Environment.TickCount64;
            if (now - _lastYieldMs >= 16)
            {
                _lastYieldMs = now;
                await JsYield();
            }
        }

        // nested: serialise any ASL list or dictionary as JSON, not only flat string ones. Only for
        // QuestUI calls, whose contract relies on it (e.g. setStatusAttributes takes a list of
        // dictionaries; see docs/ui-v2-contract.md). A published game's own JS functions keep
        // getting the ToString() they were written against.
        private static string SerializeJsArg(object? arg, bool nested) => arg switch
        {
            null => "null",
            string s => JsonSerializer.Serialize(s, WasmJsonContext.Default.String),
            bool b => b ? "true" : "false",
            int i => i.ToString(CultureInfo.InvariantCulture),
            long l => l.ToString(CultureInfo.InvariantCulture),
            double d => d.ToString(CultureInfo.InvariantCulture),
            float f => f.ToString(CultureInfo.InvariantCulture),
            IDictionary<string, string> dict => JsonSerializer.Serialize(
                dict as Dictionary<string, string> ?? new Dictionary<string, string>(dict),
                WasmJsonContext.Default.DictionaryStringString),
            IEnumerable<string> list => JsonSerializer.Serialize(list.ToArray(), WasmJsonContext.Default.StringArray),
            System.Collections.IDictionary or System.Collections.IEnumerable when nested => SerializeNestedJsArg(arg),
            _ => JsonSerializer.Serialize(arg.ToString() ?? "", WasmJsonContext.Default.String),
        };

        private static string SerializeNestedJsArg(object arg)
        {
            using var stream = new MemoryStream();
            using (var writer = new Utf8JsonWriter(stream))
            {
                WriteJsArgValue(writer, arg);
            }

            return System.Text.Encoding.UTF8.GetString(stream.ToArray());
        }

        private static void WriteJsArgValue(Utf8JsonWriter writer, object? value)
        {
            switch (value)
            {
                case null:
                    writer.WriteNullValue();
                    break;
                case string s:
                    writer.WriteStringValue(s);
                    break;
                case bool b:
                    writer.WriteBooleanValue(b);
                    break;
                case int i:
                    writer.WriteNumberValue(i);
                    break;
                case long l:
                    writer.WriteNumberValue(l);
                    break;
                case double d:
                    if (double.IsFinite(d)) writer.WriteNumberValue(d);
                    else writer.WriteNullValue();
                    break;
                case Element element:
                    writer.WriteStringValue(element.Name);
                    break;
                case System.Collections.IDictionary dict:
                    writer.WriteStartObject();
                    // Keys and the indexer, not foreach over the dictionary: QuestDictionary's
                    // non-generic enumerator yields KeyValuePairs, not DictionaryEntry.
                    foreach (var key in dict.Keys)
                    {
                        writer.WritePropertyName(key.ToString() ?? "");
                        WriteJsArgValue(writer, dict[key]);
                    }

                    writer.WriteEndObject();
                    break;
                case System.Collections.IEnumerable items:
                    writer.WriteStartArray();
                    foreach (var item in items)
                    {
                        WriteJsArgValue(writer, item);
                    }

                    writer.WriteEndArray();
                    break;
                default:
                    writer.WriteStringValue(value.ToString());
                    break;
            }
        }

        void IPlayer.SetFont(string fontName) => _helper?.SetFont(fontName);

        void IPlayer.SetFontSize(string fontSize) => _helper?.SetFontSize(fontSize);

        void IPlayer.Speak(string text) { }

        // In order with the turn's output, like ClearScreen, so the UI's "Game saved." comes after
        // what the script printed before asking and before what it prints after. Sent straight
        // away instead, it raced the rest of the turn's buffered text (#2985).
        void IPlayer.RequestSave(string? html)
        {
            FlushText();
            _uiBuffer.Add(JsRequestSave);
        }

        void IPlayer.Show(string element)
        {
            if (ElementMap.TryGetValue(element, out var jsElement))
                _uiBuffer.Add(() => JsUiShow(jsElement));
        }

        void IPlayer.Hide(string element)
        {
            if (ElementMap.TryGetValue(element, out var jsElement))
                _uiBuffer.Add(() => JsUiHide(jsElement));
        }

        void IPlayer.SetCompassDirections(IEnumerable<string> dirs) =>
            _uiBuffer.Add(() => JsSetCompassDirections(JsonSerializer.Serialize(dirs.ToArray(), WasmJsonContext.Default.StringArray)));

        void IPlayer.SetInterfaceString(string name, string text) =>
            _uiBuffer.Add(() => JsSetInterfaceString(name, text));

        void IPlayer.SetPanelContents(string html) =>
            _uiBuffer.Add(() => JsSetPanelContents(html));

        void IPlayer.Log(string text) => JsConsoleLog(text);

        void IPlayer.SetTurnPending(bool pending) =>
            _uiBuffer.Add(() => JsSetTurnPending(pending));
    }
}

[JsonSerializable(typeof(Dictionary<string, string>))]
[JsonSerializable(typeof(string[]))]
[JsonSerializable(typeof(string))]
[JsonSerializable(typeof(DebugData))]
[JsonSerializable(typeof(TranscriptChunk[]))]
[JsonSerializable(typeof(RecentErrorsData))]
[JsonSerializable(typeof(WalkthroughRunner.Step[]))]
[JsonSerializable(typeof(WalkthroughOutputData))]
[JsonSourceGenerationOptions(PropertyNameCaseInsensitive = true)]
internal partial class WasmJsonContext : JsonSerializerContext { }

// How a walkthrough's output compared with its recorded output (WalkthroughOutputCheck). Steps are
// its own steps, which ChangedStep (0-based) indexes, as the editor's walkthrough list shows them.
// Completed: every step ran, so Entries, the output to keep if the author accepts it, is set.
internal record WalkthroughOutputData(
    [property: JsonPropertyName("name")] string Name,
    [property: JsonPropertyName("steps")] string[] Steps,
    [property: JsonPropertyName("completed")] bool Completed,
    [property: JsonPropertyName("hadRecordedOutput")] bool HadRecordedOutput,
    [property: JsonPropertyName("changedStep")] int? ChangedStep,
    [property: JsonPropertyName("recorded")] string? Recorded,
    [property: JsonPropertyName("actual")] string? Actual,
    [property: JsonPropertyName("unrecorded")] int Unrecorded,
    [property: JsonPropertyName("entries")] string[]? Entries);

// Errors is oldest first; Total counts the ones that have dropped off the front too.
internal record RecentErrorsData(int Total, RuntimeError[] Errors);

internal record TranscriptChunk(
    [property: JsonPropertyName("type")] string Type,
    [property: JsonPropertyName("text")] string Text);
