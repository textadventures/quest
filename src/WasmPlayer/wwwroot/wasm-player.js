// WasmPlayer JS bootstrap.
// Defines the WebPlayer object surface that playercore.js / player.js call into,
// then initialises the .NET WASM runtime and wires up [JSImport] callbacks.

// Printed as soon as this script runs (i.e. as the start screen appears) —
// window.QuestVivaVersion comes from the repo-root VERSION file (or a manual
// deploy's build version, see deploy-play.yml), spliced in
// at build time by scripts/inject-version.mjs, so this doesn't need to wait
// for the WASM runtime to boot (which only happens once a game loads).
console.log(
    '%cQuest Viva %c' + (window.QuestVivaVersion || 'dev') + '\n%chttps://questviva.com',
    'font-weight:700;font-size:14px;color:#0ea5e9',
    'font-weight:400;color:#64748b',
    'color:#64748b'
);

// Captured synchronously while this classic script is still `document.
// currentScript` (true only during its own initial top-level execution) —
// used below to build an absolute URL for the dynamic `import()` of
// dotnet.js. A relative specifier there (`import('./_framework/dotnet.js')`)
// works when this script is same-origin, but when it's loaded cross-origin
// (the single-file CDN-linked export, see PlayerExport in src/PlayerCore)
// Chromium has no usable base URL for a relative dynamic import from a
// classic (non-module) cross-origin script and fails the whole import with
// "The base URL is about:blank because import() is called from a
// CORS-cross-origin script" — confirmed empirically, `crossorigin="anonymous"`
// on the <script> tag does not change this. Passing an absolute URL sidesteps
// relative resolution entirely, so it works either way.
const wasmPlayerScriptUrl = document.currentScript?.src;

// Cache key for this build's own static assets, matching the `?v=` that
// scripts/inject-version.mjs stamps onto every asset URL in the markup —
// window.QuestVivaVersion is spliced in by that same script. This covers the
// assets fetched from JS instead (playercore.htm, grid.js, and everything
// under _framework/), so a deploy changes every URL and play.questviva.com can
// serve them `immutable` rather than revalidating ~210 files on each load.
//
// For _framework/ specifically the version is also what makes `immutable`
// *safe*. None of those filenames are content-hashed and the build output isn't
// byte-reproducible, so a browser holding the boot manifest of per-file
// SHA-256 hashes (inlined into dotnet.js) from one deploy alongside a binary from the next
// gets an SRI mismatch and the resource is blocked. Stamping manifest and
// binaries with the same version means they can never come from different
// deploys — which is what the blanket `Cache-Control: no-cache` on
// _framework/* used to buy, at the cost of ~190 revalidations per page load.
//
// Empty when the version is unknown (which also leaves the runtime's own
// no-cache fetching alone, below) — nothing then depends on cache keys.
const assetVersion = window.QuestVivaVersion || '';
const assetVersionQuery = assetVersion ? `?v=${encodeURIComponent(assetVersion)}` : '';
const versioned = (url) => (assetVersionQuery && !url.includes('?') ? url + assetVersionQuery : url);

// Set just before the page reloads to restart the game (restartInFreshPage). The player has chosen
// to restart, so nothing asks whether to leave the page: not the player UIs' warning about unsaved
// progress, nor one of the game's own. Added here, before any of those listeners, as Chromium
// runs a window's beforeunload listeners in the order they were added, capturing or not.
let reloadingToRestart = false;
window.addEventListener('beforeunload', event => {
    if (reloadingToRestart) event.stopImmediatePropagation();
});

var _audio = null;

// Browsers refuse to play sound on a page nobody has clicked or typed in yet. Every play() on a
// media element is watched - Play a sound's, and any a game's own <audio> or JavaScript makes -
// and one refused that way is kept, then played on the player's first click or keypress: the
// Begin card's (see beginBehindStartScreen) if the game's start played it, or their first
// command's if a timer played it later. Without this a synchronous sound would never end, and
// the game would never resume.
const blockedMedia = new Set();
let beginShowing = false;
let startupPlays = null; // play() attempts made while the game's start runs, or null after it
const nativePlay = HTMLMediaElement.prototype.play;
const nativePause = HTMLMediaElement.prototype.pause;
HTMLMediaElement.prototype.play = function () {
    const result = nativePlay.call(this);
    const refused = Promise.resolve(result).then(() => false, (err) => {
        if (err?.name !== 'NotAllowedError') return false;
        blockedMedia.add(this);
        // While Begin shows, only Begin plays them (see beginBehindStartScreen).
        if (!beginShowing) {
            document.addEventListener('pointerdown', playBlockedMedia, { capture: true, once: true });
            document.addEventListener('keydown', playBlockedMedia, { capture: true, once: true });
        }
        return true;
    });
    startupPlays?.push(refused);
    return result;
};
HTMLMediaElement.prototype.pause = function () {
    blockedMedia.delete(this);
    return nativePause.call(this);
};

// Game time stands still while the game's start runs behind the start screen, and while Begin is
// showing, so timers and an intro's pauses start when the player first sees the game, not part
// way through. Holds the engine's requests to start the clock (requestNextTimerTick) and to pause.
let heldClockCalls = null; // null while the clock runs
function whenClockRuns(call) {
    if (heldClockCalls) heldClockCalls.push(call);
    else call();
}
function holdClock() {
    heldClockCalls ??= [];
}
function releaseClock() {
    const calls = heldClockCalls ?? [];
    heldClockCalls = null;
    for (const call of calls) call();
}

function playBlockedMedia() {
    document.removeEventListener('pointerdown', playBlockedMedia, { capture: true });
    document.removeEventListener('keydown', playBlockedMedia, { capture: true });
    const media = [...blockedMedia];
    blockedMedia.clear();
    for (const element of media) element.play().catch(() => {});
}

const pendingResources = new Map();
let editorChannel = null;

// ── Embedded mode (?embed=1) ─────────────────────────────────────────────────
// For a player inside another page: the editor's Preview pane, and later the docs' playable
// examples. The page's head script adds html.qv-embed, which takes the branding off the start
// screen and the restart overlay (index.html, chrome.css). The game doesn't take focus unless the
// frame already has it, so a restart or a timer doesn't pull the cursor out of what the author
// is typing in the page around it. That covers every focus() call, the player UIs' (there are
// dozens) and the game's own scripts' alike. In an editor Preview, the pane's header has the
// Restart and Debug controls, so the player doesn't show its own (see postPreviewState).
const embedded = new URLSearchParams(window.location.search).get('embed') === '1';
// A docs example (?embed=1&demo=1, the docs site's QuestDemo): a short game to try beside the page
// that explains it, so the player leaves out what's only for playing a game of your own. It doesn't
// save (setCanSave; a typed "save" says so, game-saver.js) or offer to continue a saved game, and has no light
// or dark choice: it follows the page around it (?scheme=), whatever the reader chose elsewhere
// (ui-v2's scheme.ts, told by html.qv-demo). It has a Restart button instead, since a game that
// has finished hides its command bar (wireDebuggerRestartButton).
const demo = embedded && new URLSearchParams(window.location.search).get('demo') === '1';
if (demo) document.documentElement.classList.add('qv-demo');
if (embedded) {
    // index.html's head script has usually added it already, before the start screen painted.
    // Added here too, so the player UIs, which read it (their leave-page warning), always agree
    // with this flag, whatever page hosts the player.
    document.documentElement.classList.add('qv-embed');
    const focus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (options) {
        if (document.hasFocus()) focus.call(this, options);
    };
}

// ── Fresh game bytes from the editor ─────────────────────────────────────────
// A Preview's Restart plays the game as it is in the editor now, not as it was when the Preview
// opened: the player posts 'game-request' and the editor answers with a 'game' message, as it
// answers 'ready' (editor-store.ts's previewInWasmPlayer). Each Preview tab has a channel of its
// own (named after the handoff token in its URL, #3359); as a second guard the request names the
// editor link that started this Preview (editorLinkId, from its first 'game' message), and only
// that one answers, and the request's own id keeps two Previews from taking each other's answer.
// When the editor has let go of this Preview (it posts 'closed': another game was opened, or the
// editor's tab closed), or doesn't answer in time, the restart goes ahead with the bytes the
// player already has, and later ones don't ask again. Opening another Preview doesn't let go of
// this one: each keeps its link while it's open (editor-store.ts's _previewTabLinks).
const GAME_REQUEST_TIMEOUT_MS = 5000;
const previewInstanceId = Math.random().toString(36).slice(2);
let gameRequestCount = 0;
let pendingGameRequest = null; // { id, resolve }
let editorLinkId = null;
let editorLinkClosed = false;

function requestGameFromEditor() {
    if (!editorChannel || !currentIsPreview || editorLinkClosed) return Promise.resolve(null);
    pendingGameRequest?.resolve(null);
    const id = `${previewInstanceId}-${++gameRequestCount}`;
    return new Promise(resolve => {
        const timer = setTimeout(() => {
            if (pendingGameRequest?.id !== id) return;
            pendingGameRequest = null;
            editorLinkClosed = true;
            console.warn('[Quest] The editor did not send the game, so the Preview restarts the game it has');
            resolve(null);
        }, GAME_REQUEST_TIMEOUT_MS);
        pendingGameRequest = {
            id,
            resolve: (data) => {
                clearTimeout(timer);
                resolve(data);
            },
        };
        editorChannel.postMessage({ type: 'game-request', id, editor: editorLinkId });
    });
}

function answerGameRequest(data) {
    if (!pendingGameRequest || data.requestId !== pendingGameRequest.id) return;
    const request = pendingGameRequest;
    pendingGameRequest = null;
    request.resolve(data);
}

// Tells the editor what its Preview pane's header can offer, as that header has the controls an
// embedded player doesn't show (see embedded). Sent whenever it may have changed.
// Also what Replay to here can do: how many inputs there are to replay (after the walkthrough the
// game started with, if any), whether a replay is
// running, and which step's output first differed on the last replay (null when none did). And
// started: the game has started, so a 'restart' from the editor can be acted on. Until then the
// pane holds a Restart back, unless the game failed to load (failed): a restart then tries again,
// with the game as the author has changed it since.
let lastPreviewState = null;
function postPreviewState() {
    if (!embedded || !currentIsPreview || !editorChannel) return;
    const state = {
        type: 'state',
        editor: editorLinkId,
        canDebug: currentCanDebug,
        started: previewStarted,
        failed: previewFailed,
        steps: inputStepCount(),
        walkthrough: replayBase,
        canReplay: canReplay(),
        replaying: !!replay,
        changedStep,
    };
    const json = JSON.stringify(state);
    if (json === lastPreviewState) return;
    lastPreviewState = json;
    editorChannel.postMessage(state);
}

// An embedded Preview's frame can be removed while it's recording a walkthrough (the pane closed),
// and then its pagehide message can't reach the editor. So it sends the steps recorded so far
// after each one, and the editor keeps them if the frame goes before Stop.
function postRecordingProgress() {
    if (!embedded || !currentIsPreview || !editorChannel || walkthroughStatusMode !== 'record') return;
    editorChannel.postMessage({ type: 'walkthrough-recording', editor: editorLinkId, name: recordWalkthroughName, steps: recordedSteps });
}

function editorLinkClosedMessage(data) {
    if (data.editor !== editorLinkId) return;
    editorLinkClosed = true;
    pendingGameRequest?.resolve(null);
    pendingGameRequest = null;
}

// A turn that's still running (a command or timer the player started while the editor was being
// asked for the game) finishes before the game is thrown away under it.
async function whenNoTurnInFlight() {
    while (turnsInFlight > 0) await new Promise(resolve => setTimeout(resolve, 10));
}

// The editor's Walkthrough Play and Record give a seed, so the walkthrough's random numbers are
// the same each time. The bridge keeps it for every later Initialise, so a Restart keeps it too.
// keptSeed remembers it, for Replay to here to put back after it has started with the seed of the
// game it replays.
let keptSeed = null;
function applyGameSeed(seed) {
    if (!Number.isInteger(seed)) return;
    keptSeed = seed;
    Bridge.SetRandomSeed(seed);
}

// The "Show in editor" link the Editor's play-test puts after a script error
// (WasmPlayerBridge.ScriptErrorLocationHtml): the Editor selects the element
// and shows the attribute, as it does for a Check game problem.
document.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest('a.qv-show-in-editor') : null;
    if (!link) return;
    event.preventDefault();
    if (!editorChannel) return;
    editorChannel.postMessage({
        type: 'show-in-editor',
        element: link.dataset.element,
        attribute: link.dataset.attribute ?? null,
    });
    // The play-test opened in its own tab: bring the Editor's back to the front, where the
    // browser lets it.
    try { window.opener?.focus(); } catch { /* no opener, or not allowed */ }
});
let resourceRoot = null;
// For a game that came in a .zip (openZippedGame): gives the data: URL of a file from the zip, or
// null when it isn't there.
let zipResourceUrl = null;
// That .zip, for a restart in a fresh page to find the files in again (restartInFreshPage).
let zipBytes = null;

// ── Walkthrough recording/playback status banner ────────────────────────────
// Drives the #qv-recording banner (element ids kept as-is from the original
// record-only implementation — they're internal, not user-facing) through
// three mutually exclusive modes, all only ever entered via the 'game'
// message's recordWalkthrough/runWalkthrough fields (AppShell's
// ListEditor.svelte Play/Record buttons → editor-store.ts's
// playWalkthrough/recordWalkthrough/previewInWasmPlayer) — never set for a
// normal Play/source=local session, which never sends either field:
//   'replay' — replaying a walkthrough's existing steps before recording
//              continues (see beginRecordWithReplay). Banner button cancels.
//   'record' — capturing new commands into recordedSteps (see recordStep).
//              Banner button stops and relays them to the editor tab.
//   'play'   — a standalone Play (see runWalkthroughStandalone), no
//              recording follows. Banner button cancels.
// recordedSteps is plain module state, not tied to the DOM, so it survives a
// mid-recording restart (see swapInPlayerUi's doc comment).
let walkthroughStatusMode = null; // null | 'replay' | 'record' | 'play'
let recordWalkthroughName = null;
let recordedSteps = [];

// Every input the player has given since the game started or was loaded, as walkthrough steps,
// for the Save/Load dialog's "Copy for a bug report" (see buildBugReport) and for a Preview's
// Replay to here (see replayToHere). Unlike recordedSteps this is always kept, and starts again
// with each game (resetBugReportSteps). Each is { text, command, elapsedTime, metadata, output }: the step;
// for a command, the seconds of game time before it and its metadata, as the UI sent them; and
// the step's output as plain text, which a replay compares its own output with. Between inputs,
// each tick of the game clock is a step too, tick:N, so a replay passes game time as the clock did,
// and so are the ends of waits and pauses, wait: and pause:, so a timer that ticked during one
// runs at the same point. command is true for what was sent as a command, however it starts.
let bugReportSteps = [];
let bugReportFromSave = false;
// The random seed the game started with, which a replay starts with again.
let recordSeed = null;
// The step the game's output is added to: the latest.
let outputStep = null;
// Set once something has changed the game that the record doesn't have, so replaying it wouldn't
// get to the same place: a walkthrough run from the Debugger or the editor, or an attribute set
// in the Debugger.
let stepsNotRecorded = false;
// The walkthrough the game started with, when the editor's walkthrough Play ran it to the end: the
// record's steps come after it, so Replay to here plays it again first, and Save as walkthrough
// saves the steps as a sub-walkthrough of it.
let replayBase = null;

// How many inputs the player has given since the game was last saved, loaded or started: when
// there are some, the Save/Load dialog checks before loading a save or starting again.
let stepsSinceSave = 0;

function resetBugReportSteps(fromSave) {
    bugReportSteps = [];
    bugReportFromSave = fromSave;
    stepsSinceSave = 0;
    outputStep = null;
    stepsNotRecorded = false;
    replayBase = null;
    recordSeed = Bridge.GetRandomSeed();
    changedStep = null;
    updateReplayUi();
}

// An input (or a tick of the clock) is starting: its output goes to a new step.
function beginStep(text, extra = {}) {
    const step = { text, output: '', ...extra };
    bugReportSteps.push(step);
    outputStep = step;
    // Not for every tick of the clock: only when what the 'state' message says may change.
    if (!isReplayOnlyStep(step)) updateReplayUi();
    return step;
}

// Steps that only a replay has, not a walkthrough (WalkthroughRunner.Step): tick:N, and the ends
// of a wait, a pause, and a cancelled menu.
function isReplayOnlyStep(step) {
    return !step.command && /^(tick:\d+|wait:|pause:|cancel:)$/.test(step.text);
}

// The game's text (WasmPlayerBridge sends it in a Preview), as plain text, for the step it belongs
// to, or for the step being replayed.
const outputTextTemplate = document.createElement('template');
function captureOutput(html) {
    if (!replay && !outputStep) return;
    outputTextTemplate.innerHTML = html;
    const text = outputTextTemplate.content.textContent ?? '';
    outputTextTemplate.innerHTML = '';
    if (replay) replay.output += text;
    else outputStep.output += text;
}

// Once an input's turn is over: counts it as progress since the last save, and adds it to a
// walkthrough being recorded.
function recordStep(step) {
    stepsSinceSave++;
    if (walkthroughStatusMode !== 'record') return;
    recordedSteps.push(step);
    updateWalkthroughStatusUi();
    postRecordingProgress();
}

function updateWalkthroughStatusUi() {
    const el = document.getElementById('qv-recording');
    if (!el) return;
    el.classList.toggle('hidden', !walkthroughStatusMode);
    const status = document.getElementById('qv-recording-status');
    const stopBtn = document.getElementById('qv-recording-stop');
    if (walkthroughStatusMode === 'replay') {
        if (status) {
            status.textContent = !replay ? 'Replaying existing steps…'
                : replay.index < 0 && replay.walkthrough ? `Replaying “${replay.walkthrough}”…`
                    : `Replaying — step ${Math.max(replay.index, 0) + 1} of ${replay.steps.length}`;
        }
        stopBtn?.setAttribute('aria-label', 'Cancel replay');
    } else if (walkthroughStatusMode === 'play') {
        if (status) status.textContent = 'Playing…';
        stopBtn?.setAttribute('aria-label', 'Cancel');
    } else if (walkthroughStatusMode === 'record') {
        if (status) {
            const n = recordedSteps.length;
            status.textContent = `Recording — ${n} step${n === 1 ? '' : 's'}`;
        }
        stopBtn?.setAttribute('aria-label', 'Stop recording');
    }
}

// A Preview that Record started, until it's recording: any steps the walkthrough has already play first.
let recordingToCome = false;

function beginRecording(name) {
    recordingToCome = false;
    walkthroughStatusMode = 'record';
    recordWalkthroughName = name;
    recordedSteps = [];
    updateWalkthroughStatusUi();
}

// Relays the captured steps back to the editor tab over the same channel used
// to hand off the game itself — see editor-store.ts's 'walkthrough-recorded'
// handler, which appends them onto the walkthrough element via
// WasmEditorBridge.RecordWalkthroughSteps. Stopping only ends the *recording*
// — the preview session itself carries on exactly as an ordinary Preview
// would (no Save button, Debugger still available, etc.).
function stopRecording() {
    if (walkthroughStatusMode !== 'record' || !editorChannel) return;
    editorChannel.postMessage({ type: 'walkthrough-recorded', name: recordWalkthroughName, steps: recordedSteps });
    walkthroughStatusMode = null;
    recordWalkthroughName = null;
    recordedSteps = [];
    updateWalkthroughStatusUi();
}

// Runs a walkthrough's existing steps (if any) before switching into live
// recording, so re-recording into a walkthrough that already has steps
// starts from the right game state instead of a blank slate. Must run after
// Bridge.Begin() — WalkthroughRunner drives the game via SendCommand, which
// needs an already-started game (current room, game.pov, etc. all set).
// Proceeds to recording regardless of how the replay ends (finished, failed,
// or cancelled via the banner's button — Bridge.RunWalkthrough never throws,
// see its own try/catch) since aborting instead would leave the author with
// no way to add new steps after a bad replay.
async function beginRecordWithReplay(name) {
    let stepCount = 0;
    try {
        stepCount = JSON.parse(Bridge.GetWalkthroughStepsJson(name)).length;
    } catch { /* treat as no existing steps */ }

    if (stepCount > 0) {
        walkthroughStatusMode = 'replay';
        updateWalkthroughStatusUi();
        stepsNotRecorded = true;
        const error = await runWalkthroughInGameTime(name);
        if (error) console.error('[Quest] Walkthrough replay before recording failed:', error);
    }

    beginRecording(name);
}

// Standalone playback (the ListEditor.svelte "Play" button) — no recording
// follows. Must run after Bridge.Begin(), same reasoning as beginRecordWithReplay.
async function runWalkthroughStandalone(name) {
    walkthroughStatusMode = 'play';
    updateWalkthroughStatusUi();
    stepsNotRecorded = true;
    const error = await runWalkthroughInGameTime(name);
    reportWalkthroughOutput();
    if (error) console.error('[Quest] Walkthrough playback failed:', error);
    else if (Bridge.LastRunCompleted()) {
        // Every step ran, so Replay to here can start from the walkthrough: what's played from
        // now on is the record (see replayBase). Clock ticks while it ran belong to it.
        replayBase = name;
        stepsNotRecorded = false;
        bugReportSteps = [];
        outputStep = null;
    }
    walkthroughStatusMode = null;
    updateWalkthroughStatusUi();
    updateReplayUi();
}

// How the output of the walkthrough that just ran compares with the output it recorded
// (WasmPlayerBridge.GetLastWalkthroughOutputJson, #3320): the first step whose output changed is
// marked in the output, as Replay to here marks one, and the editor is told, so the walkthrough's
// list of steps can show it and offer to keep the new output.
function reportWalkthroughOutput() {
    let output = null;
    try {
        output = JSON.parse(Bridge.GetLastWalkthroughOutputJson());
    } catch { /* nothing to report */ }
    if (!output) return;
    if (Number.isInteger(output.changedStep)) {
        playerUi?.addReplayNotice(`Changed: the output for step ${output.changedStep + 1} of the walkthrough “${output.name}”, “${output.steps[output.changedStep]}”, is different from its recorded output.`);
    }
    if (currentIsPreview && editorChannel) editorChannel.postMessage({ type: 'walkthrough-output', editor: editorLinkId, output });
}

// Runs a walkthrough from the editor's Play or Record. One with tick: steps (a Preview saved as a
// walkthrough) says how much game time passes, so the real-time clock is stopped meanwhile, as
// for Replay to here: otherwise its timers would run with the ticks and the real time both. One
// without keeps the clock, as walkthroughs always have, so a delay: lets its timers run.
async function runWalkthroughInGameTime(name) {
    let ticks = false;
    try {
        ticks = JSON.parse(Bridge.GetWalkthroughStepsJson(name)).some(step => step.trim().startsWith('tick:'));
    } catch { /* RunWalkthrough says what's wrong */ }
    if (!ticks) return Bridge.RunWalkthrough(name);
    playerUi?.stopClock();
    holdClock();
    try {
        return await Bridge.RunWalkthrough(name);
    } finally {
        releaseClock();
    }
}

function wireRecordingStopButton() {
    document.getElementById('qv-recording-stop')?.addEventListener('click', () => {
        if (walkthroughStatusMode === 'record') stopRecording();
        else if (walkthroughStatusMode === 'replay' || walkthroughStatusMode === 'play') Bridge.CancelWalkthrough();
    });
}

// Best-effort — BroadcastChannel.postMessage during pagehide isn't guaranteed
// to be delivered, but costs nothing to attempt, so closing the tab mid-
// recording (instead of clicking Stop) doesn't silently lose the steps.
window.addEventListener('pagehide', () => {
    if (walkthroughStatusMode === 'record' && editorChannel && recordedSteps.length > 0) {
        editorChannel.postMessage({ type: 'walkthrough-recorded', name: recordWalkthroughName, steps: recordedSteps });
    }
});

// The *original* game bytes/filename for the current session — always the
// primary game file, never a save. Saves are loaded as an overlay on top of
// these via Bridge.InitialiseWithSave, so resource lookups (images/sounds
// bundled in a .quest package) keep working. Set once per boot in startGame()
// and never reassigned by a slot/file load.
let originalGameBytes = null;
let originalGameFilename = null;
let originalGameIdOverride = null; // as given to startGame
// Bytes for every custom (non-built-in) Included Library the game's <include ref="..."/>
// elements need — see startGame's adjacentFiles param. Re-staged via stageAdjacentFiles()
// before every Bridge.Initialise/InitialiseWithSave call (initial boot and restartGameCore
// alike), since WasmPlayerBridge's own pending-file dictionary is consumed and cleared on
// each load.
let originalAdjacentFiles = null;
// The player UI the game is playing on (see preparePlayerUi): its adapter, which the host
// calls for everything that's UI behaviour, and its pristine markup, swapped in afresh for
// each game and restart so a restart gets exactly the same clean slate as the initial boot,
// instead of the previous game's live DOM (see swapInPlayerUi()).
let playerUi = null;
let playerUiHtml = null;
// The start screen, kept on top of the freshly swapped-in UI until the game has started.
let bootStartScreenEl = null;
// Set by restartGameCore, so preparePlayerUi also clears the output state the UI keeps
// outside its markup.
let restartingPlayerUi = false;
// ?clock=manual (a test hook): see preparePlayerUi.
let manualClock = false;

function computeGameId(filename) {
    return filename.split('/').pop();
}

// ── Save key (#3247) ──────────────────────────────────────────────────────────
// Saves are kept under the game's IFID (its <gameid>), as "ifid:<gameid>", so two games with the
// same file name (every textadventures.co.uk game's original is game.aslx) don't share them. A
// game with no IFID (a Quest 1–4 .asl/.cas, or an .aslx that never got one) keeps the file name,
// as every game did before. The IFID is read from the game's own bytes, since the boot-time
// "Continue your game?" prompt lists the saves before the engine has loaded the game.

// The <gameid> of an .aslx (a game file or a .quest-save, which carries its game's), or null.
// A string attribute is saved as <gameid>…</gameid>, which is looked for in the <game> element's
// text first: this runs before the boot prompt, on the game and on every save being moved, and a
// whole save can be megabytes. Only a <game> that names gameid some other way (the long form,
// <attr name="gameid">) is parsed.
function ifidFromAslxText(text) {
    const start = text.search(/<game[\s>]/);
    if (start < 0) return null;
    const end = text.indexOf('</game>', start);
    const game = text.slice(start, end < 0 ? undefined : end + '</game>'.length);
    const match = /<gameid>\s*([^<]*?)\s*<\/gameid>/.exec(game);
    if (match) return match[1] || null;
    if (!game.includes('gameid')) return null;
    try {
        const xml = new DOMParser().parseFromString(text, 'application/xml');
        const element = xml.querySelector('asl > game');
        const field = element?.querySelector(':scope > gameid') ?? element?.querySelector(':scope > attr[name="gameid"]');
        return field?.textContent?.trim() || null;
    } catch {
        return null;
    }
}

