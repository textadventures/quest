// The player's side of a QV7 game (docs/qv7/README.md, Engine in TypeScript): starts, loads and
// restarts one on the TypeScript engine in src/qv7, in the v2 UI, with no .NET runtime.
//
// scripts/build-qv7.mjs bundles this with the engine into wwwroot/qv7/qv7-player.js, which
// wasm-player.js imports the first time it's given a .qvg (playQv7Game there). It's a separate
// file so that QV7 work and 6.x work on the host rarely touch the same lines.
//
// wasm-player.js is a classic script, so its top-level names are in scope here, and this uses them
// directly: playerUi, preparePlayerUi, WebPlayer, the Saves dialog's functions and so on. Nothing
// checks that they exist, so after merging main, run the qv7-* specs in tests/e2e/wasmplayer.
//
// The host drives the .NET engine through Bridge. A QV7 game puts an object of the same shape
// there (bridgeFor), with what the host calls for a game that isn't an editor Preview, so commands,
// saving and the bug report need nothing of their own in wasm-player.js.

import { QvSession } from '../../qv7/src/browser.ts';

// The engine writes to whichever adapter is current: preparePlayerUi sets it.
const ui = {
    addTextAndScroll: (html) => playerUi.addTextAndScroll(html),
    gameFinished: () => playerUi.gameFinished(),
    // The panes, as the .NET engine's bridge sends them (WasmPlayerBridge's JsUpdateList etc.).
    updateList: (listName, items) => playerUi.updateList(listName, items),
    updateCompass: (data) => {
        window.QuestGamepad?.updateCompass(data);
        playerUi.updateCompass(data);
    },
    updateObjectLinks: (verbs) => playerUi.updateObjectLinks(verbs),
    updateLocation: (text) => playerUi.updateLocation(text),
    updateStatus: (text) => playerUi.updateStatus(text),
    applyInterface: (settings) => playerUi.applyInterface(settings),
    requestNextTimerTick: (seconds) => whenClockRuns(() => playerUi.requestNextTimerTick(seconds)),
};

function bridgeFor(session) {
    let saveBytes = null;
    return {
        // A turn runs synchronously on the engine, so it's over when input() returns.
        // tickCount is the seconds since the last command or tick.
        SendCommand(command, tickCount) {
            try {
                session.input(command, tickCount);
            } catch (err) {
                canSendCommand = true; // an engine bug: leave the player able to save or go on
                throw err;
            }
        },
        // No events yet: Core has none.
        SendEvent() {},
        Tick(seconds) { session.tick(seconds); },
        // A .qvsave's bytes, which GameSaver keeps as it does a 6.x game's save.
        PrepareSaveGame(html) { saveBytes = session.save(html); },
        GetSaveGameBytes: () => saveBytes,
        GetSaveRefusal: () => null,
        GetGameIfid: () => session.gameId,
        GetPlayerVersion: () => `${window.QuestVivaVersion || 'dev'} (QV7 engine)`,
        GetRandomSeed: () => session.seed,
        GetRecentErrorCount: () => 0,
        GetCommandWord: () => '',
    };
}

function escapeHtml(text) {
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// A fresh session for the game's package, not started. ?seed= fixes the random numbers, as for
// a 6.x game; otherwise they're random.
async function newSession(gameBytes) {
    const seed = Number.parseInt(new URLSearchParams(window.location.search).get('seed') ?? '', 10);
    return QvSession.load(gameBytes, ui, Number.isInteger(seed) ? seed : undefined);
}

// Shows a session in a fresh copy of the v2 UI and wires the host to it, as Initialise and Begin
// do for a 6.x game. With output (a loaded save's transcript), shows that and carries on from the
// save; otherwise starts the game. notice, if given, is shown first: why a save didn't load.
async function show(session, output, restarting, notice = null) {
    restartingPlayerUi = restarting;
    try {
        await preparePlayerUi('v2');
    } finally {
        restartingPlayerUi = false;
    }
    Bridge = bridgeFor(session);
    currentGameName = session.title;
    playerUi.setGameName(session.title);
    showGameInfo({ name: session.title });

    WebPlayer.onSaveClick = () => openSavesDialog('manage');
    WebPlayer.onGameSaved = () => { stepsSinceSave = 0; };
    await WebPlayer.initUI();
    WebPlayer.setCanSave(true);
    WebPlayer.setCanDebug(false);
    // A fresh UI starts mid-turn, with Save disabled, until the engine says it's between turns.
    // The .NET engine does that with setTurnPending. A QV7 turn runs synchronously, and its parser
    // question is saved as state, so it is always between turns here.
    turnPending = false;
    playerUi.setTurnPending(false);
    wireTranscriptsButton();
    resetBugReportSteps(output !== null);

    if (notice) playerUi.addTextAndScroll(`<span class="qv-error" style="color: #c00">${escapeHtml(notice)}</span><br/><br/>`);
    if (output !== null) {
        playerUi.loadHtml(output);
        // A fresh copy of the UI: the interface settings, panes, location and status go again.
        session.refreshInterface();
        if (session.finished) playerUi.gameFinished();
    } else {
        session.start();
    }
    canSendCommand = true;

    // For tests: the engine session, and how long a list of commands takes in this browser.
    window.QuestVivaTest = {
        engine: 'qv',
        session,
        timeCommands(commands) {
            const start = performance.now();
            for (const c of commands) session.input(c);
            return performance.now() - start;
        },
    };
}

/** Starts the game at boot, from a save if the player chose one. Returns whether it started. */
export async function start(gameBytes, saveBytes = null) {
    window.QuestGamepad?.reset();
    let session;
    try {
        session = await newSession(gameBytes);
    } catch (err) {
        const errors = err?.errors ?? [err?.message ?? String(err)];
        console.error('[Quest] Failed to load game', errors);
        showGameLoadError(errors, true, gameFromPickedFiles);
        reportProgress('failed', errors.join(' '));
        return false;
    }
    markLoad('runtimeReady');
    markLoad('initialised');
    // If the save can't be loaded (decision 1 in docs/qv7/language.md), the game starts from the
    // beginning and says why.
    let output = null;
    let notice = null;
    if (saveBytes) {
        const result = session.loadSave(saveBytes);
        if (result.ok) output = result.output;
        else notice = result.message;
    }
    await show(session, output, false, notice);
    markLoad('begun');
    bootStartScreenEl?.remove();
    bootStartScreenEl = null;
    reportProgress('started');
    return true;
}

/**
 * Load (saveBytes) or Start from the beginning (null): a new session from the game's package, so
 * nothing of the old game is left. The save is checked before the Saves dialog closes, so if it
 * can't be loaded the dialog stays open and says why. Returns whether the game started.
 */
export async function restart(saveBytes) {
    let session;
    try {
        session = await newSession(originalGameBytes);
    } catch (err) {
        showSavesError(`Failed to load. ${err?.message ?? err}`);
        return false;
    }
    let output = null;
    if (saveBytes) {
        const result = session.loadSave(saveBytes);
        if (!result.ok) {
            showSavesError(result.message);
            return false;
        }
        output = result.output;
    }
    hideSavesError();
    document.getElementById('qv-saves')?.close();
    await show(session, output, true);
    return true;
}
