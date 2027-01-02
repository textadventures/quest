// The player-UI adapter: everything wasm-player.js (the host) asks of whichever UI a game is
// playing on. Each UI registers one as window.QuestPlayerUis[name], and the host calls the UI
// only through it (see preparePlayerUi in wasm-player.js). legacy/adapter.js is the other
// implementation.
//
// This is internal, not part of the 610 UI contract: games never call it, so it can change
// whenever the host and both UIs change with it.

/** One item of an inventory or places-and-objects list, as WasmPlayerBridge serialises it. */
export type ListItems = Record<string, string>;

export interface PlayerUiAdapter {
    // ── Engine calls: WasmPlayerBridge's JSImports, passed on by wasm-player.js ──

    addTextAndScroll(html: string): void;
    createNewDiv(alignment: string): void;
    bindMenu(linkId: string, verbs: string, text: string, elementId: string): void;
    /** A pre-600 game's ShowMenu dialog. Options map each value to its caption. */
    showMenu(caption: string, options: Record<string, string>, allowCancel: boolean): void;
    showQuestion(caption: string): void;
    beginWait(): void;
    /** Whether the engine is suspended mid-turn (wait, menu, question, pause), so can't save. */
    setTurnPending(pending: boolean): void;
    beginPause(ms: number): void;
    updateLocation(location: string): void;
    setGameName(name: string): void;
    clearScreen(): void;
    panesVisible(visible: boolean): void;
    updateStatus(text: string): void;
    setBackground(colour: string): void;
    setForeground(colour: string): void;
    updateList(listName: string, items: ListItems): void;
    /** The objects in one of the game's own object panes (AddObjectPane), as updateList's items. */
    updatePaneList(paneId: string, items: ListItems): void;
    updateCompass(data: string): void;
    updateObjectLinks(verbs: Record<string, string>): void;
    gameFinished(): void;
    requestNextTimerTick(seconds: number): void;
    /** `request (Show, …)`: "#gamePanes", "#location" or "#txtCommandDiv". */
    uiShow(element: string): void;
    uiHide(element: string): void;
    setCompassDirections(directions: string[]): void;
    setInterfaceString(name: string, text: string): void;
    setPanelContents(html: string): void;
    /** Restores a save's transcript, as getOutputHtml returned it. */
    loadHtml(html: string): void;
    markScrollPosition(): void;
    scrollToEnd(): void;
    /** Around a timer tick: v2 scrolls to a tick's output only if the player is at the end. */
    beginTick(): void;
    endTick(): void;
    requestSave(): void;
    /**
     * A QV7 game's interface settings, as data, for the UI to show its own way (an
     * QV7 game has no InitInterface calling QuestUI). See ui-v2/src/interface-settings.ts.
     */
    applyInterface(settings: Record<string, unknown>): void;

    // ── Lifecycle ──

    /** Once the game has loaded and its scripts have run, before the engine's Begin(). */
    start(): void | Promise<void>;
    /** A restart or load is swapping in fresh markup: drop output state kept outside it. */
    resetOutput(): void;
    /** ?clock=manual (a test hook): never start the timer, so time only moves when a test says. */
    useManualClock(): void;
    /** Stops the clock until the engine next asks for a tick: a Preview's Replay to here runs on recorded time. */
    stopClock(): void;

    // ── Saving ──

    getOutputHtml(): string;
    /** The location bar's text, for the Save/Load dialog to show beside a save. Empty when there's none. */
    getLocation(): string;
    /** The element the game's output is added to, for a game controller's "read it again". */
    getOutputElement(): HTMLElement | null;
    /**
     * Shows "Game saved.", once the save has been made. The message goes in an element marked
     * data-qv-save-notice, which GameSaver leaves out of the saved transcript. GameSaver looks
     * after the unsaved-progress flag itself.
     */
    gameSaved(): void;
    /**
     * Keeps the place in the output for the notice of a save the game's script asked for (request
     * (RequestSave)), which is only made once the turn is over: an empty element marked
     * data-qv-save-notice. Returns a function that fills it in with `html` once the save has
     * succeeded or failed, so "Game saved." is only shown for a save that was made (#3246).
     * Leaves the unsaved-progress flag alone.
     */
    addSaveNotice(): (html: string) => void;
    /**
     * A Preview's Replay to here found the first turn whose output differs from when it was played,
     * or a step it couldn't replay: adds a notice saying so, as plain text, after that turn's output.
     */
    addReplayNotice(text: string): void;
    clearUnsavedProgress(): void;
    /** Sets the unsaved-progress flag again, after a save that failed. */
    markUnsavedProgress(): void;
    setCanSave(value: boolean): void;

    // ── The host's wait, pause and sound plumbing ──

    /** The engine has resumed after a wait and reached its next stopping point. */
    waitEnded(): void;
    pauseEnded(): void;
    /**
     * A debugger walkthrough has taken over the wait, pause, menu or question on screen and
     * answers it itself: put it away without answering it, and bring the command bar back.
     */
    dismissPrompt(): void;
    /** A synchronous sound holds the turn: returns whether to show the command bar after it. */
    beginSoundWait(): boolean;
    endSoundWait(showCommandBar: boolean): void;

    rememberImageSize(url: string, width: number, height: number): void;
    /** False while a walkthrough fast-forwards: jump straight to the end instead. */
    setAnimateScroll(value: boolean): void;
}