// What the bytes 0x80 to 0xFF are in code page 437, which TextDecoder doesn't have
const CP437 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0';

// A file's name in a .zip. It should be UTF-8 when its flag says so, and many programs write UTF-8
// without the flag. Windows Explorer uses the system's old DOS code page instead: 437, or 850, which
// has most accented letters in the same places.
function decodeZipName(bytes) {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        return Array.from(bytes, b => b < 0x80 ? String.fromCharCode(b) : CP437[b - 0x80]).join('');
    }
}

// The files in a .zip, as { name, read }, or null when it can't be read as one. Reads the central
// directory, which a .quest written by Packager (System.IO.Compression) always has. read() inflates
// that one file with the browser's own DecompressionStream, and gives null for one it can't
// (another compression method, or an encrypted file).
function readZipDirectory(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // End of central directory: 22 bytes plus a comment of up to 64 KB, at the end.
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
        if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) return null;
    const count = view.getUint16(eocd + 10, true);
    let p = view.getUint32(eocd + 16, true);
    const entries = [];
    for (let n = 0; n < count && p + 46 <= bytes.length; n++) {
        if (view.getUint32(p, true) !== 0x02014b50) return null;
        const encrypted = (view.getUint16(p + 8, true) & 1) !== 0;
        const method = view.getUint16(p + 10, true);
        const compressedSize = view.getUint32(p + 20, true);
        const nameLength = view.getUint16(p + 28, true);
        const extraLength = view.getUint16(p + 30, true);
        const commentLength = view.getUint16(p + 32, true);
        const localHeader = view.getUint32(p + 42, true);
        const name = decodeZipName(bytes.subarray(p + 46, p + 46 + nameLength));
        const read = async () => {
            if (encrypted || localHeader + 30 > bytes.length || view.getUint32(localHeader, true) !== 0x04034b50) return null;
            const start = localHeader + 30 + view.getUint16(localHeader + 26, true) + view.getUint16(localHeader + 28, true);
            const data = bytes.subarray(start, start + compressedSize);
            if (method === 0) return data;
            if (method !== 8 || typeof DecompressionStream === 'undefined') return null;
            const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
            return new Uint8Array(await new Response(stream).arrayBuffer());
        };
        entries.push({ name, read });
        p += 46 + nameLength + extraLength + commentLength;
    }
    return entries;
}

// The bytes of one file in a .zip (a .quest package's game.aslx), or null.
async function readZipEntry(bytes, entryName) {
    const entry = readZipDirectory(bytes)?.find(e => e.name === entryName);
    return entry ? entry.read() : null;
}

// Whether a game file is ASLX rather than a .quest package or a Quest 1–4 game. The engine plays
// every other file as ASLX, whatever its name (GameLauncher), so a game a chat app saved as
// "game.aslx.xml" (#3387) is one too: it gets its IFID read, and Debug, like any .aslx.
function isAslxGameFile(filename) {
    return !/\.(asl|cas|qsg|quest|quest-save|zip|qvg)$/i.test(filename ?? '');
}

// The IFID of the game in these bytes (an .aslx, or a .quest package), or null.
async function readGameIfid(bytes, filename) {
    try {
        let aslx = null;
        if (isAslxGameFile(filename)) aslx = bytes;
        else if (/\.quest$/i.test(filename)) aslx = await readZipEntry(bytes, 'game.aslx');
        return aslx ? ifidFromAslxText(new TextDecoder('utf-8').decode(aslx)) : null;
    } catch {
        return null;
    }
}

function ifidSaveKey(ifid) {
    return 'ifid:' + ifid.toLowerCase();
}

// Before #3247 every save was kept under the game's file name. Moves the ones this game made (a
// save carries its game's <gameid>) to its IFID key, so a player who saved before keeps their
// saves. Saves another game with the same file name made stay where they are, for that game to
// take when it's next opened, and so do saves with no IFID, which belong to a game that still
// uses its file name. The saves left there are remembered (by slot and time, so one overwritten
// since is looked at again), so opening this game doesn't load them every time.
async function moveSavesToGameKey(fileNameKey, gameKey) {
    const saves = await GameSaver.listSaves(fileNameKey);
    if (saves.length === 0) return;
    const notMineKey = `questviva-saves-not-mine:${gameKey}:${fileNameKey}`;
    const stamp = save => `${save.slotIndex}@${save.timestamp ? new Date(save.timestamp).getTime() : ''}`;
    let notMine = new Set();
    try { notMine = new Set(JSON.parse(localStorage.getItem(notMineKey) ?? '[]')); } catch { /* not remembered */ }
    let nextSlot = null;
    const left = [];
    // Oldest first, so the moved saves keep their order.
    for (const save of saves.reverse()) {
        if (notMine.has(stamp(save))) {
            left.push(stamp(save));
            continue;
        }
        const bytes = await GameSaver.load(save.slotIndex, fileNameKey);
        const ifid = bytes ? ifidFromAslxText(new TextDecoder('utf-8').decode(bytes)) : null;
        if (ifid && ifidSaveKey(ifid) === gameKey) {
            nextSlot ??= await GameSaver.nextSlotIndex(gameKey);
            await GameSaver.move(fileNameKey, save.slotIndex, gameKey, nextSlot++);
        } else {
            left.push(stamp(save));
        }
    }
    try {
        if (left.length) localStorage.setItem(notMineKey, JSON.stringify(left));
        else localStorage.removeItem(notMineKey);
    } catch { /* looked at again next time */ }
}

function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

// Nothing guarantees a 'resource-response' ever arrives: a raw picked File in
// the browser build's Play-tab flow has no responder for anything beyond the
// game file itself (see the source=local boot branch's comment), and even a
// real responder (the editor tab, Electron's ElectronFileAdapter) can vanish
// mid-request if that tab/window closes. Either way, without this timeout the
// promise sits pending forever, hanging whatever engine code awaited it — so
// fall back to the bare filename (same as the no-editorChannel case above),
// letting the browser attempt — and if unresolvable, cleanly fail — a plain
// relative fetch instead of hanging.
const RESOURCE_REQUEST_TIMEOUT_MS = 5000;

// How long a turn's output waits for an image from resourceRoot before going
// ahead without it (see preloadImageSize).
const IMAGE_PRELOAD_TIMEOUT_MS = 3000;
// Raster formats only: an SVG with no width/height of its own reports a
// default 300x150 size, which stamping onto its <img> would then force.
const PRELOADABLE_IMAGE = /\.(png|jpe?g|gif|webp|avif|bmp)$/i;

// Images from resourceRoot are fetched over the network, unlike a .quest
// package's own resources (data: URLs, see WasmPlayerBridge.GetUrlAsync), so
// an <img> printed straight away would render at 0x0 until it arrived, then
// shove everything below it down. Downloading it first - the engine awaits
// this URL mid-turn, before anything is shown - lets playercore.js give the
// <img> its real size (applyKnownImageSizes). Only ever runs once per file,
// since the bridge caches the URL. A slow image doesn't hold the turn up
// past the timeout; its size is still recorded whenever it does arrive.
function preloadImageSize(url) {
    return new Promise(resolve => {
        const img = new Image();
        const timeoutId = window.setTimeout(resolve, IMAGE_PRELOAD_TIMEOUT_MS);
        img.onload = () => {
            window.clearTimeout(timeoutId);
            if (img.naturalWidth && img.naturalHeight) {
                playerUi.rememberImageSize(url, img.naturalWidth, img.naturalHeight);
            }
            resolve();
        };
        img.onerror = () => {
            window.clearTimeout(timeoutId);
            resolve();
        };
        img.src = url;
    });
}

// The game's .js files that came over editorChannel, by name, as data: URLs. A fresh page the game
// restarts in (restartInFreshPage) uses these if the editor or the Play tab has gone by then.
let handedScripts = {};

async function getResourceUrl(name) {
    if (zipResourceUrl) return await zipResourceUrl(name) ?? name;
    if (resourceRoot) {
        // Resolved, not joined, so a game naming a file by its full address (https://...) gets
        // that address, as it would with no resourceRoot.
        let url = resourceRoot + name;
        try { url = new URL(name, new URL(resourceRoot, window.location.href)).href; } catch { /* keep it joined */ }
        if (PRELOADABLE_IMAGE.test(name)) await preloadImageSize(url);
        return url;
    }
    const handedScript = Object.hasOwn(handedScripts, name) ? handedScripts[name] : null;
    if (!editorChannel || (editorLinkClosed && handedScript)) return handedScript ?? name;
    return new Promise(resolve => {
        const id = crypto.randomUUID();
        const timeoutId = window.setTimeout(() => {
            pendingResources.delete(id);
            if (handedScript) {
                console.warn(`[Quest] Nothing answered for "${name}", so the game uses the copy it had before it restarted`);
                resolve(handedScript);
                return;
            }
            // The subsequent fetch of the bare filename will very likely also
            // fail (and the browser will log that on its own) — but that
            // failure alone won't explain itself, so name the actual cause
            // here: nobody answered the resource-request handoff in time.
            console.error(`[Quest] Timed out waiting for resource "${name}" — the tab/window that should have supplied it never answered. Falling back to a plain relative fetch, which will likely fail unless the game is self-contained.`);
            resolve(name);
        }, RESOURCE_REQUEST_TIMEOUT_MS);
        pendingResources.set(id, dataUrl => {
            window.clearTimeout(timeoutId);
            // null: the host doesn't have the file. The bare name fails to load as it would after
            // the timeout, and whatever asked for it reports that (a <javascript> file, #3346).
            if (/\.m?js$/i.test(name)) {
                if (dataUrl) handedScripts[name] = dataUrl;
                else delete handedScripts[name];
            }
            resolve(dataUrl ?? name);
        });
        editorChannel.postMessage({ type: 'resource-request', name, id, editor: editorLinkId });
    });
}

// Stages every custom Included Library's bytes into WasmPlayerBridge (one at a time — same
// [JSExport] array-marshalling limit as AddPublishAsset elsewhere) so the next
// Initialise/InitialiseWithSave call can resolve <include ref="..."/> elements the Editor's
// save left un-inlined (see WorldModel.GetLibraryStream). A no-op when the game has none.
function stageAdjacentFiles(files) {
    if (!files) return;
    for (const [name, bytes] of Object.entries(files)) {
        Bridge.AddAdjacentFile(name, bytes);
    }
}

function ui_init() { }

function sendEndWait() {
    window.QuestGamepad?.endWait();
    // The short delay lets the browser paint endWait()'s hidden Continue link
    // before the engine resumes and (in the WASM build, which runs it on the
    // one UI thread) blocks painting for the rest of the turn.
    window.setTimeout(async function () {
        try {
            await WebPlayer.uiEndWait();
        } finally {
            // uiEndWait only resolves once the resumed turn has reached its
            // next stopping point and flushed its UI calls, so by now
            // beginWait() has already run for a chained wait() - which is
            // exactly what waitEnded() checks before restoring the input.
            playerUi.waitEnded();
        }
    }, 100);
}

function sendEndPause() {
    // Same short paint-yield as sendEndWait() above.
    window.setTimeout(async function () {
        try {
            await WebPlayer.uiEndPause();
        } finally {
            // Like uiEndWait, uiEndPause only resolves once the resumed turn
            // has reached its next stopping point - see pauseEnded().
            playerUi.pauseEnded();
        }
    }, 100);
}

function afterSendCommand() { }

function playSound(url, synchronous, looped) {
    stopSound();
    _audio = new Audio(url);
    if (looped) _audio.loop = true;
    if (synchronous) {
        const showCommandBar = playerUi.beginSoundWait();
        _audio.addEventListener('ended', function () { playerUi.endSoundWait(showCommandBar); });
    }
    _audio.play().catch(() => {});
}

function stopSound() {
    if (_audio !== null) {
        _audio.pause();
        _audio.src = '';
        _audio = null;
    }
}

// A random ID for this page load, sent with the api/Game/{id} fetch and every progress report, so
// textadventures.co.uk can join one load's events up.
const playId = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

// For a game from textadventures.co.uk (?id=), tells it how far the game got (its GameProgress
// API): "begin" when the Begin card shows, "started" when the game appears, "failed" if it
// couldn't be started. Compared with the api/Game/{id} fetch, these show how many players leave
// while a game loads or at Begin. Each is sent at most once a page load, with a keepalive fetch
// so it still goes if the player is leaving. Nothing is sent for a game from anywhere else.
//
// Not sendBeacon: EasyPrivacy, which uBlock Origin, AdGuard and Brave turn on by default, blocks
// every cross-site beacon (`*$ping,third-party`), and sendBeacon still returns true when a
// blocker drops it, so nothing can notice. A fetch isn't a beacon to them, and a blocked fetch
// rejects, so only then is the beacon tried instead.
let progressUrl = null;
const reportedStages = new Set();
// How long the Begin card waited for its click, once it has. Sent as "waited" with the reports
// that follow, since their "ms" counts from the page opening and so includes that wait: the load
// time is ms - waited.
let beginWaitMs = null;
// How long the Continue/New Game prompt waited for an answer, when the player had saves for the
// game. Sent as "savesWaited", since that wait falls inside the stages after it, like "waited".
let savesWaitMs = null;
// When each stage of the first load finished, by performance.now(), sent with every report so
// textadventures.co.uk can tell where a slow load's time went (#2857). A stage that hasn't been
// reached is left out, so a "failed" report also shows how far the load got:
//   api                api/game/{id} responded
//   gameBytes          the game file finished downloading (after api: its URL comes from there)
//   runtimeDownloaded  the .NET runtime finished downloading (alongside both of those)
//   runtimeReady       the runtime started and the player's exports are ready
//   initialised        Bridge.Initialise returned: the game is parsed and loaded
//   begun              Bridge.Begin returned: the game's start script has run
// Only the first time counts: a restart runs Initialise and Begin again, long after the reports.
const loadTimings = {};
let gameSizeBytes = null;
function markLoad(stage) {
    loadTimings[stage] ??= Math.round(performance.now());
}
// Whether the runtime's dotnet.native.wasm, by far its largest file, came from the HTTP cache,
// so cold and warm loads can be told apart: "1" cached, "0" downloaded. Left out when there's no
// timing entry for it yet, or one with no sizes (a cross-origin file without Timing-Allow-Origin
// reports every size as 0, which would look cached).
function runtimeCachedParam() {
    const entry = performance.getEntriesByType?.('resource')
        .find(e => new URL(e.name).pathname.endsWith('/dotnet.native.wasm'));
    if (!entry || entry.decodedBodySize === 0) return null;
    return entry.transferSize === 0 ? '1' : '0';
}
function reportProgress(stage, error = null) {
    if (!progressUrl || reportedStages.has(stage)) return;
    reportedStages.add(stage);
    const params = clientInfoParams();
    params.set('stage', stage);
    params.set('ms', String(Math.round(performance.now())));
    if (currentPlayerUiName) params.set('ui', currentPlayerUiName);
    if (beginWaitMs !== null) params.set('waited', String(beginWaitMs));
    if (savesWaitMs !== null) params.set('savesWaited', String(savesWaitMs));
    for (const [name, ms] of Object.entries(loadTimings)) params.set(name, String(ms));
    const cached = runtimeCachedParam();
    if (cached !== null) params.set('runtimeCached', cached);
    if (gameSizeBytes !== null) params.set('gameSize', String(gameSizeBytes));
    if (error) params.set('error', String(error).slice(0, 500));
    const url = `${progressUrl}?${params}`;
    const beacon = () => {
        try { navigator.sendBeacon?.(url); } catch { /* nothing more to try */ }
    };
    try {
        fetch(url, { method: 'POST', mode: 'no-cors', keepalive: true }).catch(beacon);
    } catch {
        beacon();
    }
}

// Shows the game's name, and its author and cover when known, on the start screen while it
// loads and on the Begin card. Later calls only fill in what earlier ones didn't have, so the
// game's own name doesn't replace the one textadventures.co.uk lists it under.
function showGameInfo({ name, author, cover }) {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => showGameInfo({ name, author, cover }), { once: true });
        return;
    }
    const info = document.getElementById('qv-game-info');
    const nameEl = document.getElementById('qv-game-name');
    if (!info || !nameEl || !document.getElementById('qv-start')) return;
    if (name && !nameEl.textContent) {
        nameEl.textContent = name;
        document.title = name;
    }
    if (!nameEl.textContent) return;
    const authorEl = document.getElementById('qv-game-author');
    if (author && authorEl && authorEl.style.display !== 'block') {
        authorEl.textContent = `by ${author}`;
        authorEl.style.display = 'block';
    }
    const coverEl = document.getElementById('qv-game-cover');
    if (cover && coverEl && !coverEl.getAttribute('src')) {
        coverEl.addEventListener('load', () => { coverEl.style.display = 'block'; }, { once: true });
        coverEl.src = cover;
    }
    info.style.display = 'flex';
    const brand = document.getElementById('qv-brand');
    const brandSmall = document.getElementById('qv-brand-small');
    if (brand) brand.style.display = 'none';
    if (brandSmall) brandSmall.style.display = 'flex';
}

// Attached to the api/Game/{id} fetch below as analytics metadata (see
// ClientInfo on textadventures.co.uk's ApiController) — mirrors AppShell's
// home-catalog.ts clientInfoParams(), which does the same for the Catalog and
// GameDetails calls. This player window runs untrusted game content and
// deliberately has no preload bridge (see ipc/player.ts), so unlike
// home-catalog.ts it can't read window.electronApp.platform; Electron and its
// host OS are instead sniffed from the UA.
function clientInfoParams() {
    const params = new URLSearchParams();
    params.set('playId', playId);
    const isElectron = navigator.userAgent.includes('Electron/');
    params.set('source', isElectron ? 'electron' : 'web');
    if (window.QuestVivaVersion) params.set('version', window.QuestVivaVersion);
    if (isElectron) {
        const ua = navigator.userAgent;
        const platform = ua.includes('Macintosh') ? 'Mac'
            : ua.includes('Windows') ? 'Windows'
            : (ua.includes('Linux') || ua.includes('X11')) ? 'Linux'
            : null;
        if (platform) params.set('platform', platform);
    }
    return params;
}

// Runs the game's start behind the start screen. If it played a sound the browser refused,
// because nobody has clicked the page yet, shows a Begin button on the start screen and plays
// the sound when it's clicked (see blockedMedia) - the moment the player first sees the game.
// Otherwise the game is revealed straight away. Game time starts then too (see holdClock).
async function beginBehindStartScreen() {
    startupPlays = [];
    holdClock();
    try {
        await Bridge.Begin();
        markLoad('begun');
        // An <audio autoplay> the browser refused never calls play(), so try it here.
        for (const element of document.querySelectorAll('audio[autoplay], video[autoplay]')) {
            if (element.paused && !element.muted) element.play().catch(() => {});
        }
        // A refusal comes as soon as play() is called, but an allowed play() only resolves once
        // its sound has loaded, so don't wait long.
        await Promise.race([Promise.all(startupPlays), new Promise(resolve => setTimeout(resolve, 250))]);
    } catch (err) {
        releaseClock();
        throw err;
    } finally {
        startupPlays = null;
    }
    // A Preview that starts by replaying a record keeps the clock held until the replay is over
    // (see runReplay)
    if (blockedMedia.size === 0) {
        if (!replay) releaseClock();
        return;
    }

    const pickers = document.getElementById('qv-pickers');
    const msg = document.getElementById('qv-loading-msg');
    const gate = document.getElementById('qv-clicktobegin');
    const button = document.getElementById('qv-clicktobegin-btn');
    if (!gate || !button) return;
    if (pickers) pickers.style.display = 'none';
    if (msg) msg.style.display = 'none';
    // A click anywhere else would let the browser play the sound, with the game still hidden.
    beginShowing = true;
    document.removeEventListener('pointerdown', playBlockedMedia, { capture: true });
    document.removeEventListener('keydown', playBlockedMedia, { capture: true });
    gate.style.display = 'flex';
    hideFreshPageRestarting();
    button.focus();
    reportProgress('begin');
    const beginShownAt = performance.now();

    await new Promise(resolve => button.addEventListener('click', resolve, { once: true }));
    beginWaitMs = Math.round(performance.now() - beginShownAt);
    beginShowing = false;
    playBlockedMedia();
    if (!replay) releaseClock();
}

// Applies a resolved chrome-strings dictionary (see ChromeStrings.Resolve in
// PlayerCore, surfaced via WebPlayer.setChromeStrings/Bridge.GetChromeStringsJson,
// or a save's snapshot - see GameSaver.save below) to every chrome element
// tagged with a data-chrome-key* attribute, e.g. the #cmdSave button and the
// #qv-saves/Slots dialog. dict is always fully populated (every key defaults
// to English), so a missing key here just means dict itself is null/undefined
// (no game loaded, no snapshot available) - existing markup is left untouched
// in that case.
function applyChromeStrings(dict) {
    if (!dict) return;
    document.querySelectorAll('[data-chrome-key]').forEach(el => {
        const value = dict[el.dataset.chromeKey];
        if (value) el.textContent = value;
    });
    document.querySelectorAll('[data-chrome-key-placeholder]').forEach(el => {
        const value = dict[el.dataset.chromeKeyPlaceholder];
        if (value) el.placeholder = value;
    });
    document.querySelectorAll('[data-chrome-key-aria-label]').forEach(el => {
        const value = dict[el.dataset.chromeKeyAriaLabel];
        if (value) el.setAttribute('aria-label', value);
    });
}

// Translates the chrome into the loaded game's language (applyChromeStrings),
// and sets the page's lang from its LanguageId template, so screen readers
// pronounce the game and the translated chrome in that language. A game
// without one (a V4 game, or a library that doesn't set it) stays "en", as
// its chrome does. Called once the engine has the game, at boot and after a
// restart, which swaps in fresh markup.
function applyGameLanguage() {
    WebPlayer.chromeStrings = JSON.parse(Bridge.GetChromeStringsJson());
    applyChromeStrings(WebPlayer.chromeStrings);
    document.documentElement.lang = Bridge.GetLanguageId() || 'en';
}

// ── Transcript ──────────────────────────────────────────────────────────────
//
// The player's transcripts ("transcript on"), which the transcript viewer
// (TranscriptViewer/index.html) lists by name. They belong to the host, so
// both UIs write to the same store: v2 through WebPlayer.transcript, which
// QuestUI.transcript.* forwards to, and legacy through its own
// writeToTranscript (legacy/playercore.js), which keeps its own on/off state and
// uses transcriptText and appendToTranscript here.

// Appends text to the named transcript: localStorage's "questtranscript-<name>",
// or in Electron a file under userData, since the player window's origin (a
// local loopback port) isn't guaranteed to stay the same across restarts (see
// transcript-store.ts; window.electronTranscripts is bridged by
// player-preload.ts). Returns false if there's nowhere to keep it.
function appendToTranscript(name, text) {
    if (navigator.userAgent.includes('Electron/')) {
        // The editor's Preview pane has no preload, so nowhere to keep one: the game is told, as
        // without localStorage, and the Transcripts button stays hidden
        if (!window.electronTranscripts) return false;
        void window.electronTranscripts.append(name, text);
        return true;
    }
    try {
        const key = 'questtranscript-' + name;
        localStorage.setItem(key, (localStorage.getItem(key) || '') + text);
        return true;
    } catch {
        return false;
    }
}

// Output HTML as transcript text, as legacy's writeToTranscript has always
// stored it: images, image map areas and inputs become their alt text, line
// breaks become @@@NEW_LINE@@@ (which the viewer turns back into lines), and
// the rest is its text. <noscript> is left out: the player never saw it, as a
// game uses it for text that only shows in a terminal (qv). It's taken out of
// the HTML itself, up to the first </noscript>, as the page reads it. In a
// <template> its contents are parsed as elements, so an unclosed <p> in there
// would swallow the text after it.
//
// Parsed in a <template>, whose content is inert: an element made in the page's own document loads
// its images even when it isn't in the page, so an <img onerror> in the output would run its
// handler a second time while a transcript is recording (#3371).
const transcriptTemplate = document.createElement('template');
const noscriptElement = /<noscript(?=[\s/>])[^>]*>[\s\S]*?(?:<\/noscript(?=[\s/>])[^>]*>|$)/gi;
function transcriptText(html) {
    transcriptTemplate.innerHTML = String(html).replace(noscriptElement, '');
    const holder = transcriptTemplate.content;
    for (const el of holder.querySelectorAll('img, area, input')) {
        el.replaceWith(el.getAttribute('alt') || '');
    }
    for (const br of holder.querySelectorAll('br')) br.replaceWith('@@@NEW_LINE@@@');
    const text = holder.textContent || '';
    transcriptTemplate.innerHTML = '';
    return text.replace(/ /g, ' ');
}

let currentGameName = '';
let currentPlayerUiName = null; // 'legacy' or 'v2', once preparePlayerUi has picked it

// Whether any transcript is already stored, from this game or another: the
// viewer lists them all. Electron's store answers asynchronously
// (player-preload.ts), so its answer is fetched as the player UI starts
// (wireTranscriptsButton) and kept here.
let electronTranscriptsStored = false;
function anyTranscriptStored() {
    if (navigator.userAgent.includes('Electron/')) return electronTranscriptsStored;
    try {
        for (let i = 0; i < localStorage.length; i++) {
            if (localStorage.key(i)?.startsWith('questtranscript-')) return true;
        }
    } catch {
        // Storage blocked (a private window, or site data turned off)
    }
    return false;
}

const transcript = {
    recording: false,
    // "kill": the game has turned transcripts off for good, until "revive".
    killed: false,
    name: '',
    // Whether anything has been written since the page loaded. Electron's
    // store hasn't been asked again since, so this stands in for it.
    recorded: false,

    // Each Initialise: 610 Core's InitInterface turns it back on if the game
    // (or the save being restored) has it on.
    reset() {
        this.recording = false;
        this.killed = false;
        this.name = '';
    },
    enable(name) {
        if (this.killed) return;
        this.name = name || this.name || currentGameName || 'Transcript';
        this.recording = true;
        updateTranscriptsButton();
    },
    disable() { this.recording = false; },
    kill() {
        this.killed = true;
        this.recording = false;
        updateTranscriptsButton();
    },
    revive() {
        this.killed = false;
        updateTranscriptsButton();
    },
    setName(name) { this.name = name || ''; },
    write(html) {
        if (!this.recording || this.killed) return;
        if (!appendToTranscript(this.name || currentGameName || 'Transcript', transcriptText(html))) {
            console.error('There is nowhere to keep a transcript. Disabling transcript functionality.');
            this.kill();
            return;
        }
        if (!this.recorded) {
            this.recorded = true;
            updateTranscriptsButton();
        }
    },
    // Whether there's a transcript to view: this game is recording one, or
    // one has been kept, unless the game has turned the feature off
    // ("notranscript", which reaches the player as kill).
    hasTranscript() {
        return !this.killed && (this.recording || this.recorded || anyTranscriptStored());
    },
    viewerUrl: 'TranscriptViewer/index.html',
};

