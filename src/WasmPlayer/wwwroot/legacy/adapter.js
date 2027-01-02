// The legacy UI's side of the player-UI adapter: everything wasm-player.js (the host) asks of
// whichever UI a game is playing on, typed as PlayerUiAdapter in ../../ui-v2/src/adapter.ts. The
// host loads this bundle only for games that get the legacy UI (see preparePlayerUi in
// wasm-player.js) and calls the UI only through this object.
//
// Each engine call is passed straight to the legacy global of the same name, looked up when it's
// called, so anything that wraps or replaces those globals (questui.js, or a game's own
// JavaScript) still sees it, exactly as when the host called them directly.

window.QuestPlayerUis = window.QuestPlayerUis || {};

// A Preview's Replay to here notice (addReplayNotice), the same in both UIs (see ui-v2's main.ts).
const REPLAY_NOTICE_STYLE = "margin: 0.5em 0; padding: 0.25em 0.75em; border-left: 3px solid #d97706; "
    + "background: rgba(217, 119, 6, 0.12); font-style: italic;";

window.QuestPlayerUis.legacy = {
    // Engine calls (WasmPlayerBridge's JSImports).
    addTextAndScroll: (html) => addTextAndScroll(html),
    createNewDiv: (alignment) => createNewDiv(alignment),
    bindMenu: (linkId, verbs, text, elementId) => bindMenu(linkId, verbs, text, elementId),
    showMenu: (caption, options, allowCancel) => showMenu(caption, options, allowCancel),
    showQuestion: (caption) => showQuestion(caption),
    beginWait: () => beginWait(),
    setTurnPending: (pending) => setTurnPending(pending),
    beginPause: (ms) => beginPause(ms),
    updateLocation: (location) => updateLocation(location),
    setGameName: (name) => setGameName(name),
    clearScreen: () => clearScreen(),
    panesVisible: (visible) => panesVisible(visible),
    updateStatus: (text) => updateStatus(text),
    setBackground: (colour) => setBackground(colour),
    setForeground: (colour) => setForeground(colour),
    updateList: (listName, items) => updateList(listName, items),
    updatePaneList: (paneId, items) => window.updatePaneList?.(paneId, items),
    updateCompass: (data) => updateCompass(data),
    updateObjectLinks: (verbs) => updateObjectLinks(verbs),
    gameFinished: () => gameFinished(),
    requestNextTimerTick: (seconds) => requestNextTimerTick(seconds),
    uiShow: (element) => uiShow(element),
    uiHide: (element) => uiHide(element),
    setCompassDirections: (directions) => setCompassDirections(directions),
    setInterfaceString: (name, text) => setInterfaceString(name, text),
    setPanelContents: (html) => setPanelContents(html),
    loadHtml: (html) => loadHtml(html),
    markScrollPosition: () => markScrollPosition(),
    scrollToEnd: () => scrollToEnd(),
    // Legacy scrolls to a timer's output as Quest 5 did: to the start of the last command's turn.
    beginTick() {},
    endTick() {},
    requestSave: () => saveGame(),
    // Only QV7 games send their interface settings as data, and they always play on v2.
    applyInterface: () => {},

    // Lifecycle.
    async start() {
        await setupPaperJs();
        initPlayerUI();
    },
    resetOutput: () => resetGameOutput(),
    // Stops player.js's 1-second interval from ever starting.
    useManualClock() {
        window.startTimer = () => {};
    },
    stopClock: () => stopTimer(),

    // Saving.
    getOutputHtml: () => $("#divOutput").html(),
    getLocation: () => $("#location").text().trim(),
    getOutputElement: () => document.getElementById("divOutput"),
    gameSaved() {
        addText(`<span data-qv-save-notice>${window.WebPlayer?.chromeStrings?.GameSaved ?? "Game saved."}<br></span>`);
    },
    addSaveNotice() {
        // Added here, not with addText, which a game can replace (a typewriter effect, say) with
        // one that adds the text later, or not at all.
        if (getCurrentDiv() == null) createNewDiv("left");
        const notice = $("<span data-qv-save-notice></span>").appendTo(getCurrentDiv())[0];
        return (html) => {
            if (!notice) return;
            notice.innerHTML = html;
            writeToTranscript(html);
        };
    },
    addReplayNotice(text) {
        if (getCurrentDiv() == null) createNewDiv("left");
        $("<div class=\"qv-replay-notice\" role=\"note\"></div>")
            .attr("style", REPLAY_NOTICE_STYLE)
            .text(text)
            .appendTo(getCurrentDiv());
        scrollToEnd();
    },
    clearUnsavedProgress: () => clearUnsavedProgress(),
    markUnsavedProgress: () => markUnsavedProgress(),
    setCanSave(value) {
        canSave = value;
    },

    // The host's wait, pause and sound plumbing.
    waitEnded: () => waitEnded(),
    pauseEnded: () => pauseEnded(),
    dismissPrompt() {
        if (_waitMode) {
            _waitMode = false;
            $("#endWaitLink").hide();
            waitEnded();
        }
        if (_pauseMode) {
            // Its timer finds _pauseMode false, and so sends nothing.
            _pauseMode = false;
            pauseEnded();
        }
        dismissDialogs();
    },
    // A synchronous sound holds the turn like a wait: hide the command bar until it ends.
    // Returns whether to show it again afterwards. Counts a pause whose restore is still pending
    // as visible - see _pauseRestorePending - or the bar would stay hidden for good.
    beginSoundWait() {
        const showCommandBar = isElementVisible("#txtCommandDiv") || _pauseRestorePending;
        _waitingForSoundToFinish = true;
        $("#txtCommandDiv").hide();
        return showCommandBar;
    },
    endSoundWait(showCommandBar) {
        _waitingForSoundToFinish = false;
        window.setTimeout(async function () {
            if (showCommandBar) $("#txtCommandDiv").show();
            await WebPlayer.uiEndWait();
        }, 100);
    },

    rememberImageSize: (url, width, height) => rememberImageSize(url, width, height),
    setAnimateScroll(value) {
        _animateScroll = value;
    },
};

// The map: paper.js on a canvas, running grid.js as PaperScript. Set up afresh for each game and
// restart, since each one swaps in new markup.
async function setupPaperJs() {
    if (!window.paper) return;
    const canvas = document.createElement('canvas');
    canvas.id = 'gridCanvas';
    canvas.width = 700;
    canvas.height = 300;
    canvas.style.display = 'none';
    document.body.appendChild(canvas);
    paper.setup(canvas);
    const code = await fetch(versioned('legacy/grid.js')).then(r => r.text());
    paper.PaperScript.evaluate(code, paper);
}