// v2's toolbar button for the transcript viewer, the button version of
// "view transcript" (issue #2882), shown once there's a transcript to view.
// Legacy has no such button, so this does nothing there.
function updateTranscriptsButton() {
    const button = document.getElementById('cmdTranscripts');
    if (button) button.style.display = transcript.hasTranscript() ? 'initial' : 'none';
}

// Called after every WebPlayer.initUI(), like wireDebuggerButton, since the
// player UI's markup is replaced on every boot and restart.
function wireTranscriptsButton() {
    const button = document.getElementById('cmdTranscripts');
    if (!button) return;
    // Opened as "view transcript"'s link is, so Electron gives it its viewer
    // window (attachTranscriptWindowHandling).
    button.addEventListener('click', () => window.open(transcript.viewerUrl, '_blank', 'noopener'));
    updateTranscriptsButton();
    window.electronTranscripts?.any?.().then((any) => {
        electronTranscriptsStored = any;
        updateTranscriptsButton();
    }, () => {});
}

// The WebPlayer object — the host API that the shared playercore.js and
// player.js call into. The name predates WasmPlayer and is kept as-is.
window.WebPlayer = {
    whenTurnOver,
    gameId: null,
    // The name a downloaded .quest-save is given: the game's file name (or ?id=), whatever
    // gameId is.
    saveFileName: null,
    chromeStrings: null,
    transcript,
    transcriptText,
    appendToTranscript,

    initUI() { return playerUi.start(); },

    setCanDebug(value) {
        currentCanDebug = value;
        const cmdDebug = document.getElementById("cmdDebug");
        // An embedded Preview's pane has its own Debug button (see postPreviewState).
        if (cmdDebug) cmdDebug.style.display = value && !(embedded && currentIsPreview) ? "initial" : "none";
        postPreviewState();
    },

    setCanSave(value) {
        value = value && !demo && !GameSaver.claimRefused?.();
        currentCanSave = value;
        const cmdSave = document.getElementById("cmdSave");
        if (cmdSave) cmdSave.style.display = value ? "initial" : "none";
        playerUi.setCanSave(value);
    },

    setAnimateScroll(value) { playerUi.setAnimateScroll(value); },

    runJs(scripts) {
        const globalEval = window.eval;
        for (const script of scripts) {
            try { globalEval(script); } catch (e) { console.error(e); }
        }
    },

    async sendCommand(command, tickCount, metadata) {
        // During a replay, the replay is the player: see replayToHere.
        if (replay) return;
        const metadataJson = metadata ? JSON.stringify(metadata) : null;
        beginStep(command, { command: true, elapsedTime: tickCount || 0, metadata: metadata ?? null });
        await playerTurn(() => Bridge.SendCommand(command, tickCount, metadataJson));
        canSendCommand = true;
        recordStep(command);
    },

    async uiChoice(choice) {
        if (replay) return;
        beginStep(`menu:${choice}`);
        await playerTurn(() => Bridge.SetMenuResponse(choice));
        recordStep(`menu:${choice}`);
    },
    async uiChoiceCancel() {
        if (replay) return;
        beginStep('cancel:');
        await playerTurn(() => Bridge.SetMenuResponse(null));
    },
    async uiTick(tickCount) {
        // A timer firing mid-change would run its script against a half-built UI.
        await interfaceChangesApplied;
        if (replay) return;
        beginStep(`tick:${tickCount}`);
        turnsInFlight++;
        const errorsBefore = Bridge.GetRecentErrorCount();
        try {
            playerUi.beginTick();
            await Bridge.Tick(tickCount);
        } finally {
            playerUi.endTick();
            turnsInFlight--;
            scheduleInterfaceChanges();
            notifyIfTurnOver();
            // Only when a timer's script failed: this runs every second, and redrawing an open
            // Debugger that often would lose what's being typed in its search or override box.
            if (Bridge.GetRecentErrorCount() !== errorsBefore) refreshDebuggerAfterTurn();
        }
    },
    async uiEndWait() {
        if (replay) return;
        beginStep('wait:');
        await playerTurn(() => Bridge.FinishWait());
    },
    async uiEndPause() {
        if (replay) return;
        beginStep('pause:');
        await playerTurn(() => Bridge.FinishPause());
    },
    async uiSetQuestionResponse(response) {
        if (replay) return;
        const step = `answer:${response ? 'yes' : 'no'}`;
        beginStep(step);
        await playerTurn(() => Bridge.SetQuestionResponse(response));
        recordStep(step);
    },

    async uiSendEvent(eventName, param) {
        // The game's own JavaScript sends events too. During a replay those come from the
        // recorded steps instead, in the order they came when it was played.
        if (replay) return;
        beginStep(`event:${eventName};${param ?? ''}`);
        await playerTurn(() => Bridge.SendEvent(eventName, param));
        canSendCommand = true;
        recordStep(`event:${eventName};${param ?? ''}`);
    },

    async uiSaveGame(html) {
        await Bridge.PrepareSaveGame(html);
        return Bridge.GetSaveGameBytes();
    },

    // The game's reason for refusing a save right now (game.cansave false), or null.
    saveRefusal() {
        return Bridge?.GetSaveRefusal?.() ?? null;
    },

    // Whether this session saves at all: not an editor Preview or a docs example (setCanSave).
    canSave: () => currentCanSave,

};

// One engine round trip started by the player, bracketed for QuestUI's turnStarted/turnEnded
// events (legacy/questui.js).
async function playerTurn(run) {
    window.notifyQuestUITurn?.(true);
    window.QuestGamepad?.markTurnStart();
    turnsInFlight++;
    try {
        // A live interface change being applied finishes first (applyInterfaceChanges).
        await interfaceChangesApplied;
        return await run();
    } finally {
        turnsInFlight--;
        window.notifyQuestUITurn?.(false);
        scheduleInterfaceChanges();
        notifyIfTurnOver();
        // Every kind of turn (a command, a menu choice, the end of a wait or pause, an answer)
        // can change what the Debugger shows, and above all add to its Errors tab.
        refreshDebuggerAfterTurn();
    }
}

// Engine round trips the player has started that haven't returned yet (playerTurn), and whether
// the engine says a turn is held mid-script (a wait, menu, question or pause): a live interface
// change waits for both to be over.
let turnsInFlight = 0;
let turnPending = false;
let currentCanSave = false;

// A game controller (gamepad.js): what it needs of the host.
window.QuestGamepad?.attach({
    sendCommand(text) {
        if (typeof window.sendCommand === 'function') window.sendCommand(text);
    },
    commandWord(name) {
        try {
            return Bridge?.GetCommandWord(name) ?? '';
        } catch {
            return '';
        }
    },
    outputElement: () => playerUi?.getOutputElement() ?? null,
    // The controller menu's Saved games button, which works as the Save / Load button does: not
    // mid-turn, and not at all where saving is turned off.
    savedGames() {
        if (!currentCanSave || !WebPlayer.onSaveClick) return 'off';
        return turnPending || turnsInFlight > 0 ? 'busy' : 'ready';
    },
    openSavedGames: () => WebPlayer.onSaveClick?.(),
    chromeString: (key, fallback) => WebPlayer.chromeStrings?.[key] ?? fallback,
});

// Whoever is waiting for the turn to be over (whenTurnOver): a save a game's script asks for waits
// until then, so it has the whole turn rather than however much had run when it was asked for.
let turnOverWaiters = [];

function whenTurnOver() {
    if (turnsInFlight === 0 && !turnPending) return Promise.resolve();
    return new Promise(resolve => turnOverWaiters.push(resolve));
}

function notifyIfTurnOver() {
    if (turnsInFlight > 0 || turnPending || !turnOverWaiters.length) return;
    const waiters = turnOverWaiters;
    turnOverWaiters = [];
    for (const resolve of waiters) resolve();
}

// Exported bridge reference — set once WASM is loaded.
var Bridge;

// The engine's load/initialise errors from the most recent Initialise call, if
// it failed — reads the JSON exported by WasmPlayerBridge.GetInitialiseErrorsJson
// (empty array when the last load succeeded). Used to put the real reason a game
// failed to load on the start screen instead of a generic message.
function getInitialiseErrors() {
    try {
        const parsed = JSON.parse(Bridge.GetInitialiseErrorsJson());
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function addPaperScript() {
    const canvas = document.getElementById('gridCanvas');
    const gridPanel = document.getElementById('gridPanel');
    if (canvas instanceof HTMLCanvasElement && gridPanel) {
        gridPanel.appendChild(canvas);
        canvas.style.display = '';
        if (window.paper && paper.view) {
            paper.view.viewSize = new paper.Size(canvas.clientWidth, canvas.clientHeight);
        }
    }
}

// Replaces document.body with a fresh copy of the player chrome, preserving
// #qv-start/#qv-saves/#questVivaDebugger/#qv-recording (the static markup's overlays, which
// live outside the swapped-in playerHtml and would otherwise be destroyed by
// the innerHTML assignment). Used both for the initial boot and for a
// mid-session restart ("Start from the beginning" / Load) — a restart must
// get a genuinely new DOM, not just a cleared output pane, because games
// commonly use their external <javascript> resources to inject their own
// elements elsewhere in the chrome (e.g. a custom sidebar pane). Those run
// again on every restart (RegisterExternalScripts fires on every Initialise
// call), so anything short of a full DOM reset here leaves the previous run's
// injected elements in place for the new run to duplicate.
// Initialise() unconditionally re-registers the game's external scripts every
// time it runs, including on a mid-session restart (Start from the beginning
// / Load) — but a real <script src> only ever runs once per document, so
// re-adding the same URL against the *same* live DOM would re-execute the
// game's setup code against elements it already set up on the previous run
// (e.g. a custom sidebar pane), producing duplicates. Dedupe by URL so each
// script tag still only truly executes once per document, same as normal
// page-load semantics.
//
// Once one of them has run, a restart loads a fresh page instead (restartInFreshPage), where none
// of this matters. It's for the restarts that still stay in the page: one while a walkthrough is
// being recorded, or in a browser that can't store the game for the fresh page.
//
// A restart also wipes and rebuilds the whole player chrome first (see
// WasmPlayer's swapInPlayerUi()), so by the
// time Initialise() re-registers scripts against that fresh DOM, the
// "already set up on the previous run" premise above no longer holds — the
// old elements are gone, and the dedupe would wrongly skip re-running setup
// code against the new ones, silently dropping anything the script injects
// (confirmed via a real game's custom sidebar pane vanishing after restart).
// Both chrome-reset call sites clear the set via clearLoadedExternalScripts()
// so a restart's re-registration is treated as a genuinely fresh page load.
var _loadedExternalScripts = new Set();

// The scripts whose load timed out (#3349) and may still be on the way: their <script> element is
// still waiting in <head>, and runs if the file arrives. Unlike _loadedExternalScripts, this
// outlives a new chrome, so a restart, a Load or a UI rebuilt for the Preview doesn't ask again and
// wait again, or run the script twice if both requests finish. Each one rejects at once instead,
// until its first request settles.
var _stalledExternalScripts = new Set();

// Whether one of the game's own scripts has run in this page, whatever it did: its timers, its
// listeners and its top-level const, let and class all last as long as the page does, so the game
// then restarts in a fresh one (see restartInFreshPage).
let gameScriptHasRun = false;

// In a fresh page a game restarted in: the scripts that were still stalled in the page before it,
// which get STALLED_SCRIPT_RETRY_MS each rather than a full wait again.
let stalledBeforeRestart = new Set();
const STALLED_SCRIPT_RETRY_MS = 1000;

// timeoutMs: how long it may take before it rejects, and the game starts without it. The bridge
// works it out (WasmPlayerBridge.AddGameResourcesAsync), for a server that takes the request and
// then never answers, which fires neither load nor error.
function addExternalScript(url, timeoutMs) {
    if (_loadedExternalScripts.has(url)) return Promise.resolve();
    if (_stalledExternalScripts.has(url)) return Promise.reject(new Error(`Timed out loading script: ${url}`));
    _loadedExternalScripts.add(url);
    if (stalledBeforeRestart.has(url)) timeoutMs = Math.min(timeoutMs, STALLED_SCRIPT_RETRY_MS);

    return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        let timedOut = false;
        const timeoutId = window.setTimeout(() => {
            timedOut = true;
            _loadedExternalScripts.delete(url);
            _stalledExternalScripts.add(url);
            reject(new Error(`Timed out loading script: ${url}`));
        }, timeoutMs);
        script.src = url;
        script.onload = () => {
            window.clearTimeout(timeoutId);
            gameScriptHasRun = true;
            stalledBeforeRestart.delete(url);
            if (timedOut) {
                // It arrived after the game went on without it, and it runs anyway. Removing the
                // element wouldn't stop that (the browser runs a script whose fetch has started),
                // and what it defines is then there for the game's later JS calls. The error the
                // timeout reported said it might; say that it has.
                _stalledExternalScripts.delete(url);
                console.warn(`[Quest] The script ${url} finished loading late, after the game started, and has now run.`);
            }
            resolve();
        };
        script.onerror = () => {
            window.clearTimeout(timeoutId);
            if (timedOut) _stalledExternalScripts.delete(url);
            else _loadedExternalScripts.delete(url);
            reject(new Error(`Failed to load script: ${url}`));
        };
        document.head.appendChild(script);
    });
}

// A game's own stylesheet (Core's AddExternalStylesheet), added after the player UI's.
function addExternalStylesheet(source) {
    const link = document.createElement("link");
    link.type = "text/css";
    link.rel = "stylesheet";
    link.href = source;
    document.head.appendChild(link);
}

// The game's own stylesheet (game.stylesheet, from 610), set on every Initialise. It isn't in a
// cascade layer and comes after the player UI's styles, so the author's CSS wins over the UI's
// without !important (docs/ui-v2-contract.md, "Game stylesheet").
function setGameStylesheet(css) {
    let style = document.getElementById("qv-game-stylesheet");
    if (!css) {
        style?.remove();
        return;
    }
    if (!style) {
        style = document.createElement("style");
        style.id = "qv-game-stylesheet";
    }
    style.textContent = css;
    // Last in <head> each time, after anything added since.
    document.head.appendChild(style);
}

// ── Player UIs ──────────────────────────────────────────────────────────────
//
// Each player UI is a bundle of markup (swapped into the page for each game and restart),
// stylesheets and classic scripts, loaded only once a game needs it: the legacy UI (today's, frozen) and v2 (docs/archive/ui-v2-plan.md). The last script
// registers the UI's adapter as window.QuestPlayerUis[name], which is the only way the host
// talks to it. Paths are relative to this page and get the ?v= cache key.
const playerUiBundles = {
    legacy: {
        html: 'legacy/playercore.htm',
        styles: ['legacy/lib/jquery-ui.min.css', 'legacy/playercore.css'],
        scripts: [
            'legacy/lib/jquery-2.1.1.min.js',
            'legacy/lib/jquery-ui.min.js',
            'legacy/lib/jquery.multi-open-accordion-1.5.3.js',
            'legacy/playercore.js',
            'legacy/player.js',
            'legacy/questui.js',
            'legacy/lib/paper.js',
            'legacy/adapter.js',
        ],
    },
    v2: {
        // Built from ../ui-v2/ by `npm run build`.
        html: 'v2/player.htm',
        styles: ['v2/v2.css'],
        scripts: ['v2/v2.js'],
    },
};

// ?ui=legacy / ?ui=v2 forces a UI regardless of the game, for development and testing.
function playerUiOverride() {
    if (qv7Player) return null; // QV7 games have only the v2 UI
    const ui = new URLSearchParams(window.location.search).get('ui');
    return Object.hasOwn(playerUiBundles, ui ?? '') ? ui : null;
}

// Fetches a bundle's files into the HTTP cache, at low priority and without running them, so
// loading the bundle once the game has been chosen doesn't add a round trip after the engine
// has loaded it. Boot doesn't know the game's version yet, so it guesses: a game from the
// editor's Preview was saved by this version, so it's 610 or later and gets v2, while most other
// games are older and get legacy. ?ui= settles it.
function prefetchPlayerUi(name) {
    const bundle = playerUiBundles[name];
    for (const path of [bundle.html, ...bundle.styles, ...bundle.scripts]) {
        const link = document.createElement('link');
        link.rel = 'prefetch';
        link.href = versioned(path);
        document.head.appendChild(link);
    }
}

// A stylesheet from another origin (the CDN-hosted single-file export, whose <base href>
// points there) needs CORS for playercore.js to read its cssRules (issue #2192).
function setCrossOriginIfNeeded(element, url) {
    if (new URL(url, document.baseURI).origin !== window.location.origin) {
        element.crossOrigin = 'anonymous';
    }
}

const loadedPlayerUis = new Map();

// Adds a bundle's stylesheets (before chrome.css, so the app chrome keeps its place in the
// cascade) and scripts (run in order), once per page, and resolves to its adapter.
function loadPlayerUi(name) {
    if (!loadedPlayerUis.has(name)) {
        loadedPlayerUis.set(name, (async () => {
            const bundle = playerUiBundles[name];
            const chromeCss = document.querySelector('link[href^="chrome.css"]');
            for (const href of bundle.styles) {
                const link = document.createElement('link');
                link.rel = 'stylesheet';
                link.type = 'text/css';
                link.href = versioned(href);
                setCrossOriginIfNeeded(link, link.href);
                document.head.insertBefore(link, chromeCss);
            }
            // A bundle using jQuery (the legacy UI) registers $(function () { ... }) ready
            // handlers that expect every script in the bundle to have run first, as they would
            // have when the bundle was in the page from the start. The page is long since
            // ready, though, so jQuery would run each handler as soon as it's registered. So
            // hold jQuery's ready event from the moment jQuery itself has run (a script's load
            // event fires straight after it executes, before the next script) until the whole
            // bundle has.
            let heldJQueryReady = false;
            const loaded = bundle.scripts.map(src => new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src = versioned(src);
                // Dynamically added scripts otherwise run in whatever order they arrive.
                script.async = false;
                script.onload = () => {
                    if (!heldJQueryReady && window.jQuery) {
                        window.jQuery.holdReady(true);
                        heldJQueryReady = true;
                    }
                    resolve();
                };
                script.onerror = () => reject(new Error(`Failed to load ${src}`));
                document.head.appendChild(script);
            }));
            const [html] = await Promise.all([
                fetch(versioned(bundle.html)).then(r => r.text()),
                ...loaded,
            ]);
            if (heldJQueryReady) window.jQuery.holdReady(false);
            const adapter = window.QuestPlayerUis?.[name];
            if (!adapter) throw new Error(`Player UI "${name}" didn't register an adapter`);
            return { adapter, html };
        })());
    }
    return loadedPlayerUis.get(name);
}

// Called by WasmPlayerBridge once the engine has loaded the game (or failed to), with the UI
// the game gets, and before any of the game's own scripts run: games commonly use their
// external <javascript> resources to manipulate the UI's DOM (e.g. inserting a custom pane
// next to the built-in Inventory/Status panes), so the UI has to be in place first. If it
// isn't, those scripts run against the start screen and silently no-op - a real game, "A
// Stranger Unregarded", does exactly this with a custom Inventory2 pane that never appeared.
//
// #qv-start is a fixed, full-viewport overlay (see chrome.css), so it still covers the
// freshly swapped-in UI until the game has started.
async function preparePlayerUi(choice) {
    const name = playerUiOverride() ?? choice;
    currentPlayerUiName = name;
    const { adapter, html } = await loadPlayerUi(name);
    // The host's dialogs (chrome.css) follow the game's light or dark scheme, which v2 sets on
    // <html> (its scheme.ts). Legacy has no dark scheme, so they're light over a legacy game too.
    if (name === 'legacy') document.documentElement.setAttribute('data-qv-scheme', 'light');
    // Game time then only advances via QuestVivaTest's tick/fireNextTimeout.
    if (manualClock) adapter.useManualClock();
    playerUi = adapter;
    playerUiHtml = html;
    const startScreenEl = swapInPlayerUi();
    if (restartingPlayerUi) {
        playerUi.resetOutput();
    } else {
        bootStartScreenEl = startScreenEl;
    }
}

function swapInPlayerUi() {
    const startScreenEl = document.getElementById('qv-start');
    const savesDialogEl = document.getElementById('qv-saves');
    const debuggerDialogEl = document.getElementById('questVivaDebugger');
    const restartingEl = document.getElementById('qv-restarting');
    const recordingEl = document.getElementById('qv-recording');
    const controllerEls = ['qv-controller-menu', 'qv-controller-help', 'qv-controller-toast']
        .map(id => document.getElementById(id)).filter(Boolean);
    startScreenEl?.remove();
    savesDialogEl?.remove();
    debuggerDialogEl?.remove();
    restartingEl?.remove();
    recordingEl?.remove();

    document.body.innerHTML = playerUiHtml;

    if (startScreenEl) document.body.appendChild(startScreenEl);
    if (savesDialogEl) document.body.appendChild(savesDialogEl);
    if (debuggerDialogEl) document.body.appendChild(debuggerDialogEl);
    if (restartingEl) document.body.appendChild(restartingEl);
    if (recordingEl) document.body.appendChild(recordingEl);
    for (const el of controllerEls) document.body.appendChild(el);
    // This is a genuinely fresh chrome (see above) — addExternalScript's
    // dedupe-by-URL must not carry over, or the game's external
    // scripts silently no-op against it on the very next Initialise() call
    // and never re-inject whatever they set up (e.g. that sidebar pane).
    _loadedExternalScripts.clear();
    // Likewise QuestUI's per-game state (legacy/questui.js): author panes, event listeners,
    // tokens and the hook flags all belong to the old chrome.
    window.resetQuestUIState?.();
    transcript.reset();
    return startScreenEl;
}

// Remembered across a mid-session restart (restartGame doesn't get isPreview
// as a parameter — it just re-initialises on top of the same boot session),
// so the Debug button's visibility stays correct after "Start from the
// beginning"/Load in an editor-preview session.
let currentIsPreview = false;
// Whether the Debugger can be opened (WebPlayer.setCanDebug).
let currentCanDebug = false;
// Whether this session's game has started (after the start screen), for postPreviewState
let previewStarted = false;
// and whether it failed to load instead
let previewFailed = false;
// True when the game came from files the player picked (the start screen's file picker, or the
// Play tab's): see showGameLoadError's hint about choosing a game's library files too.
let gameFromPickedFiles = false;

// Same idea as currentIsPreview, but for the source=local .aslx case (see
// setCanDebug's call sites below) — kept separate from isPreview because it
// must NOT also disable Save or add the Restart button the way isPreview does.
let currentAllowDebug = false;

// ── .NET runtime bootstrap ───────────────────────────────────────────────────
//
// The runtime is ~10.6 MB spread over ~190 files, and which game is being
// played has no bearing on any of it. It used to be imported and instantiated
// inside initWasmPlayer() — i.e. only once the game bytes were already in
// hand, which for a ?id= link means after a textadventures API round trip and
// then the game download, neither of which it depends on. Splitting the
// download away from create() lets the boot IIFE start it up front instead, in
// parallel with those two fetches. See issue #2186.
let runtimeBuilderPromise = null;

// Resolves to the configured — but not yet instantiated — host builder.
function loadRuntimeBuilder() {
    if (runtimeBuilderPromise) return runtimeBuilderPromise;
    // A relative specifier fails here when this script is loaded cross-origin
    // (the CDN-linked single-file export) — see wasmPlayerScriptUrl's comment.
    // The version query is load-bearing beyond its own cache key too: the
    // loader reads it back off its own import.meta.url and propagates it to
    // the JS modules it imports (`modulesUniqueQuery`), so those need no
    // further handling in withResourceLoader below.
    const dotnetJsUrl = versioned(wasmPlayerScriptUrl
        ? new URL('_framework/dotnet.js', wasmPlayerScriptUrl).href
        : './_framework/dotnet.js');
    runtimeBuilderPromise = import(dotnetJsUrl).then(({ dotnet }) => dotnet
        // The loader otherwise passes `cache: "no-cache"` on every asset fetch,
        // which forces a conditional request regardless of how long the CDN
        // said the response was fresh for — so without this, `immutable` on
        // _framework/* buys nothing at all. Only safe to turn off because the
        // URLs are version-stamped (see assetVersionQuery); left alone when
        // there's no version to stamp with.
        .withConfig({ disableNoCacheFetch: !!assetVersionQuery })
        // Stamps the remaining assets — the assemblies, dotnet.native.wasm and
        // the ICU data. Returning null means "use the default URL", which is
        // what the JS modules and the manifest want: modulesUniqueQuery has
        // already appended the same query to those, and doing it here as well
        // would produce a doubled `?v=...?v=...`.
        .withResourceLoader((type, name, defaultUri) =>
            !assetVersionQuery || type === 'manifest' || type === 'dotnetjs'
                ? null
                : versioned(defaultUri)));
    return runtimeBuilderPromise;
}

// Pulls every runtime asset into the browser cache without instantiating
// anything, so the create() in initWasmPlayer has nothing left to fetch.
// Fire-and-forget by design: it's started before we know the game will even
// load, and its result is not what anyone waits on. The runtime's own
// bookkeeping makes create() reuse this exact work rather than repeat it
// (mono_download_assets is one-shot), and a failure here resurfaces from
// create() where startGame already turns it into a visible error — so the
// catch here only exists to keep it from becoming an unhandled rejection.
//
// The trade is that a game that turns out not to exist (a bad ?id=) now
// downloads some of a runtime it won't use. That costs a failed load some
// bandwidth; not doing it costs every successful load ~1.7s.
function preloadRuntime() {
    loadRuntimeBuilder().then(builder => builder.download()).then(() => markLoad('runtimeDownloaded')).catch(() => {});
}

// ── QV7 games ────────────────────────────────────────────────────────────────
//
// A QV7 game (a .qvg package) plays on the TypeScript engine, without the .NET runtime. Its side
// of the host is ../qv7/player.js, bundled with the engine into qv7/qv7-player.js. This file keeps
// only what has to be here: the checks on qv7Player and isQv7GameFile. Put anything more there, so
// that merging main into the qv7 branch stays easy.
function isQv7GameFile(filename) {
    return /\.qvg$/i.test(filename ?? '');
}

// That module, while a QV7 game is playing or loading, or null.
let qv7Player = null;

async function playQv7Game(gameBytes, saveBytes) {
    const url = './qv7/qv7-player.js';
    qv7Player = await import(versioned(wasmPlayerScriptUrl ? new URL(url, wasmPlayerScriptUrl).href : url));
    const started = await qv7Player.start(gameBytes, saveBytes);
    if (!started) qv7Player = null; // the player can pick another game, of any kind
    return started;
}

async function initWasmPlayer(gameBytes, filename, bc = null, saveBytes = null, isPreview = false, recordWalkthrough = null, runWalkthrough = null, adjacentFiles = null, allowDebug = false, seed = null, replayRecord = null) {
    if (isQv7GameFile(filename)) return playQv7Game(gameBytes, saveBytes);
    currentIsPreview = isPreview;
    currentAllowDebug = allowDebug;
    recordingToCome = !!recordWalkthrough;
    window.QuestGamepad?.reset();
    prefetchPlayerUi(playerUiOverride() ?? (isPreview ? 'v2' : 'legacy'));
    const builder = await loadRuntimeBuilder();
    const runtime = await builder.create();
    const { setModuleImports, getAssemblyExports, getConfig } = runtime;

    // Everything that's UI behaviour goes to whichever player UI the game is playing on
    // (playerUi, set by preparePlayerUi). The rest is the host's own.
    setModuleImports("wasm-player", {
        addTextAndScroll: (html) => playerUi.addTextAndScroll(html),
        createNewDiv: (alignment) => playerUi.createNewDiv(alignment),
        bindMenu: (linkId, verbs, text, elementId) => playerUi.bindMenu(linkId, verbs, text, elementId),
        showMenu: (caption, optionsJson, allowCancel) => playerUi.showMenu(caption, JSON.parse(optionsJson), allowCancel),
        showQuestion: (caption) => playerUi.showQuestion(caption),
        beginWait: () => {
            window.QuestGamepad?.beginWait();
            playerUi.beginWait();
        },
        setTurnPending: (pending) => {
            turnPending = pending;
            playerUi.setTurnPending(pending);
            if (!pending) scheduleInterfaceChanges();
        },
        // During a replay, the replay ends a pause (the start script's, say), not the clock.
        beginPause: (ms) => {
            if (!replay) whenClockRuns(() => playerUi.beginPause(ms));
        },
        replayStep: (index, finished) => replayStep(index, finished),
        stepOutput: (html) => captureOutput(html),
        dismissPrompt: () => {
            window.QuestGamepad?.endWait();
            playerUi.dismissPrompt();
        },
        updateLocation: (loc) => playerUi.updateLocation(loc),
        setGameName: (name) => {
            currentGameName = name;
            playerUi.setGameName(name);
            showGameInfo({ name });
        },
        clearScreen: () => playerUi.clearScreen(),
        panesVisible: (visible) => playerUi.panesVisible(visible),
        updateStatus: (text) => playerUi.updateStatus(text),
        setBackground: (colour) => playerUi.setBackground(colour),
        setForeground: (colour) => playerUi.setForeground(colour),
        updateList: (listName, itemsJson) => playerUi.updateList(listName, JSON.parse(itemsJson)),
        updatePaneList: (paneId, itemsJson) => playerUi.updatePaneList(paneId, JSON.parse(itemsJson)),
        updateCompass: (data) => {
            window.QuestGamepad?.updateCompass(data);
            playerUi.updateCompass(data);
        },
        updateObjectLinks: (verbsJson) => playerUi.updateObjectLinks(JSON.parse(verbsJson)),
        gameFinished: () => playerUi.gameFinished(),
        requestNextTimerTick: (seconds) => whenClockRuns(() => playerUi.requestNextTimerTick(seconds)),
        uiShow: (element) => playerUi.uiShow(element),
        uiHide: (element) => playerUi.uiHide(element),
        addExternalScript: (url, timeoutMs) => addExternalScript(url, timeoutMs),
        addExternalStylesheet: (url) => addExternalStylesheet(url),
        setGameStylesheet: (css) => setGameStylesheet(css),
        preparePlayerUi: (choice) => preparePlayerUi(choice),
        loadHtml: (html) => playerUi.loadHtml(html),
        markScrollPosition: () => playerUi.markScrollPosition(),
        scrollToEnd: () => playerUi.scrollToEnd(),
        requestSave: () => playerUi.requestSave(),
        playSound: (url, synchronous, looped) => playSound(url, synchronous, looped),
        stopSound: () => stopSound(),
        runScript: (call) => {
            const globalEval = window.eval;
            try { globalEval(call); } catch (e) { console.error(e); }
        },
        jsYield: () => new Promise(resolve => setTimeout(resolve, 0)),
        setCompassDirections: (dirsJson) => {
            const directions = JSON.parse(dirsJson);
            window.QuestGamepad?.setCompassDirections(directions);
            playerUi.setCompassDirections(directions);
        },
        setInterfaceString: (name, text) => playerUi.setInterfaceString(name, text),
        setPanelContents: (html) => playerUi.setPanelContents(html),
        consoleError: (msg) => console.error('[Quest]', msg),
        consoleLog: (msg) => console.log('[Quest]', msg),
        getResourceUrl: (name) => getResourceUrl(name),
    });

    await runtime.runMain();

    const config = getConfig();
    const exports = await getAssemblyExports(config.mainAssemblyName);
    Bridge = exports.QuestViva.WasmPlayer.WasmPlayerBridge;
    markLoad('runtimeReady');

    // Hooks for replaying a walkthrough reproducibly (tests use them all; the editor's walkthrough
    // Play and Record send their seed in the 'game' message instead): see
    // WasmPlayerBridge.SetRandomSeed.
    const testParams = new URLSearchParams(window.location.search);
    applyGameSeed(Number.parseInt(testParams.get('seed') ?? '', 10));
    applyGameSeed(seed);
    // A Preview moved out of the editor's pane starts with the pane's record, and replays it from
    // the seed the pane's game started with (see runReplay). Like Replay to here, it doesn't keep
    // the seed for later Restarts.
    replayRecord = isPreview && !saveBytes && !recordWalkthrough && !runWalkthrough ? validReplayRecord(replayRecord) : null;
    if (replayRecord) Bridge.SetRandomSeed(replayRecord.seed);
    // From before the game starts, as for Replay to here's restart: the game's start then runs as
    // a replay does, with a pause in it skipped, and its output not taken as a step's.
    if (replayRecord) beginReplay(replayRecord.steps, replayRecord.walkthrough);
    if (testParams.has('transcript')) Bridge.StartTranscriptCapture();
    if (isPreview) Bridge.SetEditorPlayTest();
    if (isPreview || allowDebug) Bridge.SetAuthorSession();
    manualClock = testParams.get('clock') === 'manual';
    window.QuestVivaTest = {
        takeTranscript: () => JSON.parse(Bridge.TakeTranscriptJson()),
        evaluate: (expression) => Bridge.EvaluateExpression(expression),
        assert: (expression) => Bridge.AssertExpression(expression),
        tick: (seconds) => Bridge.TickClock(seconds),
        fireNextTimeout: () => Bridge.FireNextTimeout(),
        seed: () => Bridge.GetRandomSeed(),
        // What Replay to here has recorded, and found on its last replay.
        replayState: () => ({
            steps: bugReportSteps.map(step => step.text),
            canReplay: canReplay(),
            replaying: !!replay,
            changedStep,
        }),
    };

    if (bc) {
        editorChannel = bc;
        bc.onmessage = ({ data }) => {
            if (data.type === 'resource-response') {
                pendingResources.get(data.id)?.(data.dataUrl);
                pendingResources.delete(data.id);
            } else if (data.type === 'interface' && isPreview) {
                queueInterfaceChanges(data.attributes);
            } else if (data.type === 'game' && isPreview && data.requestId == null) {
                // The answer to 'ready', after resumeRestart stopped waiting for it: too late for the
                // game, but it says which link this is.
                editorLinkId = data.editor ?? null;
                postPreviewState();
            } else if (data.type === 'game' && isPreview) {
                answerGameRequest(data);
            } else if (data.type === 'closed' && isPreview) {
                editorLinkClosedMessage(data);
            } else if (data.type === 'restart' && isPreview && data.editor === editorLinkId) {
                // The Preview pane asks for a restart (its header's Restart, or Preview again). It's
                // the same as the Restart button, except that one asked for while a restart is
                // under way runs again after it, so it plays the game as the editor has it now.
                restartFromEditor();
            } else if (data.type === 'replay' && isPreview && data.editor === editorLinkId) {
                // The Preview pane header's Replay to here: the same as the player's own button.
                replayToHere();
            } else if (data.type === 'replay-record-request' && isPreview && data.editor === editorLinkId) {
                // The Preview is moving from the pane to a tab of its own, which replays this. Once
                // the turn that's running is over, so its step has all its output.
                whenNoTurnInFlight().then(() => editorChannel.postMessage({ type: 'replay-record', editor: editorLinkId, id: data.id, record: currentReplayRecord() }));
            } else if (data.type === 'open-debugger' && isPreview && data.editor === editorLinkId) {
                // The Preview pane header's Debug button on a narrow window: an embedded player
                // shows none of its own. On a wide one the editor shows its own Debugger panel.
                if (currentCanDebug) openDebugger();
            } else if (typeof data.type === 'string' && data.type.startsWith('debug-') && isPreview && embedded
                && data.editor === editorLinkId) {
                handleDebugMessage(data);
            }
        };
    }

    // Initialise loads the game, then calls preparePlayerUi to swap in the UI it's playing
    // on, before registering the game's external <javascript> resources - see there.
    stageAdjacentFiles(adjacentFiles);
    let ok;
    try {
        ok = saveBytes
            ? await Bridge.InitialiseWithSave(gameBytes, filename, saveBytes)
            : await Bridge.Initialise(gameBytes, filename);
    } finally {
        if (replayRecord) {
            if (keptSeed === null) Bridge.ClearRandomSeed();
            else Bridge.SetRandomSeed(keptSeed);
        }
    }
    markLoad('initialised');
    if (!ok) {
        // The game file itself was fine (downloaded/picked), but the engine
        // rejected its contents — same errors the Editor shows on load.
        // Previously this threw, which left #qv-start (with its spinner)
        // covering the screen forever and, on the boot paths without a
        // catch handler (embedded export, editor preview, ?id=, ?url=),
        // never showed the reason at all. Surface the actual errors on the
        // start screen instead and let the caller know the game didn't start.
        const errors = getInitialiseErrors();
        console.error('[Quest] Failed to initialise game', errors);
        // A live app (Play tab / editor preview) handed this game over via bc —
        // it owns the file-picking UI, so don't re-offer the start-screen
        // pickers; just show the error, editor-style.
        showGameLoadError(errors, !bc, gameFromPickedFiles);
        reportProgress('failed', errors.join(' ') || 'Unknown error');
        if (isPreview) {
            previewFailed = true;
            // What it was going to replay is still the record, so Replay to here can try again once
            // the author has fixed the game.
            if (replayRecord) {
                bugReportSteps = replayRecord.steps;
                replayBase = replayRecord.walkthrough;
                recordSeed = replayRecord.seed;
            }
        }
        if (replayRecord) endReplay();
        postPreviewState();
        return false;
    }
    resetBugReportSteps(!!saveBytes);

    // Now that a WorldModel is live, resolve the game's own translated chrome
    // strings (falls back to English for any key it doesn't define) and apply
    // them to the dialog markup — this also keeps WebPlayer.chromeStrings
    // current for the shared GameSaver in playercore.js (default save label,
    // and the snapshot it stashes into the save record for next session's
    // boot prompt — see startGame below).
    applyGameLanguage();

    WebPlayer.onSaveClick = () => openSavesDialog('manage');
    WebPlayer.onGameSaved = () => { stepsSinceSave = 0; };
    await WebPlayer.initUI();
    wireDebuggerButton();
    wireDebuggerRestartButton(isPreview);
    wireTranscriptsButton();
    wireRecordingStopButton();
    // Editor-preview sessions (isPreview) don't offer saving at all — by
    // design: a save captures the whole game state, so reloading one while
    // iterating would show stale state that doesn't reflect the developer's
    // latest edits, and could be mistaken for saving the edits themselves.
    // Note this is distinct from bc: a source=local play session also uses a
    // BroadcastChannel (to hand off the picked file's bytes and answer
    // resource requests) but is a real play session and should offer saving.
    WebPlayer.setCanSave(!isPreview);
    // Shown in editor-preview sessions, and also in a play session for a raw
    // .aslx file specifically (allowDebug — passed by the source=local,
    // source=qv and ?url= boot branches below) — never for any other normal
    // play session, even though the loaded game itself might have
    // DebugEnabled true.
    WebPlayer.setCanDebug((isPreview || allowDebug) && Bridge.IsDebugEnabled());

    // The game's start runs behind the start screen, so a sound it plays can wait for a click
    // on Begin if the browser won't play it yet.
    await beginBehindStartScreen();

    // Now that startup has actually succeeded, remove the start screen overlay
    // to reveal the game UI underneath.
    bootStartScreenEl?.remove();
    bootStartScreenEl = null;
    hideFreshPageRestarting();

    reportProgress('started');
    previewStarted = true;
    postPreviewState();

    // Both require the game to have already started (Begin() run) — see their
    // own doc comments — so they run after Bridge.Begin(), unlike the rest of
    // this function's setup above. The extra tick (matching the jsYield
    // JSImport's own setTimeout(...,0) idiom used elsewhere for the same
    // reason) lets the JS/WASM event loop settle after Begin()'s own async
    // engine work before issuing another engine call back-to-back — chaining
    // straight through without it was observed to hang indefinitely.
    if (recordWalkthrough || runWalkthrough) {
        await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (recordWalkthrough) {
        await beginRecordWithReplay(recordWalkthrough);
    } else if (runWalkthrough) {
        await runWalkthroughStandalone(runWalkthrough);
    } else if (replayRecord) {
        await runReplay(async () => true);
    }

    return true;
}

// ── Live interface changes from the editor ─────────────────────────────────
//
// The editor's Preview gets the game's Display and Interface tab attributes as the author changes
// them (editor-store.ts's syncPreviewInterface), and shows them without restarting: the
// attributes are copied onto the running game, and then, unless only the stylesheet changed, a
// fresh copy of the UI is swapped in and set up as a restore would (InitInterface, the lists and
// the output so far), so options that are turned off go away too. Changes arriving while a turn
// is running or held wait until it's over, since the fresh UI would have none of its prompt.
let pendingInterfaceChanges = null;
let applyingInterfaceChanges = false;
let interfaceChangesApplied = Promise.resolve();

function queueInterfaceChanges(attributes) {
    if (!attributes || typeof attributes !== 'object') return;
    pendingInterfaceChanges = { ...pendingInterfaceChanges, ...attributes };
    scheduleInterfaceChanges();
}

function scheduleInterfaceChanges() {
    if (pendingInterfaceChanges) setTimeout(applyInterfaceChanges, 0);
}

function applyInterfaceChanges() {
    if (!pendingInterfaceChanges || !Bridge || applyingInterfaceChanges) return;
    if (turnsInFlight > 0 || turnPending || restartInProgress) return;
    const attributes = pendingInterfaceChanges;
    pendingInterfaceChanges = null;
    applyingInterfaceChanges = true;
    interfaceChangesApplied = applyInterfaceChangesCore(attributes);
}

async function applyInterfaceChangesCore(attributes) {
    try {
        Bridge.SetGameAttributes(JSON.stringify(attributes));
        if (Object.keys(attributes).every(name => name === 'stylesheet')) return;

        const html = playerUi.getOutputHtml();
        restartingPlayerUi = true;
        try {
            await Bridge.RebuildPlayerUi();
        } finally {
            restartingPlayerUi = false;
        }
        applyGameLanguage();
        await WebPlayer.initUI();
        playerUi.setGameName(currentGameName);
        wireDebuggerButton();
        wireDebuggerRestartButton(currentIsPreview);
        wireTranscriptsButton();
        WebPlayer.setCanSave(!currentIsPreview);
        WebPlayer.setCanDebug((currentIsPreview || currentAllowDebug) && Bridge.IsDebugEnabled());
        await Bridge.ReapplyInterface(html);
    } catch (e) {
        console.error('[Quest] Failed to apply interface changes', e);
    } finally {
        applyingInterfaceChanges = false;
        // Anything that arrived meanwhile.
        scheduleInterfaceChanges();
    }
}

// Guards restartGame against overlapping calls — e.g. impatiently clicking
// Restart/"Start from the beginning" again while a slow restart (loading a
// large game, low-end device) is still in flight. Two concurrent restarts
// each call swapInPlayerUi() and Bridge.Initialise(...), racing to rebuild
// the DOM and reinitialise the shared WasmPlayerBridge static game/UI state
// out from under each other — the visible symptom was old game output left
// on screen alongside "This game has finished" (a stale WasmPlayerUi
// instance's HandleFinished still firing against DOM a second restart had
// already replaced). withBusyButton (used by callers below) already disables
// the clicked button for the duration, but this is the actual guard: it's
// what protects restartGame itself regardless of which control called it.
let restartInProgress = false;

// ── Replay to here ───────────────────────────────────────────────────────────
// A Preview's Replay to here (docs/preview-pane-and-replay.md, decision 6): starts the game again
// from the editor's latest copy, with the random seed it started with last time, and replays
// every step the player has taken since (bugReportSteps), with the game time that passed between
// them. The real-time clock is stopped meanwhile, so only the recorded time passes. Each step's
// output is compared with the output recorded when it was played, and the first that differs is
// marked in the output with a notice, and reported in the 'state' message (changedStep). The
// steps replayed, with their new output, are the record from then on, so the player can play on
// and replay again.
let replay = null; // while replaying: { steps, replayed, index, output }
let changedStep = null;

function canReplay() {
    return currentIsPreview && !bugReportFromSave && !stepsNotRecorded && (inputStepCount() > 0 || replayBase !== null)
        && !replay && !restartInProgress && !walkthroughStatusMode && !runningWalkthroughName;
}

// The inputs the player has given, leaving out the clock's ticks and the like.
function inputStepCount() {
    return bugReportSteps.filter(step => !isReplayOnlyStep(step)).length;
}

function updateReplayUi() {
    const button = document.getElementById('cmdReplay');
    if (button) {
        button.disabled = !canReplay();
        // Legacy's toolbar buttons are jQuery UI buttons, which show disabled with a class.
        if (window.jQuery?.fn.button && $(button).hasClass('ui-button')) $(button).button('refresh');
    }
    postPreviewState();
}

function normaliseOutput(text) {
    return (text ?? '').replace(/\s+/g, ' ').trim();
}

async function replayToHere() {
    if (!canReplay()) return;
    beginReplay(bugReportSteps, replayBase);
    await runReplay(() => restartGame(null, { seed: recordSeed, replaying: true }));
}

// What Replay to here would replay, for a Preview moving from the editor's pane to a tab of its
// own (editor-store.ts's previewInWasmPlayer), which starts by replaying it: null when Replay to
// here couldn't replay it either.
function currentReplayRecord() {
    return canReplay() ? replayRecordOf(bugReportSteps, replayBase) : null;
}

function replayRecordOf(steps, walkthrough) {
    return {
        seed: recordSeed,
        walkthrough,
        steps: steps.map(({ text, command, elapsedTime, metadata, output }) => ({ text, command: !!command, elapsedTime: elapsedTime ?? 0, metadata: metadata ?? null, output: output ?? '' })),
    };
}

// A record from the editor, as currentReplayRecord gives it, or null if it isn't one.
function validReplayRecord(record) {
    if (!record || typeof record !== 'object' || !Number.isInteger(record.seed) || !Array.isArray(record.steps)) return null;
    const walkthrough = typeof record.walkthrough === 'string' && record.walkthrough ? record.walkthrough : null;
    const steps = [];
    for (const step of record.steps) {
        if (!step || typeof step !== 'object' || typeof step.text !== 'string') return null;
        steps.push({
            text: step.text,
            command: !!step.command,
            elapsedTime: typeof step.elapsedTime === 'number' ? step.elapsedTime : 0,
            metadata: step.metadata && typeof step.metadata === 'object' ? step.metadata : null,
            output: typeof step.output === 'string' ? step.output : '',
        });
    }
    return steps.length > 0 || walkthrough ? { seed: record.seed, walkthrough, steps } : null;
}

// A replay of steps (as bugReportSteps keeps them) is starting: the clock stops, and the game's
// output goes to the replay. runReplay then replays them, or endReplay gives up.
// walkthrough is the record's replayBase, which plays first.
function beginReplay(steps, walkthrough = null) {
    replay = { steps, walkthrough, replayed: [], index: -1, output: '' };
    playerUi?.stopClock();
    holdClock();
    walkthroughStatusMode = 'replay';
    updateWalkthroughStatusUi();
    updateReplayUi();
}

function endReplay() {
    replay = null;
    walkthroughStatusMode = null;
    updateWalkthroughStatusUi();
    releaseClock();
    updateReplayUi();
}

// Replays the steps beginReplay was given in a game that start() starts, which resolves to
// whether it did: Replay to here restarts the game, and a Preview that starts with a record has
// already started it.
async function runReplay(start) {
    const steps = replay.steps;
    const walkthrough = replay.walkthrough;
    let started = false;
    let error = null;
    // Whether the record's walkthrough (if any) ran to the end
    let walkthroughDone = !walkthrough;
    try {
        started = await start();
        if (started && walkthrough) {
            await new Promise(resolve => setTimeout(resolve, 0));
            const walkthroughError = await Bridge.RunWalkthrough(walkthrough);
            reportWalkthroughOutput();
            walkthroughDone = !walkthroughError && Bridge.LastRunCompleted();
            if (!walkthroughDone) {
                const reason = walkthroughError ?? 'it was cancelled, or an assert failed';
                console.error('[Quest] Replay stopped in the walkthrough:', reason);
                playerUi.addReplayNotice(`Replay stopped in the walkthrough “${walkthrough}”: ${reason}`);
            }
        }
        if (started && walkthroughDone) {
            // As before a walkthrough (see initWasmPlayer): let Begin's own work settle first.
            await new Promise(resolve => setTimeout(resolve, 0));
            error = await Bridge.RunSteps(JSON.stringify(steps.map(step => ({
                text: step.text,
                command: !!step.command,
                elapsedTime: step.elapsedTime ?? 0,
                metadata: step.metadata ?? null,
            }))));
        }
    } catch (e) {
        error = e?.message ?? String(e);
    } finally {
        if (error) console.error('[Quest] Replay stopped:', error);
        // A step that couldn't be replayed (a menu option the edit took away, say) is where the
        // output first changed, if no earlier step's did.
        if (error && changedStep === null && replay.index >= 0) markChangedStep(replay.index, error);
        else if (error && started && replay.index < 0) playerUi.addReplayNotice(`Replay stopped before it began: ${error}`);
        if (started) {
            bugReportSteps = replay.replayed;
            outputStep = bugReportSteps.at(-1) ?? null;
            // The game started again, which forgot the walkthrough it replayed first. If that
            // didn't run to the end, none of the record was replayed: it's kept as it was, so the
            // author can fix the walkthrough and replay again.
            replayBase = walkthrough;
            if (!walkthroughDone) bugReportSteps = steps;
        }
        endReplay();
    }
}

// From WasmPlayerBridge.RunSteps: step `index` of the replay is starting, or has finished.
function replayStep(index, finished) {
    if (!replay) return;
    if (!finished) {
        replay.index = index;
        replay.output = '';
        updateWalkthroughStatusUi();
        return;
    }
    const recorded = replay.steps[index];
    replay.replayed.push({ ...recorded, output: replay.output });
    if (changedStep === null && normaliseOutput(replay.output) !== normaliseOutput(recorded.output)) {
        markChangedStep(index);
    }
}

function markChangedStep(index, error = null) {
    changedStep = index;
    const text = replay.steps[index].text;
    const recorded = replay.steps[index];
    const step = !isReplayOnlyStep(recorded) ? `“${text}”`
        : text.startsWith('tick:') ? 'the game time passing'
            : text === 'cancel:' ? 'cancelling a menu'
                : `the end of a ${text === 'wait:' ? 'wait' : 'pause'}`;
    playerUi.addReplayNotice(error
        ? `Replay stopped at ${step}: ${error}`
        : `Changed: the output for ${step} is different from when you played it.`);
    postPreviewState();
}

// Reloads a save (or, with saveBytes null, the fresh original game) on top
// of the already-booted WASM runtime — used for in-game Load and "Start
// from the beginning". Rebuilds the player chrome from scratch via
// swapInPlayerUi() (same as the initial boot) rather than just clearing the
// output pane: RegisterExternalScripts fires again on every Initialise call,
// and games commonly use their external <javascript> resources to inject
// their own elements into the chrome (e.g. a custom sidebar pane) — without a
// full DOM reset here, that injected element from the previous run is still
// sitting in the (undisturbed) sidebar when the script re-runs and adds
// another one. A fresh DOM means initUI()/setupPaperJs() are being bound to
// brand-new elements each time, not the same live ones, so this isn't the
// double-binding repeat-init the old comment here used to warn about.
let restartFromEditorAgain = false;
async function restartFromEditor() {
    if (restartInProgress) {
        restartFromEditorAgain = true;
        return;
    }
    await restartGame(null);
    if (restartFromEditorAgain) {
        restartFromEditorAgain = false;
        await restartFromEditor();
    }
}

// Returns whether the game started. options.seed is the random seed to start it with, once only
// (Replay to here). options.replaying: the restart is Replay to here's, so a fresh page goes on to
// replay. Any other restart ends a replay that's running.
async function restartGame(saveBytes, options = {}) {
    if (restartInProgress) return false;
    restartInProgress = true;
    // A save asked for before the restart is of the game being thrown away.
    turnOverWaiters = [];
    try {
        return await restartGameCore(saveBytes, options);
    } finally {
        restartInProgress = false;
        updateReplayUi();
    }
}

// Quest 5's Core `restart` command, still inlined into every game saved with
// it, calls this after the player answers yes — falling back to printing
// "Try pressing CTRL+R." when it doesn't exist (its other branch, a page
// reload, only runs when webPlayer is true, which it never is here). Goes
// through the same in-app restart as "Start from the beginning" rather than a
// reload, which would lose any game that didn't come from a ?url= (file
// picker, editor preview, Play tab/Electron handoff, single-file export).
// Deferred because it's called from the engine's end-of-turn UI flush, while
// that turn's Bridge call is still returning; restartGame re-initialises the
// engine underneath it.
window.RestartGame = () => {
    setTimeout(() => restartGame(null), 0);
};

async function restartGameCore(saveBytes, { seed = null, replaying = false } = {}) {
    if (qv7Player) return qv7Player.restart(saveBytes);
    document.getElementById('qv-saves')?.close();

    // Bridge.Initialise/Begin re-run the whole game's startup (Bridge.Initialise
    // in particular re-parses the embedded Core library XML from scratch every
    // time — confirmed not cacheable) with no genuine await inside either, so
    // they block the single WASM UI thread for a couple of seconds with
    // nothing else able to paint meanwhile — same reasoning as withBusyButton's
    // nextPaint(). Without yielding a frame *after* unhiding the spinner and
    // *before* that blocking work starts, it would sit queued and invisible
    // for the whole freeze, same as if it was never shown at all.
    const restartingEl = document.getElementById('qv-restarting');
    restartingEl?.classList.remove('hidden');
    await nextPaint();

    try {
        // A Preview starts again from the game as it is in the editor now (see requestGameFromEditor).
        // The Preview pane sends the game to every page its frame loads, so a fresh page there
        // gets it that way.
        const freshPage = needsFreshPage();
        const sentToFreshPage = freshPage && currentIsPreview && window.parent !== window;
        if (!saveBytes && !sentToFreshPage) await takeGameFromEditor();
        await whenNoTurnInFlight();
        if (freshPage) {
            if (await restartInFreshPage(saveBytes, replaying)) return await new Promise(() => {}); // the page is going
            if (!saveBytes && sentToFreshPage) await takeGameFromEditor();
            // One of the game's timers may have started a turn meanwhile.
            await whenNoTurnInFlight();
        }

        // The last game's sound: when a synchronous one ended, it would end a wait in the new game.
        stopSound();
        stageAdjacentFiles(originalAdjacentFiles);
        // Initialise swaps in a fresh copy of the UI (preparePlayerUi), as at boot.
        restartingPlayerUi = true;
        let ok;
        if (Number.isInteger(seed)) Bridge.SetRandomSeed(seed);
        try {
            ok = saveBytes
                ? await Bridge.InitialiseWithSave(originalGameBytes, originalGameFilename, saveBytes)
                : await Bridge.Initialise(originalGameBytes, originalGameFilename);
        } finally {
            restartingPlayerUi = false;
            // Later Restarts pick a seed of their own again, or use the one the editor gave.
            if (Number.isInteger(seed)) {
                if (keptSeed === null) Bridge.ClearRandomSeed();
                else Bridge.SetRandomSeed(keptSeed);
            }
        }
        if (!ok) {
            // The engine rejected the game's contents again (or the save didn't
            // apply) — include the actual error rather than the old generic
            // "Failed to load that save.", which is wrong for a "Start from the
            // beginning" restart whose failure has nothing to do with a save.
            const errors = getInitialiseErrors();
            showSavesError(errors.length
                ? `Failed to load. ${errors.join(' ')}`
                : 'Failed to load that save.');
            return false;
        }

        resetBugReportSteps(!!saveBytes);

        // The restarted game has a fresh copy of the UI, still in English.
        applyGameLanguage();

        await WebPlayer.initUI();
        wireDebuggerButton();
        wireDebuggerRestartButton(currentIsPreview);
        wireTranscriptsButton();
        // Used to be an unconditional true — harmless while restartGame was only
        // ever reachable from the Saves dialog, which editor-preview sessions
        // never had access to in the first place (Save itself is hidden there).
        // Now that the new Restart button (wireDebuggerRestartButton) makes
        // restartGame reachable *from* a preview session too, hardcoding true
        // here would wrongly re-enable Save after a preview restart.
        WebPlayer.setCanSave(!currentIsPreview);
        WebPlayer.setCanDebug((currentIsPreview || currentAllowDebug) && Bridge.IsDebugEnabled());
        await Bridge.Begin();
        // An open Debugger would otherwise show the old session until the next turn.
        refreshDebuggerAfterTurn();
        return true;
    } finally {
        restartingEl?.classList.add('hidden');
    }
}

async function takeGameFromEditor() {
    const fromEditor = await requestGameFromEditor();
    if (!fromEditor) return;
    originalGameBytes = fromEditor.bytes;
    originalGameFilename = fromEditor.filename ?? originalGameFilename;
    originalAdjacentFiles = fromEditor.adjacentFiles ?? null;
    applyGameSeed(fromEditor.seed);
}

// ── Restarting in a fresh page ───────────────────────────────────────────────
// A game's own .js files leave things in the page that nothing can take away again: timers,
// listeners, global variables. Restarting such a game in the same page left the last game's timers
// calling ASLEvent in the new one, one more set with each restart, and a file with a top-level
// const, let or class didn't run again at all ("Identifier 'x' has already been declared"). So once
// one of its scripts has run, a game restarts by reloading the page. Loading a save and Replay to
// here restart the game too, so they do the same. Every other game keeps the quicker restart in
// the page.
//
// The page can't simply start again from its address: a game from a file or the editor isn't
// there, and one that is may have changed, or count as another play. So the game goes to the new
// page through IndexedDB, with the save or the steps to replay. In the desktop app every player
// window shares that database, so the record is encrypted, with a key only this window has
// (history.state, which outlasts a reload): a game in another window can't read the game, or put
// one of its own there. A browser has no crypto.subtle on a plain http:// site, and the record isn't
// encrypted there. Nothing is lost by that: games there share their saves already.
const RESTART_DB = 'quest-restart';
const RESTART_STORE = 'restarts';
// A record is read as soon as the page reloads, so one this old was left by a page that closed first.
const RESTART_RECORD_MAX_AGE_MS = 60_000;
const PAGE_CHECK_TIMEOUT_MS = 5000;
// For the editor's pane to answer the fresh page, which takes it a while for a big game: it saves the
// game and reads its libraries first. Only then does the page go on with the game it had.
const PANE_ANSWER_TIMEOUT_MS = 30_000;

// Not while recording a walkthrough, or about to: the recording is in this page. A Preview that
// failed to load always does, as its page has no game to restart.
function needsFreshPage() {
    return previewFailed || (gameScriptHasRun && !recordingToCome && walkthroughStatusMode !== 'record');
}

// Runs use(store) on the restart records, and resolves to its request's result once it's stored.
async function withRestartStore(use) {
    const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(RESTART_DB, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(RESTART_STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
    try {
        return await new Promise((resolve, reject) => {
            const transaction = db.transaction(RESTART_STORE, 'readwrite');
            const request = use(transaction.objectStore(RESTART_STORE));
            transaction.oncomplete = () => resolve(request.result);
            transaction.onerror = transaction.onabort = () => reject(transaction.error);
        });
    } finally {
        db.close();
    }
}

// One array of bytes: the length of the JSON, the JSON (details, and each file's name and length),
// then the files.
function packRestart(details, files) {
    const json = new TextEncoder().encode(JSON.stringify({ details, files: files.map(([name, bytes]) => [name, bytes.length]) }));
    const packed = new Uint8Array(4 + json.length + files.reduce((total, [, bytes]) => total + bytes.length, 0));
    new DataView(packed.buffer).setUint32(0, json.length);
    packed.set(json, 4);
    let offset = 4 + json.length;
    for (const [, bytes] of files) {
        packed.set(bytes, offset);
        offset += bytes.length;
    }
    return packed;
}

function unpackRestart(packed) {
    let offset = 4 + new DataView(packed.buffer, packed.byteOffset).getUint32(0);
    const { details, files } = JSON.parse(new TextDecoder().decode(packed.subarray(4, offset)));
    return { details, files: files.map(([name, length]) => [name, packed.slice(offset, offset += length)]) };
}

// Stores what the new page needs and reloads. Resolves to false, with this page as it was, if the
// browser won't store it (a private window, or no space left), or the page can't be loaded again
// (the player is offline, or `qv preview` has stopped), when reloading would lose the game.
async function restartInFreshPage(saveBytes, replaying) {
    const details = {
        filename: originalGameFilename,
        gameIdOverride: originalGameIdOverride,
        isPreview: currentIsPreview,
        allowDebug: currentAllowDebug,
        pickedFiles: gameFromPickedFiles,
        resourceRoot,
        seed: keptSeed,
        replay: replaying ? replayRecordOf(replay.steps, replay.walkthrough) : null,
        editorLinkId,
        editorLinkClosed,
        debuggerOpen: !!document.getElementById('questVivaDebugger')?.open,
        scripts: handedScripts,
        stalledScripts: [...new Set([...stalledBeforeRestart, ..._stalledExternalScripts])],
    };
    const files = [['game', originalGameBytes]];
    if (saveBytes) files.push(['save', saveBytes]);
    if (zipBytes) files.push(['zip', zipBytes]);
    for (const [name, bytes] of Object.entries(originalAdjacentFiles ?? {})) files.push([`adjacent:${name}`, bytes]);

    try {
        const page = await fetch(window.location.href, { cache: 'no-store', signal: AbortSignal.timeout(PAGE_CHECK_TIMEOUT_MS) });
        page.body?.cancel().catch(() => {});
        if (!page.ok) throw new Error(`The page can't be loaded again: HTTP ${page.status}`);
        let data = packRestart(details, files);
        const ticket = { id: crypto.getRandomValues(new Uint32Array(4)).join('-'), key: null, iv: null };
        if (crypto.subtle) {
            ticket.key = crypto.getRandomValues(new Uint8Array(32));
            ticket.iv = crypto.getRandomValues(new Uint8Array(12));
            const key = await crypto.subtle.importKey('raw', ticket.key, 'AES-GCM', false, ['encrypt']);
            data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: ticket.iv }, key, data));
        }
        await withRestartStore(store => {
            store.openCursor().onsuccess = ({ target: { result: cursor } }) => {
                if (!cursor) return;
                if (!(Date.now() - cursor.value.created < RESTART_RECORD_MAX_AGE_MS)) cursor.delete();
                cursor.continue();
            };
            return store.put({ created: Date.now(), data }, ticket.id);
        });
        history.replaceState({ ...history.state, questRestart: ticket }, '');
    } catch (err) {
        console.warn('[Quest] Could not restart the game in a fresh page, so what its own scripts left in this one stays', err);
        // No game in this page to go back to, and the editor's pane sends the game to a new one.
        if (!previewFailed) return false;
    }
    reloadingToRestart = true;
    window.location.reload();
    return true;
}

// The restart this page was loaded for, if any. Taken once, so a later refresh starts the page as
// its address says.
const restartTicket = (() => {
    const { questRestart, ...rest } = history.state ?? {};
    if (!questRestart) return null;
    history.replaceState(Object.keys(rest).length ? rest : null, '');
    return questRestart;
})();

async function readRestart({ id, key, iv }) {
    let record = null;
    await withRestartStore(store => {
        const request = store.get(id);
        request.onsuccess = () => {
            record = request.result;
            store.delete(id);
        };
        return request;
    });
    if (!record) throw new Error('The restarted game is no longer stored');
    if (!key) return unpackRestart(record.data);
    const aesKey = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['decrypt']);
    return unpackRestart(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, record.data)));
}

// Starts the game restartInFreshPage stored, in the page it loaded.
async function resumeRestart({ details, files }) {
    const file = name => files.find(([fileName]) => fileName === name)?.[1] ?? null;
    let bytes = file('game');
    let filename = details.filename;
    const libraries = files.filter(([name]) => name.startsWith('adjacent:')).map(([name, data]) => [name.slice('adjacent:'.length), data]);
    let adjacentFiles = libraries.length ? Object.fromEntries(libraries) : null;
    resourceRoot = details.resourceRoot;
    gameFromPickedFiles = details.pickedFiles;
    stalledBeforeRestart = new Set(details.stalledScripts);
    handedScripts = details.scripts;
    zipBytes = file('zip');
    if (zipBytes) zipResourceUrl = (await openZippedGame(zipBytes)).resourceUrl;

    // The link the game's pictures, sounds and scripts come over, as the boot branches below set it up.
    const params = new URLSearchParams(window.location.search);
    const handoff = params.get('handoff');
    let link = null;
    if (details.isPreview) {
        editorLinkId = details.editorLinkId;
        editorLinkClosed = details.editorLinkClosed;
        if (window.parent !== window) {
            // The pane gives the new page a link of its own, and the game as it is now over it.
            const sent = await Promise.race([
                connectToPreviewPane().then(port => {
                    // Kept even if the game doesn't come in time: the game's files do come over it.
                    link = port;
                    return new Promise(resolve => listenForGame(port, resolve));
                }),
                new Promise(resolve => setTimeout(resolve, PANE_ANSWER_TIMEOUT_MS, null)),
            ]);
            editorLinkClosed = !link;
            if (sent) {
                ({ bytes, filename } = sent);
                adjacentFiles = sent.adjacentFiles ?? null;
            }
        } else if (handoff) {
            link = new BroadcastChannel(`quest-preview:${handoff}`);
        }
    } else if (params.get('source') === 'local') {
        if (window.electronLocalGame) link = electronLocalGameLink();
        else if (handoff) link = new BroadcastChannel(`quest-play-local:${handoff}`);
    } else if (params.get('source') === 'qv') {
        reloadWhenQvSaysSo();
    }

    const started = await startGame(bytes, filename, link, details.gameIdOverride, details.isPreview, null, null,
        adjacentFiles, details.allowDebug, details.seed, details.replay, { saveBytes: file('save') });
    if (started && details.debuggerOpen && currentCanDebug) await openDebugger();
}

// The fresh page shows "Restarting…" from its first paint (index.html's head script adds the
// class), in place of the start screen, until the game has started or has something to say there.
function hideFreshPageRestarting() {
    document.documentElement.classList.remove('qv-restart-page');
}

// Wraps initWasmPlayer with the boot-time "Continue / New Game" prompt: if
// saves already exist for this game, ask before committing to either the
// fresh game or a chosen save. Used by all boot entry points below.
async function startGame(bytes, filename, bc = null, gameIdOverride = null, isPreview = false, recordWalkthrough = null, runWalkthrough = null, adjacentFiles = null, allowDebug = false, seed = null, replayRecord = null, restart = null) {
    originalGameBytes = bytes;
    originalGameFilename = filename;
    originalAdjacentFiles = adjacentFiles;
    originalGameIdOverride = gameIdOverride;
    // gameIdOverride lets callers with a stronger identity than the filename
    // (e.g. the Text Adventures API's stable game id) use it instead. Otherwise
    // the game's IFID, if it has one (see "Save key" above).
    const fileNameKey = computeGameId(filename);
    const ifid = (gameIdOverride || isPreview || demo) ? null : await readGameIfid(bytes, filename);
    const gameId = gameIdOverride || (ifid ? ifidSaveKey(ifid) : fileNameKey);
    WebPlayer.gameId = gameId;
    WebPlayer.saveFileName = gameIdOverride || fileNameKey;
    // Electron: the saves this page may use, claimed before the game is loaded, so before any of
    // its scripts can claim others (game-saver.js). That is the game's own key, and the file name
    // its older saves may be kept under, which moveSavesToGameKey below reads and moves. A Preview
    // or a docs example never saves, so it claims none. Main refuses a claim on a page that has
    // made one already, or that it has locked (a page a game sent its window to); Save is then
    // off for this game (setCanSave). After a failed load, a page that has claimed offers the
    // Play tab instead of the start screen's pickers (savesClaimedHere), so the second case is
    // the usual one.
    try {
        await GameSaver.claim(isPreview || demo ? [] : [...new Set([gameId, fileNameKey])]);
    } catch (err) {
        console.warn('Could not claim this game\'s saves:', err);
    }

    // restart is for a game restarting in a fresh page (resumeRestart): the player has already said
    // whether it starts from the beginning or from a save.
    let saveBytes = restart?.saveBytes ?? null;
    // Editor-preview sessions (isPreview) are excluded, same rationale as
    // setCanSave's call site below: saving/loading is intentionally not part
    // of the preview experience, so there's nothing to prompt about here
    // either. A source=local play session goes through this same code path
    // as a real play session and should get the boot prompt.
    if (!isPreview && !demo && !restart) {
        if (gameId !== fileNameKey && !gameIdOverride) {
            try {
                await moveSavesToGameKey(fileNameKey, gameId);
            } catch (err) {
                console.warn('Could not move saves kept under the file name:', err);
            }
        }
        let saves = [];
        try { saves = await GameSaver.listSaves(gameId); } catch { saves = []; }
        if (saves.length > 0) {
            // No WorldModel exists yet at this point (the WASM runtime isn't even
            // booted), so the boot prompt can't resolve chrome strings live -
            // instead, reuse whichever snapshot was captured the last time this
            // game was saved (see GameSaver.save's chromeStrings field).
            const snapshot = saves.find(s => s.chromeStrings)?.chromeStrings;
            if (snapshot) {
                WebPlayer.chromeStrings = snapshot;
                applyChromeStrings(snapshot);
            }
            const promptShownAt = performance.now();
            const choice = await openSavesDialog('boot', gameId);
            savesWaitMs = Math.round(performance.now() - promptShownAt);
            if (choice.type === 'load') {
                saveBytes = await GameSaver.load(choice.slotIndex, gameId);
            }
        }
    }

    // Returns true if the game started, false if it downloaded/picked fine but
    // the engine rejected its contents (the error is shown on the start screen
    // by initWasmPlayer in that case) — callers with post-success work (e.g.
    // persisting the active URL) should key off this. Genuine setup failures
    // (fetch, WASM boot) still throw as before.
    return initWasmPlayer(bytes, filename, bc, saveBytes, isPreview, recordWalkthrough, runWalkthrough, adjacentFiles, allowDebug, seed, replayRecord);
}

// ── Start screen helpers ──────────────────────────────────────────────────────

function _esc(str) {
    return String(str)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── Save/load manager (#qv-saves) ─────────────────────────────────────────────
// One dialog, two modes: "boot" (the lightweight Continue/New-Game prompt,
// shown before a game starts if saves already exist) and "manage" (the
// persistent in-game Save/Load manager, opened via the Save button).

let savesDialogWired = false;
let bootChoiceResolve = null;

// Waits for the browser to actually paint the current frame. WasmPlayer's
// WASM runtime is single-threaded and the engine's SaveAsync does its work
// synchronously (no genuine await inside it) — so a DOM update made right
// before calling into it sits queued but unpainted for the entire blocking
// call, since the one JS/UI thread has no chance to render until that call
// returns. Awaiting two animation frames forces a real yield back to the
// browser first, so a "Saving…" label actually reaches the screen before the
// blocking work starts, instead of only flashing briefly at the very end.
function nextPaint() {
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

// Disables a button and (if given) swaps its label for the duration of an
// async op, so slower saves (a big transcript, IndexedDB contention, low-end
// devices) read as "working" rather than an unresponsive click — there was
// previously no feedback at all between clicking Save and the list
// refreshing. busyText is omitted for icon-only buttons (e.g. delete), whose
// content is an <svg>, not text — overwriting textContent would destroy it.
async function withBusyButton(button, busyText, fn) {
    const originalText = button.textContent;
    const wasDisabled = button.disabled;
    button.disabled = true;
    if (busyText) button.textContent = busyText;
    await nextPaint();
    try {
        return await fn();
    } finally {
        button.disabled = wasDisabled;
        if (busyText) button.textContent = originalText;
    }
}

function showSavesError(message) {
    const el = document.getElementById('qv-saves-error');
    if (!el) return;
    el.textContent = message;
    el.style.display = 'block';
}

function hideSavesError() {
    const el = document.getElementById('qv-saves-error');
    if (el) el.style.display = 'none';
}

// The saves list. A save is titled by its name, else by where the player was, else "Saved game",
// with when it was made (and where, when it has a name) underneath. Manage mode gives each row a
// Load button and a ⋯ button for its menu: Overwrite, Rename, Save to file and Delete. Boot
// mode (the "Continue your game?" prompt) offers the newest save as its Continue button and lists
// the rest with just a Load button.
function renderSavesList(saves, mode) {
    const list = document.getElementById('qv-saves-list');
    if (!list) return;
    const cs = WebPlayer.chromeStrings ?? {};

    if (mode === 'boot') {
        const [newest, ...rest] = saves;
        const continueBtn = document.getElementById('qv-saves-continue');
        continueBtn.dataset.continueSlot = newest ? String(newest.slotIndex) : '';
        document.getElementById('qv-saves-continue-detail').textContent = newest ? describeSave(newest).summary : '';
        document.getElementById('qv-saves-other-heading').hidden = rest.length === 0;
        saves = rest;
    }

    if (!saves.length) {
        list.innerHTML = mode === 'manage' && !document.getElementById('qv-saves').hasAttribute('data-storage-blocked')
            ? `<li class="qv-saves-empty text-sm text-surface-700-300">${_esc(cs.NoSavedGamesYet ?? 'No saved games yet.')}</li>`
            : '';
        return;
    }

    const loadLabel = _esc(cs.LoadSave ?? 'Load');
    list.innerHTML = saves.map(s => {
        const { title, meta } = describeSave(s);
        const id = `qv-save-${s.slotIndex}`;
        const options = mode === 'manage'
            ? `<button type="button" class="btn-icon btn-icon-sm hover:preset-tonal" data-slot-options="${s.slotIndex}" aria-haspopup="menu" aria-expanded="false" aria-controls="qv-saves-menu" aria-label="${_esc((cs.SaveOptions ?? 'Options for [name]').replace('[name]', title))}">`
                + `<svg class="qv-icon" aria-hidden="true"><use href="#ellipsis"></use></svg></button>`
            : '';
        return `<li class="qv-save-row px-3 py-2" data-row-slot="${s.slotIndex}">`
            + `<div class="flex items-center gap-2">`
            + `<div class="min-w-0 flex-1">`
            + `<div class="qv-save-title truncate" id="${id}-title">${_esc(title)}</div>`
            + (meta ? `<div class="qv-save-meta text-xs">${_esc(meta)}</div>` : '')
            + `</div>`
            + `<button type="button" class="btn btn-sm preset-outlined-primary-700-300" data-slot="${s.slotIndex}" aria-describedby="${id}-title">${loadLabel}</button>`
            + options
            + `</div>`
            + `</li>`;
    }).join('');
}

// A save's title and the line under it, and both together for the boot prompt's Continue button.
function describeSave(save) {
    const cs = WebPlayer.chromeStrings ?? {};
    const name = isDefaultSaveLabel(save.name) ? null : save.name;
    const location = save.location || null;
    const when = formatSaveTime(save.timestamp);
    const title = name || location || cs.SavedGameTitle || 'Saved game';
    const meta = [when, name && location].filter(Boolean).join(' · ');
    return { title, meta, summary: [title, meta].filter(Boolean).join(' · ') };
}

// Saves made before saves could be unnamed were given a "Saved game — <date and time>" name.
// Those are shown like unnamed saves, since the date is shown anyway.
function isDefaultSaveLabel(name) {
    if (!name) return false;
    const template = WebPlayer.chromeStrings?.SavedGameDefaultLabel ?? 'Saved game — [timestamp]';
    const [before, after = ''] = template.split('[timestamp]');
    return name.startsWith(before) && name.endsWith(after) && name.length > before.length + after.length;
}

// "Today, 12:57", "Yesterday, 21:14", or the date and time for anything older.
function formatSaveTime(timestamp) {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    if (isNaN(date)) return '';
    const cs = WebPlayer.chromeStrings ?? {};
    const now = new Date();
    const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const daysAgo = Math.round((startOfDay(now) - startOfDay(date)) / 86400000);
    if (daysAgo === 0) return (cs.SavedToday ?? 'Today, [time]').replace('[time]', time);
    if (daysAgo === 1) return (cs.SavedYesterday ?? 'Yesterday, [time]').replace('[time]', time);
    const day = date.toLocaleDateString(undefined, {
        day: 'numeric', month: 'short',
        ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
    });
    return `${day}, ${time}`;
}

// Asks inside the dialog, in place of a native confirm(): the question goes into container, with
// Cancel and a button that does it. Resolves true if the player goes ahead. Escape cancels (see
// the dialog's cancel handler in ensureSavesDialogWired).
let cancelSavesConfirm = null;

function confirmInSavesDialog(container, message, actionLabel, danger = false) {
    cancelSavesConfirm?.();
    const cs = WebPlayer.chromeStrings ?? {};
    const box = document.createElement('div');
    box.className = 'qv-saves-confirm card preset-tonal-warning p-3 mt-2 space-y-2 text-sm';
    box.setAttribute('role', 'group');
    box.innerHTML = `<p id="qv-saves-confirm-text"></p>`
        + `<div class="flex justify-end gap-2">`
        + `<button type="button" id="qv-saves-confirm-cancel" class="btn btn-sm preset-tonal"></button>`
        + `<button type="button" id="qv-saves-confirm-yes" class="btn btn-sm ${danger ? 'preset-filled-error-500' : 'preset-filled-primary-500'}" aria-describedby="qv-saves-confirm-text"></button>`
        + `</div>`;
    box.querySelector('#qv-saves-confirm-text').textContent = message;
    box.querySelector('#qv-saves-confirm-cancel').textContent = cs.CancelButton ?? 'Cancel';
    box.querySelector('#qv-saves-confirm-yes').textContent = actionLabel;
    box.setAttribute('aria-labelledby', 'qv-saves-confirm-text');
    container.append(box);

    return new Promise(resolve => {
        const finish = (yes) => {
            cancelSavesConfirm = null;
            box.remove();
            resolve(yes);
        };
        cancelSavesConfirm = () => finish(false);
        box.querySelector('#qv-saves-confirm-cancel').addEventListener('click', () => finish(false));
        box.querySelector('#qv-saves-confirm-yes').addEventListener('click', () => finish(true));
        box.querySelector('#qv-saves-confirm-yes').focus();
    });
}

// A save's menu (#qv-saves-menu), opened by its ⋯ button: placed under the button, or above it
// when there's no room below, with the first item focused. The arrow keys, Home and End move
// between items. Escape or a click elsewhere closes it (it's a popover) and focus goes back to
// the button.
let saveMenuOpener = null;
// When the menu last closed because of a press outside it, and whose it was: pressing a save's ⋯
// button while its menu is open closes the menu that way before the click arrives, which would
// otherwise open it again. Closing it with Escape or by choosing an item doesn't count
// (saveMenuClosingByUs), so the button opens it again straight away after those.
let saveMenuClosed = { opener: null, at: 0 };
let saveMenuClosingByUs = false;

function openSaveMenu(button) {
    const menu = document.getElementById('qv-saves-menu');
    if (!menu) return;
    if (menu.matches(':popover-open')) {
        saveMenuClosingByUs = true;
        menu.hidePopover();
        if (saveMenuOpener === button) return;
    } else if (saveMenuClosed.opener === button && performance.now() - saveMenuClosed.at < 500) {
        return;
    }
    cancelSavesConfirm?.();
    saveMenuOpener = button;
    menu.dataset.slot = button.dataset.slotOptions;
    menu.showPopover();
    const rect = button.getBoundingClientRect();
    const { width, height } = menu.getBoundingClientRect();
    const below = rect.bottom + 4;
    menu.style.top = `${below + height > window.innerHeight - 8 ? Math.max(8, rect.top - 4 - height) : below}px`;
    menu.style.left = `${Math.max(8, Math.min(rect.right - width, window.innerWidth - 8 - width))}px`;
    button.setAttribute('aria-expanded', 'true');
    menu.querySelector('[role="menuitem"]')?.focus();
}

function wireSaveMenu(onAction) {
    const menu = document.getElementById('qv-saves-menu');
    if (!menu) return;
    // beforetoggle, unlike toggle, fires as the menu closes, so it's recorded before the click
    // that closed it reaches a ⋯ button.
    menu.addEventListener('beforetoggle', (e) => {
        if (e.newState !== 'closed' || !saveMenuOpener) return;
        saveMenuOpener.setAttribute('aria-expanded', 'false');
        saveMenuClosed = saveMenuClosingByUs ? { opener: null, at: 0 } : { opener: saveMenuOpener, at: performance.now() };
        saveMenuClosingByUs = false;
    });
    menu.addEventListener('toggle', (e) => {
        if (e.newState !== 'closed' || !saveMenuOpener) return;
        // Back to the button, unless the menu closed because the player clicked something else.
        if (!document.activeElement || document.activeElement === document.body || menu.contains(document.activeElement)) {
            saveMenuOpener.focus();
        }
    });
    menu.addEventListener('keydown', (e) => {
        const items = [...menu.querySelectorAll('[role="menuitem"]')];
        const index = items.indexOf(document.activeElement);
        const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[e.key];
        if (next === undefined) {
            if (e.key === 'Escape') saveMenuClosingByUs = true;
            if (e.key === 'Tab') { saveMenuClosingByUs = true; menu.hidePopover(); }
            return;
        }
        e.preventDefault();
        items[(next + items.length) % items.length].focus();
    });
    menu.addEventListener('click', (e) => {
        const item = e.target.closest('[data-menu-action]');
        if (!item) return;
        const slotIndex = Number(menu.dataset.slot);
        const opener = saveMenuOpener;
        saveMenuClosingByUs = true;
        menu.hidePopover();
        onAction(item.dataset.menuAction, slotIndex, opener);
    });
}

// Turns a row's title into a text box. Enter or leaving the box keeps the new name (an empty one
// makes the save unnamed again), Escape keeps the old one.
function startRenamingSave(slotIndex) {
    const row = document.querySelector(`#qv-saves-list [data-row-slot="${slotIndex}"]`);
    const title = row?.querySelector('.qv-save-title');
    if (!title) return;
    const cs = WebPlayer.chromeStrings ?? {};
    const save = currentSaves.find(s => s.slotIndex === slotIndex);
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'input qv-save-rename py-1';
    input.autocomplete = 'off';
    input.value = save && !isDefaultSaveLabel(save.name) ? (save.name ?? '') : '';
    input.placeholder = describeSave(save ?? {}).title;
    input.setAttribute('aria-label', cs.RenameSaveLabel ?? 'New name');
    title.replaceWith(input);
    input.focus();
    input.select();

    let done = false;
    const finish = async (keep) => {
        if (done) return;
        done = true;
        renamingSave = null;
        if (keep && input.value.trim() !== (save?.name ?? '')) {
            await GameSaver.rename(slotIndex, input.value.trim() || null);
        }
        await refreshSavesList();
        document.querySelector(`#qv-saves-list [data-slot="${slotIndex}"]`)?.focus();
    };
    renamingSave = () => finish(false);
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    });
    input.addEventListener('blur', () => finish(true));
}

let renamingSave = null;
let currentSaves = [];

async function refreshSavesList(mode = 'manage') {
    updateSaveRefusal();
    currentSaves = await listSavesOrReportBlocked(WebPlayer.gameId);
    renderSavesList(currentSaves, mode);
}

// A game can refuse saves for a while (game.cansave false), for example while the player is in a
// dungeon. The dialog then hides what would make a new save and says why, but loading stays (#3026).
// Returns whether saving is refused.
function updateSaveRefusal() {
    const dlg = document.getElementById('qv-saves');
    const refusal = WebPlayer.saveRefusal();
    const notice = document.getElementById('qv-saves-refused');
    if (refusal) {
        dlg.dataset.saveRefused = '';
        if (notice) notice.textContent = refusal;
    } else {
        delete dlg.dataset.saveRefused;
    }
    return !!refusal;
}

// Lists the game's saves, or, when the browser won't open IndexedDB at all (a Firefox private
// window, all site data blocked, a privacy add-on), says in the dialog that saving here isn't
// available and hides the Save form, instead of the dialog failing to open. Save to file and Load
// from file don't use the browser's storage, so they stay.
async function listSavesOrReportBlocked(gameId) {
    const dlg = document.getElementById('qv-saves');
    try {
        const saves = await GameSaver.listSaves(gameId);
        delete dlg.dataset.storageBlocked;
        return saves;
    } catch (err) {
        console.warn('Saved games are unavailable:', err);
        dlg.dataset.storageBlocked = '';
        showSavesError(WebPlayer.chromeStrings?.SavingNotAvailable
            ?? "Saving here isn't available, because this browser is blocking storage (for example in a private window). You can still save to a file and load from one.");
        return [];
    }
}

function saveTitle(slotIndex) {
    const save = currentSaves.find(s => s.slotIndex === slotIndex);
    return save ? describeSave(save).title : (WebPlayer.chromeStrings?.UnnamedSave ?? 'this save');
}

// Downloads a save from the list as a .quest-save file, the same as "Save to file" gives for the
// game as it is now.
async function downloadSaveSlot(slotIndex) {
    const bytes = await GameSaver.load(slotIndex, WebPlayer.gameId);
    if (bytes) downloadSaveBytes(bytes);
}

function downloadSaveBytes(bytes) {
    const blob = new Blob([bytes], { type: qv7Player ? 'application/json' : 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = WebPlayer.saveFileName.replace(/\.[^.]+$/, '') + (qv7Player ? '.qvsave' : '.quest-save');
    a.click();
    URL.revokeObjectURL(url);
}

async function downloadSaveToFile() {
    if (updateSaveRefusal()) return;
    const bytes = await WebPlayer.uiSaveGame(GameSaver.outputHtmlForSave());
    downloadSaveBytes(bytes);
    playerUi.clearUnsavedProgress();
    stepsSinceSave = 0;
}

// A .quest-save only carries state, not resources — it must be paired with
// the currently-loaded game's original bytes to load safely (see plan).
// Identity check: prefer the game's own embedded IFID (<gameid> in the save
// XML / Bridge.GetGameIfid() for the running game) over the loading
// filename — filename is often generic/shared (every textadventures.co.uk
// game's original attribute is literally "game.aslx" no matter which game
// it is), so it can tell neither "same game, different session" nor
// "different game entirely" apart reliably. IFID is stable regardless of
// how/where the game was loaded from, so it also makes a save downloaded
// from WebPlayer for a textadventures.co.uk game load correctly here. Only
// falls back to the filename if either side lacks an ifid (rare for modern
// games). Legacy .asl/.cas games skip the check altogether: V4Game.GameID is
// hardcoded null (no ifid concept) *and* their save data is raw restore-data
// text, not XML, so it carries no "original"/gameid to fall back to either —
// there's simply nothing reliable to cross-check. The engine's own
// save-format validation (V4Game's "QUEST300"/"QUEST200.1" header check) is
// the safety net there instead, same tradeoff WebPlayer's equivalent check
// already makes.
async function loadSaveFromFile(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());

    // A QV7 game's engine checks the save itself, and restart says why if it can't be loaded.
    if (qv7Player || /\.(asl|cas)$/i.test(originalGameFilename)) {
        hideSavesError();
        await restartGame(bytes);
        return;
    }

    let originalAttr = null;
    let uploadedIfid = null;
    try {
        const text = new TextDecoder('utf-8').decode(bytes);
        const xml = new DOMParser().parseFromString(text, 'application/xml');
        originalAttr = xml.documentElement?.getAttribute('original') ?? null;
        uploadedIfid = xml.querySelector('game > gameid')?.textContent?.trim() || null;
    } catch { /* falls through to the mismatch error below */ }

    const currentIfid = Bridge.GetGameIfid();
    const currentIdentity = currentIfid || computeGameId(originalGameFilename);
    const uploadedIdentity = uploadedIfid || (originalAttr && computeGameId(originalAttr));

    if (!uploadedIdentity || currentIdentity.toLowerCase() !== uploadedIdentity.toLowerCase()) {
        showSavesError(WebPlayer.chromeStrings?.SaveWrongGame
            ?? 'This save is for a different game — open that game first, then try again.');
        return;
    }
    hideSavesError();
    await restartGame(bytes);
}

function ensureSavesDialogWired() {
    if (savesDialogWired) return;
    savesDialogWired = true;

    const dlg = document.getElementById('qv-saves');
    if (!dlg) return;
    const cs = () => WebPlayer.chromeStrings ?? {};

    // Escape backs out of whatever is open inside the dialog first: a question or a rename (a save's
    // menu, being a popover, closes itself). Otherwise it closes the manager. The boot prompt can't
    // be closed: it's waiting for a choice (matches WebPlayer's Slots dialog).
    dlg.addEventListener('cancel', (e) => {
        if (cancelSavesConfirm) { e.preventDefault(); cancelSavesConfirm(); return; }
        if (renamingSave) { e.preventDefault(); renamingSave(); return; }
        if (bootChoiceResolve) e.preventDefault();
    });

    const chooseAtBoot = (choice) => {
        const resolve = bootChoiceResolve;
        bootChoiceResolve = null;
        dlg.close();
        resolve(choice);
    };

    document.getElementById('qv-saves-start-new').addEventListener('click', () => {
        if (bootChoiceResolve) chooseAtBoot({ type: 'new' });
    });

    document.getElementById('qv-saves-continue').addEventListener('click', (e) => {
        const slot = e.currentTarget.dataset.continueSlot;
        if (bootChoiceResolve && slot) chooseAtBoot({ type: 'load', slotIndex: Number(slot) });
    });

    // Manage mode: starting again mid-game. The button is disabled meanwhile, so a slow restart
    // (a large game, a low-end device) can't be started twice; #qv-restarting shows it's working.
    document.getElementById('qv-saves-restart').addEventListener('click', async (e) => {
        const button = e.currentTarget;
        if (stepsSinceSave > 0) {
            const ok = await confirmInSavesDialog(document.getElementById('qv-saves-footer-confirm'),
                cs().StartAgainConfirm ?? "Start again from the beginning? You'll lose anything you've done since you last saved.",
                cs().StartAgain ?? 'Start again');
            if (!ok) { button.focus(); return; }
        }
        withBusyButton(button, '', () => restartGame(null));
    });

    // A save's menu.
    wireSaveMenu(async (action, slotIndex, opener) => {
        const row = document.querySelector(`#qv-saves-list [data-row-slot="${slotIndex}"]`);
        if (!row) return;
        if (action === 'overwrite') {
            const ok = await confirmInSavesDialog(row,
                (cs().OverwriteSaveConfirm ?? 'Overwrite "[name]"?').replace('[name]', saveTitle(slotIndex)),
                cs().OverwriteSave ?? 'Overwrite');
            if (!ok) { opener?.focus(); return; }
            let saved;
            try {
                saved = await GameSaver.overwrite(slotIndex);
            } catch (err) {
                console.warn('The game could not be saved:', err);
                showSavesError(GameSaver.saveFailedText(err));
                return;
            }
            if (!saved) { await refreshSavesList(); return; }
            await refreshSavesList();
            document.querySelector(`#qv-saves-list [data-slot="${slotIndex}"]`)?.focus();
        } else if (action === 'rename') {
            startRenamingSave(slotIndex);
        } else if (action === 'download') {
            await downloadSaveSlot(slotIndex);
            opener?.focus();
        } else if (action === 'delete') {
            const ok = await confirmInSavesDialog(row,
                (cs().DeleteSaveConfirm ?? 'Delete "[name]"? This can\'t be undone.').replace('[name]', saveTitle(slotIndex)),
                cs().DeleteSave ?? 'Delete', true);
            if (!ok) { opener?.focus(); return; }
            await GameSaver.deleteSlot(slotIndex, WebPlayer.gameId);
            await refreshSavesList();
            document.getElementById('qv-saves-name-input')?.focus();
        }
    });

    document.getElementById('qv-saves-list').addEventListener('click', async (e) => {
        const target = e.target.closest('button');
        if (!target) return;
        const row = target.closest('[data-row-slot]');
        const slotIndex = Number(row?.dataset.rowSlot);

        if (target.dataset.slot !== undefined) {
            if (bootChoiceResolve) {
                chooseAtBoot({ type: 'load', slotIndex });
                return;
            }
            if (stepsSinceSave > 0) {
                const ok = await confirmInSavesDialog(row,
                    (cs().LoadSaveConfirm ?? "Load \"[name]\"? You'll lose anything you've done since you last saved.").replace('[name]', saveTitle(slotIndex)),
                    cs().LoadSave ?? 'Load');
                if (!ok) { target.focus(); return; }
            }
            const bytes = await GameSaver.load(slotIndex, WebPlayer.gameId);
            await restartGame(bytes);
        } else if (target.dataset.slotOptions !== undefined) {
            openSaveMenu(target);
        }
    });

    document.getElementById('qv-saves-save-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('qv-saves-name-input');
        const button = document.getElementById('qv-saves-save-new');
        let saved = null;
        try {
            await withBusyButton(button, cs().SavingBusy ?? 'Saving…', async () => {
                saved = await GameSaver.save(input.value.trim() || undefined);
            });
        } catch (err) {
            // Say it wasn't saved, and why if the browser wouldn't store it, rather than leave the
            // click doing nothing (#3246).
            console.warn('The game could not be saved:', err);
            showSavesError(GameSaver.saveFailedText(err));
            return;
        }
        hideSavesError();
        // Not saved: the game started refusing saves while the dialog was open.
        if (saved) input.value = '';
        await refreshSavesList();
    });

    // Save to file doesn't use the browser's storage, but the engine can still fail to make the
    // save: say so, rather than leave the click doing nothing.
    document.getElementById('qv-saves-download').addEventListener('click', async (e) => {
        try {
            await withBusyButton(e.currentTarget, '', downloadSaveToFile);
        } catch (err) {
            console.warn('The game could not be saved:', err);
            showSavesError(GameSaver.saveFailedText(err));
        }
    });

    const uploadBtn = document.getElementById('qv-saves-upload-btn');
    const fileInput = document.getElementById('qv-saves-file-input');
    uploadBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
        const file = fileInput.files?.[0];
        fileInput.value = '';
        if (file) await loadSaveFromFile(file);
    });

    document.getElementById('qv-saves-bug-report').addEventListener('click', copyBugReport);

    document.getElementById('qv-saves-close').addEventListener('click', () => dlg.close());
}

// The text "Copy for a bug report" copies: what an author needs to replay the player's game with a
// walkthrough - the game's seed, and the player's inputs as walkthrough steps - plus, when the game
// was loaded from a save, a note that the save is needed too, since the steps only start there. In
// English whatever the game's language, as it's written for the game's author.
function buildBugReport() {
    // Some steps are only for Replay to here: a walkthrough doesn't have them.
    const inputSteps = bugReportSteps.filter(step => !isReplayOnlyStep(step)).map(step => step.text);
    const ifid = Bridge.GetGameIfid();
    const lines = [
        `Game: ${currentGameName || originalGameFilename || 'unknown'}` + (originalGameFilename && currentGameName ? ` (${originalGameFilename})` : ''),
        ...(ifid ? [`Game ID: ${ifid}`] : []),
        `Quest Viva: ${Bridge.GetPlayerVersion()}`,
        `Random seed: ${Bridge.GetRandomSeed()}`,
        bugReportFromSave
            ? 'Started from: a saved game. Send the save too (Save to file); the steps below start from it.'
            : 'Started from: the beginning',
        '',
        `Steps (${inputSteps.length}), to paste into a walkthrough with the same random seed:`,
        ...inputSteps,
    ];
    return lines.join('\n');
}

async function copyBugReport() {
    const text = buildBugReport();
    const status = document.getElementById('qv-saves-bug-report-status');
    const textarea = document.getElementById('qv-saves-bug-report-text');
    let copied = false;
    try {
        await navigator.clipboard.writeText(text);
        copied = true;
    } catch {
        // No clipboard access, e.g. in an iframe that isn't allowed it: show the text to copy by hand.
    }
    status.textContent = copied
        ? (WebPlayer.chromeStrings?.BugReportCopied ?? 'Copied. Paste it into your bug report.')
        : (WebPlayer.chromeStrings?.BugReportCopyFailed ?? 'Copy this into your bug report:');
    status.classList.remove('hidden');
    textarea.value = text;
    textarea.classList.toggle('hidden', copied);
    if (!copied) textarea.select();
}

// mode: 'boot' resolves {type:'new'} or {type:'load', slotIndex} once the
// user picks; 'manage' just opens the persistent manager (callers act via
// the wired-up click handlers above, nothing to await).
async function openSavesDialog(mode, gameId = WebPlayer.gameId) {
    ensureSavesDialogWired();
    const dlg = document.getElementById('qv-saves');
    hideSavesError();
    document.getElementById('qv-saves-bug-report-status')?.classList.add('hidden');
    document.getElementById('qv-saves-bug-report-text')?.classList.add('hidden');
    cancelSavesConfirm?.();
    renamingSave = null;
    const saveMenu = document.getElementById('qv-saves-menu');
    if (saveMenu?.matches(':popover-open')) {
        saveMenuClosingByUs = true;
        saveMenu.hidePopover();
    }
    dlg.dataset.mode = mode;
    updateSaveRefusal();
    dlg.setAttribute('aria-labelledby', mode === 'boot' ? 'qv-saves-heading-boot' : 'qv-saves-heading-manage');
    currentSaves = await listSavesOrReportBlocked(gameId);
    renderSavesList(currentSaves, mode);

    if (mode === 'boot') {
        return new Promise(resolve => {
            bootChoiceResolve = resolve;
            dlg.showModal();
        });
    }

    dlg.showModal();
}

// ── Debugger (#questVivaDebugger) ─────────────────────────────────────────────
// Only ever opened in editor-preview sessions, or a source=local play session
// for a raw .aslx file (see WebPlayer.setCanDebug's call sites in
// initWasmPlayer/restartGame). What's inside the dialog is the shared Debugger
// (ui-v2/src/debugger, built as v2/debugger.js and loaded the first time the
// dialog opens), which the editor's Debugger panel uses too
// (docs/debugger-in-editor.md). It reads the game through debuggerSource below,
// which calls the bridge (WasmPlayerBridge's IGameDebug calls, as JSON). This
// file keeps the dialog around it: opening, closing, moving and resizing.

// Name of the walkthrough the Debugger is running, or null. Kept here rather than
// in the Debugger, as Replay to here needs it (canReplay), and the editor's panel
// asks for it too (queryDebugView).
let runningWalkthroughName = null;

// What the Debugger shows for a tab and item (ui-v2/src/debugger/types.ts's
// DebugQuery and DebugView). The item's detail is read only if the item is still
// in the tab's list: a turn may have destroyed the object, or a timer removed
// itself, and then there's nothing to ask the bridge about.
function queryDebugView({ tab, item }) {
    const view = {
        types: JSON.parse(Bridge.GetDebuggerObjectTypesJson()),
        errorCount: Bridge.GetRecentErrorCount(),
        items: [],
        item: null,
        running: runningWalkthroughName,
    };
    if (tab === 'Errors') {
        const { Total: total, Errors: errors } = JSON.parse(Bridge.GetRecentErrorsJson());
        view.errors = { total, errors };
        return view;
    }
    if (tab === 'Layout') return view;
    view.items = tab === 'Walkthrough'
        ? JSON.parse(Bridge.GetWalkthroughNamesJson())
        : JSON.parse(Bridge.GetDebugObjectsJson(tab));
    if (item != null && view.items.includes(item)) {
        view.item = item;
        if (tab === 'Walkthrough') view.steps = JSON.parse(Bridge.GetWalkthroughStepsJson(item));
        else view.data = JSON.parse(Bridge.GetDebugDataJson(tab, item)).Data || {};
    }
    return view;
}

// An override or a walkthrough run changes the game in a way Replay to here can't
// repeat, so it's off until the next Restart.
async function setDebugAttribute(item, attribute, value) {
    stepsNotRecorded = true;
    updateReplayUi();
    const error = await Bridge.SetDebugAttribute(item, attribute, value);
    // Only when it changed something: the editor's panel redraws on 'debug-changed', which would
    // take away the error it's about to show, and the value the author typed.
    if (!error) postDebugChanged();
    return error;
}

async function runDebugWalkthrough(name) {
    runningWalkthroughName = name;
    stepsNotRecorded = true;
    updateReplayUi();
    postDebugChanged();
    try {
        return await Bridge.RunWalkthrough(name);
    } finally {
        runningWalkthroughName = null;
        postDebugChanged();
    }
}

// The dialog's DebugSource. "Show in editor" links in its Errors tab are handled by
// the document click listener near the top of this file, as the play-test's own are.
const debuggerSource = {
    query: async (query) => queryDebugView(query),
    setAttribute: setDebugAttribute,
    runWalkthrough: runDebugWalkthrough,
    cancelWalkthrough: () => Bridge.CancelWalkthrough(),
    showInEditorLinks: () => !!editorChannel,
    layoutRows: () => debuggerLayoutRows(),
};

// ── The editor's Debugger panel ─────────────────────────────────────────────
// In the editor's Preview pane (an embedded Preview), the editor shows the
// Debugger in a panel of its own and reads the game through these messages over
// the link (docs/debugger-in-editor.md). Each request has an id, which its answer
// carries back. The answers are plain data: the same views the dialog reads.
// Anything can post to the link (the game's own script can reach editorChannel),
// so a request that isn't well formed is ignored.
let debuggerWatched = false;
let debugChangedQueued = false;

// Tells the editor's panel, while it's open, that what it shows may have changed,
// so it reads it again. At most once per task, however many turns ran in it.
function postDebugChanged() {
    if (!debuggerWatched || !editorChannel || debugChangedQueued) return;
    debugChangedQueued = true;
    setTimeout(() => {
        debugChangedQueued = false;
        if (debuggerWatched && editorChannel) editorChannel.postMessage({ type: 'debug-changed', editor: editorLinkId });
    }, 0);
}

const isDebugId = (id) => typeof id === 'string' || typeof id === 'number';
const isDebugName = (value) => typeof value === 'string';

async function handleDebugMessage(data) {
    const reply = (message) => editorChannel?.postMessage({ ...message, id: data.id, editor: editorLinkId });
    const unavailable = 'Debugging is not available for this game';
    // Every request gets an answer, even one the bridge throws on (a walkthrough that isn't in
    // the game), or the panel would wait for it for ever.
    const attempt = async (call) => {
        if (!currentCanDebug) return unavailable;
        try {
            return await call();
        } catch (e) {
            return String(e?.message ?? e);
        }
    };
    switch (data.type) {
        case 'debug-watch':
            debuggerWatched = !!data.on;
            if (debuggerWatched) postDebugChanged();
            return;
        case 'debug-query':
            if (!isDebugId(data.id) || !isDebugName(data.tab) || !(data.item === null || isDebugName(data.item))) return;
            if (!currentCanDebug) {
                reply({ type: 'debug-result', error: unavailable });
                return;
            }
            try {
                reply({ type: 'debug-result', view: queryDebugView({ tab: data.tab, item: data.item }) });
            } catch (e) {
                reply({ type: 'debug-result', error: String(e?.message ?? e) });
            }
            return;
        case 'debug-set':
            if (!isDebugId(data.id) || !isDebugName(data.item) || !isDebugName(data.attribute) || !isDebugName(data.value)) return;
            reply({ type: 'debug-set-result', error: await attempt(() => setDebugAttribute(data.item, data.attribute, data.value)) });
            return;
        case 'debug-run':
            if (!isDebugId(data.id) || !isDebugName(data.name)) return;
            reply({ type: 'debug-run-result', error: await attempt(() => runDebugWalkthrough(data.name)) });
            return;
        case 'debug-cancel':
            if (currentCanDebug) Bridge.CancelWalkthrough();
            return;
    }
}

// The CSS viewport units, in pixels, measured with a probe element: what the
// page's own min-height (100dvh) works out to on this device. Measuring forces
// layout, so it's kept until the window or visual viewport resizes, which is
// when they change.
let debuggerViewportUnits = null;
window.addEventListener('resize', () => { debuggerViewportUnits = null; }, { passive: true });
window.visualViewport?.addEventListener('resize', () => { debuggerViewportUnits = null; }, { passive: true });
function measureViewportUnits() {
    if (debuggerViewportUnits) return debuggerViewportUnits;
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;top:0;left:0;width:0;visibility:hidden;pointer-events:none';
    document.body.append(probe);
    const units = {};
    for (const unit of ['vh', 'svh', 'lvh', 'dvh']) {
        probe.style.height = '';
        probe.style.height = `100${unit}`;
        units[unit] = probe.style.height ? probe.getBoundingClientRect().height : null;
    }
    probe.remove();
    debuggerViewportUnits = units;
    return units;
}

// [label, value] rows for the Debugger's Layout tab, and the text its Copy puts on
// the clipboard.
function debuggerLayoutRows() {
    const round = (n) => (typeof n === 'number' ? Math.round(n * 10) / 10 : n ?? '–');
    const rect = (el) => {
        if (!el) return '–';
        const r = el.getBoundingClientRect();
        return `top ${round(r.top)}, bottom ${round(r.bottom)}, height ${round(r.height)}`;
    };
    const root = document.scrollingElement ?? document.documentElement;
    const vv = window.visualViewport;
    const units = measureViewportUnits();
    const player = document.querySelector('qv-player');
    const footer = player?.querySelector('.qv-footer');
    const footerShown = footer && getComputedStyle(footer).display !== 'contents';
    const commandBar = player?.querySelector('qv-command-bar');
    const input = commandBar?.querySelector('input, textarea');
    const output = player?.querySelector('qv-output') ?? document.getElementById('divOutput');
    const last = output?.lastElementChild;
    const more = player?.querySelector('qv-more .qv-more');
    return [
        ['Quest Viva', window.QuestVivaVersion || 'dev'],
        ['Player UI', player ? `v2, ${player.dataset.qvLayout ?? '?'} layout` : 'legacy'],
        ['Device pixel ratio', round(window.devicePixelRatio)],
        ['Screen', `${screen.width} × ${screen.height}`],
        ['Window (inner)', `${window.innerWidth} × ${window.innerHeight}`],
        ['Root client size', `${root.clientWidth} × ${root.clientHeight}`],
        ['Visual viewport', vv ? `${round(vv.width)} × ${round(vv.height)}, offset ${round(vv.offsetTop)}, scale ${round(vv.scale)}` : '–'],
        ['100vh / svh / lvh / dvh', `${round(units.vh)} / ${round(units.svh)} / ${round(units.lvh)} / ${round(units.dvh)}`],
        ['Scroll Y', round(window.scrollY)],
        ['Scroll height', round(root.scrollHeight)],
        ['Max scroll (height − client)', round(root.scrollHeight - root.clientHeight)],
        ['Max scroll (Firefox scrollTopMax)', round(root.scrollTopMax)],
        ['Bottom bar', footerShown ? rect(footer) : '– (not used in this layout)'],
        ['Command bar', rect(commandBar)],
        ['Command input', rect(input)],
        ['End of transcript', last ? `bottom ${round(last.getBoundingClientRect().bottom)}` : '–'],
        ['More below', more ? (more.hidden ? 'hidden' : 'showing') : '–'],
        // Last: it's long, and the numbers above are what's being looked for.
        ['Browser', navigator.userAgent],
    ];
}

// ── The dialog: move and resize ─────────────────────────────────────────────
// All in px, all session-only (in-memory, not persisted across a page
// reload) — a dev tool's window geometry isn't worth the complexity of
// persisting across reloads, but it should survive closing/reopening the
// dialog and game restarts within the same session, so these live at module
// scope rather than being recomputed/reset on every render.

// Default size scales with the viewport (roughly three-quarters of it)
// rather than a fixed px value, so it actually uses the room available on a
// typical editor-preview window instead of looking small in the middle of
// it — capped at DEBUGGER_MAX_*_DEFAULT so it doesn't balloon absurdly large
// on an oversized monitor, and floored at DEBUGGER_MIN_* (below) so it never
// starts out smaller than the resize handle's own minimum.
const DEBUGGER_DEFAULT_SIZE_FRACTION = 0.75;
const DEBUGGER_MAX_DEFAULT_WIDTH = 1100;
const DEBUGGER_MAX_DEFAULT_HEIGHT = 820;
const DEBUGGER_MIN_WIDTH = 480;
const DEBUGGER_MIN_HEIGHT = 360;

// null until the first time the dialog is ever opened — see applyDebuggerRect.
let debuggerRect = null;

// Pointer-drag helper for the title bar, the card's margin and the resize handle
// (the Debugger inside has its own for its splitter and columns). Each starts a
// drag only for the main button (isDebuggerDragButton). A drag ends on
// pointerup, or on pointercancel, which a touch that turns into a scroll sends. onMove receives the raw
// pointermove event; the caller computes whatever delta it needs from
// clientX/clientY captured at drag start. document.body.style.cursor is a
// plain inline style (works regardless of the .qv-chrome CSS scoping); the
// user-select:none class goes on the dialog itself, not <body> — see
// :scope.qv-debugger-drag-active's doc comment in chrome.css for why.
function startDebuggerDrag(startEvent, cursor, onMove, onEnd) {
    startEvent.preventDefault();
    const dlg = document.getElementById('questVivaDebugger');
    dlg.classList.add('qv-debugger-drag-active');
    document.body.style.cursor = cursor;

    const move = (e) => onMove(e);
    const end = (e) => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', end);
        document.removeEventListener('pointercancel', end);
        dlg.classList.remove('qv-debugger-drag-active');
        document.body.style.cursor = '';
        if (onEnd) onEnd(e);
    };

    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
}

// The main button, or a touch or pen. Not a right-click, which on macOS would
// leave the dialog following the pointer after its menu closes.
function isDebuggerDragButton(e) {
    return e.button === 0;
}

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), Math.max(min, max));
}

// Applied right after the dialog is opened (see wireDebuggerButton) and on
// viewport resize, before the browser gets a chance to paint — so the dialog
// never visibly flashes at its old browser-default centered position first.
// Computes a centered default the very first time it's called; every
// subsequent call (reopening the dialog, or after the user drags/resizes)
// just re-applies whatever debuggerRect currently holds.
function applyDebuggerRect() {
    const dlg = document.getElementById('questVivaDebugger');
    if (!dlg) return;

    // Available space after the same 40px (20px/side) margin the default
    // sizing below already budgets for. On a narrow phone viewport this can
    // be smaller than DEBUGGER_MIN_WIDTH/HEIGHT — clamp()'s min always wins
    // over a smaller max, so without this the dialog would still be forced
    // to the 480x360 floor, end up wider/taller than the viewport, and (via
    // the centering below) get a negative left/top that pushes it off to one
    // side instead of actually centering it.
    const maxAvailableWidth = window.innerWidth - 40;
    const maxAvailableHeight = window.innerHeight - 40;

    if (!debuggerRect) {
        const width = maxAvailableWidth < DEBUGGER_MIN_WIDTH
            ? maxAvailableWidth
            : clamp(Math.round(window.innerWidth * DEBUGGER_DEFAULT_SIZE_FRACTION), DEBUGGER_MIN_WIDTH, Math.min(DEBUGGER_MAX_DEFAULT_WIDTH, maxAvailableWidth));
        const height = maxAvailableHeight < DEBUGGER_MIN_HEIGHT
            ? maxAvailableHeight
            : clamp(Math.round(window.innerHeight * DEBUGGER_DEFAULT_SIZE_FRACTION), DEBUGGER_MIN_HEIGHT, Math.min(DEBUGGER_MAX_DEFAULT_HEIGHT, maxAvailableHeight));
        debuggerRect = {
            left: Math.round((window.innerWidth - width) / 2),
            top: Math.round((window.innerHeight - height) / 2),
            width,
            height,
        };
    } else {
        // Re-clamp whatever geometry the user last left it at (dragged,
        // resized, or just the computed default above) to the *current*
        // viewport. debuggerRect is session-only state that otherwise only
        // changes from explicit drags (wireDebuggerMoveResize),
        // so reopening after a resize/orientation change would otherwise
        // keep reapplying a stale rect sized for the old viewport and could
        // end up partly or fully off-screen.
        const width = Math.min(debuggerRect.width, maxAvailableWidth);
        const height = Math.min(debuggerRect.height, maxAvailableHeight);
        debuggerRect = {
            width,
            height,
            left: clamp(debuggerRect.left, 0, Math.max(0, window.innerWidth - width)),
            top: clamp(debuggerRect.top, 0, Math.max(0, window.innerHeight - height)),
        };
    }

    dlg.style.left = `${debuggerRect.left}px`;
    dlg.style.top = `${debuggerRect.top}px`;
    dlg.style.width = `${debuggerRect.width}px`;
    dlg.style.height = `${debuggerRect.height}px`;
}

function wireDebuggerMoveResize() {
    const dlg = document.getElementById('questVivaDebugger');
    const card = document.getElementById('qv-debugger-card');
    const titlebar = document.getElementById('qv-debugger-titlebar');
    const resizeHandle = document.getElementById('qv-debugger-resize-handle');

    // Moved by its title bar, or with a mouse or pen by the margin around the
    // card's contents. The margin isn't touch-action: none (see chrome.css), so
    // a touch there scrolls instead.
    card.addEventListener('pointerdown', (e) => {
        if (!isDebuggerDragButton(e)) return;
        if (!titlebar.contains(e.target) && (e.target !== card || e.pointerType === 'touch')) return;
        if (e.target.closest('#qv-debugger-close')) return;
        const startX = e.clientX;
        const startY = e.clientY;
        const { left: startLeft, top: startTop, width, height } = debuggerRect;

        startDebuggerDrag(e, 'move', (moveEvent) => {
            const left = clamp(startLeft + (moveEvent.clientX - startX), 0, window.innerWidth - width);
            const top = clamp(startTop + (moveEvent.clientY - startY), 0, window.innerHeight - height);
            debuggerRect = { ...debuggerRect, left, top };
            dlg.style.left = `${left}px`;
            dlg.style.top = `${top}px`;
        });
    });

    resizeHandle.addEventListener('pointerdown', (e) => {
        if (!isDebuggerDragButton(e)) return;
        const startX = e.clientX;
        const startY = e.clientY;
        const { left, top, width: startWidth, height: startHeight } = debuggerRect;

        startDebuggerDrag(e, 'nwse-resize', (moveEvent) => {
            const width = clamp(startWidth + (moveEvent.clientX - startX), DEBUGGER_MIN_WIDTH, window.innerWidth - left);
            const height = clamp(startHeight + (moveEvent.clientY - startY), DEBUGGER_MIN_HEIGHT, window.innerHeight - top);
            debuggerRect = { ...debuggerRect, width, height };
            dlg.style.width = `${width}px`;
            dlg.style.height = `${height}px`;
        });
    });
}

// ── The dialog: opening, closing and refreshing ─────────────────────────────

// The Debugger inside the dialog (debugger.ts's DebuggerHandle), made the first
// time the dialog opens, once v2/debugger.js has loaded. The dialog is on
// swapInPlayerUi's preserve-list, so it lasts the whole page.
let debuggerHandle = null;
let debuggerLoading = null;

function loadDebugger() {
    debuggerLoading ??= new Promise((resolve, reject) => {
        if (window.QuestDebugger) {
            resolve();
            return;
        }
        const script = document.createElement('script');
        script.src = versioned('v2/debugger.js');
        setCrossOriginIfNeeded(script, script.src);
        script.onload = () => resolve();
        script.onerror = () => {
            debuggerLoading = null;
            reject(new Error(`Failed to load ${script.src}`));
        };
        document.head.appendChild(script);
    }).then(() => {
        const dlg = document.getElementById('questVivaDebugger');
        debuggerHandle = window.QuestDebugger.create(document.getElementById('qv-debugger-body'), debuggerSource, {
            isShowing: () => !!dlg?.open,
            narrow: window.innerWidth < 767,
        });
        wireDebuggerDialog(dlg);
    });
    return debuggerLoading;
}

function wireDebuggerDialog(dlg) {
    document.getElementById('qv-debugger-close').addEventListener('click', () => dlg.close());

    // A *modal* dialog gets Escape-to-close for free (the browser fires a
    // native 'cancel' event); a non-modal one — which this always is — doesn't.
    // Scoped to the dialog itself (not a document-level listener) so it only
    // fires while focus is actually inside it, matching the native behavior it's
    // standing in for and leaving Escape free to do whatever it already does
    // elsewhere (e.g. _waitMode's body-level handler in playercore.js) the rest
    // of the time.
    dlg.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') dlg.close();
    });

    wireDebuggerMoveResize();

    // Keep the dialog on-screen through a live resize/orientation change
    // (e.g. rotating a phone) too, not just the next reopen — applyDebuggerRect
    // re-clamps debuggerRect to whatever the viewport is now. Only while the
    // dialog is actually open; otherwise this would silently reset a resized
    // dialog's geometry every time the window resizes for an unrelated reason.
    window.addEventListener('resize', () => {
        if (dlg.open) applyDebuggerRect();
    });
}

// Called after every turn (playerTurn, and a timer tick that reported an
// error), and after a restart, as the dialog is non-modal and can be left open
// while playing. The editor's panel, if it's watching, is told too.
function refreshDebuggerAfterTurn() {
    postDebugChanged();
    const dlg = document.getElementById('questVivaDebugger');
    if (!dlg || !dlg.open || !debuggerHandle) return;
    debuggerHandle.refresh();
}

// Called after every WebPlayer.initUI() — #cmdDebug is part of playercore.htm,
// which is fully replaced on every boot/restart (see swapInPlayerUi), so its
// click listener needs re-attaching each time.
function wireDebuggerButton() {
    document.getElementById('cmdDebug')?.addEventListener('click', openDebugger);
}

async function openDebugger() {
    // Non-modal: the dialog is resizable and movable
    // (wireDebuggerMoveResize), and the point of a dev tool window is
    // leaving it open while still playing (refreshDebuggerAfterTurn keeps
    // it in sync as turns happen). show() is a no-op if it's already open.
    const dlg = document.getElementById('questVivaDebugger');
    await loadDebugger();
    dlg.show();
    applyDebuggerRect();
    await debuggerHandle.open();
}

// Editor-preview sessions hide the Save button entirely (see
// setCanSave(!isPreview) above) — and "Start from the beginning"/Load only
// ever lived inside the Save/Load dialog that button opens — so a preview
// session had no way to restart the game at all. Adds a plain "Restart"
// button next to Debug instead, calling restartGame(null) directly (same
// as "Start from the beginning", no confirmation there either).
//
// #cmdDebug (and this button, once created) is part of playercore.htm,
// fully replaced on every boot/restart (see swapInPlayerUi) — so unlike
// wireDebuggerButton, which just re-attaches a listener to whatever
// #cmdDebug currently exists, this recreates the button itself from scratch
// every time, since the old one (if any) was just destroyed along with the
// rest of the previous playercore.htm content.
function wireDebuggerRestartButton(isPreview) {
    const cmdDebug = document.getElementById('cmdDebug');
    // An editor Preview in a tab of its own gets Restart and Replay to here (a Preview pane's
    // header has its own); a docs example gets Restart only (see demo).
    const previewButtons = isPreview && !embedded;
    if (!cmdDebug || !(previewButtons || demo)) return;

    const cmdRestart = document.createElement('button');
    cmdRestart.id = 'cmdRestart';
    cmdRestart.type = 'button';
    cmdRestart.textContent = 'Restart';
    cmdRestart.addEventListener('click', (e) => {
        // Unlike #qv-saves-start-new (inside #qv-saves, which survives
        // swapInPlayerUi untouched — see restartGameCore), this button is
        // itself destroyed almost immediately by swapInPlayerUi and only
        // recreated near the end of restartGameCore, so there's no "restore
        // it afterward" state worth preserving the way withBusyButton does
        // elsewhere — just disable it synchronously so a double-click fired
        // in the same tick (before the DOM swap actually runs) doesn't
        // start a second restart. restartGame's restartInProgress guard is
        // the real protection against overlapping restarts either way.
        e.currentTarget.disabled = true;
        restartGame(null);
    });
    cmdDebug.insertAdjacentElement('afterend', cmdRestart);

    // Replay to here (see replayToHere), beside Restart.
    let cmdReplay = null;
    if (previewButtons) {
        cmdReplay = document.createElement('button');
        cmdReplay.id = 'cmdReplay';
        cmdReplay.type = 'button';
        cmdReplay.textContent = 'Replay to here';
        cmdReplay.disabled = !canReplay();
        cmdReplay.addEventListener('click', () => replayToHere());
        cmdRestart.insertAdjacentElement('afterend', cmdReplay);
    }

    // Matches the jQuery UI ".ui-button" look cmdDebug/cmdSave already have
    // (applied to them by initPlayerUI's "$('#gameBorder button').button()"
    // — which already ran by the time this is called, so they never touch
    // these buttons; do it explicitly here instead).
    if (window.jQuery) {
        $(cmdRestart).button();
        if (cmdReplay) $(cmdReplay).button();
    }
}

// Nothing here can ever work over file:// — the runtime fetches its own
// resources (playercore.htm, the dotnet WASM runtime) via relative URLs,
// and browsers refuse those fetches from a file: origin (each file: URL is
// treated as a unique, opaque origin with no ability to fetch even its own
// sibling files). Caught up front, before any load is attempted, so the
// user gets an accurate explanation instead of the generic "not a valid
// game file" message that fetch failures would otherwise produce.
function showFileProtocolError() {
    document.documentElement.classList.remove('qv-booting');
    const pickers = document.getElementById('qv-pickers');
    const msg = document.getElementById('qv-loading-msg');
    const errorEl = document.getElementById('qv-error');
    if (msg) msg.style.display = 'none';
    if (pickers) pickers.style.display = 'none';
    if (!errorEl) return;
    errorEl.innerHTML = '<strong>This can\'t run from a local file.</strong> '
        + 'You\'ve opened index.html directly from disk (a file:// address). Browsers block the web features this '
        + 'player needs &mdash; fetching its own files and running WebAssembly &mdash; when a page is loaded that way, '
        + 'so no game will load no matter which one you pick. '
        + 'Serve this folder over http(s) instead: for example, run <code>npx serve</code> in this folder and open '
        + 'the http://localhost address it prints, or upload the files to any web host.';
    errorEl.style.display = 'block';
}

// The .NET runtime this player is built on can't start in Safari 17 or older, on Mac or iOS:
// JavaScriptCore there fails to parse its scripts, and the load mostly hangs with nothing shown
// (#3153). Every browser on iOS is WebKit underneath, so there the iOS version is what counts;
// on a Mac it's Safari's own version (Chrome, Edge and Firefox bring their own engines). Returns
// a short name for the browser, such as "Safari 17" or "iOS 16", or null when it's fine.
function unsupportedWebKit(ua = navigator.userAgent) {
    const ios = /(?:iPhone|iPad|iPod).* OS (\d+)_/.exec(ua);
    if (ios) return Number(ios[1]) < 18 ? `iOS ${ios[1]}` : null;
    // A Mac, or an iPad asking for desktop sites, which reports Safari's version the same way.
    if (!ua.includes('Macintosh') || /Chrome|Chromium|CriOS|FxiOS|Firefox|Edg|Electron/.test(ua)) return null;
    const safari = /Version\/(\d+)[.\d]* (?:Mobile\/\S+ )?Safari\//.exec(ua);
    return safari && Number(safari[1]) < 18 ? `Safari ${safari[1]}` : null;
}

function showUnsupportedBrowserError() {
    document.documentElement.classList.remove('qv-booting');
    const pickers = document.getElementById('qv-pickers');
    const msg = document.getElementById('qv-loading-msg');
    const errorEl = document.getElementById('qv-error');
    if (msg) msg.style.display = 'none';
    if (pickers) pickers.style.display = 'none';
    if (!errorEl) return;
    const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent)
        || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
    errorEl.innerHTML = '<strong>This browser is too old to play Quest games.</strong> '
        + (isIos
            ? 'Please update your iPhone or iPad to iOS 18 or later (in Settings, General, Software Update), '
            : 'Please update Safari to version 18 or later (macOS updates it through System Settings, '
                + 'General, Software Update), or use another browser such as Chrome, Edge or Firefox, ')
        + 'then open this page again.';
    errorEl.style.display = 'block';
}

// A Preview or Play-tab page opened without the token that names its handoff channel (an old
// link, or a page a game sent its window to): nothing will hand it a game, so say so rather than
// wait on a channel anyone could answer.
function showMissingHandoffError(lines) {
    const show = () => showGameLoadError(lines, false);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show, { once: true });
    else show();
}

// The AppShell tab that was going to hand over game bytes (see the
// `source=local` boot branch below) turned out not to be there to answer —
// closed, navigated away, or superseded by a newer Start click in that same
// tab (see PlayCatalog.svelte's handleBrowserStart, which closes its previous
// channel before opening a new one). Without this, that's a silent infinite
// loading spinner with no way out; this at least gets the user back to a
// working picker in the same tab.
function showLocalHandoffTimeoutError() {
    document.documentElement.classList.remove('qv-booting');
    const pickers = document.getElementById('qv-pickers');
    const msg = document.getElementById('qv-loading-msg');
    const errorEl = document.getElementById('qv-error');
    if (msg) msg.style.display = 'none';
    if (pickers) pickers.style.display = 'block';
    if (!errorEl) return;
    errorEl.innerHTML = '<strong>Couldn\'t reconnect to Quest Viva.</strong> '
        + 'This tab was waiting for a game from the Play tab it was opened from, but that tab has since been closed, '
        + 'navigated away, or used to start a different game. Choose the file again below, or go back to Quest Viva '
        + 'and click Start again.';
    errorEl.style.display = 'block';
    wireStartScreen();
}

function showLoading() {
    const pickers = document.getElementById('qv-pickers');
    const msg = document.getElementById('qv-loading-msg');
    if (pickers) pickers.style.display = 'none';
    if (msg) msg.style.display = 'flex';
}

// Maps an HTTP status code to a short, specific reason. Only used when the
// fetch actually reached a server and got a response — a blocked/failed
// fetch (CORS, DNS, offline) never gets this far and has no status at all.
function _describeHttpStatus(status) {
    if (status === 404) return 'the file wasn\'t found there (404 Not Found)';
    if (status === 401 || status === 403) return `access to it was denied (${status})`;
    if (status >= 500) return `the server hosting it reported an error (HTTP ${status})`;
    if (status >= 400) return `the request was rejected (HTTP ${status})`;
    return `the server responded with HTTP ${status}`;
}

// Desktop: whether this page has claimed a game's saves. Main then refuses any other game's
// (#3268), so a game picked on this page would play but could never save (#3353). It can't let
// the page claim again either: a failed load can still run the game's markup (#3361), so a
// "the load failed" from the page could come from the game. So every start-screen error on
// such a page hides the pickers and sends the player to the Play tab, which opens a game in a
// new window.
const PLAY_TAB_HINT = 'To play a different game, open it from the Play tab.';
function savesClaimedHere() {
    return GameSaver.hasClaimed?.() ?? false;
}

function showError(downloadUrl, isLocalFile, error) {
    hideFreshPageRestarting();
    const pickers = document.getElementById('qv-pickers');
    const msg = document.getElementById('qv-loading-msg');
    const errorEl = document.getElementById('qv-error');
    if (msg) msg.style.display = 'none';
    if (savesClaimedHere()) {
        // Every message below offers the file picker, which this page can't (see above).
        if (pickers) pickers.style.display = 'none';
        if (!errorEl) return;
        errorEl.innerHTML = '<strong>Couldn\'t start the game.</strong> '
            + (error?.message ? _esc(error.message) + ' ' : '') + _esc(PLAY_TAB_HINT);
        errorEl.style.display = 'block';
        return;
    }
    // Explicit 'block' (not '') so this wins over the html.qv-booting CSS that
    // hides #qv-pickers by default when a game was specified on the URL — an
    // inline style always beats an external stylesheet rule, cleared or not.
    if (pickers) pickers.style.display = 'block';
    if (!errorEl) return;
    let html;
    if (isLocalFile) {
        html = '<strong>Couldn\'t open that file.</strong> '
            + 'It doesn\'t look like a Quest game file (.qvg, .quest, .aslx, .asl or .cas). Choose a different file below.';
    } else if (error?.fromGameApi && error.status === 410) {
        // textadventures.co.uk answers 410 Gone for a game it has removed on
        // purpose. That's nothing the player can fix, so don't suggest checking
        // the address: say what happened and where to find other games.
        html = '<strong>This game is no longer available.</strong> '
            + 'It has been removed from textadventures.co.uk, so it can\'t be played here any more. '
            + '<a class="anchor" href="https://textadventures.co.uk/" target="_blank" rel="noopener">'
            + 'Find other games on textadventures.co.uk</a>. '
            + 'If you have your own copy of the game file, you can still load it with the file picker below.';
    } else if (error?.noGameInZip) {
        html = '<strong>There\'s no Quest game in that zip file.</strong> '
            + 'The player looked for a .quest, .aslx, .asl or .cas file in it. '
            + 'If you have the game file, you can load it with the file picker below.';
    } else if (Number.isInteger(error?.status)) {
        // We got a real HTTP response, so we know exactly why it failed —
        // no need to guess at CORS. downloadUrl may still be unknown here
        // (e.g. the TextAdventures API lookup itself 404'd before we ever
        // learned the game's source URL), so the link is optional.
        html = '<strong>Couldn\'t load the game.</strong> '
            + `When we asked for it, ${_describeHttpStatus(error.status)}. `
            + (downloadUrl
                ? '<a class="anchor" href="' + _esc(downloadUrl) + '" target="_blank" rel="noopener">'
                    + 'Open the link</a> to double-check the URL, or load a saved copy with the file picker below.'
                : 'Double-check the address, or load a saved copy of the game file with the file picker below.');
    } else if (downloadUrl) {
        // fetch() itself failed before any response came back. The browser
        // gives no way to tell apart a CORS block, DNS failure, or being
        // offline in this case, so we can only name the likely suspects.
        html = '<strong>Couldn\'t load the game from that URL.</strong> '
            + 'This is usually because the site hosting it isn\'t configured to allow other sites to fetch the file directly '
            + '(a CORS restriction), but it could also be a network problem or a bad address '
            + '&mdash; this is a limitation of the hosting site or your connection, not something wrong with your download. '
            + '<a class="anchor" href="' + _esc(downloadUrl) + '" target="_blank" rel="noopener">'
            + 'Open the file in a new tab</a>, save it to your computer, then load it with the file picker below.';
    } else {
        html = '<strong>Couldn\'t load the game.</strong> '
            + 'Try opening a saved copy of the game file instead, using the file picker below.';
    }
    errorEl.innerHTML = html;
    // 'block', not '' — errorEl carries the .hidden class, so clearing the
    // inline style would fall back to that (display:none) instead of showing.
    errorEl.style.display = 'block';
    wireStartScreen();
}

// The game file itself downloaded/picked fine but the engine rejected its
// contents — a game-content error (parse failure, unknown function, etc.), the
// same list the Editor surfaces on load, not a network/HTTP problem. Shows that
// actual error text on the start screen and re-shows the pickers, so the player
// doesn't sit on the loading spinner forever (what the old path did: it wrote
// the errors to the output pane, which sits hidden under the #qv-start overlay,
// then threw before the overlay was removed).
//
// showPickers=false is for sessions launched by the Quest Viva app itself — the
// Play tab (source=local) and editor preview (source=editor) — where the app
// owns the file-picking UI, so the start screen's "You can try a different file
// below" pickers are irrelevant there. Just the error is shown, in the same
// header+bullets format the Editor uses for a load-time error (see
// EditorController.cs's "Failed to load game due to the following errors:"),
// with a blank line between the header and the error message.
function showGameLoadError(errors, showPickers = true, fromPickedFiles = false) {
    hideFreshPageRestarting();
    document.documentElement.classList.remove('qv-booting');
    // Desktop: no pickers on a page that has claimed its saves (savesClaimedHere).
    const playTabHint = savesClaimedHere() ? PLAY_TAB_HINT : null;
    if (playTabHint) showPickers = false;
    const pickers = document.getElementById('qv-pickers');
    const msg = document.getElementById('qv-loading-msg');
    const errorEl = document.getElementById('qv-error');
    if (msg) msg.style.display = 'none';
    if (pickers) pickers.style.display = showPickers ? 'block' : 'none';
    if (!errorEl) return;
    const list = errors.length ? errors : ['Unknown error'];
    // A game picked from disk only brings the files the player chose, so a library it includes
    // from its own folder is missing unless it was chosen too. Say how to fix that.
    // Not on a page that sends the player to the Play tab: it says to pick the files here.
    const missingLibraries = fromPickedFiles && !playTabHint
        ? list.map(e => (/Library file not found: (.+)$/.exec(e) ?? /^Library '(.+)' not found\.$/.exec(e))?.[1]).filter(Boolean)
        : [];
    const libraryHint = missingLibraries.length
        ? `This game uses ${missingLibraries.join(', ')}. Open the game again, and choose `
            + `${missingLibraries.length === 1 ? 'that file' : 'those files'} too, along with the game file.`
        : null;
    errorEl.style.whiteSpace = showPickers ? '' : 'pre-wrap';
    if (showPickers) {
        errorEl.innerHTML = '<strong>This game couldn\'t be started.</strong> '
            + 'The game file loaded, but Quest Viva reported a problem with its contents:<br/>'
            + list.map(_esc).join('<br/>')
            + (libraryHint ? '<br/>' + _esc(libraryHint) : '<br/>You can try a different file below.');
    } else {
        errorEl.innerHTML = _esc('Failed to load game due to the following errors:\n\n'
            + list.map(e => '* ' + e).join('\n')
            + (libraryHint ? '\n\n' + libraryHint : '')
            + (playTabHint ? '\n\n' + playTabHint : ''));
    }
    errorEl.style.display = 'block';
    wireStartScreen();
}

// Keeps the address bar in sync with the game that's actually loaded (or being
// attempted), so a refresh reproduces it. `name`/`value` set the active source
// param; both `id` and `url` are cleared first since only one can be current.
function setLocationParam(name, value) {
    const params = new URLSearchParams(window.location.search);
    params.delete('id');
    params.delete('url');
    if (name) params.set(name, value);
    const query = params.toString();
    const newUrl = window.location.pathname + (query ? `?${query}` : '') + window.location.hash;
    history.replaceState(null, '', newUrl);
}

// An .aslx game can <include ref="..."/> a library from its own folder, and a picked file brings
// no folder with it, so the player can choose the game together with its libraries. Of the
// files chosen, the game is the .quest/.asl/.cas, or else the file whose root element is <asl>
// (a library's is <library>), whatever its name (#3387); every other .aslx is passed on as an adjacent file for
// WorldModel.GetLibraryStream to find, as is a Quest 4 game's .lib or .qlb for its !include. Returns null when
// no game is among them.
async function splitPickedGameFiles(files) {
    const read = await Promise.all(files.map(async f => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
    const isLibrary = f => /\.(aslx|lib|qlb)$/i.test(f.name);
    const game = read.find(f => /\.(qvg|quest|asl|cas)$/i.test(f.name))
        ?? read.find(f => isAslxGameFile(f.name) && aslxRootElement(f.bytes) === 'asl')
        ?? (read.length === 1 ? read[0] : null);
    if (!game) return null;
    const adjacentFiles = {};
    for (const f of read) {
        if (f !== game && isLibrary(f)) adjacentFiles[f.name] = f.bytes;
    }
    return { bytes: game.bytes, filename: game.name, adjacentFiles };
}

// The name of an XML file's root element, skipping any XML declaration and comments (TextDecoder drops a BOM).
// Each one stops at its first end, so that a file with many comments and no element fails quickly.
function aslxRootElement(bytes) {
    const text = new TextDecoder().decode(bytes.subarray(0, 4096));
    return /^\s*(?:<\?(?:(?!\?>)[\s\S])*\?>\s*|<!--(?:(?!-->)[\s\S])*-->\s*)*<([A-Za-z_][\w.-]*)/.exec(text)?.[1] ?? null;
}

// The types a browser needs to be told, for a file from a zip: it works out the others itself.
const ZIP_RESOURCE_TYPES = {
    svg: 'image/svg+xml', css: 'text/css', js: 'text/javascript', json: 'application/json',
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
    mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg',
};

function isZipFile(filename) {
    return /\.zip$/i.test(filename);
}

// The game in a .zip that ?url= or the start screen's URL box named: people share a game's source
// with its pictures and libraries that way, in a forum post for one. It's the .quest if there is one,
// or else the .aslx whose root element is <asl> (a library's is <library>), or else a Quest 1-4 game.
// If there are several, it's the one in the fewest folders. Its own libraries come with it, and
// resourceUrl finds its pictures and sounds in the zip. Throws an error with noGameInZip set when
// there's no game to play. textadventures.co.uk decides which forum attachments get a Play button
// by the same rules (ForumAttachmentGames), so change both together.
async function openZippedGame(zip) {
    const depth = path => path.split('/').length;
    const files = (readZipDirectory(zip) ?? [])
        // A Mac may write an accented letter as a letter and an accent, where the game has one character
        .map(({ name, read }) => ({ path: name.replaceAll('\\', '/').normalize('NFC'), read }))
        // Finder adds a __MACOSX folder and ._ files when it zips a folder
        .filter(f => !f.path.endsWith('/') && !/(^|\/)(__MACOSX\/|\._)/.test(f.path))
        .sort((a, b) => depth(a.path) - depth(b.path) || (a.path < b.path ? -1 : 1));
    const baseName = path => path.slice(path.lastIndexOf('/') + 1);
    // One file that can't be inflated is as good as missing
    const readFile = f => f.read().catch(() => null);

    let game = null;
    let bytes = null;
    const take = async (pattern, accept = () => true) => {
        for (const f of files) {
            if (game || !pattern.test(f.path)) continue;
            const read = await readFile(f);
            if (read && accept(read)) {
                game = f;
                bytes = read;
            }
        }
    };
    await take(/\.quest$/i);
    await take(/\.aslx$/i, read => aslxRootElement(read) === 'asl');
    await take(/\.(asl|cas)$/i);
    if (!game) {
        const err = new Error('There is no Quest game in this zip file.');
        err.noGameInZip = true;
        throw err;
    }

    const folder = game.path.slice(0, game.path.lastIndexOf('/') + 1);
    const adjacentFiles = {};
    // A .quest has its libraries in it already
    if (!/\.quest$/i.test(game.path)) {
        // The ones beside the game win over others with the same name
        const taken = new Set();
        const libraries = files.filter(f => f !== game && /\.(aslx|xml|lib|qlb)$/i.test(f.path));
        const beside = f => f.path === folder + baseName(f.path);
        for (const f of [...libraries.filter(beside), ...libraries.filter(f => !beside(f))]) {
            const name = baseName(f.path);
            // The bridge ignores case, and refuses two names that differ only in that
            if (taken.has(name.toLowerCase())) continue;
            const read = await readFile(f);
            if (!read) continue;
            adjacentFiles[name] = read;
            taken.add(name.toLowerCase());
        }
    }

    const resourceUrl = async (name) => {
        if (/^[a-z][a-z\d+.-]*:/i.test(name)) return null;
        const wanted = name.replaceAll('\\', '/').replace(/^(\.?\/)+/, '').normalize('NFC').toLowerCase();
        // Quest was made on Windows, so a name's case needn't match the file's
        const file = files.find(f => f.path.toLowerCase() === folder.toLowerCase() + wanted)
            ?? files.find(f => baseName(f.path).toLowerCase() === wanted);
        const read = file && await readFile(file);
        if (!read) return null;
        const type = ZIP_RESOURCE_TYPES[file.path.split('.').pop().toLowerCase()] ?? 'application/octet-stream';
        return blobToDataUrl(new Blob([read], { type }));
    };
    return { bytes, filename: baseName(game.path), adjacentFiles, resourceUrl };
}

let _startScreenWired = false;
function wireStartScreen() {
    if (_startScreenWired) return;
    _startScreenWired = true;

    const fileBtn = document.getElementById('qv-file-btn');
    const fileInput = document.getElementById('qv-file-input');
    const urlInput = document.getElementById('qv-url-input');
    const urlBtn = document.getElementById('qv-url-btn');
    if (!fileBtn) return;

    fileBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
        const files = [...(fileInput.files ?? [])];
        fileInput.value = '';
        if (!files.length) return;
        setLocationParam(null);
        showLoading();
        try {
            const picked = await splitPickedGameFiles(files);
            if (!picked) {
                showError(null, true);
                return;
            }
            gameFromPickedFiles = true;
            zipResourceUrl = null;
            zipBytes = null;
            await startGame(picked.bytes, picked.filename, null, null, false, null, null, picked.adjacentFiles);
        } catch {
            showError(null, true);
        }
    });

    async function doLoadUrl() {
        const url = urlInput.value.trim();
        if (!url) return;
        const errorEl = document.getElementById('qv-error');
        if (errorEl) errorEl.style.display = 'none';
        showLoading();
        try {
            const fetched = await fetchGameBytes(url);
            const zipped = isZipFile(fetched.filename) ? await openZippedGame(fetched.bytes) : null;
            const { bytes, filename } = zipped ?? fetched;
            let gameFolder = null;
            try { gameFolder = new URL('.', fetched.finalUrl).href; } catch { /* a blob: or data: URL has no folder */ }
            const libraries = zipped?.adjacentFiles ?? await fetchAslLibraries(bytes, filename, gameFolder);
            zipResourceUrl = zipped?.resourceUrl ?? null;
            zipBytes = zipped ? fetched.bytes : null;
            const ok = await startGame(bytes, filename, null, null, false, null, null, libraries);
            // Don't persist the URL if the game itself failed to load — the
            // engine error is already on screen, and keeping the URL would make
            // a refresh re-run the same broken load.
            if (ok) setLocationParam('url', url);
        } catch (err) {
            showError(url, false, err);
        }
    }
    urlBtn.addEventListener('click', doLoadUrl);
    urlInput.addEventListener('keydown', e => { if (e.key === 'Enter') doLoadUrl(); });
}

async function fetchGameBytes(url) {
    const response = await fetch(url);
    if (!response.ok) {
        const err = new Error(`HTTP ${response.status}`);
        err.status = response.status;
        throw err;
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    const finalUrl = response.url || url;
    let filename = finalUrl.split('/').pop()?.split('?')[0] || 'game.aslx';
    // dev-server.mjs's CORS-avoidance proxy rewrites the Text Adventures API's
    // sourceGameUrl to /game-resource/<url-encoded-real-url>, so the "last
    // segment" above is that encoded string, not a real filename, in local
    // dev only. Detect and decode so the derived filename (used both for
    // GameLauncher's extension-based dispatch and the save-file "original"
    // cross-check) matches what production — no proxy — actually produces.
    try {
        const decoded = decodeURIComponent(filename);
        if (decoded !== filename && decoded.includes('/')) {
            filename = decoded.split('/').pop()?.split('?')[0] || filename;
        }
    } catch { /* not a valid encoded URL, keep filename as-is */ }
    // finalUrl is where the game came from after any redirects, for a ?url= game's resourceRoot.
    return { bytes, filename, finalUrl };
}

// The libraries the Quest 4 engine has built in (V4Game.GetLibraryLines), so never fetched.
const LEGACY_BUILT_IN_LIBRARIES = new Set(['standard.lib', 'stdverbs.lib', 'net.lib', 'q3ext.qlb', 'typelib.qlb']);

// A Quest 1-4 .asl game can `!include <name.lib>` a library of its own, which Quest 4 found in the
// game's folder. The engine looks for it among the adjacent files it was given before the game
// starts, so fetch each one from beside the game (root), and any library those include in turn.
// A library that isn't there is left out, for the engine to report as not found. Returns null
// for any other kind of game, or when the game includes none of its own.
async function fetchAslLibraries(bytes, filename, root) {
    if (!/\.asl$/i.test(filename) || !root) return null;
    const decoder = new TextDecoder('windows-1252');
    // Kept as written, untrimmed: the engine asks for the library by exactly the text inside < >
    const includes = (data) => [...decoder.decode(data).matchAll(/^[ \t]*!include[ \t]*<([^>\r\n]+)>/gim)]
        .map(m => m[1])
        .filter(name => name.trim() && !LEGACY_BUILT_IN_LIBRARIES.has(name.trim().toLowerCase()));
    // Quest 4 ran on Windows, so an include's case needn't match the file's; most web servers are
    // case-sensitive, so a lowercase name is tried too. An HTML page is a server's "not found".
    const fetchLibrary = async (fileName) => {
        const response = await fetch(new URL(encodeURIComponent(fileName), new URL(root, window.location.href)).href);
        return response.ok && !(response.headers.get('content-type') ?? '').includes('text/html')
            ? new Uint8Array(await response.arrayBuffer())
            : null;
    };
    const files = {};
    const tried = new Set();
    let pending = includes(bytes);
    while (pending.length) {
        const names = pending.filter(name => !tried.has(name.toLowerCase()));
        names.forEach(name => tried.add(name.toLowerCase()));
        const fetched = await Promise.all(names.map(async name => {
            try {
                const fileName = name.trim().replace(/\\/g, '/').split('/').pop();
                const data = await fetchLibrary(fileName)
                    ?? (fileName !== fileName.toLowerCase() ? await fetchLibrary(fileName.toLowerCase()) : null);
                return data ? [name, data] : null;
            } catch {
                return null;
            }
        }));
        pending = [];
        for (const entry of fetched) {
            if (!entry) continue;
            files[entry[0]] = entry[1];
            pending.push(...includes(entry[1]));
        }
    }
    return Object.keys(files).length ? files : null;
}

// ── Boot ─────────────────────────────────────────────────────────────────────

// Calls start once the page has been parsed, which it already has when bootFromAddress runs after all
// because a restart's stored game couldn't be read.
function whenPageParsed(start) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
}

// The editor's Preview pane: says this frame is ready, and resolves to the MessagePort that the page
// around it answers with.
function connectToPreviewPane() {
    return new Promise(resolve => {
        window.addEventListener('message', function takePort(event) {
            if (event.source !== window.parent || event.data?.type !== 'preview-port' || !event.ports[0]) return;
            window.removeEventListener('message', takePort);
            resolve(event.ports[0]);
        });
        window.parent.postMessage({ type: 'ready' }, '*');
    });
}

// Waits on a link to the editor for the game it sends in answer to 'ready'.
function listenForGame(link, start) {
    link.onmessage = ({ data }) => {
        // An answer to another Preview's restart has a requestId: this Preview waits for the
        // answer to its 'ready'.
        if (data.type !== 'game' || data.requestId != null) return;
        link.onmessage = null;
        editorLinkId = data.editor ?? null;
        start(data);
    };
}

// `qv preview` sends 'reload' when a file in the game's folder changes.
function reloadWhenQvSaysSo() {
    new EventSource('qv/events').addEventListener('reload', () => window.location.reload());
}

// Stands in for the Play tab's channel in the desktop app: answers the player's resource requests
// from main (player-preload.ts's electronLocalGame).
function electronLocalGameLink() {
    const link = {
        onmessage: null,
        postMessage(message) {
            if (message?.type !== 'resource-request') return;
            window.electronLocalGame.getResource(message.name)
                .then(file => file ? blobToDataUrl(new Blob([file.bytes], { type: file.type || 'application/octet-stream' })) : null, () => null)
                .then(dataUrl => link.onmessage?.({ data: { type: 'resource-response', id: message.id, dataUrl } }));
        },
        close() {},
    };
    return link;
}

if (restartTicket) {
    preloadRuntime();
    readRestart(restartTicket).then(restart => whenPageParsed(async () => {
        showLoading(); // behind "Restarting…"
        try {
            await resumeRestart(restart);
        } catch (err) {
            console.error('[Quest] Failed to restart the game', err);
            showError(null, false, err);
        }
    }), err => {
        console.warn('[Quest] Could not read the game to restart, so the page starts as usual', err);
        hideFreshPageRestarting();
        bootFromAddress();
    });
} else {
    bootFromAddress();
}

// Starts the game the page's address names, or the start screen.
function bootFromAddress() {
    if (window.location.protocol === 'file:') {
        whenPageParsed(showFileProtocolError);
        return;
    }

    // Before anything starts downloading: the runtime won't start here anyway. For a game from
    // textadventures.co.uk, still report it as failed, so these loads show up in its data.
    const unsupported = unsupportedWebKit();
    if (unsupported) {
        const id = new URLSearchParams(window.location.search).get('id');
        if (id) {
            const apiRoot = window.QuestVivaConfig?.textAdventuresApiRoot
                ?? 'https://textadventures.co.uk/api/';
            progressUrl = `${apiRoot}gameprogress/${encodeURIComponent(id)}`;
            reportProgress('failed', `Unsupported browser: ${unsupported}`);
        }
        whenPageParsed(showUnsupportedBrowserError);
        return;
    }

    // Single-file export (see PlayerExport in src/PlayerCore): the game bytes are
    // inlined as base64 by a <script> tag before this one, so there's nothing
    // to fetch at all — decode and hand straight to the same startGame() every
    // other boot source converges on. Checked first since, unlike the sources
    // below, an embedded export never carries any of their query params.
    if (window.QuestVivaEmbeddedGame) {
        preloadRuntime();
        const bytes = Uint8Array.from(atob(window.QuestVivaEmbeddedGame), c => c.charCodeAt(0));
        const filename = window.QuestVivaEmbeddedGameFilename || 'game.quest';
        whenPageParsed(async () => {
            showLoading();
            await startGame(bytes, filename);
        });
        return;
    }

    const params = new URLSearchParams(window.location.search);

    if (params.get('source') === 'editor') {
        // preloadRuntime() is called on each path that expects a game, not before the
        // missing-handoff check below, so a page that can only say it has none doesn't download the
        // runtime (#3383).
        // A Preview in a new tab talks to the editor over a BroadcastChannel. One in the editor's
        // Preview pane (a frame) posts 'ready' to the page around it, which answers with a
        // MessagePort ('preview-port') and sends the game over that: a port reaches only this
        // frame, and works across origins too (docs/preview-pane-and-replay.md, decision 1).
        const start = (link) => listenForGame(link, data => startGame(data.bytes, data.filename, link, null, true,
            data.recordWalkthrough ?? null, data.runWalkthrough ?? null, data.adjacentFiles ?? null, false, data.seed ?? null, data.replay ?? null));
        if (window.parent !== window) {
            // Before the port comes, on purpose: the editor's pane answers 'ready' at once, and the
            // download overlaps the handoff. A page that frames the player and sends nothing
            // costs a download, as it could by framing a ?url= game.
            preloadRuntime();
            connectToPreviewPane().then(start);
        } else {
            // Named after the token the editor put in this page's URL (editor-store.ts's
            // previewChannelName, #3359), so a game in another window of this origin can't ask for
            // the game being edited, or answer this 'ready' with a game of its own. With no token
            // there's no editor to hear from, and any page of the origin could answer a fixed
            // name with a game that would then run as a Preview, Debug and all: say so instead.
            const handoff = params.get('handoff');
            if (!handoff) {
                showMissingHandoffError(['This Preview has no link to the editor.', 'Preview the game again from the editor.']);
                return;
            }
            preloadRuntime();
            const bc = new BroadcastChannel(`quest-preview:${handoff}`);
            bc.postMessage({ type: 'ready' });
            start(bc);
        }
        return;
    }

    // AppShell's Play tab (see PlayCatalog.svelte) — the user already picked
    // a file and clicked Start (browser build) or the window just got opened
    // straight from the file picker (Electron, see ipc/player.ts). In the
    // browser the game bytes are sitting in that tab's memory, and come over
    // the same kind of handoff as the editor preview above; a raw picked File
    // has nothing to answer resource requests with (so they just go
    // unanswered — fine for a self-contained .quest package, which is all
    // the plain file-input path in wireStartScreen() below ever supported
    // either). In Electron, main hands over the game and its files instead
    // (see the electronLocalGame branch below).
    if (params.get('source') === 'local') {
        // preloadRuntime() is called on each path that expects a game, as for the editor's Preview
        // above (#3383).
        // Desktop: main hands this window its game, and the files beside it, itself
        // (player-preload.ts's electronLocalGame, #3368), so the window keeps them whatever
        // happens to the editor page that opened it. startGame talks to a link: this one answers
        // the player's resource requests from main, as the Play tab's channel does in a browser.
        if (window.electronLocalGame) {
            // While main reads the game, on purpose: it nearly always has one, and the download
            // overlaps the read. If it hasn't, the window says so after a download it didn't need.
            preloadRuntime();
            const link = electronLocalGameLink();
            (async () => {
                let game = null;
                let failure = null;
                try {
                    game = await window.electronLocalGame.get();
                } catch (err) {
                    // The file has gone, or can't be read: say why. (Electron prefixes the main
                    // process's error with where it came from.)
                    failure = String(err?.message ?? err).replace(/^Error invoking remote method '[^']*': (Error: )?/, '');
                }
                if (document.readyState === 'loading') {
                    await new Promise(whenPageParsed);
                }
                if (!game) {
                    // Not the browser's "the Play tab went away": in the desktop app nothing else
                    // hands this window a game, so ask the player to open it again.
                    showGameLoadError([failure ?? 'This window has no game to play.',
                        'Open the game again from the Play tab.'], false);
                    return;
                }
                // A raw .aslx is the author's own source file: Debug is on for it, as below.
                await startGame(game.bytes, game.filename, link, null, false, null, null, game.adjacentFiles ?? null, isAslxGameFile(game.filename));
            })();
            return;
        }
        // Named after the token the opener put in this page's URL (local-play.ts's
        // localPlayChannelName, #3352), so a game in another window of this origin can't answer
        // this 'ready' with a game of its own, or ask for this one. With no token, nothing hands
        // this page a game, and a fixed name could be answered by any page of the origin.
        const handoff = params.get('handoff');
        if (!handoff) {
            showMissingHandoffError(['This window has no game to play.', 'Open the game again from the Play tab.']);
            return;
        }
        preloadRuntime();
        const bc = new BroadcastChannel(`quest-play-local:${handoff}`);
        bc.postMessage({ type: 'ready' });
        // Covers the case where nothing ever answers — see
        // showLocalHandoffTimeoutError. 8s comfortably covers a normal
        // same-tick reply; DOMContentLoaded hasn't necessarily fired yet
        // when this timer is *set*, but it always has by the time it fires.
        const timeoutId = window.setTimeout(() => {
            bc.onmessage = null;
            bc.close();
            showLocalHandoffTimeoutError();
        }, 8000);
        bc.onmessage = async ({ data }) => {
            if (data.type === 'game') {
                window.clearTimeout(timeoutId);
                // Not closed (unlike the timeout branch above) — startGame
                // reassigns bc.onmessage itself to keep answering
                // 'resource-response' messages for the rest of the session.
                bc.onmessage = null;
                // A raw .aslx picked straight from the Play tab is an
                // author's own in-progress source file (unlike a packaged
                // .quest/.asl/.cas), so treat it like an editor preview for
                // Debug purposes — but only that, via the separate
                // allowDebug flag: Save/Restart still behave as a normal
                // play session (isPreview stays false) since a real save is
                // still wanted here.
                const allowDebug = isAslxGameFile(data.filename);
                gameFromPickedFiles = !!data.picked;
                await startGame(data.bytes, data.filename, bc, null, false, null, null, data.adjacentFiles ?? null, allowDebug);
            }
        };
        return;
    }

    // `qv preview` (src/Cli/PreviewServer.cs): this page is served by qv on loopback, with the
    // author's game folder under game/. qv/game names the game file and every .aslx beside it
    // that it could include, like the Editor's listLibraryCandidates, so an <include ref> of the
    // author's own library resolves; resourceRoot makes its images, sounds and scripts load from
    // the folder. An .aslx is the author's work in progress, so Debug is on for it, as for
    // source=local. qv/events sends 'reload' when a file in the folder changes, and the page
    // reloads to play the edited game from the start.
    if (params.get('source') === 'qv') {
        preloadRuntime();
        const gamePromise = (async () => {
            const infoResponse = await fetch('qv/game', { cache: 'no-store' });
            if (!infoResponse.ok) throw new Error(`qv/game: HTTP ${infoResponse.status}`);
            const { file, libraries } = await infoResponse.json();
            const fetchFile = async (name) => {
                const response = await fetch('game/' + encodeURIComponent(name), { cache: 'no-store' });
                if (!response.ok) {
                    const err = new Error(`HTTP ${response.status}`);
                    err.status = response.status;
                    throw err;
                }
                return new Uint8Array(await response.arrayBuffer());
            };
            const adjacentFiles = {};
            for (const library of libraries ?? []) adjacentFiles[library] = await fetchFile(library);
            return { bytes: await fetchFile(file), filename: file, adjacentFiles };
        })();
        resourceRoot = 'game/';

        reloadWhenQvSaysSo();

        whenPageParsed(async () => {
            showLoading();
            try {
                const { bytes, filename, adjacentFiles } = await gamePromise;
                await startGame(bytes, filename, null, null, false, null, null, adjacentFiles,
                    isAslxGameFile(filename));
            } catch (err) {
                showError('qv/game', false, err);
            }
        });
        return;
    }

    const id = params.get('id');
    // A URL-supplied game always wins over the configured default, so authors
    // testing/sharing a specific ?url= link aren't stuck on their own game.
    const gameUrl = params.get('url') || window.QuestVivaConfig?.defaultGameUrl;

    if (id) {
        // Start API fetch immediately; wire DOM once it's ready. The runtime
        // download runs alongside it rather than behind it — the API response
        // and the game file it points at are what used to gate it.
        preloadRuntime();
        let resolvedSourceUrl = null;
        const apiRoot = window.QuestVivaConfig?.textAdventuresApiRoot
            ?? 'https://textadventures.co.uk/api/';
        progressUrl = `${apiRoot}gameprogress/${encodeURIComponent(id)}`;
        const gamePromise = (async () => {
            const apiResponse = await fetch(`${apiRoot}game/${id}?${clientInfoParams()}`);
            markLoad('api');
            if (!apiResponse.ok) {
                const err = new Error(`API: HTTP ${apiResponse.status}`);
                err.status = apiResponse.status;
                err.fromGameApi = true;
                throw err;
            }
            const { sourceGameUrl, resourceRoot: resRoot, name, author, cover } = await apiResponse.json();
            showGameInfo({ name, author, cover });
            resolvedSourceUrl = sourceGameUrl;
            resourceRoot = resRoot || null;
            const { bytes, filename } = await fetchGameBytes(sourceGameUrl);
            markLoad('gameBytes');
            gameSizeBytes = bytes.length;
            // textadventures.co.uk puts a Quest 4 game's own libraries in its resource folder
            const adjacentFiles = await fetchAslLibraries(bytes, filename, resourceRoot);
            return { bytes, filename, adjacentFiles };
        })();

        whenPageParsed(async () => {
            showLoading();
            try {
                const { bytes, filename, adjacentFiles } = await gamePromise;
                await startGame(bytes, filename, null, id, false, null, null, adjacentFiles);
            } catch (err) {
                showError(resolvedSourceUrl, false, err);
                reportProgress('failed', err?.message ?? String(err));
            }
        });
        return;
    }

    if (gameUrl) {
        // Start fetch immediately; wire DOM once it's ready.
        // Resolved against the page's own address, not a <base href>, so a page whose base points
        // at the player's CDN copy (the docs' demo page, like PlayerExport's single file) can
        // name a game on its own site as /examples/doors.aslx.
        let absoluteGameUrl = gameUrl;
        try { absoluteGameUrl = new URL(gameUrl, window.location.href).href; } catch { /* fetch reports it */ }
        if (!isQv7GameFile(absoluteGameUrl.split(/[?#]/)[0])) preloadRuntime();
        const gamePromise = (async () => {
            const fetched = await fetchGameBytes(absoluteGameUrl);
            if (!isZipFile(fetched.filename)) return fetched;
            zipBytes = fetched.bytes;
            return openZippedGame(fetched.bytes);
        })();

        whenPageParsed(async () => {
            showLoading();
            try {
                const { bytes, filename, finalUrl, adjacentFiles: zippedFiles, resourceUrl } = await gamePromise;
                // Images, sounds and scripts the game asks the player for (GetFileURL, picture,
                // play sound, its <javascript> files) load from beside the game, wherever a
                // redirect took it, as they would for a game opened from a folder. A .quest
                // package's own resources still come from the package (the bridge's GetUrlAsync
                // asks the game first), so this only reaches files it doesn't have. A stylesheet
                // the game adds itself, or an <img> written into its text, still resolves against
                // the page. A game from a .zip gets them from the zip instead.
                if (resourceUrl) zipResourceUrl = resourceUrl;
                else try { resourceRoot = new URL('.', finalUrl).href; } catch { /* as above */ }
                const adjacentFiles = zippedFiles ?? await fetchAslLibraries(bytes, filename, resourceRoot);
                // An .aslx is an author's source file, so Debug is on for it as for source=local
                // and source=qv; a published .quest, .asl or .cas gets none. An embedded player
                // is a reader's example, not the author's work in progress, so it gets none either.
                await startGame(bytes, filename, null, null, false, null, null, adjacentFiles,
                    isAslxGameFile(filename) && !embedded);
            } catch (err) {
                showError(gameUrl, false, err);
            }
        });
        return;
    }

    // No game specified — show start screen and wire up controls.
    whenPageParsed(wireStartScreen);
}
