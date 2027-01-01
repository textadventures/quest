import { writable, get } from "svelte/store";
import { zipSync } from "fflate";
import { PUBLIC_WASM_PLAYER_URL, PUBLIC_APPSHELL_VERSION } from "$app/env/public";
import { loadWasm } from "./wasm";
import type { WasmBridge } from "./wasm";
import { isLibraryAslxContent, isLibraryFilename, type AssetInfo, type FileAdapter, type SaveAsResult } from "./filesystem/types";
import { sameBytes } from "./filesystem/disk-state";
import { isElectron } from "./runtime";
import {
    LocalDraftAdapter, shouldShowBackupReminder, markBackupReminderResolved, markDraftBackedUp, getDraftNeedsBackup,
    backupZipName, isStoragePersisted, requestPersistentStorage,
} from "./filesystem/local-adapter";
import { triggerDownload } from "./filesystem/download";
import { withGuessedMimeType } from "./filesystem/mime";
import { savePublishTarget, type PublishTarget } from "./publish-target";
import { confirmDialog, chooseDialog } from "./confirm";
import { showToast } from "./toast";
import { setPreviewTarget } from "./preview-target-store";
import { t, tPlural, locale } from "./i18n";
import type { MapData } from "./map";
import { loadMapOpen, mapOpenByDefault, saveMapOpen } from "./map-open-store";
import { newHandoffToken } from "./handoff-token";
import { readReplayRecord, walkthroughLines } from "./walkthrough-steps";
import type { TreeNode, EditorDataResponse, ScriptBlockData, ScriptCommandCategoriesData, ExpressionTemplateData, ExpressionTemplate, FullAttributeData, ExitsData, VerbInfo, ExpressionFunctionInfo, TextProcessorCommand, FeatureLeftover, CheckProblem, OrderedListItem } from "./types";

// fromPreview: the walkthrough is the Preview pane's Save as walkthrough, with these steps and seed
// (-1 for the parent's).
// inParent: the menu item named the parent ("Add Room in ..."), so a room defaults to going there.
export type AddElementModalState = { type: "room" | "object" | "page" | "function" | "timer" | "walkthrough" | "template" | "dynamictemplate" | "type"; parent: string | null; folder: string | null; inParent?: boolean; fromPreview?: { steps: string[]; seed: number } } | null;

let _bridge: WasmBridge | null = null;
let _adapter: FileAdapter | null = null;
let _loadedGameId: string | null = null;

// The <gameid> of the currently-loaded game (stable per game, unlike element
// names — the root element is always called "game"), or null for legacy games
// that predate the field. Set on openGame() / rekeyIfGameIdChanged(). Used to
// key per-game UI state such as the tree's expansion state (tree-state.ts).
export function getCurrentGameId(): string | null {
    return _loadedGameId;
}

export const isLoaded = writable(false);
export const loadingStatus = writable<string | null>(null);
export const addElementModal = writable<AddElementModalState>(null);
// Gamebook games are flat "pages" with no rooms/objects/verbs/exits — set once
// per load from EditorController.EditorStyle (see openGame()) and used to swap
// wording/affordances in the tree, toolbar and advanced-adders panel.
export const isGamebook = writable(false);

export function openAddModal(type: "room" | "object" | "page" | "function" | "timer" | "walkthrough" | "template" | "dynamictemplate" | "type", parent: string | null, folder: string | null = null, inParent = false) {
    addElementModal.set({ type, parent, folder, inParent });
}
// A Javascript element's src (the file it points to) can't be changed after creation — see
// PropertyEditor's "lockedAfterCreate" handling — so unlike the other adders above, creating one
// needs an up-front modal that gets a filename (existing/uploaded/new-blank) before the element
// ever exists, rather than creating an empty element and letting the properties panel fill it in.
export const addJavascriptModalOpen = writable(false);
export function openAddJavascriptModal() {
    addJavascriptModalOpen.set(true);
}
// An Included Library's filename can't be changed after creation either (same
// lockedaftercreate as Javascript's src — see CoreEditorIncludedLibrary.aslx) and, unlike
// Javascript, it can *only* ever point at an existing/uploaded file (a blank .aslx isn't a
// useful library), so its adder is the same up-front-modal shape but without JS's "type a
// new name to create a blank one" affordance.
export const addLibraryModalOpen = writable(false);
export function openAddLibraryModal() {
    addLibraryModalOpen.set(true);
}
// Holds the key of the element currently being moved, or null when the modal is closed.
export const moveElementModal = writable<string | null>(null);
export function openMoveModal(key: string) {
    moveElementModal.set(key);
}
// Holds the key of the Function currently being assigned a folder, or null when closed.
export const moveToFolderModal = writable<string | null>(null);
export function openMoveToFolderModal(key: string) {
    moveToFolderModal.set(key);
}
export const gameFilename = writable<string | null>(null);
export const canSaveAs = writable(false);
export const canBackup = writable(false);
// The gameid of the local draft that's open, or null when the game isn't a local draft. The edit
// page holds a Web Lock for it (draft-lock.ts), and the file-changed banner talks about another
// tab instead of another program.
export const openDraftGameId = writable<string | null>(null);
// The backup reminder for a local draft: a card at the foot of the tree (BackupReminderCard),
// or, while the tree isn't shown, a download icon on the toolbar's "Saved" chip.
export const showBackupReminder = writable(false);
// Whether a local draft has changes no backup has (draftNeedsBackup): the toolbar's "Saved" chip
// then says so, and the edit page can warn before the tab closes (backup-warning-store.ts).
// Always false for a game that isn't a local draft, since that's already a file of its own.
export const needsBackup = writable(false);
async function refreshNeedsBackup(): Promise<void> {
    const adapter = _adapter;
    const value = adapter instanceof LocalDraftAdapter ? await getDraftNeedsBackup(adapter.gameId) : false;
    if (_adapter === adapter) needsBackup.set(value);
}
// Whether the tree is on screen: not on a phone while the properties pane is up, nor while Code
// View has taken over the workspace. Set by the edit page, read by the toolbar.
export const treePanelVisible = writable(true);
// Set by the "Saved" chip's download icon: the edit page brings the tree back, and the reminder
// card focuses its download button once it's on screen, then clears this.
export const backupReminderFocusPending = writable(false);
export function revealBackupReminder() {
    backupReminderFocusPending.set(true);
}
// Whether the browser has agreed to keep this site's storage. Checked when a draft opens, and
// again when the reminder card asks for it; the reminder comes back less often when it's kept.
let _storagePersisted = false;
export async function requestStoragePersistence(): Promise<void> {
    if (_storagePersisted) return;
    _storagePersisted = await requestPersistentStorage();
}
// Set when an Included Library is added or removed: like Quest 5's desktop editor, a
// library's own <editor>-defined panes are only picked up by EditorController.Initialise()
// at load time (neither CreateNewIncludedLibrary nor DeleteElement re-run it), so pane
// changes won't show up until reload.
export const showLibraryReloadBanner = writable(false);
export function dismissLibraryReloadBanner() {
    showLibraryReloadBanner.set(false);
}

// Following changes made to the open game outside the editor, such as by an AI agent or a text
// editor (issue #2922). checkForExternalChanges() looks when Electron's watcher reports a change
// (ipc/file-watch.ts), when the window gets the focus, and on a timer in the browser, where File
// System Access can't watch a file; doPersist() also looks before every save. With nothing
// unsaved, the editor reloads by itself and keeps the author's place (reloadInPlace). Otherwise
// it stops saving and asks, through FileChangedExternallyBanner.svelte.

// True once the game file was found changed on disk while there were unsaved edits here, or
// changed into something that can't be loaded (externalChangeError). Autosave and Save then
// write nothing, so the editor's copy can't silently replace the other change, until the author
// picks one: reloadGameFromDisk() ("Use the changed file") or keepMyChanges().
export const savesHeld = writable(false);
// Why the changed file couldn't be loaded, while savesHeld. The editor keeps showing the game as
// it was, and loads the file once it changes again into something that does load.
export const externalChangeError = writable<string | null>(null);
// True when the game file was deleted, or moved or renamed away, while open. Saves are held so
// they don't quietly put it back; "Save it again" (keepMyChanges) does that on purpose.
export const gameFileMissing = writable(false);

function resetDiskNotices(): void {
    savesHeld.set(false);
    externalChangeError.set(null);
    gameFileMissing.set(false);
}

// Set when the open game was last saved by an older Quest version: the editor saves every game as
// WorldModel.EditorSaveVersion, which those versions can't open (see UpgradeBanner.svelte).
// originalBytes is the file as it was loaded, so the author can still download it after an
// autosave has upgraded the copy in storage.
export type UpgradeNotice = { fromVersion: number; originalBytes: Uint8Array; filename: string };
export const upgradeNotice = writable<UpgradeNotice | null>(null);
let _upgradeNoticeDismissed = false;

export function dismissUpgradeNotice() {
    upgradeNotice.set(null);
    _upgradeNoticeDismissed = true;
}

export function downloadOriginalGame() {
    const notice = get(upgradeNotice);
    if (!notice) return;
    const stem = notice.filename.replace(/\.aslx$/i, "");
    triggerDownload(notice.originalBytes, `${stem}.v${notice.fromVersion}.aslx`);
    dismissUpgradeNotice();
}

// Set when the game's own code relies on the legacy player UI, which doesn't work on the
// interface it would otherwise play on (see LegacyUiDetector.cs). Unlike upgradeNotice it can
// apply to a game already saved at the current version: a 6.1 beta can have saved one.
export type LegacyUiHack = { source: string; detail: string };
export const legacyUiHacks = writable<LegacyUiHack[]>([]);
let _legacyUiNoticeDismissed = false;

export function dismissLegacyUiNotice() {
    legacyUiHacks.set([]);
    _legacyUiNoticeDismissed = true;
}

export function keepClassicInterface(gameKey: string) {
    setAttribute(gameKey, "classicinterface", "checkbox", "true");
    dismissLegacyUiNotice();
}

async function refreshLegacyUiHacks(adapter: FileAdapter): Promise<void> {
    if (!_bridge || _legacyUiNoticeDismissed) return;
    const files: Record<string, string> = {};
    for (const key of JSON.parse(_bridge.GetOwnJavascriptFiles()) as string[]) {
        const blob = await adapter.getAsset(key);
        if (blob) files[key] = await blob.text();
    }
    legacyUiHacks.set(JSON.parse(_bridge.GetLegacyUiHacks(JSON.stringify(files))));
}

export const treeNodes = writable<TreeNode[]>([]);
export const showLibraryElements = writable(false);
export const selectedKey = writable<string | null>(null);
export const selectedData = writable<EditorDataResponse | null>(null);
export const fullAttributeData = writable<FullAttributeData | null>(null);
export const canUndo = writable(false);
export const canRedo = writable(false);
// Selection history stack (Back/Forward), independent of Quest's own model undo/redo above —
// this just remembers which elements you've clicked through in the tree, like browser history.
let _navHistory: string[] = [];
let _navIndex = -1;
let _suppressHistoryPush = false;
export const canGoBack = writable(false);
export const canGoForward = writable(false);
function updateNavFlags() {
    canGoBack.set(_navIndex > 0);
    canGoForward.set(_navIndex >= 0 && _navIndex < _navHistory.length - 1);
}
// Called once a game (or a freshly reloaded model, see setGameXml) has already selected its
// root node via selectNode() — collapses whatever that call pushed down to a single starting
// entry, so Back/Forward don't reach across into the previous game/reload.
function resetNavHistory(currentKey: string | null) {
    _navHistory = currentKey ? [currentKey] : [];
    _navIndex = _navHistory.length - 1;
    updateNavFlags();
}
export async function navigateBack() {
    if (_navIndex <= 0) return;
    _navIndex--;
    _suppressHistoryPush = true;
    try { await selectNode(_navHistory[_navIndex]); } finally { _suppressHistoryPush = false; }
    updateNavFlags();
}
export async function navigateForward() {
    if (_navIndex >= _navHistory.length - 1) return;
    _navIndex++;
    _suppressHistoryPush = true;
    try { await selectNode(_navHistory[_navIndex]); } finally { _suppressHistoryPush = false; }
    updateNavFlags();
}
export const isDirty = writable(false);
// True while a field somewhere in the editor has an in-progress, not-yet-committed
// edit (set on input, cleared on focusout via a delegated listener in
// edit/+page.svelte) — the underlying attribute only commits to the WASM bridge
// on change/blur, so isDirty alone stays false while typing. Doesn't trigger
// autosave itself (nothing has actually changed in the bridge yet), but the
// toolbar pill and the close-tab/switch-tab guards both treat it the same as
// isDirty, since saveGame() blurs the focused field first — which flushes any
// pending edit into the bridge — before checking real isDirty and persisting.
export const isEditingField = writable(false);
// Not reactive state, just a plain reference — the toolbar's "Unsaved" chip
// uses this to restore focus to whatever the author was typing in after a
// click-to-save, since that click itself steals focus onto the chip.
let _lastEditedElement: HTMLElement | null = null;
export function getLastEditedElement(): HTMLElement | null {
    return _lastEditedElement;
}
export function markFieldEditing(el?: HTMLElement) {
    if (el) _lastEditedElement = el;
    isEditingField.set(true);
}
export function clearFieldEditing() {
    isEditingField.set(false);
}
export const scriptVersion = writable(0);
export const scriptClipboardHasContent = writable(false);
export const assets = writable<AssetInfo[]>([]);
export const assetManagerOpen = writable(false);
export const publishModalOpen = writable(false);
export const codeViewPanelOpen = writable(false);
// Bumped by Toolbar's toggle button when the panel is already open, asking CodeViewPanel to
// attempt closing — rather than the toolbar forcing codeViewPanelOpen to false directly, which
// would silently discard any not-yet-applied raw XML edits.
export const codeViewCloseRequested = writable(0);

// Set by CodeViewPanel while it's open: applies its not-yet-applied raw XML edits, resolving false
// when they couldn't be (invalid XML — the panel shows why). Preview, Save, Save As, Backup and
// Publish call applyPendingCodeViewEdits() first, so they never silently act on the game as it was
// before what the author just typed. saveGame() itself deliberately doesn't: it also runs on tab
// hide and before navigating away, where reloading the whole game unasked would be a surprise.
let _codeViewApply: (() => Promise<boolean>) | null = null;

export function registerCodeViewApply(apply: () => Promise<boolean>): () => void {
    _codeViewApply = apply;
    return () => {
        if (_codeViewApply === apply) _codeViewApply = null;
    };
}

export function applyPendingCodeViewEdits(): Promise<boolean> {
    return _codeViewApply ? _codeViewApply() : Promise.resolve(true);
}

function refreshUndoRedo() {
    modelVersion.update(n => n + 1);
    canUndo.set(_bridge?.CanUndo() ?? false);
    canRedo.set(_bridge?.CanRedo() ?? false);
    const dirty = _bridge?.IsDirty() ?? false;
    isDirty.set(dirty);
    if (dirty) scheduleAutosave();
    schedulePreviewInterfaceSync();
}

// Set by openGame() whenever it returns false, so callers can show the actual reason (a missing
// library, invalid XML, ...) instead of a generic "Failed to load game file." — see Initialise's
// "ok"/"error:{message}" convention in WasmEditorBridge.cs.
export const lastOpenGameError = writable<string | null>(null);

// The raw bytes/filename openGame() was attempting to load when it last failed — set only in the
// failure branch below, cleared on the next successful load. This is what lets a failed load fall
// back to Safe Mode (SafeModeEditor.svelte) instead of a dead end: unlike WasmEditorBridge's own
// _controller (disposed on a failed Initialise — see its comments), the bytes that were handed to
// it are never otherwise kept anywhere once the call returns, so they have to be captured here.
export const lastFailedGameBytes = writable<Uint8Array | null>(null);
export const lastFailedGameFilename = writable<string | null>(null);

// An Included Library element only stores its filename (<include ref="lib.aslx"/>) — the
// library's actual content lives in the adapter's asset storage, not in the game bytes, so the
// engine can't resolve it on its own when (re)loading. AddLibraryModal only ever uploads
// .aslx files, so every asset with that extension is a candidate. Candidate discovery goes
// through listLibraryCandidates() rather than listAssets() — see its own comment on
// FileAdapter for why the two can't be the same list.
async function listLibraryCandidateFilenames(adapter: FileAdapter): Promise<string[]> {
    return adapter.listLibraryCandidates
        ? await adapter.listLibraryCandidates()
        : (await adapter.listAssets()).map(a => a.key).filter(key => isLibraryFilename(key));
}

async function resolveLibraryCandidateFiles(adapter: FileAdapter): Promise<Record<string, Uint8Array>> {
    const candidates = await listLibraryCandidateFilenames(adapter);
    const files: Record<string, Uint8Array> = {};
    for (const key of candidates) {
        const blob = await adapter.getAsset(key);
        if (!blob) continue;
        files[key] = new Uint8Array(await blob.arrayBuffer());
    }
    return files;
}

// SafeModeEditor's file-switcher list, and the names Add Library mustn't write a new library over
// (#3262): the same candidate .aslx files every (re)load already
// stages via resolveLibraryCandidateFiles above, exposed without fetching their bytes. Unlike
// CodeViewPanel's file list (derived from treeNodes' <include> elements), this works even when the
// game has never successfully parsed — it only depends on the adapter's own asset storage.
export async function listSafeModeLibraryFiles(): Promise<string[]> {
    if (!_adapter) return [];
    return listLibraryCandidateFilenames(_adapter);
}

// Stages resolveLibraryCandidateFiles()'s result into the WASM side (WasmEditorBridge.AddAdjacentFile)
// before Initialise/SetGameXml runs the load that needs them (see WorldModel.GetLibraryStream /
// GameData).
async function preloadAdjacentLibraryAssets(adapter: FileAdapter): Promise<void> {
    const files = await resolveLibraryCandidateFiles(adapter);
    _libraryBaseline = new Map(Object.entries(files));
    for (const [key, bytes] of Object.entries(files)) {
        _bridge!.AddAdjacentFile(key, bytes);
    }
}

export async function openGame(bytes: Uint8Array, filename: string, adapter: FileAdapter): Promise<boolean> {
    // A failed Initialise() below leaves WasmEditorBridge's own _controller null (see its
    // comments) — the WASM side has already discarded whatever was loaded before this call, so
    // if we *were* mid-session (reloadGame() re-opening the same game, or a switch to a
    // different game), there is no good "old" state left to keep showing. Remembered before the
    // reset below so the failure branch can tell a genuine first load (nothing to fall back to
    // anyway) apart from a failed re-open (stale tree/isLoaded=true would otherwise silently
    // point at a controller that no longer exists).
    const wasAlreadyLoaded = get(isLoaded);
    // Defensive reset: callers that switch games mid-session (Electron's menu
    // actions) already await saveGame() to flush the previous game first, so
    // this should always be a no-op in practice — but a leftover timer here
    // would otherwise fire against the wrong _bridge/_adapter below.
    cancelPendingAutosave();
    // A check's problems belong to the game they were found in.
    checkPanelOpen.set(false);
    checkProblems.set(null);
    walkthroughOutputs.set({});
    // A Preview that's still open is playing the game being closed, so it gets no more of
    // this one's interface changes (syncPreviewInterface). When it's another game, not this one
    // reloaded, the Preview's Restart plays the game it has, not the one opened now.
    _previewInterfaces.clear();
    if (adapter !== _adapter) {
        closePreviewTabLinks();
        _previewLink?.close();
        _previewLink = null;
        _paneLink = null;
        setPaneRecording(null);
        previewPane.set(null);
    }
    isSaving.set(false);
    saveError.set(null);
    lastOpenGameError.set(null);
    loadingStatus.set(t("editorStore.startingEditor"));
    _bridge = await loadWasm();
    // Re-opening the same game (reloadGame() and friends) keeps the notice and its original
    // bytes: by then an autosave may already have upgraded the copy being re-opened.
    if (adapter !== _adapter) {
        upgradeNotice.set(null);
        _upgradeNoticeDismissed = false;
        legacyUiHacks.set([]);
        _legacyUiNoticeDismissed = false;
    }
    _adapter = adapter;
    canSaveAs.set(adapter.canSaveAs);
    canBackup.set(adapter instanceof LocalDraftAdapter);
    openDraftGameId.set(adapter instanceof LocalDraftAdapter ? adapter.gameId : null);
    if (adapter instanceof LocalDraftAdapter) {
        _storagePersisted = await isStoragePersisted();
        showBackupReminder.set(await shouldShowBackupReminder(adapter.gameId, _storagePersisted));
    } else {
        showBackupReminder.set(false);
    }
    await refreshNeedsBackup();
    loadingStatus.set(t("editorStore.loadingGame"));
    await preloadAdjacentLibraryAssets(adapter);
    // Double rAF ensures the browser actually paints the status update before
    // Initialise blocks the JS thread (C# WASM calls are synchronous).
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const result = await _bridge.Initialise(bytes, filename);
    loadingStatus.set(null);
    clearAssetUrlCache();
    expressionTemplateDataCache.clear();
    const ok = result === "ok";
    if (!ok) {
        lastOpenGameError.set(result.startsWith("error:") ? result.slice("error:".length) : result);
        // Remembered so a failed load can fall back to Safe Mode instead of a dead end — see the
        // stores' own comments. Cleared below on the next successful load/retry.
        lastFailedGameBytes.set(bytes);
        lastFailedGameFilename.set(filename);
        // Stop rendering/interacting with the old game's now-disconnected tree — its bridge
        // calls would otherwise silently target nothing (see the _controller comment above).
        // A genuine first load (isLoaded was already false) has nothing to tear down here; its
        // own caller (e.g. +page.svelte's serverLoadError, /open's inline `error`) already
        // handles showing the failure without ever having rendered the editor in the first place.
        if (wasAlreadyLoaded) isLoaded.set(false);
    }
    if (ok) {
        lastFailedGameBytes.set(null);
        lastFailedGameFilename.set(null);
        _loadedGameId = _bridge.GetGameId() || null;
        isGamebook.set(_bridge.IsGamebook());
        if (!get(upgradeNotice) && !_upgradeNoticeDismissed && _bridge.SaveWillUpgrade()) {
            upgradeNotice.set({ fromVersion: _bridge.GetAslVersion(), originalBytes: bytes, filename });
        }
        const nodes: TreeNode[] = JSON.parse(_bridge.GetTreeNodes());
        treeNodes.set(nodes);
        showLibraryElements.set(false);
        showLibraryReloadBanner.set(false);
        resetDiskNotices();
        // Before the editor shows, so it shows with the map already open or closed
        await applyMapOpen();
        isLoaded.set(true);
        gameFilename.set(filename);
        refreshUndoRedo();
        scriptClipboardHasContent.set(false);
        cutElementKeys.set(new Set());
        await refreshAssets();
        await refreshLegacyUiHacks(adapter);
        const gameNode = nodes.find(n => n.nodeType === "game");
        if (gameNode) await selectNode(gameNode.key);
        resetNavHistory(gameNode?.key ?? null);
    }
    return ok;
}

// Re-initializes the currently-open game in place (re-runs WASM Initialise(),
// picking up e.g. a newly-added library's <editor> panes — see
// LibraryReloadBanner.svelte) without a browser navigation, so the user isn't
// bounced back to the Create/Home picker the way a full page reload would be
// (there's no URL/session pointer back to a local-draft/FSA/Electron game —
// only this in-memory _adapter). Flushes any pending edit first so nothing is
// lost to the fresh Initialise() call.
// On failure this replaces the editor with a full-screen error (see +page.svelte's fallback
// branch, driven by isLoaded/lastOpenGameError) rather than leaving the stale tree up — the
// re-Initialise() has already discarded whatever was loaded before, so there's nothing safe
// left to keep displaying.
export async function reloadGame(): Promise<boolean> {
    if (!_adapter) return false;
    await saveGame();
    // The save was held (see savesHeld) or failed, so reloading now would lose the unsaved edits.
    if (get(savesHeld) || get(isDirty)) return false;
    const bytes = await _adapter.reload();
    return openGame(bytes, _adapter.filename, _adapter);
}

// FileChangedExternallyBanner's "Use the changed file": loads the game as it is on disk now.
// Deliberately doesn't save first like reloadGame() above, since the point is that the change
// made outside the editor wins: any unsaved edits here (including unapplied Code View edits) are
// discarded, which the button's label says, so there's no confirmation. If the changed file
// can't be loaded, the game stays as it was and the banner says why.
export async function reloadGameFromDisk(): Promise<boolean> {
    if (!_adapter) return false;
    cancelPendingAutosave();
    codeViewPanelOpen.set(false);
    const bytes = await _adapter.reload();
    const result = await reloadInPlace(bytes);
    if (result === "ok") return true;
    holdSaves(loadErrorText(result));
    return false;
}

// FileChangedExternallyBanner's "Keep my changes" and "Save it again": saves the editor's copy
// over the file (or as it, once it's gone), which doPersist()'s disk check would otherwise
// refuse to do. Saves even with nothing unsaved, since that's when the file on disk is the one
// that couldn't be loaded.
export async function keepMyChanges(): Promise<void> {
    resetDiskNotices();
    _overwriteOnNextSave = true;
    (document.activeElement as HTMLElement | null)?.blur();
    cancelPendingAutosave();
    await persistNow();
}

let _checkingDisk = false;
// Asked for while a check was running: run another once it's done, since that one may have read
// the disk before what this caller needs it to see.
let _recheckDisk = false;
// Bumped by a Save As that moves the game. A check that started before it looked at the old file,
// so it drops what it found.
let _diskGeneration = 0;
let _reloadingInPlace = false;
// Set when only a library changed while a field was mid-edit: the game is saved and reloaded once
// that edit has been saved (see doPersist).
let _recheckAfterSave = false;
// The included libraries as last staged for a load (preloadAdjacentLibraryAssets) or written by
// the editor (putAssetText), which librariesChanged() compares the folder with.
let _libraryBaseline = new Map<string, Uint8Array>();

// See the comment above savesHeld. Best effort: a failed read just waits for the next check.
export async function checkForExternalChanges(): Promise<void> {
    const adapter = _adapter;
    if (!adapter?.checkDisk || !_bridge || !get(isLoaded) || get(loadingStatus) !== null) return;
    if (_checkingDisk) {
        _recheckDisk = true;
        return;
    }
    if (_reloadingInPlace || _saveInFlight) return;
    // Already asking. A load error is the exception: a newer change may load.
    if (get(savesHeld) && !get(externalChangeError)) return;
    _checkingDisk = true;
    const generation = _diskGeneration;
    try {
        const state = await adapter.checkDisk();
        if (adapter !== _adapter || generation !== _diskGeneration) return;
        if (state === "missing") {
            markGameFileMissing();
            return;
        }
        // Back again: an editor's save-by-rename, or the author putting it back.
        if (get(gameFileMissing)) {
            gameFileMissing.set(false);
            // Finding it missing cancelled the autosave, so start that again.
            if (state === "unchanged" && get(isDirty)) scheduleAutosave();
        }
        const gameChanged = state === "changed";
        if (!gameChanged && !(await librariesChanged(adapter))) return;
        if (generation !== _diskGeneration) return;
        const editing = get(isEditingField) || get(codeViewPanelOpen);
        if (gameChanged && (editing || get(isDirty))) {
            holdSaves();
            return;
        }
        if (!gameChanged) {
            // Only a library changed, so nothing stops the game being saved first.
            if (editing) {
                _recheckAfterSave = true;
                return;
            }
            if (get(isDirty)) {
                await persistNow();
                if (get(savesHeld) || get(gameFileMissing) || get(isDirty)) return;
            }
        }
        const result = await reloadInPlace(await adapter.reload());
        if (result === "ok") showToast(t(get(openDraftGameId) ? "fileChangedBanner.draftReloaded" : "fileChangedBanner.reloaded"), "info", 4000);
        else holdSaves(loadErrorText(result));
    } catch {
        // The next check tries again.
    } finally {
        _checkingDisk = false;
        if (_recheckDisk) {
            _recheckDisk = false;
            void checkForExternalChanges();
        }
    }
}

const DISK_POLL_MS = 2000;

// Called by edit/+page.svelte while the editor is showing. Electron's watcher reports changes as
// they happen (+layout.svelte); in the browser the timer stands in for one, and runs while the
// page is visible rather than only while it has the focus, since an author watching an agent
// work usually has the focus in the agent's window.
export function watchForExternalChanges(): () => void {
    const check = () => { void checkForExternalChanges(); };
    // Coming back to the editor also looks for pictures and other files changed outside it, such
    // as in Finder (issue #3470). Not on the timer: that reads every file's details.
    // Coming back fires both focus and visibilitychange, so one refresh at a time
    let refreshing = false;
    const checkAll = () => {
        check();
        if (refreshing || !_adapter || !get(isLoaded)) return;
        refreshing = true;
        void refreshAssets().finally(() => { refreshing = false; });
    };
    const onVisibility = () => { if (!document.hidden) checkAll(); };
    window.addEventListener("focus", checkAll);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = isElectron() ? null : setInterval(() => { if (!document.hidden) check(); }, DISK_POLL_MS);
    return () => {
        window.removeEventListener("focus", checkAll);
        document.removeEventListener("visibilitychange", onVisibility);
        if (timer !== null) clearInterval(timer);
    };
}

async function librariesChanged(adapter: FileAdapter): Promise<boolean> {
    for (const [name, known] of _libraryBaseline) {
        const blob = await adapter.getAsset(name);
        // A library that's gone is left to the game file: an <include> of it fails the next load
        // anyway, and a rename shows up as a change to the game file.
        if (blob && !sameBytes(new Uint8Array(await blob.arrayBuffer()), known)) return true;
    }
    return false;
}

function loadErrorText(result: string): string {
    return result.startsWith("error:") ? result.slice("error:".length) : result;
}

// Reloads the open game from bytes just read from its file, keeping the author's place: the
// selected element (and so its tab, since PropertyEditor keeps the tab for the same key), the
// tree's expanded nodes and scroll position (the editor stays mounted: no loadingStatus), whether
// library elements are shown, and an open Problems list, which is re-run. Undo history starts
// again, as with any reload. Goes through SetGameXml rather than openGame()'s Initialise, so a
// file that doesn't load (an agent's edit half written, say) leaves the game as it was instead
// of replacing the editor with an error.
async function reloadInPlace(bytes: Uint8Array): Promise<string> {
    if (!_bridge || !_adapter) return "error";
    _reloadingInPlace = true;
    try {
        cancelPendingAutosave();
        const previousKey = get(selectedKey);
        const showingLibrary = get(showLibraryElements);
        await preloadAdjacentLibraryAssets(_adapter);
        const result = await _bridge.SetGameXml(new TextDecoder().decode(bytes));
        if (result !== "ok") return result;
        clearAssetUrlCache();
        expressionTemplateDataCache.clear();
        _loadedGameId = _bridge.GetGameId() || null;
        isGamebook.set(_bridge.IsGamebook());
        if (showingLibrary) _bridge.SetShowLibraryElements(true);
        const nodes: TreeNode[] = JSON.parse(_bridge.GetTreeNodes());
        treeNodes.set(nodes);
        cutElementKeys.set(new Set());
        resetDiskNotices();
        // A draft replaced in another tab can have a game file of another name, and may have
        // changes no backup has, or none.
        gameFilename.set(_adapter.filename);
        if (_adapter instanceof LocalDraftAdapter) {
            showBackupReminder.set(await shouldShowBackupReminder(_adapter.gameId, _storagePersisted));
        }
        await refreshNeedsBackup();
        await refreshAssets();
        await refreshLegacyUiHacks(_adapter);
        const keep = previousKey && nodes.some(n => n.key === previousKey)
            ? previousKey
            : nodes.find(n => n.nodeType === "game")?.key ?? null;
        if (keep) await selectNode(keep);
        // A script editor still showing the same script would otherwise keep showing it as it
        // was (#3431).
        bumpEveryScript();
        resetNavHistory(keep);
        refreshUndoRedo();
        if (get(checkPanelOpen)) void checkGame();
        return "ok";
    } finally {
        _reloadingInPlace = false;
    }
}

// Read-only peek at the current game's XML for the raw Code View panel — unlike Save(), this
// does not clear the bridge's dirty flag (it's not a save action).
export function getGameXml(): string {
    return _bridge?.GetGameXml() ?? "";
}

// Applies raw-XML edits from the Code View panel. SetGameXml validates the new XML against a
// throwaway controller before touching the live one (see WasmEditorBridge.cs), so a malformed
// edit returns "error:..." without disturbing the currently-open game. On success this reloads
// the whole in-memory model, which mirrors openGame()'s post-load sequence — and necessarily
// wipes Quest's own undo/redo stack, which is why the caller (CodeViewPanel) confirms with the
// user before invoking this.
export async function setGameXml(xml: string): Promise<string> {
    if (!_bridge) return "error";
    cancelPendingAutosave();
    if (_adapter) await preloadAdjacentLibraryAssets(_adapter);
    // Double rAF ensures the browser actually paints the caller's "Applying…" state before
    // SetGameXml's Initialise() call blocks the JS thread (C# WASM calls are synchronous) — same
    // pattern openGame() uses below for the equivalent reason.
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const result = await _bridge.SetGameXml(xml);
    if (result === "ok") {
        clearAssetUrlCache();
        isGamebook.set(_bridge.IsGamebook());
        const nodes: TreeNode[] = JSON.parse(_bridge.GetTreeNodes());
        treeNodes.set(nodes);
        showLibraryElements.set(false);
        scriptClipboardHasContent.set(false);
        cutElementKeys.set(new Set());
        await refreshAssets();
        const gameNode = nodes.find(n => n.nodeType === "game");
        if (gameNode) await selectNode(gameNode.key);
        resetNavHistory(gameNode?.key ?? null);
        refreshUndoRedo();
        // SetGameXml() resets the bridge's dirty flag after the reload (matching Initialise()'s
        // own behavior), but the in-memory content now differs from the last persisted save, so
        // that must be corrected here rather than trusted from refreshUndoRedo() above.
        isDirty.set(true);
        scheduleAutosave();
        // The game was reloaded from the new XML, so an open Problems list is out of date, and
        // this is when a duplicate name made in Code View can be found.
        if (get(checkPanelOpen)) void checkGame();
    }
    return result;
}

// SafeModeEditor's "Try Loading Again" action. Unlike setGameXml (which requires an existing
// _controller to validate against — exactly what's usually absent after a failed load, see
// WasmEditorBridge.Initialise's comments on disposing it), this just re-runs openGame() itself
// with edited bytes: Initialise() already does its own from-scratch attempt, so there's nothing
// to protect. Reuses openGame() wholesale (adjacent-library staging, tree/isLoaded population,
// nav history reset) rather than duplicating any of that. _adapter/_bridge survive a failed
// openGame() call (see its own comments), so both are already available here without the caller
// having to pass them back in.
export async function retryFailedLoad(xml: string): Promise<boolean> {
    const filename = get(lastFailedGameFilename);
    if (!_bridge || !_adapter || !filename) return false;
    return openGame(new TextEncoder().encode(xml), filename, _adapter);
}

// Whether a library filename refers to one shipped inside the engine (Core.aslx, GamebookCore.aslx,
// per-language files such as English.aslx, ...) rather than a file the game author uploaded
// alongside the game — see WasmEditorBridge.IsBuiltInLibrary. The Code View panel uses this to
// show built-in libraries read-only: they don't belong to the game, so they can't be edited.
export function isBuiltInLibrary(filename: string): boolean {
    return _bridge?.IsBuiltInLibrary(filename) ?? false;
}

// Reads the raw text of a built-in (engine-shipped) library for the Code View panel's read-only
// view. Custom libraries' content lives in the adapter's asset storage instead, so that's read via
// getAssetText() — this is only for the embedded-resource ones the WASM side can resolve.
export function getLibraryXml(filename: string): string | null {
    return _bridge?.GetLibraryXml(filename) ?? null;
}

// Applies raw-XML edits to an Included Library's file. Both library-editing paths funnel through
// validateLibraryXml first, so a malformed edit can never reach the adapter (writing an invalid
// library and then reloading would produce an unloadable game). On success the file is written to
// the adapter, then:
//  - setLibraryXml (the Code View panel's Apply) reloads the whole game — a library's content is
//    consumed at load time, so the live model has to be re-initialised to pick the change up. That
//    carries the same "Applying reloads the game and discards undo history" tradeoff as setGameXml,
//    which is why the caller (CodeViewPanel) confirms with the user before invoking this.
//  - putLibraryAssetText (the tree editor) leaves the current session alone and raises the
//    LibraryReloadBanner instead, so the author keeps editing until they choose to reload.
export async function setLibraryXml(filename: string, xml: string): Promise<string> {
    // Before the library is written: reloadGame() refuses to discard edits that can't be saved, which
    // would leave the new library on disk and the open game still using the old one.
    await saveGame();
    if (get(savesHeld) || get(isDirty)) return `error:${t("codeViewPanel.gameNotSaved")}`;
    const result = await validateLibraryXml(filename, xml);
    if (result !== "ok") return result;
    await putAssetText(filename, xml);
    const ok = await reloadGame();
    if (ok) return "ok";
    return `error:${get(lastOpenGameError) ?? "Failed to reload the game after editing the library."}`;
}

// Runs SetLibraryXml's throwaway-controller validation without committing anything: the current
// game is serialized, the library's staged adjacent file is swapped for the new text, and a fresh
// EditorController tries to load the result (see WasmEditorBridge.cs) — the live game and its
// controller are left completely undisturbed either way. Every (re)load stages its own adjacent
// files beforehand, so consuming the pending copies here is harmless whether validation passes or
// fails.
async function validateLibraryXml(filename: string, xml: string): Promise<string> {
    if (!_bridge || !_adapter) return "error:No game loaded.";
    cancelPendingAutosave();
    // Stage every current library candidate so the throwaway load can resolve all the game's
    // <include> refs — same requirement as setGameXml/openGame.
    await preloadAdjacentLibraryAssets(_adapter);
    // Double rAF ensures the browser actually paints the caller's pending state before the
    // blocking validation, same as setGameXml/openGame.
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    return _bridge.SetLibraryXml(filename, xml);
}

// The Check game panel (CheckPanel.svelte): the problems the last check found, or null before the
// first one, and whether one is running. Cleared when another game opens.
export const checkPanelOpen = writable(false);
export const checkProblems = writable<CheckProblem[] | null>(null);
export const isCheckingGame = writable(false);

// Runs what `qv check` runs on the game as it is now, unsaved edits included. It blocks the UI
// thread while it parses every script, so the caller's busy state is painted first.
export async function checkGame(): Promise<CheckProblem[]> {
    if (!_bridge) return [];
    isCheckingGame.set(true);
    try {
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        const problems = JSON.parse(_bridge.CheckGame()) as CheckProblem[];
        checkProblems.set(problems);
        return problems;
    } finally {
        isCheckingGame.set(false);
    }
}

export function openCheckPanel(): void {
    checkPanelOpen.set(true);
    void checkGame();
}

// Asks PropertyEditor to show an attribute's control once that element is selected: it switches
// to the tab the control is on, then scrolls to it and highlights it.
export const attributeFocusRequest = writable<{ key: string; attribute: string } | null>(null);

// Passed on by PropertyEditor when the attribute has no control of its own, for the Verbs or
// Attributes editor to select it in its list.
export const listAttributeFocus = writable<{ key: string; attribute: string } | null>(null);

// Selects a problem's element and shows the attribute it's in: a Check game problem, or a script
// error's place in the play-test. False when there's no longer an element of that name (it was
// renamed or deleted since).
export async function goToProblem(problem: Pick<CheckProblem, "element" | "attribute">): Promise<boolean> {
    if (!_bridge || !problem.element) return false;
    await selectNode(problem.element);
    if (!get(selectedData)) return false;
    if (problem.attribute) attributeFocusRequest.set({ key: problem.element, attribute: problem.attribute });
    return true;
}

export async function selectNode(key: string) {
    if (!_bridge) return;
    selectedKey.set(key);
    const json = await _bridge.GetEditorData(key);
    selectedData.set(json ? JSON.parse(json) : null);
    const attrJson = _bridge.GetFullAttributeData(key);
    fullAttributeData.set(attrJson ? JSON.parse(attrJson) : null);

    if (!_suppressHistoryPush && _navHistory[_navIndex] !== key) {
        _navHistory = _navHistory.slice(0, _navIndex + 1);
        _navHistory.push(key);
        _navIndex = _navHistory.length - 1;
        updateNavFlags();
    }
}

export function toggleShowLibraryElements(): void {
    if (!_bridge) return;
    const next = !get(showLibraryElements);
    _bridge.SetShowLibraryElements(next);
    showLibraryElements.set(next);
    refreshTree();
}

// "Copy into your game" — turns a read-only library element (from Core.aslx or another
// included library) into a normal, editable element of the user's own game.
export async function makeElementLocal(key: string): Promise<void> {
    if (!_bridge) return;
    _bridge.MakeElementLocal(key);
    refreshTree();
    await refreshSelectedDataAsync();
    refreshUndoRedo();
}

export function setAttribute(elementKey: string, attribute: string, controlType: string, value: string): string {
    if (!_bridge) return "error";
    const result = _bridge.SetAttribute(elementKey, attribute, controlType, value);
    // An exit's length or offset on the map: its return exit changed to match (ExitPairs)
    const kept = _bridge.TakeKeptReturnExit();
    if (kept) {
        const room = get(treeNodes).find(n => n.key === kept)?.parent ?? "";
        showToast(t("editorStore.returnExitKept", { room }), "info");
    }
    if (result.startsWith("renamed:")) {
        const newKey = result.slice("renamed:".length);
        selectedKey.set(newKey);
        // Renaming changes the element's key, not the element — keep Back/Forward pointing at
        // it rather than leaving stale entries for a key that no longer resolves to anything.
        _navHistory = _navHistory.map(k => k === elementKey ? newKey : k);
        refreshTree();
        refreshSelectedData();
        refreshUndoRedo();
        return "ok";
    }
    if (result === "retitled") {
        // Attribute changed the element's display name without changing its key
        // (e.g. an Included Library's filename, a Javascript element's src) — the
        // tree label needs refreshing, but selection/history stay put.
        refreshTree();
        refreshSelectedData();
        refreshUndoRedo();
        return "ok";
    }
    refreshSelectedData();
    refreshUndoRedo();
    return result;
}

export function setMultiType(elementKey: string, attribute: string, newType: string): string {
    if (!_bridge) return "error";
    const result = _bridge.SetMultiType(elementKey, attribute, newType);
    refreshSelectedData();
    refreshUndoRedo();
    return result;
}

export function setObjectReference(elementKey: string, attribute: string, objectName: string): string {
    if (!_bridge) return "error";
    const result = _bridge.SetObjectReference(elementKey, attribute, objectName);
    refreshSelectedData();
    refreshUndoRedo();
    return result;
}

export function setSelectedFilter(elementKey: string, filterGroupName: string, filterValue: string): string {
    if (!_bridge) return "error";
    const result = _bridge.SetSelectedFilter(elementKey, filterGroupName, filterValue);
    refreshSelectedData();
    refreshUndoRedo();
    return result;
}

// Returns "ok", "error" or why the type couldn't be set. A control with <resetoverrides/> (the
// game's Theme) also clears the element's own values for what its types set; the author is told
// which, since undo is the only way back. Choosing the type the element already has only clears
// them (the control's Reset button).
export function setDropdownType(elementKey: string, controlId: string, selectedType: string, isReset = false): string {
    if (!_bridge) return "error";
    const raw = _bridge.SetDropdownType(elementKey, controlId, selectedType);
    refreshSelectedData();
    refreshUndoRedo();
    if (!raw.startsWith("{")) return raw;
    const { result, reset } = JSON.parse(raw) as { result: string; reset: string[] };
    if (reset.length > 0) {
        const options = new Intl.ListFormat(get(locale), { type: "conjunction" }).format(reset);
        showToast(tPlural(isReset ? "editorStore.themeResetToTheme" : "editorStore.themeReset", reset.length, { options }), "info", 10000);
    }
    return result;
}

function blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
    });
}

// The editor's end of the link to a running Preview. A Preview in a new tab is reached over a
// BroadcastChannel, and the Preview pane over a MessagePort (docs/preview-pane-and-replay.md).
type PreviewMessage = { type: string; [key: string]: any };
interface PreviewLink {
    post(message: PreviewMessage): void;
    onMessage(handler: (message: PreviewMessage) => void): void;
    close(): void;
}

// The channel a Preview in a new tab is linked over (#3359), named after a token that only that
// tab gets, in its URL (see handoff-token.ts). In the desktop app every player window is on the
// editor's origin, so on a fixed name a game in another window could ask for this game and the
// files in its folder, or answer the new tab's 'ready' with a game of its own.
// wasm-player.js's `source=editor` branch names it the same way.
export function previewChannelName(handoff: string): string {
    return `quest-preview:${handoff}`;
}

// Each link also has an id: the Preview gets it in the 'game' message and names it in a
// 'game-request', and only this link answers. Closing the link (its tab closed, another game
// opened, or this page gone) tells the Preview, so its Restart stops asking and plays the game it
// has.
function broadcastPreviewLink(handoff: string): PreviewLink {
    const bc = new BroadcastChannel(previewChannelName(handoff));
    const id = Math.random().toString(36).slice(2);
    let closed = false;
    const close = () => {
        if (closed) return;
        bc.postMessage({ type: "closed", editor: id });
        closed = true;
        bc.close();
        window.removeEventListener("pagehide", close);
    };
    window.addEventListener("pagehide", close);
    return {
        // An answer that finishes after the link closed has nobody to go to.
        post: (message) => { if (!closed) bc.postMessage({ ...message, editor: id }); },
        onMessage: (handler) => {
            bc.onmessage = ({ data }) => {
                // The channel is this Preview's own (previewChannelName); as a second guard, answer
                // only requests that name this link.
                if ((data?.type === "game-request" || data?.type === "resource-request") && data.editor !== id) return;
                handler(data as PreviewMessage);
            };
        },
        close,
    };
}

// The pane's frame posts 'ready' to the editor's window, and PreviewPane.svelte answers it with
// one end of a MessageChannel (connectPreviewPane), which only this frame has. So nothing else
// hears it, but the link still names itself, as the player expects.
function portPreviewLink(port: MessagePort): PreviewLink {
    const id = Math.random().toString(36).slice(2);
    let closed = false;
    return {
        post: (message) => { if (!closed) port.postMessage({ ...message, editor: id }); },
        onMessage: (handler) => {
            port.onmessage = ({ data }) => handler(data as PreviewMessage);
        },
        close: () => {
            if (closed) return;
            port.postMessage({ type: "closed", editor: id });
            closed = true;
            port.close();
        },
    };
}

let _previewLink: PreviewLink | null = null;

// The Preview pane, docked beside the properties (PreviewPane.svelte). Each Preview it opens has
// a new key, which makes it load a fresh frame. canDebug, and what Replay to here can do (canReplay,
// replaying, and steps, the number of inputs it would replay), come from the player's 'state'.
// In Electron the pane's player comes from a port of its own, which the preload gives
// (previewPlayerUrl): it's another site from the editor, so the game can't reach the editor
// window's electronApp. A desktop build without it keeps the Preview window.
const electronPreviewPlayerUrl = isElectron() ? window.electronApp?.previewPlayerUrl : undefined;
export const previewPaneAvailable = !isElectron() || !!electronPreviewPlayerUrl;
// walkthrough: the walkthrough the pane's game started by playing, which steps were played after
export interface PreviewPaneState { src: string; key: number; started: boolean; canDebug: boolean; canReplay: boolean; replaying: boolean; steps: number; walkthrough: string | null }
export const previewPane = writable<PreviewPaneState | null>(null);
let _previewPaneKey = 0;
// What the pane's next frame starts with, sent once it's connected
let _previewPaneStart: PreviewStart | null = null;
// Whether the pane's frame was started by a walkthrough's Play or Record, so a plain Preview loads
// a fresh one rather than restarting with the walkthrough's seed, or still recording
let _previewPaneWalkthrough = false;
// The pane's frame's link, and whether its game has started yet (its 'state' says so): until then
// it can't restart, so a Restart waits for it. failed: its game couldn't be loaded, so a Restart
// tries again, with what the author has changed since. recording is the walkthrough steps it has recorded
// and not yet sent with Stop, kept if the frame goes first.
let _paneLink: { link: PreviewLink; running: boolean; failed: boolean; pendingRestart: boolean; recording: { name: string; steps: string[] } | null } | null = null;
// Asks the pane to move focus into its frame, as a Preview or a Restart is a click on purpose.
// The pane clears it once it has.
export const previewPaneFocusPending = writable(false);

// The Display and Interface tab attributes the open Preview last got, so an edit sends only what
// changed (see syncPreviewInterface).
// What each link's Preview last got, so an edit sends only what changed. Each has its own: a
// Preview gets the game, and with it these attributes, whenever it starts, refreshes or restarts,
// whether or not it's the one that gets the edits.
const _previewInterfaces = new Map<PreviewLink, Record<string, unknown>>();
let _previewInterfaceTimer: ReturnType<typeof setTimeout> | null = null;
const PREVIEW_INTERFACE_DEBOUNCE_MS = 200;

function readLiveInterfaceAttributes(): Record<string, unknown> | null {
    return _bridge ? JSON.parse(_bridge.GetLiveInterfaceAttributes()) as Record<string, unknown> : null;
}

function schedulePreviewInterfaceSync(): void {
    if (!_previewLink || !_previewInterfaces.has(_previewLink)) return;
    if (_previewInterfaceTimer) clearTimeout(_previewInterfaceTimer);
    _previewInterfaceTimer = setTimeout(syncPreviewInterface, PREVIEW_INTERFACE_DEBOUNCE_MS);
}

// Sends a running Preview the Display and Interface tab attributes (including the stylesheet) that
// have changed since it last got them, which it shows without restarting (wasm-player.js's
// applyInterfaceChanges). Runs after every edit, undo and redo.
function syncPreviewInterface(): void {
    _previewInterfaceTimer = null;
    const baseline = _previewLink && _previewInterfaces.get(_previewLink);
    if (!_previewLink || !baseline) return;
    const current = readLiveInterfaceAttributes();
    if (!current) return;
    const changed: Record<string, unknown> = {};
    for (const [name, value] of Object.entries(current)) {
        // A list (the game's font files) is a new array each time, so it's compared by its JSON
        const old = baseline[name];
        if (Array.isArray(value) ? JSON.stringify(old) !== JSON.stringify(value) : old !== value) changed[name] = value;
    }
    if (Object.keys(changed).length === 0) return;
    _previewInterfaces.set(_previewLink, current);
    _previewLink.post({ type: "interface", attributes: changed });
}

const WALKTHROUGH_SEED = 1234;

// replay is the record of a Preview moved out of the pane (see requestPaneReplayRecord), which
// the new Preview replays as soon as it starts.
type PreviewStart = { recordWalkthrough: string | null; runWalkthrough: string | null; seed: number | null; replay?: unknown };

// Every Preview tab (a window in Electron) still open for the game being edited, by its handoff
// token. Each has a channel of its own (previewChannelName), so each keeps its link until its tab
// closes: a refresh of an earlier tab is answered, as are its restarts, its pictures, sounds and
// scripts, and the walkthrough steps it records. _previewLink is the newest Preview, which gets the
// Display and Interface changes. A link closes when its tab does (watchPreviewTab), when another
// game is opened, or when this page goes (broadcastPreviewLink's pagehide).
const _previewTabLinks = new Map<string, PreviewLink>();

// The walkthrough each open Preview is recording: the pane's, and each tab's by its link. Stop
// appends the recorded steps to the walkthrough's own, so Branch from here refuses a walkthrough
// while it's recording, as the steps after the branch would no longer be the ones that were played.
let _paneRecording: string | null = null;
const _tabRecordings = new Map<PreviewLink, string>();
export const recordingWalkthroughs = writable<ReadonlySet<string>>(new Set());

function setPaneRecording(name: string | null): void {
    _paneRecording = name;
    updateRecordingWalkthroughs();
}

function updateRecordingWalkthroughs(): void {
    const names = new Set(_tabRecordings.values());
    if (_paneRecording) names.add(_paneRecording);
    recordingWalkthroughs.set(names);
}
let _listeningForClosedPreviewWindows = false;

function closePreviewTabLink(handoff: string): void {
    const link = _previewTabLinks.get(handoff);
    if (!link) return;
    _previewTabLinks.delete(handoff);
    if (_tabRecordings.delete(link)) updateRecordingWalkthroughs();
    _previewInterfaces.delete(link);
    // The newest tab still open takes over the Display and Interface edits.
    if (_previewLink === link) _previewLink = [..._previewTabLinks.values()].at(-1) ?? null;
    link.close();
}

function closePreviewTabLinks(): void {
    for (const handoff of [..._previewTabLinks.keys()]) closePreviewTabLink(handoff);
}

// Closes a Preview tab's link when the tab closes. The desktop app opens it with noopener, so
// main says when its window closes; the browser keeps the tab (for Show in editor), so it's
// checked.
function watchPreviewTab(handoff: string, tab: Window | null): void {
    if (isElectron()) {
        if (!_listeningForClosedPreviewWindows && window.electronApp?.onPreviewWindowClosed) {
            _listeningForClosedPreviewWindows = true;
            // A moment later: the window's last messages (the walkthrough steps it was recording)
            // come over its channel, and may arrive after main's word that it closed.
            window.electronApp.onPreviewWindowClosed((closed) => setTimeout(() => closePreviewTabLink(closed), 1000));
        }
        return;
    }
    // The browser refused the tab (a popup blocker): nothing will use the link.
    if (!tab) {
        closePreviewTabLink(handoff);
        return;
    }
    const timer = setInterval(() => {
        if (!_previewTabLinks.has(handoff)) clearInterval(timer);
        else if (tab.closed) {
            clearInterval(timer);
            closePreviewTabLink(handoff);
        }
    }, 1000);
}

// Opens the Preview: in the pane, or with newTab (or in a desktop build without the pane) in a
// tab of its own (a window in Electron). Opening one doesn't close the Preview tabs already open:
// each keeps its own link (see _previewTabLinks). Preview while the pane is already open restarts
// it with the game as it is now, as its own Restart does. A walkthrough's Record and Play load a
// fresh frame instead, as the walkthrough and its seed are only taken at the start.
export async function previewInWasmPlayer(wasmPlayerUrl: string, opts?: { recordWalkthrough?: string; runWalkthrough?: string; newTab?: boolean }): Promise<void> {
    if (!_bridge || !_adapter) return;

    // Walkthroughs run with a fixed seed, so a recording replays with the same random numbers, and
    // the same as `qv walkthrough` gives: the walkthrough's own seed (or its parent's), or else
    // HeadlessSession.DefaultSeed. Record replays a walkthrough's existing steps before recording
    // more, so it has to use the same seed as Play.
    const walkthrough = opts?.recordWalkthrough ?? opts?.runWalkthrough ?? null;
    const ownSeed = walkthrough != null ? _bridge.GetWalkthroughSeed(walkthrough) : -1;
    const start: PreviewStart = {
        recordWalkthrough: opts?.recordWalkthrough ?? null,
        runWalkthrough: opts?.runWalkthrough ?? null,
        seed: walkthrough == null ? null : ownSeed >= 0 ? ownSeed : WALKTHROUGH_SEED,
    };

    if (opts?.newTab || !previewPaneAvailable) {
        // In Electron the window is the editor's origin, so without noopener the game in it could
        // reach this window's electronApp through window.opener. The browser keeps the opener, so
        // Show in editor can bring this tab to the front. Opened first, while the click still
        // lets the page open one.
        const handoff = newHandoffToken();
        const tab = window.open(`${wasmPlayerUrl}?source=editor&handoff=${handoff}`, "_blank", isElectron() ? "noopener" : undefined);
        // The browser refused the tab (a popup blocker, or the save before it took too long for
        // the click to still count). Rather than nothing happening, the game opens in the pane,
        // which Preview goes back to, so the next click isn't refused the same way (#3402).
        if (!tab && !isElectron() && previewPaneAvailable) {
            setPreviewTarget("pane");
            showToast(t("toolbar.previewTabBlocked"), "info");
            return previewInWasmPlayer(wasmPlayerUrl, { ...opts, newTab: false });
        }
        const link = broadcastPreviewLink(handoff);
        _previewTabLinks.set(handoff, link);
        if (opts?.recordWalkthrough) {
            _tabRecordings.set(link, opts.recordWalkthrough);
            updateRecordingWalkthroughs();
        }
        _previewLink = link;
        watchPreviewTab(handoff, tab);
        // A plain Preview moving out of the pane carries on from where the pane's game is: the tab
        // replays what was played there, as Replay to here would (#3401). Asked for before the
        // pane closes, and sent once the tab is ready.
        const record = walkthrough == null ? requestPaneReplayRecord() : Promise.resolve(null);
        const adapter = _adapter;
        const sendGame = wirePreviewLink(link, adapter);
        let firstStart = true;
        link.onMessage(async (data) => {
            if (data.type === "ready") {
                // A tab that's reloaded starts afresh, rather than replaying the pane's game again
                const first = firstStart;
                firstStart = false;
                await sendGame({ ...start, replay: first ? await record : null });
            } else await handlePreviewMessage(link, adapter, sendGame, data);
        });
        // The pane closes once it has answered, unless another Preview has opened in it meanwhile
        const paneKey = _previewPaneKey;
        await record;
        if (_previewPaneKey === paneKey) {
            if (_paneLink) detachPaneLink();
            previewPane.set(null);
        }
        return;
    }

    const pane = get(previewPane);
    if (pane && _paneLink && walkthrough == null && !_previewPaneWalkthrough) {
        restartPreview();
        return;
    }
    // Preview tabs keep their links; the pane's frame becomes the Preview that gets the
    // Display and Interface changes once it connects.
    if (_paneLink) detachPaneLink();
    _previewLink = null;
    _previewPaneStart = start;
    _previewPaneWalkthrough = walkthrough != null;
    setPaneRecording(opts?.recordWalkthrough ?? null);
    const dark = document.documentElement.classList.contains("dark");
    previewPane.set({ src: `${electronPreviewPlayerUrl ?? wasmPlayerUrl}?source=editor&embed=1&scheme=${dark ? "dark" : "light"}`, key: ++_previewPaneKey, started: false, canDebug: false, canReplay: false, replaying: false, steps: 0, walkthrough: null });
    previewPaneFocusPending.set(true);
}

// The pane's frame has said 'ready', and PreviewPane.svelte has given it the other end of port
export async function connectPreviewPane(port: MessagePort): Promise<void> {
    if (!_adapter || !get(previewPane)) {
        port.close();
        return;
    }
    if (_paneLink) detachPaneLink();
    const link = portPreviewLink(port);
    const paneLink: NonNullable<typeof _paneLink> = { link, running: false, failed: false, pendingRestart: false, recording: null };
    _previewLink = link;
    _paneLink = paneLink;
    const adapter = _adapter;
    const sendGame = wirePreviewLink(link, adapter);
    link.onMessage(async (data) => {
        if (data.type === "state") {
            if (_paneLink !== paneLink) return;
            previewPane.update(p => p && { ...p, started: !!data.started, canDebug: !!data.canDebug, canReplay: !!data.canReplay, replaying: !!data.replaying, steps: Number(data.steps) || 0, walkthrough: typeof data.walkthrough === "string" && data.walkthrough ? data.walkthrough : null });
            paneLink.failed = !!data.failed;
            if (!data.started && !paneLink.failed) return;
            if (data.started) {
                if (!paneLink.running && _debuggerWatching) link.post({ type: "debug-watch", on: true });
                paneLink.running = true;
            }
            if (paneLink.pendingRestart) {
                paneLink.pendingRestart = false;
                link.post({ type: "restart" });
            }
        } else if (data.type === "walkthrough-recording") {
            paneLink.recording = { name: data.name, steps: data.steps };
        } else if (data.type === "replay-record") {
            if (_paneLink !== paneLink || typeof data.id !== "string") return;
            _replayRecordPending.get(data.id)?.(data.record ?? null);
            _replayRecordPending.delete(data.id);
        } else if (typeof data.type === "string" && data.type.startsWith("debug-")) {
            if (_paneLink === paneLink) handleDebugMessage(data);
        } else {
            if (data.type === "walkthrough-recorded") {
                paneLink.recording = null;
                if (_paneLink === paneLink) setPaneRecording(null);
            }
            await handlePreviewMessage(link, adapter, sendGame, data);
        }
    });
    // Once only: a frame loaded again (the pane moved between the wide and narrow layouts) plays
    // the game, without running the walkthrough again
    const start = _previewPaneStart ?? { recordWalkthrough: null, runWalkthrough: null, seed: null };
    _previewPaneStart = null;
    await sendGame(start);
}

// The pane's frame has gone (closed, replaced, or on a narrow window the author went to another
// view), so its link isn't used again. Steps it was recording and hadn't sent with Stop are kept,
// as when a Preview tab is closed while recording.
function detachPaneLink(): void {
    if (!_paneLink) return;
    const { link, recording } = _paneLink;
    _previewInterfaces.delete(link);
    // A Preview tab still open takes over the Display and Interface edits.
    if (_previewLink === link) _previewLink = [..._previewTabLinks.values()].at(-1) ?? null;
    _paneLink = null;
    setPaneRecording(null);
    link.close();
    // Its answers won't come now
    for (const resolve of _debugPending.values()) resolve(null);
    _debugPending.clear();
    for (const resolve of _replayRecordPending.values()) resolve(null);
    _replayRecordPending.clear();
    if (recording && recording.steps.length > 0 && _bridge) {
        _bridge.RecordWalkthroughSteps(recording.name, JSON.stringify(recording.steps));
        refreshSelectedData();
        refreshUndoRedo();
    }
}

// Asks the pane's player for what Replay to here would replay (its steps, their output, and the
// seed its game started with), for a Preview moving from the pane to a tab. Resolves to null when
// there's nothing to replay, or nothing it could replay (wasm-player.js's currentReplayRecord), or
// no answer comes: the tab then starts the game afresh, as before. The player checks the record
// it's given, so it's passed on as it came.
let _replayRecordSeq = 0;
const _replayRecordPending = new Map<string, (record: unknown) => void>();
const REPLAY_RECORD_TIMEOUT_MS = 2000;

function requestPaneReplayRecord(): Promise<unknown> {
    // A game that failed to load on a Replay to here still has the record
    const link = _paneLink?.running || _paneLink?.failed ? _paneLink.link : null;
    if (!link) return Promise.resolve(null);
    const id = `replay-record-${++_replayRecordSeq}`;
    return new Promise((resolve) => {
        const timer = setTimeout(() => {
            _replayRecordPending.delete(id);
            resolve(null);
        }, REPLAY_RECORD_TIMEOUT_MS);
        _replayRecordPending.set(id, (record) => {
            clearTimeout(timer);
            resolve(record);
        });
        link.post({ type: "replay-record-request", id });
    });
}

// PreviewPane.svelte's frame is no longer on the page. The pane stays open, so the next Preview
// loads a fresh frame.
export function previewPaneUnmounted(): void {
    detachPaneLink();
}

// The pane header's buttons. Restart has the player ask for the game as it is now. A player
// that's still starting restarts once it's running.
export function restartPreview(): void {
    if (_paneLink && !_paneLink.running && !_paneLink.failed) _paneLink.pendingRestart = true;
    else _previewLink?.post({ type: "restart" });
    previewPaneFocusPending.set(true);
}

// Replay to here: the player starts the game again as it is now and replays what was played
export function replayPreview(): void {
    _previewLink?.post({ type: "replay" });
    previewPaneFocusPending.set(true);
}

// Save as walkthrough: asks the pane's player for what Replay to here would replay, and has the
// author name a walkthrough with those steps. When the Preview started by playing a walkthrough
// to the end, the new one is its sub-walkthrough, with only the steps played after it. Otherwise
// it gets the seed the Preview's game started with, so it plays with the same random numbers.
export async function savePreviewAsWalkthrough(): Promise<void> {
    if (!_bridge) return;
    const record = readReplayRecord(await requestPaneReplayRecord());
    const { lines: steps, unsaveable } = record ? walkthroughLines(record) : { lines: [], unsaveable: null };
    if (unsaveable != null) {
        showToast(t("previewPane.saveUnsaveable", { command: unsaveable }), "error");
        return;
    }
    if (!record || steps.length === 0) {
        showToast(t("previewPane.saveNothing"), "error");
        return;
    }
    const parent = record.walkthrough;
    // Renamed or deleted since its Play: without it, the steps would play from the wrong place
    if (parent != null && !_bridge.IsWalkthrough(parent)) {
        showToast(t("previewPane.saveNoParent", { walkthrough: parent }), "error");
        return;
    }
    // A sub-walkthrough plays with its parent's seed (or Play's default), which the Preview's game
    // started with too, unless the parent's has changed since
    const parentSeed = parent == null ? -1 : _bridge.GetWalkthroughSeed(parent);
    const inherited = parent != null && record.seed === (parentSeed >= 0 ? parentSeed : WALKTHROUGH_SEED);
    addElementModal.set({ type: "walkthrough", parent, folder: null, fromPreview: { steps, seed: inherited ? -1 : record.seed } });
}

// The player's own Debugger dialog, in the pane's frame: on a narrow window, where the frame fills
// the window. On a wide one the pane's Debugger button opens the editor's panel instead.
export function openPreviewDebugger(): void {
    _previewLink?.post({ type: "open-debugger" });
}

// ── The Debugger panel ───────────────────────────────────────────────────────
// The Debugger docked below the editor's panels (DebuggerPanel.svelte, docs/debugger-in-editor.md).
// It reads the game in the Preview pane over the pane's link: a request goes with an id, and the
// player's answer has the same id. While the panel is open it watches, and the player posts
// 'debug-changed' after every turn, so the panel reads what it shows again. Nothing from the
// player is trusted: DebuggerPanel.svelte checks each answer's shape (#lib/debugger.ts).
export const debuggerPanelOpen = writable(false);
let _debuggerWatching = false;
let _debugSeq = 0;
const _debugPending = new Map<string, (message: PreviewMessage | null) => void>();
const _debugChangedListeners = new Set<() => void>();

// Sends a request to the pane's player and resolves to its answer, or to null when there's no game
// running in the pane, or the pane's frame goes first.
export function debugRequest(message: PreviewMessage): Promise<PreviewMessage | null> {
    const link = _paneLink?.running ? _paneLink.link : null;
    if (!link) return Promise.resolve(null);
    const id = `debug-${++_debugSeq}`;
    return new Promise((resolve) => {
        _debugPending.set(id, resolve);
        link.post({ ...message, id });
    });
}

// Cancelling a walkthrough has no answer
export function debugPost(message: PreviewMessage): void {
    if (_paneLink?.running) _paneLink.link.post(message);
}

// The panel is open (or closed). A pane's frame that starts later is told when its game starts.
export function setDebuggerWatching(on: boolean): void {
    _debuggerWatching = on;
    if (_paneLink?.running) _paneLink.link.post({ type: "debug-watch", on });
}

export function onDebugChanged(listener: () => void): () => void {
    _debugChangedListeners.add(listener);
    return () => _debugChangedListeners.delete(listener);
}

function handleDebugMessage(data: PreviewMessage): void {
    if (data.type === "debug-changed") {
        for (const listener of _debugChangedListeners) listener();
        return;
    }
    if (typeof data.id !== "string") return;
    const resolve = _debugPending.get(data.id);
    if (!resolve) return;
    _debugPending.delete(data.id);
    resolve(data);
}

export function closePreviewPane(): void {
    if (!get(previewPane)) return;
    detachPaneLink();
    setPaneRecording(null);
    previewPane.set(null);
}

// The toolbar's Preview, and Open in new tab from its menu or the pane's header. A field the
// author is still typing in (not yet blurred) hasn't committed into the bridge, and Code View's
// unapplied edits are the same one level up: so those are applied first, and if they're invalid
// Code View shows why and there's nothing worth previewing yet.
//
// remember makes where it opens the toolbar Preview's choice from then on (preview-target-store.ts):
// only once there's something to preview, so invalid Code View XML doesn't change it.
export async function startPreview(opts?: { newTab?: boolean; remember?: boolean }): Promise<void> {
    if (!(await applyPendingCodeViewEdits())) return;
    if (opts?.remember) setPreviewTarget(opts.newTab ? "tab" : "pane");
    await saveGame();
    await previewInWasmPlayer(PUBLIC_WASM_PLAYER_URL || "/player/", opts);
}

// The game as it is now, for this link. Sent when the Preview starts (for a new tab, on 'ready',
// also after the tab is reloaded) with this Preview's walkthrough and seed, and when it restarts
// ('game-request', answered with the request's id) without them: a restart keeps the seed it has,
// and doesn't run the walkthrough again.
function wirePreviewLink(link: PreviewLink, adapter: FileAdapter): (start: { requestId: string } | PreviewStart) => Promise<void> {
    const filename = adapter.filename;
    return async (start) => {
        if (!_bridge) return;
        const bytes = new TextEncoder().encode(_bridge.Save());
        const attributes = readLiveInterfaceAttributes();
        if (attributes) _previewInterfaces.set(link, attributes);
        // The Editor's own save (SaveMode.Editor) excludes unmodified library-origin
        // elements, leaving only <include ref="..."/> behind (see preloadAdjacentLibraryAssets)
        // — WasmPlayer runs in its own separate WASM module with no adapter of its own, so
        // any custom (non-built-in) library's content has to be handed over here too, or its
        // <include> fails to resolve with "Library file not found" as soon as the player
        // tries to load these bytes.
        const adjacentFiles = await resolveLibraryCandidateFiles(adapter);
        link.post({ type: "game", bytes, filename, adjacentFiles, ...start });
    };
}

// What either kind of Preview asks of the editor once it's running
async function handlePreviewMessage(link: PreviewLink, adapter: FileAdapter, sendGame: (start: { requestId: string }) => Promise<void>, data: PreviewMessage): Promise<void> {
    if (data.type === "game-request") {
        await sendGame({ requestId: data.id });
    } else if (data.type === "resource-request") {
        const blob = await adapter.getAsset(data.name);
        if (blob) {
            const dataUrl = await blobToDataUrl(withGuessedMimeType(blob, data.name));
            link.post({ type: "resource-response", id: data.id, dataUrl });
        } else {
            // Not there: say so, so the player goes on now rather than when its wait runs out.
            link.post({ type: "resource-response", id: data.id, dataUrl: null });
        }
    } else if (data.type === "show-in-editor") {
        // A script error's "Show in editor" link in the play-test
        if (!(await goToProblem({ element: data.element ?? null, attribute: data.attribute ?? null }))) {
            showToast(t("checkPanel.notFoundInPlayTest", { element: data.element ?? "" }), "error");
        }
    } else if (data.type === "walkthrough-recorded") {
        if (_tabRecordings.delete(link)) updateRecordingWalkthroughs();
        if (!_bridge) return;
        _bridge.RecordWalkthroughSteps(data.name, JSON.stringify(data.steps));
        refreshSelectedData();
        refreshUndoRedo();
    } else if (data.type === "walkthrough-output") {
        const output = validWalkthroughOutput(data.output);
        if (output) walkthroughOutputs.update(map => ({ ...map, [output.name]: output }));
    }
}

// How a walkthrough's last Play compared with its recorded output (#3320), as WasmPlayerBridge's
// WalkthroughOutputData gives it: steps are its own steps when it ran, which changedStep indexes.
// entries is the output to keep if the author accepts it, set only when every step ran.
export type WalkthroughOutputResult = {
    name: string;
    steps: string[];
    completed: boolean;
    hadRecordedOutput: boolean;
    changedStep: number | null;
    recorded: string | null;
    actual: string | null;
    unrecorded: number;
    entries: string[] | null;
};

// The last Play's result for each walkthrough, by name, until its output is accepted.
export const walkthroughOutputs = writable<Record<string, WalkthroughOutputResult>>({});

// The Preview's message is the player's, which the game can write to, so it's checked as text.
function validWalkthroughOutput(o: unknown): WalkthroughOutputResult | null {
    if (!o || typeof o !== "object") return null;
    const r = o as Record<string, unknown>;
    const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === "string");
    const text = (v: unknown) => typeof v === "string" ? v : null;
    if (typeof r.name !== "string" || !strings(r.steps)) return null;
    const changed = Number.isInteger(r.changedStep) && (r.changedStep as number) >= 0 && (r.changedStep as number) < r.steps.length
        ? r.changedStep as number : null;
    return {
        name: r.name,
        steps: r.steps,
        completed: r.completed === true,
        hadRecordedOutput: r.hadRecordedOutput === true,
        changedStep: changed,
        recorded: text(r.recorded),
        actual: text(r.actual),
        unrecorded: Number.isInteger(r.unrecorded) ? r.unrecorded as number : 0,
        entries: strings(r.entries) ? r.entries : null,
    };
}

// The walkthrough's Accept: keeps its last Play's output as its recorded output, as one undo step.
export function acceptWalkthroughOutput(name: string): void {
    const output = get(walkthroughOutputs)[name];
    if (!_bridge || !output?.entries) return;
    const result = _bridge.SetWalkthroughOutput(name, JSON.stringify(output.entries));
    if (result.startsWith("error:")) {
        showToast(t("listEditor.acceptFailed", { error: result.slice(6) }), "error");
        return;
    }
    forgetWalkthroughOutput(name);
    refreshSelectedData();
    refreshUndoRedo();
}

// Branch from here (#3320): splits the walkthrough after its own step `step` (0-based), moving the
// steps after it into a sub-walkthrough, and selects the new, empty branch beside it, ready to
// Record into. One undo step. Returns whether it branched.
export function branchWalkthrough(name: string, step: number): boolean {
    if (!_bridge) return false;
    if (get(recordingWalkthroughs).has(name)) {
        showToast(t("listEditor.branchWhileRecording"), "error");
        return false;
    }
    const result = _bridge.BranchWalkthrough(name, step);
    if (result.startsWith("error:")) {
        showToast(t("listEditor.branchFailed", { error: result.slice(6) }), "error");
        return false;
    }
    // The new branch is selected once the tree has it, so meanwhile the walkthrough's list shows its new steps
    refreshSelectedData();
    afterCreate(result);
    forgetWalkthroughOutput(name);
    return true;
}

function forgetWalkthroughOutput(name: string): void {
    walkthroughOutputs.update(map => {
        const rest = { ...map };
        delete rest[name];
        return rest;
    });
}

// Same default WasmPlayer URL Toolbar.svelte's Preview button uses, applied
// here too so the walkthrough Record button (ListEditor.svelte) doesn't need
// its own env plumbing.
export function recordWalkthrough(elementKey: string): Promise<void> {
    return previewInWasmPlayer(PUBLIC_WASM_PLAYER_URL || "/player/", { recordWalkthrough: elementKey });
}

export function playWalkthrough(elementKey: string): Promise<void> {
    // The last Play's result goes until this one's comes
    forgetWalkthroughOutput(elementKey);
    return previewInWasmPlayer(PUBLIC_WASM_PLAYER_URL || "/player/", { runWalkthrough: elementKey });
}

// ── Autosave ─────────────────────────────────────────────────────────────────
// Edits already commit into the WASM model synchronously as they're made (see
// setAttribute etc. below, all wired to onchange/blur in the components) —
// that's what gives the v5-style "saved as you navigate" feel at the model
// layer. This section is only responsible for debouncing *persistence* of
// that already-current model out to the FileAdapter (disk/OPFS/server),
// instead of requiring an explicit Save click.

export const isSaving = writable(false);
export const saveError = writable<string | null>(null);

const AUTOSAVE_DEBOUNCE_MS = 800;
const RETRY_DELAYS_MS = [5000, 15000, 30000];

let _autosaveTimer: ReturnType<typeof setTimeout> | null = null;
let _retryTimer: ReturnType<typeof setTimeout> | null = null;
let _retryAttempt = 0;
let _saveInFlight: Promise<void> | null = null;
let _resaveQueued = false;
// Set by keepMyChanges() so the next save skips the disk check once.
let _overwriteOnNextSave = false;

function cancelPendingAutosave(): void {
    if (_autosaveTimer !== null) { clearTimeout(_autosaveTimer); _autosaveTimer = null; }
    if (_retryTimer !== null) { clearTimeout(_retryTimer); _retryTimer = null; }
}

function scheduleAutosave(): void {
    if (_autosaveTimer !== null) clearTimeout(_autosaveTimer);
    _autosaveTimer = setTimeout(() => {
        _autosaveTimer = null;
        void persistNow();
    }, AUTOSAVE_DEBOUNCE_MS);
}

// Transient failures (e.g. a write to disk failing momentarily)
// get a few automatic retries with backoff; scheduleRetry() is a no-op if one
// is already pending so a burst of failures doesn't stack up timers.
function scheduleRetry(): void {
    if (_retryTimer !== null) return;
    const delay = RETRY_DELAYS_MS[Math.min(_retryAttempt, RETRY_DELAYS_MS.length - 1)];
    _retryAttempt++;
    _retryTimer = setTimeout(() => {
        _retryTimer = null;
        void persistNow();
    }, delay);
}

// Serializes the bridge and writes it via the adapter. A caller that arrives
// while a save is already in flight (autosave firing right as a manual flush
// is in progress, say) folds into a single follow-up save afterwards rather
// than racing two concurrent writes to the same target.
export function persistNow(): Promise<void> {
    if (_saveInFlight) {
        _resaveQueued = true;
        return _saveInFlight;
    }
    _saveInFlight = doPersist().finally(() => {
        _saveInFlight = null;
        const queued = _resaveQueued;
        _resaveQueued = false;
        if (queued && get(isDirty)) void persistNow();
    });
    return _saveInFlight;
}

// A local draft's OPFS write is often fast enough (small game, no network)
// that isSaving flips true then false within ~10ms — well under a frame in
// practice, so the "Saving…" pill can go completely unseen (confirmed via
// rAF-precision polling: the class changes, but nothing ever gets painted in
// between). Same category of issue as wasm-player.js's nextPaint() calls
// elsewhere in this codebase — hold the visible state open for a minimum
// stretch so it's perceptible rather than a silent flicker.
const MIN_SAVING_VISIBLE_MS = 300;

async function doPersist(): Promise<void> {
    if (!_bridge || !_adapter) return;
    // Held until the author chooses which copy to keep (see savesHeld).
    if (get(savesHeld) || get(gameFileMissing)) return;
    isSaving.set(true);
    const startedAt = performance.now();
    try {
        const overwrite = _overwriteOnNextSave;
        _overwriteOnNextSave = false;
        const adapter = _adapter;
        const bridge = _bridge;
        const checkAndSave = async (): Promise<boolean> => {
            // Before bridge.Save(), which would clear the bridge's dirty flag for a save that
            // never happens.
            const diskState = overwrite ? "unchanged" : await adapter.checkDisk?.();
            if (diskState === "changed") {
                holdSaves();
                return false;
            }
            if (diskState === "missing") {
                markGameFileMissing();
                return false;
            }
            await rekeyIfGameIdChanged();
            await adapter.saveFile(bridge.Save()); // Save() clears _isDirty in the bridge
            return true;
        };
        // A local draft's other tabs mustn't write between the check and the save (#3481).
        const saved = adapter.writeLock ? await adapter.writeLock(checkAndSave) : await checkAndSave();
        if (!saved) return;
        // Not simply false: an edit made while the file was being written isn't in it.
        isDirty.set(bridge.IsDirty());
        saveError.set(null);
        _retryAttempt = 0;
        if (_retryTimer !== null) { clearTimeout(_retryTimer); _retryTimer = null; }
        // Re-check rather than only at load: this is what lets the reminder appear
        // the moment a draft is first edited on a second day, instead of waiting for
        // the user to close and reopen it.
        if (_adapter instanceof LocalDraftAdapter) {
            showBackupReminder.set(await shouldShowBackupReminder(_adapter.gameId, _storagePersisted));
        }
        await refreshNeedsBackup();
        if (_recheckAfterSave) {
            _recheckAfterSave = false;
            // After _saveInFlight clears, which checkForExternalChanges waits for.
            setTimeout(() => { void checkForExternalChanges(); }, 0);
        }
    } catch (err) {
        saveError.set(err instanceof Error ? err.message : "Save failed");
        scheduleRetry();
    } finally {
        const elapsed = performance.now() - startedAt;
        if (elapsed < MIN_SAVING_VISIBLE_MS) {
            await new Promise(resolve => setTimeout(resolve, MIN_SAVING_VISIBLE_MS - elapsed));
        }
        isSaving.set(false);
    }
}

// The game file changed on disk since the editor last read or wrote it, so a save now would
// overwrite that change: stop saving and ask (FileChangedExternallyBanner). loadError is set when
// the change was loaded and failed, so there's only the editor's copy to offer.
function holdSaves(loadError: string | null = null): void {
    savesHeld.set(true);
    externalChangeError.set(loadError);
    cancelPendingAutosave();
    _retryAttempt = 0;
    saveError.set(null);
}

function markGameFileMissing(): void {
    gameFileMissing.set(true);
    cancelPendingAutosave();
    _retryAttempt = 0;
    saveError.set(null);
}

// If the user regenerated the gameid field (PropertyEditor.svelte's "Generate"
// button) since load, a GameId-keyed adapter (LocalDraftAdapter) needs to move
// its OPFS storage to the new key before the next write, or the old draft is
// orphaned and a new, empty one silently starts under the new id.
async function rekeyIfGameIdChanged(): Promise<void> {
    if (!_bridge || !_adapter?.rekey) return;
    const currentGameId = _bridge.GetGameId();
    if (!currentGameId || currentGameId === _loadedGameId) return;
    await _adapter.rekey(currentGameId);
    _loadedGameId = currentGameId;
    if (_adapter instanceof LocalDraftAdapter) openDraftGameId.set(_adapter.gameId);
    // Whether the map is open is remembered by gameid too
    if (!get(isGamebook) && !isNarrowWindow()) saveMapOpen(currentGameId, get(mapPanelOpen));
}

// Forces any in-progress field edit to commit (blur fires its onchange) and
// flushes it to storage immediately, bypassing the debounce. Used for the
// Electron "Save" menu action, and awaited before navigating away to a
// different game or on tab hide/close, so nothing is left stranded in the
// debounce window.
//
// Resolves once every edit is in the file, or can't be saved for now. A save that was already
// running may have taken the game before the last edit, so waiting for that one isn't enough:
// Reload would then read a file without the edit.
export async function saveGame(): Promise<void> {
    (document.activeElement as HTMLElement | null)?.blur();
    cancelPendingAutosave();
    if (_saveInFlight) await _saveInFlight;
    while (_bridge && _adapter && get(isDirty)) {
        await persistNow();
        if (get(saveError) || get(savesHeld) || get(gameFileMissing)) return;
    }
}

// The error page's save (routes/+error.svelte), after an exception the editor didn't catch has
// replaced it. The game lives in the bridge, not the page, so it can still be saved. Asks the
// bridge whether it's dirty instead of trusting isDirty, which the crash may have left stale.
// "none": no game open. Otherwise null when the game is safely saved, or why it isn't.
export async function saveAfterCrash(): Promise<"none" | string | null> {
    if (!_bridge || !get(isLoaded)) return "none";
    cancelPendingAutosave();
    if (_bridge.IsDirty()) {
        isDirty.set(true);
        await persistNow();
    }
    if (get(savesHeld)) return t("errorPage.savesHeld");
    if (get(gameFileMissing)) return t("errorPage.gameFileMissing");
    if (get(saveError)) return get(saveError);
    return _bridge.IsDirty() ? t("errorPage.notSaved") : null;
}

// The status pill's "Retry" action after a failed autosave.
export function retrySave(): Promise<void> {
    cancelPendingAutosave();
    return persistNow();
}

export async function saveGameAs(): Promise<void> {
    if (!_bridge || !_adapter) return;
    (document.activeElement as HTMLElement | null)?.blur();
    cancelPendingAutosave();
    const adapter = _adapter;
    const bridge = _bridge;
    // GetGameXml, not Save(): Save() clears the bridge's dirty flag, and if the author cancels, or
    // only a copy is saved, the edits are still unsaved in the game's own file (#3260).
    const xml = bridge.GetGameXml();
    let result: SaveAsResult | null;
    try {
        result = await adapter.saveFileAs(xml, () => listFilesTheGameUses(adapter));
    } finally {
        // Edits the game's own file doesn't have yet still get saved, by autosave as usual.
        if (_bridge === bridge && bridge.IsDirty()) scheduleAutosave();
    }
    if (!result || _adapter !== adapter) return;
    if (result.copyOnly) {
        showToast(t("toolbar.saveAsCopy", { name: result.filename, game: adapter.filename }), "info", 12000);
        return;
    }
    gameFilename.set(result.filename);
    _diskGeneration++;
    // A new file now, so there's nothing on disk to overwrite.
    resetDiskNotices();
    // The editor's edits are all in the new file, unless one came in while the dialog was open.
    if (bridge.Save() === xml) {
        cancelPendingAutosave();
        isDirty.set(false);
    } else {
        isDirty.set(true);
        scheduleAutosave();
    }
    saveError.set(null);
    // The libraries the editor loaded, written from its own copy when the new folder doesn't have
    // them: when the old folder was deleted, there was nothing to copy them from, and without them
    // the game won't load again.
    const notCopied = [...(result.notCopied ?? [])];
    const decoder = new TextDecoder();
    for (const [name, bytes] of _libraryBaseline) {
        if (!isLibraryAslxContent(decoder.decode(bytes)) || await adapter.getAsset(name)) continue;
        try {
            await adapter.putAsset(name, new Blob([bytes.slice()]));
            const i = notCopied.indexOf(name);
            if (i >= 0) notCopied.splice(i, 1);
        } catch {
            if (!notCopied.includes(name)) notCopied.push(name);
        }
    }
    if (result.notCarried?.length) {
        showToast(t("toolbar.saveAsNotCarried", { files: result.notCarried.join(", ") }), "info", 12000);
    }
    // A library the new folder already had isn't the one the editor loaded. The disk check sees
    // it differs from what was loaded, saves any edits and reloads, as when a library changes on
    // disk, so the editor uses the new folder's copy as the message above says.
    const libraryNotCarried = result.notCarried?.some(name => isLibraryFilename(name));
    if (notCopied.length) {
        showToast(t("toolbar.saveAsNotCopied", { files: notCopied.join(", ") }), "error", 12000);
    }
    // Pictures and the like may now come from a different folder.
    clearAssetUrlCache();
    await refreshAssets();
    if (libraryNotCarried) void checkForExternalChanges();
}

// The files next to the game that it uses, for Save As to copy into a new folder: every asset, as
// Publish packs them, and every library next to it. All the libraries, not only the game's own
// Included Libraries, because a library can include another one; but not other games.
async function listFilesTheGameUses(adapter: FileAdapter): Promise<string[]> {
    const decoder = new TextDecoder();
    const libraries = Object.entries(await resolveLibraryCandidateFiles(adapter))
        .filter(([, bytes]) => isLibraryAslxContent(decoder.decode(bytes)))
        .map(([name]) => name);
    return [...(await listPublishAssets(adapter)).map(a => a.key), ...libraries];
}

// Bundles the current game plus its assets into a downloadable .zip — the local
// draft's equivalent of "save a copy to a real file" since there's no disk file
// to save as. Uses a plain zip (not the .quest publish format): .quest packaging
// bundles included libraries into the .aslx itself, which is right for playback
// but would fork the game from its templates if re-imported for further editing.
//
// Saves any edits to the draft first, the usual way. It used to take the game from Save(), which
// clears the bridge's dirty flag without writing the draft, so the last edits went into the
// backup but not the draft, and with nothing marked unsaved, closing the tab lost them there.
// GetGameXml leaves the dirty flag alone, so if the save failed, autosave still retries it.
export async function backupGame(): Promise<void> {
    const bridge = _bridge;
    const adapter = _adapter;
    if (!bridge || !(adapter instanceof LocalDraftAdapter)) return;
    await saveGame();
    if (_saveInFlight) await _saveInFlight;
    if (_bridge !== bridge || _adapter !== adapter) return;
    // Before reading anything: a change saved while the backup reads the assets may not be in it.
    const backedUpAt = Date.now();
    const gameXml = bridge.GetGameXml();
    const zipEntries: Record<string, Uint8Array> = {
        [adapter.filename]: new TextEncoder().encode(gameXml),
    };
    for (const asset of await adapter.listAssets()) {
        const blob = await adapter.getAsset(asset.key);
        if (blob) zipEntries[asset.key] = new Uint8Array(await blob.arrayBuffer());
    }
    const zipBytes = zipSync(zipEntries);
    triggerDownload(zipBytes, backupZipName(adapter.filename));
    // Written before the reminder goes, so leaving the page straight after can't lose it.
    await markDraftBackedUp(adapter.gameId, backedUpAt);
    showBackupReminder.set(false);
    await refreshNeedsBackup();
}

// The reminder's own "Remind me later" action — distinct from backupGame() above, which
// also silences the reminder as a side effect of an actual backup.
export async function remindBackupLater(): Promise<void> {
    if (_adapter instanceof LocalDraftAdapter) await markBackupReminderResolved(_adapter.gameId);
    showBackupReminder.set(false);
}

// What a publish will include besides the game itself: every asset the adapter lists — for a
// game opened from a real folder, that's every file in the folder — except earlier publish
// output (see isEarlierPublishOutput). size is null where the adapter can't report it cheaply.
export type PublishFile = { name: string; size: number | null };

// Files a previous Publish, HTML export or Backup of this game would have written next to it:
// any .quest package, and the game's own <base>.html, <base>-html.zip and <base>.zip. Without
// this, publishing twice from the same folder packs the first game.quest inside the second.
// Filtered here rather than in the adapters' listAssets(), which also drives the Assets dialog —
// these are real files in the folder, and that's where a user would go to see or delete them.
// Matches qv publish's own rule (GamePublisher.Included in src/Cli).
export function isEarlierPublishOutput(name: string, gameFilename: string): boolean {
    const lower = name.toLowerCase();
    const base = gameFilename.replace(/\.aslx$/i, "").toLowerCase();
    return lower.endsWith(".quest") ||
        lower === base + ".html" || lower === base + ".zip" || lower === base + "-html.zip";
}

async function listPublishAssets(adapter: FileAdapter): Promise<AssetInfo[]> {
    return (await adapter.listAssets()).filter(a => !isEarlierPublishOutput(a.key, adapter.filename));
}

export async function listPublishFiles(): Promise<{ files: PublishFile[]; folder: string | null }> {
    if (!_adapter) return { files: [], folder: null };
    const assets = await listPublishAssets(_adapter);
    return {
        files: assets.map(a => ({ name: a.key, size: a.size ?? null })),
        folder: _adapter.assetFolderName ?? null,
    };
}

// Which step a running publish is on, for the Publish dialog. The .quest build (and the HTML
// export's zip) are single synchronous calls on the one UI thread, so each is preceded by a
// paint yield — otherwise the label for that step would never actually appear.
export type PublishProgress =
    | { step: "reading"; done: number; total: number }
    | { step: "building" }
    | { step: "fetchingPlayer" }
    | { step: "zipping" };
export const publishProgress = writable<PublishProgress | null>(null);

async function yieldToPaint(): Promise<void> {
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

// Builds a .quest package (game.aslx with included libraries inlined, plus every
// known asset) — the same package format the v5 desktop editor called "Publish to
// file" — and triggers a browser download of it; the user can then upload it on
// textadventures.co.uk's "submit a game" page.
async function publishQuestPackage(signal: AbortSignal): Promise<void> {
    if (!_adapter) return;
    const { packageBytes, embeddedFilename } = await buildPublishPackageBytes(signal);

    triggerDownload(packageBytes, embeddedFilename);
}

function playerBaseUrl(): string {
    const base = PUBLIC_WASM_PLAYER_URL || "/player/";
    return base.endsWith("/") ? base : base + "/";
}

interface PublishPackage {
    packageBytes: Uint8Array;
    baseName: string;
    embeddedFilename: string;
    gameTitle: string;
    gameDescription: string;
    // The game's cover art (its `cover` attribute, matched against its own assets), when set.
    cover: { name: string; bytes: Uint8Array } | null;
}

async function buildPublishPackageBytes(signal: AbortSignal): Promise<PublishPackage> {
    if (!_bridge || !_adapter) throw new Error("No game loaded.");
    // Read everything before staging anything, so cancelling mid-read leaves nothing half-staged
    // in the bridge for the next publish to pick up.
    const assets = await listPublishAssets(_adapter);
    const files: { key: string; bytes: Uint8Array }[] = [];
    for (const [i, asset] of assets.entries()) {
        signal.throwIfAborted();
        publishProgress.set({ step: "reading", done: i, total: assets.length });
        const blob = await _adapter.getAsset(asset.key);
        if (blob) files.push({ key: asset.key, bytes: new Uint8Array(await blob.arrayBuffer()) });
    }
    signal.throwIfAborted();
    publishProgress.set({ step: "building" });
    await yieldToPaint();
    for (const file of files) _bridge.AddPublishAsset(file.key, file.bytes);
    const packageBytes = _bridge.CreatePublishPackage();
    if (packageBytes.length === 0) throw new Error("Failed to build the .quest package.");
    const baseName = _adapter.filename.replace(/\.aslx$/i, "");
    const gameTitle = _bridge.GetGameName().trim() || baseName;
    // Plain text for link-preview meta tags — the Description field is rich text, and its markup
    // or entities would show up literally in a preview card.
    const descriptionHtml = _bridge.GetGameDescription();
    const gameDescription = (descriptionHtml
        ? new DOMParser().parseFromString(descriptionHtml, "text/html").body.textContent ?? ""
        : "").replace(/\s+/g, " ").trim();
    const coverName = _bridge.GetGameCover().trim();
    const coverFile = coverName ? files.find(f => f.key === coverName) : undefined;
    const cover = coverFile ? { name: coverFile.key, bytes: coverFile.bytes } : null;
    return { packageBytes, baseName, embeddedFilename: baseName + ".quest", gameTitle, gameDescription, cover };
}

// The page both HTML exports use: the player's index.html with the game's package embedded.
// PlayerExport (in PlayerCore, shared with qv publish) does the rewriting.
//
// cdnBase: set for the single file, which loads the player from jsDelivr; null for the zip,
// which has the player beside the page.
//
// coverUrl: og:image for the game's cover art. Relative, since an export doesn't know where it'll be
// hosted — Discourse and most unfurlers resolve it against the page URL. Only the zip can ship the
// cover as its own file, so the single-file export passes null.
function buildEmbeddedPlayerHtml(template: string, packageBytes: Uint8Array, embeddedFilename: string, cdnBase: string | null, gameTitle: string, gameDescription: string, coverUrl: string | null): string {
    if (!_bridge) throw new Error("No game loaded.");
    // The Babel Treaty IFID for an HTML story file — see PlayerExport.
    const ifid = (_bridge.GetGameId() || _loadedGameId || "").trim();
    return _bridge.BuildEmbeddedPlayerHtml(template, packageBytes, embeddedFilename, cdnBase, gameTitle, gameDescription, coverUrl, ifid);
}

// Small HTML that embeds the game and loads the WasmPlayer runtime from jsDelivr —
// see docs/archive/wasmplayer-single-file-export.md. Only works in a deployed build (needs a
// published npm version to pin).
async function exportHtmlCdn(signal: AbortSignal): Promise<void> {
    // PUBLIC_APPSHELL_VERSION is the release tag (e.g. "v6.0.0-beta.49") in a real deployed
    // build (see deploy-play.yml) — only there is there a matching published npm version to pin
    // to, so this deliberately doesn't fall back to "latest" (see hosting.md's pinned-version
    // guidance) or to a git sha in local/preview builds.
    const version = PUBLIC_APPSHELL_VERSION?.replace(/^v/, "");
    if (!version) throw new Error("No release version available to pin the CDN runtime to — the small HTML export only works in a deployed build.");

    const { packageBytes, baseName, embeddedFilename, gameTitle, gameDescription } = await buildPublishPackageBytes(signal);
    publishProgress.set({ step: "fetchingPlayer" });
    const templateResponse = await fetch(`${playerBaseUrl()}index.html`);
    if (!templateResponse.ok) throw new Error(`Failed to fetch WasmPlayer template: HTTP ${templateResponse.status}`);
    const html = buildEmbeddedPlayerHtml(
        await templateResponse.text(),
        packageBytes,
        embeddedFilename,
        `https://cdn.jsdelivr.net/npm/@textadventures/quest-viva-wasmplayer@${version}/`,
        gameTitle,
        gameDescription,
        null,
    );
    triggerDownload(html, baseName + ".html");
}

async function fetchPlayerFile(playerBase: string, relativePath: string): Promise<Uint8Array | null> {
    const res = await fetch(playerBase + relativePath);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Failed to fetch player file ${relativePath}: HTTP ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
}

async function fetchPlayerFiles(playerBase: string, paths: string[]): Promise<Record<string, Uint8Array>> {
    const entries: Record<string, Uint8Array> = {};
    const concurrency = 16;
    for (let i = 0; i < paths.length; i += concurrency) {
        const batch = paths.slice(i, i + concurrency);
        const results = await Promise.all(batch.map(async (path) => {
            const bytes = await fetchPlayerFile(playerBase, path);
            return { path, bytes };
        }));
        for (const { path, bytes } of results) {
            if (bytes) entries[path] = bytes;
        }
    }
    return entries;
}

// Zip of the WasmPlayer AppBundle with the game embedded in index.html — same layout as
// WasmPlayer.zip from a GitHub Release, ready to upload to any static host. Uses the
// /player/ copy already deployed alongside AppShell (no CDN, works offline once hosted).
async function exportHtmlZip(signal: AbortSignal): Promise<void> {
    const { packageBytes, baseName, embeddedFilename, gameTitle, gameDescription, cover } = await buildPublishPackageBytes(signal);
    const playerBase = playerBaseUrl();
    // Ship the cover beside index.html under a fixed name so it can't collide with a shell file
    // (the game's own copy stays embedded in the .quest package, which is what the player uses).
    const coverExt = cover ? (/\.[A-Za-z0-9]+$/.exec(cover.name)?.[0] ?? "").toLowerCase() : "";
    const coverPath = cover ? `cover${coverExt}` : null;
    publishProgress.set({ step: "fetchingPlayer" });

    const templateResponse = await fetch(`${playerBase}index.html`);
    if (!templateResponse.ok) throw new Error(`Failed to fetch WasmPlayer template: HTTP ${templateResponse.status}`);
    const template = await templateResponse.text();
    const html = buildEmbeddedPlayerHtml(template, packageBytes, embeddedFilename, null, gameTitle, gameDescription, coverPath);

    // Shell file list is generated into the AppBundle at WasmPlayer build time
    // (scripts/write-export-manifest.mjs) so it can't drift from the layout; the runtime's
    // files come from its boot manifest. PlayerExport.PlayerFiles combines the two, leaving out
    // quest-config.js, which the exported page doesn't load.
    const manifestResponse = await fetch(`${playerBase}export-manifest.json`);
    if (!manifestResponse.ok) {
        throw new Error(`HTML export: player export manifest missing (HTTP ${manifestResponse.status}).`);
    }
    const bootBytes = await fetchPlayerFile(playerBase, "_framework/dotnet.js");
    if (!bootBytes) throw new Error("HTML export: WasmPlayer boot manifest missing from /player/.");
    const paths = _bridge!.GetPlayerExportFiles(await manifestResponse.text(), new TextDecoder().decode(bootBytes));

    const zipEntries = await fetchPlayerFiles(playerBase, paths);
    signal.throwIfAborted();

    // The shell files must all be there; a runtime file the boot manifest names but the player
    // doesn't have is left out, as before.
    for (const path of paths.filter(p => !p.startsWith("_framework/"))) {
        if (!zipEntries[path]) throw new Error(`HTML export: required player file missing: ${path}`);
    }
    // Embedded index replaces the stock start-screen template.
    zipEntries["index.html"] = new TextEncoder().encode(html);
    if (cover && coverPath) {
        if (zipEntries[coverPath]) throw new Error(`HTML export: cover path ${coverPath} collides with a player file`);
        zipEntries[coverPath] = cover.bytes;
    }

    publishProgress.set({ step: "zipping" });
    await yieldToPaint();
    const zipBytes = zipSync(zipEntries);
    triggerDownload(zipBytes, baseName + "-html.zip");
}

// The .quest package, for the Publish dialog to upload to textadventures.co.uk (the "online"
// target, see publish-online.ts). The dialog calls rememberPublishTarget once it's uploaded.
export async function buildPackageForUpload(signal: AbortSignal): Promise<{ bytes: Uint8Array; filename: string }> {
    try {
        const { packageBytes, embeddedFilename } = await buildPublishPackageBytes(signal);
        return { bytes: packageBytes, filename: embeddedFilename };
    } finally {
        publishProgress.set(null);
    }
}

export function rememberPublishTarget(target: PublishTarget): void {
    if (_loadedGameId) savePublishTarget(_loadedGameId, target);
}

// signal can cancel a publish while it's still reading files or fetching the player; the
// synchronous build/zip steps themselves can't be interrupted.
export async function publishGame(target: Exclude<PublishTarget, "online">, signal: AbortSignal): Promise<void> {
    if (!_bridge || !_adapter) return;
    const gameId = _loadedGameId;
    try {
        if (target === "quest") await publishQuestPackage(signal);
        else if (target === "cdn") await exportHtmlCdn(signal);
        else await exportHtmlZip(signal);
    } finally {
        publishProgress.set(null);
    }
    // Remembered only once the publish has succeeded, so a failed attempt (e.g. the small
    // HTML file in a non-release build) doesn't become the dialog's next default.
    if (gameId) savePublishTarget(gameId, target);
}

// Keys of every Javascript/Included Library element currently in the tree — undo()/redo() diff
// this before/after to find ones that just reappeared, so the missing-asset check below only
// fires for elements the undo/redo itself brought back, not any pre-existing breakage elsewhere
// in the game (e.g. a hand-edited or legacy save).
function assetOwningKeys(): Set<string> {
    return new Set(get(treeNodes).filter(n => ASSET_OWNING_NODE_TYPES.has(n.nodeType)).map(n => n.key));
}

// deleteElement()'s asset cascade (see below) happens outside WorldModel's undo system entirely —
// undoing the element's own deletion is all Quest's Undo can do, so if that file is gone for good,
// undo/redo can resurrect an element whose filename now points at nothing. Can't fix that (the
// file really is gone), so at least surface it instead of leaving a silently broken element sitting
// in the tree.
async function warnAboutDetachedAssetOwners(beforeKeys: Set<string>): Promise<void> {
    if (!_adapter) return;
    const reappeared = get(treeNodes).filter(n => ASSET_OWNING_NODE_TYPES.has(n.nodeType) && !beforeKeys.has(n.key));
    for (const node of reappeared) {
        if (!node.text || node.text === NO_FILENAME_PLACEHOLDER) continue;
        const blob = await _adapter.getAsset(node.text);
        if (!blob) {
            showToast(`"${node.text}" was restored, but its file was permanently deleted and can't be recovered — delete this element or add a new file.`);
        }
    }
}

export async function undo() {
    const beforeKeys = assetOwningKeys();
    if (_bridge) await _bridge.Undo();
    refreshTree();
    refreshSelectedData();
    refreshUndoRedo();
    refreshCutElementKeys();
    bumpEveryScript();
    void warnAboutDetachedAssetOwners(beforeKeys);
}

export function redo() {
    const beforeKeys = assetOwningKeys();
    _bridge?.Redo();
    refreshTree();
    refreshSelectedData();
    refreshUndoRedo();
    refreshCutElementKeys();
    bumpEveryScript();
    void warnAboutDetachedAssetOwners(beforeKeys);
}

// ── Assets ───────────────────────────────────────────────────────────────────

const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg"]);

// Unscoped classification (no <source> filter in play) — used by the standalone
// asset manager, which lists everything rather than filtering to one control's kind.
export function isImageAsset(filename: string): boolean {
    const dot = filename.lastIndexOf(".");
    return dot >= 0 && IMAGE_EXTENSIONS.has(filename.slice(dot + 1).toLowerCase());
}

export interface AssetFilter {
    // For the upload <input accept="...">. Empty string means no restriction.
    accept: string;
    kind: "image" | "other";
    matches(filename: string): boolean;
}

// Parses a Quest editor <source> filter like "*.jpg;*.jpeg;*.png;*.gif" or
// "*.wav;*.mp3" (already resolved from any [TemplateName] reference by the
// bridge) into something usable for filtering the asset list and restricting
// uploads. A missing/empty source (shouldn't happen for the known "file"
// controls, but defensive) falls back to permissive: show everything, no
// thumbnail.
export function parseAssetSource(source: string | null | undefined): AssetFilter {
    const exts = (source ?? "")
        .split(";")
        .map(s => s.trim().replace(/^\*/, "").replace(/^\./, "").toLowerCase())
        .filter(s => s.length > 0);
    if (exts.length === 0) {
        return { accept: "", kind: "other", matches: () => true };
    }
    const extSet = new Set(exts);
    return {
        accept: exts.map(e => `.${e}`).join(","),
        kind: exts.every(e => IMAGE_EXTENSIONS.has(e)) ? "image" : "other",
        matches: (filename: string) => {
            const dot = filename.lastIndexOf(".");
            return dot >= 0 && extSet.has(filename.slice(dot + 1).toLowerCase());
        },
    };
}

// Also after every asset change, which counts as a change to a local draft (needsBackup). A file
// that's gone, or changed outside the app (its size or modified time is different), has its cached
// URL released, so pictures show what's in it now (issue #3470). So does a cached file the list
// doesn't name, such as one in a subfolder (images/room.png), which can't be checked that way.
//
// Refreshes can overlap (an upload's, and one from the editor getting the focus back), so only the
// latest sets the list, and an earlier one waits for it.
let _assetRefreshSeq = 0;
let _assetRefresh: Promise<void> = Promise.resolve();

export function refreshAssets(): Promise<void> {
    const seq = ++_assetRefreshSeq;
    const run = (async (): Promise<void> => {
        const adapter = _adapter;
        let list: AssetInfo[] = [];
        try {
            if (adapter) list = await adapter.listAssets();
        } catch {
            return; // The folder can't be read just now: keep what's known
        }
        if (seq !== _assetRefreshSeq) return _assetRefresh;
        if (adapter !== _adapter) return;
        const now = new Map(list.map(a => [a.key, a]));
        for (const before of get(assets)) {
            const after = now.get(before.key);
            if (!after || after.size !== before.size || after.modified !== before.modified) releaseAssetUrl(before.key);
        }
        for (const key of [...assetUrlCache.keys()]) {
            if (!now.has(key)) releaseAssetUrl(key);
        }
        assets.set(list);
        await refreshNeedsBackup();
    })();
    _assetRefresh = run;
    return run;
}

export async function uploadAsset(file: File): Promise<void> {
    if (!_adapter) return;
    // Would write over the game itself (#3262).
    if (file.name.toLowerCase() === _adapter.filename.toLowerCase()) {
        throw new Error(t("editorStore.uploadOverGame", { name: file.name }));
    }
    await _adapter.putAsset(file.name, file);
    releaseAssetUrl(file.name); // in case this overwrote an asset with a cached object URL
    await refreshAssets();
}

// Picks a free asset filename starting from a template like "javascript.js" —
// used by the "+ New" affordance on file controls (e.g. CoreEditorJavascript's
// <newfile>) so creating a second new file doesn't clobber the first. Mirrors
// the base name if it's free, otherwise appends 1, 2, 3, … before the extension.
export function uniqueAssetName(template: string): string {
    const existing = new Set(get(assets).map(a => a.key));
    if (!existing.has(template)) return template;
    const dot = template.lastIndexOf(".");
    const stem = dot >= 0 ? template.slice(0, dot) : template;
    const ext = dot >= 0 ? template.slice(dot) : "";
    let i = 1;
    while (existing.has(`${stem}${i}${ext}`)) i++;
    return `${stem}${i}${ext}`;
}

// Reads an asset (e.g. a .js file referenced by a Javascript element's "src"
// attribute) as text, for controls like the JS source editor that edit file
// content rather than the attribute value itself.
export async function getAssetText(key: string): Promise<string | null> {
    if (!key || !_adapter) return null;
    const blob = await _adapter.getAsset(key);
    return blob ? await blob.text() : null;
}

export async function putAssetText(key: string, text: string, type = "text/javascript"): Promise<void> {
    if (!_adapter) return;
    // The editor's own write, so checkForExternalChanges doesn't take it for an outside one.
    if (isLibraryFilename(key)) _libraryBaseline.set(key, new TextEncoder().encode(text));
    await _adapter.putAsset(key, new Blob([text], { type }));
    releaseAssetUrl(key);
    await refreshAssets();
}

// Included Library text editor (PropertyEditor's texteditor control for .aslx files — the JS one
// uses putAssetText directly). Writes the library file the same way, then flags that a reload is
// needed: unlike a JS file, a library's content is consumed when the game loads (inlined into the
// model — see GameSaver's library handling), so the current editor session can't see the change
// until the user reloads via the LibraryReloadBanner, the same reason createIncludedLibrary shows
// it. Before anything is written the content is validated the same way as the Code View panel's
// Apply (see validateLibraryXml), so a malformed edit is refused with an "error:..." result and
// never reaches the adapter — otherwise the next reload would produce an unloadable game. On a
// rejected edit nothing is committed and no banner is raised; the on-disk file keeps its last
// valid content. Built-in libraries are read-only in the editor and never reach here.
export async function putLibraryAssetText(filename: string, text: string): Promise<string> {
    if (!isBuiltInLibrary(filename)) {
        const result = await validateLibraryXml(filename, text);
        if (result !== "ok") return result;
        showLibraryReloadBanner.set(true);
    }
    await putAssetText(filename, text);
    return "ok";
}

export async function deleteAssetByKey(key: string): Promise<void> {
    if (!_adapter) return;
    await _adapter.deleteAsset(key);
    releaseAssetUrl(key);
    await refreshAssets();
}

// The lookup, not just its result, so two callers asking at once share one object URL. A key is
// released by dropping its lookup, whose URL is revoked once it's found: a caller still waiting on
// it gets a dead URL, but the change that released it also changes the asset list, and callers
// look their URLs up again when that happens (issue #3449).
const assetUrlCache = new Map<string, Promise<string | null>>();

function revokeWhenFound(lookup: Promise<string | null>) {
    lookup.then(url => { if (url) URL.revokeObjectURL(url); }, () => {});
}

function releaseAssetUrl(key: string) {
    const cached = assetUrlCache.get(key);
    if (cached) {
        assetUrlCache.delete(key);
        revokeWhenFound(cached);
    }
}

function clearAssetUrlCache() {
    for (const lookup of assetUrlCache.values()) revokeWhenFound(lookup);
    assetUrlCache.clear();
}

// Resolves an asset key to something usable as an <img src>: the asset is
// read as a Blob and turned into a cached object URL (released when the
// asset changes or a new game is opened).
export function resolveAssetUrl(key: string): Promise<string | null> {
    if (!key || !_adapter) return Promise.resolve(null);
    const cached = assetUrlCache.get(key);
    if (cached) return cached;
    const lookup = _adapter.getAsset(key).then(blob => blob ? URL.createObjectURL(blob) : null);
    assetUrlCache.set(key, lookup);
    // A file that isn't there, or can't be read, is looked for again next time
    const forget = () => { if (assetUrlCache.get(key) === lookup) assetUrlCache.delete(key); };
    lookup.then(url => { if (!url) forget(); }, forget);
    return lookup;
}

// ── List editor functions ────────────────────────────────────────────────────

export function addListItem(elementKey: string, attribute: string, value: string): string {
    if (!_bridge) return "error";
    const result = _bridge.AddListItem(elementKey, attribute, value);
    refreshSelectedData();
    refreshUndoRedo();
    return result;
}

export function removeListItem(elementKey: string, attribute: string, key: string): string {
    if (!_bridge) return "error";
    const result = _bridge.RemoveListItem(elementKey, attribute, key);
    refreshSelectedData();
    refreshUndoRedo();
    return result;
}

export function updateListItem(elementKey: string, attribute: string, key: string, value: string): string {
    if (!_bridge) return "error";
    const result = _bridge.UpdateListItem(elementKey, attribute, key, value);
    refreshSelectedData();
    refreshUndoRedo();
    return result;
}

// ── Attributes editor functions ─────────────────────────────────────────────

export function removeAttribute(elementKey: string, attribute: string): string {
    if (!_bridge) return "error";
    const result = _bridge.RemoveAttribute(elementKey, attribute);
    if (result === "ok") refreshSelectedData();
    refreshUndoRedo();
    return result;
}

export function getFeatureLeftovers(elementKey: string, featureAttribute: string): FeatureLeftover[] {
    if (!_bridge) return [];
    return JSON.parse(_bridge.GetFeatureLeftovers(elementKey, featureAttribute)) as FeatureLeftover[];
}

export function turnOffFeature(elementKey: string, featureAttribute: string, removeLeftovers: boolean): string {
    if (!_bridge) return "error";
    const result = _bridge.TurnOffFeature(elementKey, featureAttribute, removeLeftovers);
    refreshSelectedData();
    refreshUndoRedo();
    return result;
}

// An "orderedlist" control's items in order, each shown or hidden (EditorCore's OrderedLists): the
// panes on the Interface tab, the lines of the room description
export function getOrderedList(elementKey: string, source: string): OrderedListItem[] {
    if (!_bridge) return [];
    return JSON.parse(_bridge.GetOrderedList(elementKey, source)) as OrderedListItem[];
}

export function setOrderedList(elementKey: string, source: string, items: OrderedListItem[]): string {
    if (!_bridge) return "error";
    const result = _bridge.SetOrderedList(elementKey, source, JSON.stringify(items));
    refreshSelectedData();
    refreshUndoRedo();
    return result;
}

export function removeFeatureLeftovers(elementKey: string, featureAttribute: string): string {
    if (!_bridge) return "error";
    const result = _bridge.RemoveFeatureLeftovers(elementKey, featureAttribute);
    refreshSelectedData();
    refreshUndoRedo();
    return result;
}

export function addInheritedType(elementKey: string, typeName: string): string {
    if (!_bridge) return "error";
    const result = _bridge.AddInheritedType(elementKey, typeName);
    if (result === "ok") refreshSelectedData();
    refreshUndoRedo();
    return result;
}

export function removeInheritedType(elementKey: string, typeName: string): string {
    if (!_bridge) return "error";
    const result = _bridge.RemoveInheritedType(elementKey, typeName);
    if (result === "ok") refreshSelectedData();
    refreshUndoRedo();
    return result;
}

export function getTypeNames(): string[] {
    if (!_bridge) return [];
    try { return JSON.parse(_bridge.GetTypeNames()); }
    catch { return []; }
}

export function addDictItem(elementKey: string, attribute: string, key: string, value: string): string {
    if (!_bridge) return "error";
    const result = _bridge.AddDictionaryItem(elementKey, attribute, key, value);
    if (result === "ok") refreshSelectedData();
    refreshUndoRedo();
    return result;
}

export function removeDictItem(elementKey: string, attribute: string, key: string): string {
    if (!_bridge) return "error";
    const result = _bridge.RemoveDictionaryItem(elementKey, attribute, key);
    if (result === "ok") refreshSelectedData();
    refreshUndoRedo();
    return result;
}

export function updateDictItem(elementKey: string, attribute: string, key: string, value: string): string {
    if (!_bridge) return "error";
    const result = _bridge.UpdateDictionaryItem(elementKey, attribute, key, value);
    if (result === "ok") refreshSelectedData();
    refreshUndoRedo();
    return result;
}

export function moveDictItem(elementKey: string, attribute: string, key: string, newIndex: number): string {
    if (!_bridge) return "error";
    const result = _bridge.MoveDictionaryItem(elementKey, attribute, key, newIndex);
    if (result === "ok") refreshSelectedData();
    refreshUndoRedo();
    return result;
}

export function makeScriptEditable(elementKey: string, attribute: string): string {
    if (!_bridge) return "error";
    const result = _bridge.MakeScriptEditable(elementKey, attribute);
    if (result === "ok") { refreshSelectedData(); bumpScriptVersion(elementKey, attribute); }
    refreshUndoRedo();
    return result;
}

export function makeScriptDictEditable(elementKey: string, attribute: string): string {
    if (!_bridge) return "error";
    const result = _bridge.MakeScriptDictEditable(elementKey, attribute);
    if (result === "ok") { refreshSelectedData(); bumpScriptVersion(elementKey, attribute); }
    refreshUndoRedo();
    return result;
}

export function addScriptDictItem(elementKey: string, attribute: string, key: string): string {
    if (!_bridge) return "error";
    const result = _bridge.AddScriptDictionaryItem(elementKey, attribute, key);
    if (result === "ok") { refreshSelectedData(); bumpScriptVersion(elementKey, attribute); }
    refreshUndoRedo();
    return result;
}

export function removeScriptDictItem(elementKey: string, attribute: string, key: string): string {
    if (!_bridge) return "error";
    const result = _bridge.RemoveScriptDictionaryItem(elementKey, attribute, key);
    if (result === "ok") { refreshSelectedData(); bumpScriptVersion(elementKey, attribute); }
    refreshUndoRedo();
    return result;
}

export function renameScriptDictItem(elementKey: string, attribute: string, oldKey: string, newKey: string): string {
    if (!_bridge) return "error";
    const result = _bridge.RenameScriptDictionaryItem(elementKey, attribute, oldKey, newKey);
    if (result === "ok") { refreshSelectedData(); bumpScriptVersion(elementKey, attribute); }
    refreshUndoRedo();
    return result;
}

export function changeAttributeType(elementKey: string, attribute: string, newType: string): string {
    if (!_bridge) return "error";
    const result = _bridge.ChangeAttributeType(elementKey, attribute, newType);
    if (result === "ok") refreshSelectedData();
    refreshUndoRedo();
    return result;
}

export function setPatternAttribute(elementKey: string, attribute: string, pattern: string): string {
    if (!_bridge) return "error";
    const result = _bridge.SetPatternAttribute(elementKey, attribute, pattern);
    if (result === "retitled") {
        // Pattern changed the command's display title (it has no explicit name) — the
        // tree label needs refreshing, but selection/history stay put.
        refreshTree();
        refreshSelectedData();
        refreshUndoRedo();
        return "ok";
    }
    if (result === "ok") refreshSelectedData();
    refreshUndoRedo();
    return result;
}

// ── Script editor functions ─────────────────────────────────────────────────

export function getScriptCode(elementKey: string, attribute: string): string {
    return _bridge?.GetScriptCode(elementKey, attribute) ?? "";
}

// The code with any curly quotes (“ ”) that SetScriptCode would read as straight ones made straight.
export function straightenScriptQuotes(code: string): string {
    return _bridge?.StraightenScriptQuotes(code) ?? code;
}

export function setScriptCode(elementKey: string, attribute: string, code: string): string {
    if (!_bridge) return "error";
    const result = _bridge.SetScriptCode(elementKey, attribute, code);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

// The code of the scripts at these indexes in one block of a script (the root block when containerPath is "")
export function getScriptsCode(elementKey: string, attribute: string, containerPath: string, indices: number[]): string {
    return _bridge?.GetScriptsCode(elementKey, attribute, containerPath, JSON.stringify(indices)) ?? "";
}

export function copyScripts(elementKey: string, attribute: string, containerPath: string, indices: number[]): string {
    if (!_bridge) return "error";
    const result = _bridge.CopyScripts(elementKey, attribute, containerPath, JSON.stringify(indices));
    if (result === "ok") scriptClipboardHasContent.set(true);
    return result;
}

export function cutScripts(elementKey: string, attribute: string, containerPath: string, indices: number[]): string {
    if (!_bridge) return "error";
    const result = _bridge.CutScripts(elementKey, attribute, containerPath, JSON.stringify(indices));
    if (result === "ok") { bumpScriptVersion(elementKey, attribute); scriptClipboardHasContent.set(true); }
    refreshUndoRedo();
    return result;
}

export function deleteScripts(elementKey: string, attribute: string, containerPath: string, indices: number[]): string {
    if (!_bridge) return "error";
    const result = _bridge.DeleteScripts(elementKey, attribute, containerPath, JSON.stringify(indices));
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

// index: where in the container to paste; omitted (-1) pastes at the end.
export function pasteScripts(elementKey: string, attribute: string, containerPath: string, index = -1): string {
    if (!_bridge) return "error";
    const result = _bridge.PasteScripts(elementKey, attribute, containerPath, index);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function getScriptData(elementKey: string, attribute: string): ScriptBlockData | null {
    if (!_bridge) return null;
    const json = _bridge.GetScriptData(elementKey, attribute);
    return json ? JSON.parse(json) : null;
}

// Which script the latest scriptVersion bump changed, so a root ScriptEditor showing some
// other script can skip reloading its whole tree (#2747). null means it could be any script
// (undo/redo, or the game reloaded from disk), so every editor reloads.
let _lastScriptChange: { elementKey: string; attribute: string } | null = null;

// Whether the latest scriptVersion bump could have changed this script. A script dictionary's
// entries are edited as "attr[key]", while adding/removing/renaming entries names just "attr".
export function scriptChangeAffects(elementKey: string, attribute: string): boolean {
    const change = _lastScriptChange;
    if (!change) return true;
    return change.elementKey === elementKey
        && (change.attribute === attribute || attribute.startsWith(`${change.attribute}[`));
}

function bumpScriptVersion(elementKey: string, attribute: string) {
    _lastScriptChange = { elementKey, attribute };
    scriptVersion.update(n => n + 1);
}

// Any script may have changed (undo/redo, or the game reloaded from disk), so every script editor
// on screen reloads.
function bumpEveryScript() {
    _lastScriptChange = null;
    scriptVersion.update(n => n + 1);
}

// Whether the latest scriptVersion bump was bumpEveryScript's, not an edit to one script.
export function everyScriptChanged(): boolean {
    return _lastScriptChange === null;
}

export function setScriptParameter(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramName: string, value: string): string {
    if (!_bridge) return "error";
    const result = _bridge.SetScriptParameter(elementKey, attribute, containerPath, scriptIndex, paramName, value);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function addScriptListItem(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramAttribute: string, value: string): string {
    if (!_bridge) return "error";
    const result = _bridge.AddScriptListItem(elementKey, attribute, containerPath, scriptIndex, paramAttribute, value);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function removeScriptListItem(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramAttribute: string, key: string): string {
    if (!_bridge) return "error";
    const result = _bridge.RemoveScriptListItem(elementKey, attribute, containerPath, scriptIndex, paramAttribute, key);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function updateScriptListItem(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramAttribute: string, key: string, value: string): string {
    if (!_bridge) return "error";
    const result = _bridge.UpdateScriptListItem(elementKey, attribute, containerPath, scriptIndex, paramAttribute, key, value);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function setScriptListItemCount(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramAttribute: string, count: number): string {
    if (!_bridge) return "error";
    const result = _bridge.SetScriptListItemCount(elementKey, attribute, containerPath, scriptIndex, paramAttribute, count);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function addScriptDictCase(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramAttribute: string, key: string): string {
    if (!_bridge) return "error";
    const result = _bridge.AddScriptDictCase(elementKey, attribute, containerPath, scriptIndex, paramAttribute, key);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function removeScriptDictCase(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramAttribute: string, key: string): string {
    if (!_bridge) return "error";
    const result = _bridge.RemoveScriptDictCase(elementKey, attribute, containerPath, scriptIndex, paramAttribute, key);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function renameScriptDictCase(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, paramAttribute: string, oldKey: string, newKey: string): string {
    if (!_bridge) return "error";
    const result = _bridge.RenameScriptDictCase(elementKey, attribute, containerPath, scriptIndex, paramAttribute, oldKey, newKey);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function setIfExpression(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, expression: string): string {
    if (!_bridge) return "error";
    const result = _bridge.SetIfExpression(elementKey, attribute, containerPath, scriptIndex, expression);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function setElseIfExpression(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, elseIfIndex: number, expression: string): string {
    if (!_bridge) return "error";
    const result = _bridge.SetElseIfExpression(elementKey, attribute, containerPath, scriptIndex, elseIfIndex, expression);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

// index: where in the container to insert; omitted (-1) adds at the end.
export function addScript(elementKey: string, attribute: string, containerPath: string, keyword: string, index = -1): string {
    if (!_bridge) return "error";
    const result = _bridge.AddScript(elementKey, attribute, containerPath, keyword, index);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function deleteScript(elementKey: string, attribute: string, containerPath: string, scriptIndex: number): string {
    if (!_bridge) return "error";
    const result = _bridge.DeleteScript(elementKey, attribute, containerPath, scriptIndex);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function moveScript(elementKey: string, attribute: string, containerPath: string, index1: number, index2: number): string {
    if (!_bridge) return "error";
    const result = _bridge.MoveScript(elementKey, attribute, containerPath, index1, index2);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

// Moves the contiguous run of `count` scripts from `start` up (delta -1) or down (delta 1)
// by one place, in one undo step.
export function moveScriptRange(elementKey: string, attribute: string, containerPath: string, start: number, count: number, delta: -1 | 1): string {
    if (!_bridge) return "error";
    const result = _bridge.MoveScriptRange(elementKey, attribute, containerPath, start, count, delta);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function addElse(elementKey: string, attribute: string, containerPath: string, scriptIndex: number): string {
    if (!_bridge) return "error";
    const result = _bridge.AddElse(elementKey, attribute, containerPath, scriptIndex);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function addElseIf(elementKey: string, attribute: string, containerPath: string, scriptIndex: number): string {
    if (!_bridge) return "error";
    const result = _bridge.AddElseIf(elementKey, attribute, containerPath, scriptIndex);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function removeElse(elementKey: string, attribute: string, containerPath: string, scriptIndex: number): string {
    if (!_bridge) return "error";
    const result = _bridge.RemoveElse(elementKey, attribute, containerPath, scriptIndex);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export function removeElseIf(elementKey: string, attribute: string, containerPath: string, scriptIndex: number, elseIfIndex: number): string {
    if (!_bridge) return "error";
    const result = _bridge.RemoveElseIf(elementKey, attribute, containerPath, scriptIndex, elseIfIndex);
    if (result === "ok") bumpScriptVersion(elementKey, attribute);
    refreshUndoRedo();
    return result;
}

export async function getScriptCommandCategories(): Promise<ScriptCommandCategoriesData | null> {
    if (!_bridge) return null;
    try { return JSON.parse(await _bridge.GetScriptCommandCategories()); }
    catch { return null; }
}

export function getObjectNames(): string[] | null {
    if (!_bridge) return null;
    try {
        return JSON.parse(_bridge.GetObjectNames());
    } catch { return null; }
}

export function getExitNames(): string[] | null {
    if (!_bridge) return null;
    try {
        return JSON.parse(_bridge.GetExitNames());
    } catch { return null; }
}

export function getTimerNames(): string[] | null {
    if (!_bridge) return null;
    try {
        return JSON.parse(_bridge.GetTimerNames());
    } catch { return null; }
}

// Object names inheriting the dialoguepage type, for dictionary controls declaring
// <sourcetype>dialoguepage</sourcetype> (the TA page tab's options control).
export function getPageNames(): string[] | null {
    if (!_bridge) return null;
    try {
        return JSON.parse(_bridge.GetPageNames());
    } catch { return null; }
}

export function getExpressionTemplates(expressionType: string): ExpressionTemplate[] | null {
    if (!_bridge) return null;
    try {
        return JSON.parse(_bridge.GetExpressionTemplates(expressionType));
    } catch { return null; }
}

// The script editor asks for this for every condition/expression field each time it renders,
// and every edit re-renders the whole script, so with a large nested script the same answers
// were being worked out over and over (#2747). The answer depends only on the expression text
// and the game's expression templates, which are fixed once the game has loaded (a newly added
// library only takes effect on reload), so it's cached until the next openGame.
const expressionTemplateDataCache = new Map<string, ExpressionTemplateData | null>();
const EXPRESSION_TEMPLATE_DATA_CACHE_LIMIT = 2000;

export function getExpressionTemplateData(expression: string, expressionType: string): ExpressionTemplateData | null {
    if (!_bridge) return null;
    const key = `${expressionType}\u0000${expression}`;
    const cached = expressionTemplateDataCache.get(key);
    if (cached !== undefined) return cached;
    let data: ExpressionTemplateData | null;
    try {
        const json = _bridge.GetExpressionTemplateData(expression, expressionType);
        data = json ? JSON.parse(json) : null;
    } catch { return null; }
    // Typing into a field asks about every intermediate value, so keep the cache bounded.
    if (expressionTemplateDataCache.size >= EXPRESSION_TEMPLATE_DATA_CACHE_LIMIT) expressionTemplateDataCache.clear();
    expressionTemplateDataCache.set(key, data);
    return data;
}

function refreshSelectedData() {
    void refreshSelectedDataAsync();
}

async function refreshSelectedDataAsync() {
    const key = get(selectedKey);
    if (!_bridge || !key) return;
    const json = await _bridge.GetEditorData(key);
    selectedData.set(json ? JSON.parse(json) : null);
    const attrJson = _bridge.GetFullAttributeData(key);
    fullAttributeData.set(attrJson ? JSON.parse(attrJson) : null);
}

function refreshTree() {
    if (!_bridge) return;
    modelVersion.update(n => n + 1);
    treeNodes.set(JSON.parse(_bridge.GetTreeNodes()));
}

// ── Map ─────────────────────────────────────────────────────────────────────

// Goes up whenever the game may have changed (every refreshUndoRedo and refreshTree), for views
// that redraw from the whole game, such as the map. Nothing else about it means anything.
export const modelVersion = writable(0);
export const mapPanelOpen = writable(false);

// Opens or closes the map for the game just opened, as it was last left, or else as
// map-open-store.ts's mapOpenByDefault says, which is then remembered as how it was left. On a
// narrow window the map is a view of its own, which opening it would switch to, so there it's left
// closed, and isn't remembered either: going on from it to the properties closes it there.
let _applyingMapOpen = false;
function isNarrowWindow(): boolean {
    return typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
}
async function applyMapOpen(): Promise<void> {
    const gameId = _loadedGameId;
    let open = false;
    if (!get(isGamebook) && !isNarrowWindow()) {
        const stored = gameId ? await loadMapOpen(gameId) : null;
        if (stored !== null) {
            open = stored;
        } else {
            try {
                open = mapOpenByDefault(getMapData());
            } catch (e) {
                // The map is never a reason for a game not to open
                console.error("Couldn't work out whether to open the map", e);
            }
            if (gameId) saveMapOpen(gameId, open);
        }
    }
    // Another game may have been opened meanwhile
    if (gameId !== _loadedGameId) return;
    _applyingMapOpen = true;
    mapPanelOpen.set(open);
    _applyingMapOpen = false;
}
mapPanelOpen.subscribe(open => {
    if (_applyingMapOpen || !_loadedGameId || get(isGamebook) || isNarrowWindow()) return;
    saveMapOpen(_loadedGameId, open);
});

// Every room and exit, for the map (MapPanel.svelte): the input to ui-v2's map layout.
export function getMapData(): MapData | null {
    if (!_bridge) return null;
    return JSON.parse(_bridge.GetMapData()) as MapData | null;
}

// ── Element creation / deletion ─────────────────────────────────────────────

export function validateName(name: string, elementType = ""): string {
    return _bridge?.ValidateName(name, elementType) ?? "error";
}

export function validateExpression(expression: string): string {
    return _bridge?.ValidateExpression(expression) ?? "ok";
}

export function getUniqueName(baseName: string): string {
    return _bridge?.GetUniqueName(baseName) ?? baseName;
}

function afterCreate(result: string, select = true): string {
    if (result.startsWith("error:")) return result;
    refreshTree();
    if (select) void selectNode(result);
    refreshUndoRedo();
    return result;
}

export function createRoom(name: string, parent: string | null): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreateRoom(name, parent ?? ""));
}

export function createObject(name: string, parent: string | null): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreateObject(name, parent ?? ""));
}

// Like createObject, but doesn't navigate the selection to the new element —
// used when creating an object as a side effect of another action (e.g.
// creating a gamebook page inline while linking to it) where the user should
// stay on the page they were editing.
export function createObjectSilent(name: string, parent: string | null): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreateObject(name, parent ?? ""), false);
}

// Creates a page: in a Text Adventure this is an object with the dialoguepage type
// (see CorePages.aslx); in a gamebook, where that type doesn't exist, the bridge
// degrades it to a plain object — so this is the right call for both modes' "page"
// adders.
export function createPage(name: string, parent: string | null): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreatePage(name, parent ?? ""));
}

// See createObjectSilent — same, for pages created inline while linking to them.
export function createPageSilent(name: string, parent: string | null): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreatePage(name, parent ?? ""), false);
}

export function createFunction(name: string): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreateFunction(name));
}

export function createTimer(name: string): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreateTimer(name));
}

export function createExit(parent: string): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreateExit(parent));
}

export function createTurnScript(parent: string): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreateTurnScript(parent));
}

export function createCommand(parent: string | null): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreateCommand(parent ?? ""));
}

export function createVerb(parent: string | null): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreateVerb(parent ?? ""));
}

export function createWalkthrough(name: string, parent: string | null = null): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreateWalkthrough(name, parent ?? ""));
}

// The Preview pane's Save as walkthrough, once the author has named it (see savePreviewAsWalkthrough)
export function createWalkthroughFromPreview(name: string, parent: string | null, fromPreview: { steps: string[]; seed: number }): string {
    if (!_bridge) return "error:not loaded";
    const result = afterCreate(_bridge.CreateWalkthroughWithSteps(name, parent ?? "", JSON.stringify(fromPreview.steps), fromPreview.seed));
    if (result.startsWith("error:")) showToast(t("previewPane.saveFailed", { error: result.slice(6) }), "error");
    return result;
}

export function createTemplate(name: string): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreateTemplate(name));
}

export function createDynamicTemplate(name: string): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreateDynamicTemplate(name));
}

export function createObjectType(name: string): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreateObjectType(name));
}

export async function createIncludedLibrary(filename: string): Promise<string> {
    if (!_bridge) return "error:not loaded";
    // The library's own bytes, so the editor can tell a language library (which has to be
    // included before Core.aslx) from any other. AddLibraryModal has just uploaded it.
    const blob = await _adapter?.getAsset(filename);
    const content = blob ? new Uint8Array(await blob.arrayBuffer()) : new Uint8Array();
    if (!_bridge) return "error:not loaded";
    const result = afterCreate(_bridge.CreateIncludedLibrary(filename, content));
    if (!result.startsWith("error:")) showLibraryReloadBanner.set(true);
    return result;
}

export function createJavascript(src: string): string {
    if (!_bridge) return "error:not loaded";
    return afterCreate(_bridge.CreateJavascript(src));
}

// Javascript's src and Included Library's filename are the only element attributes that own an
// asset outright (lockedaftercreate, one file per element — see AddJavascriptModal/AddLibraryModal),
// and the tree label mirrors that filename exactly (EditorController.GetDisplayName), so the asset
// key for one of these nodes is just its own text.
const ASSET_OWNING_NODE_TYPES = new Set(["javascript", "include"]);

// Finds another element of the same asset-owning type still pointing at the same file — deleting
// this element shouldn't take the asset out from under it.
function assetStillReferenced(key: string, nodeType: string, assetKey: string): boolean {
    return get(treeNodes).some(n => n.key !== key && n.nodeType === nodeType && n.text === assetKey);
}

const NO_FILENAME_PLACEHOLDER = "(filename not set)"; // EditorController.GetDisplayName's fallback

export async function deleteElement(key: string): Promise<void> {
    if (!_bridge) return;
    const node = get(treeNodes).find(n => n.key === key);
    // An exit with a matching exit back offers to delete both, as the Exits tab does
    if (node?.nodeType === "exit") {
        const back = getReturnExit(key);
        if (back) {
            const room = get(treeNodes).find(n => n.key === back)?.parent ?? "";
            const choice = await chooseDialog(t("editorStore.deleteReturnExitConfirm", { room }), [
                { label: t("common.cancel"), value: "cancel" as const },
                { label: t("exitsEditor.justThisOne"), value: "this" as const },
                { label: t("exitsEditor.deleteBoth"), value: "both" as const, danger: true },
            ]);
            if (choice === null || choice === "cancel") return;
            if (choice === "both") {
                performDeleteElements([back, key]);
                return;
            }
        }
    }
    // Model edits are covered by Quest's own Undo, but an asset file lives outside that — its
    // deletion is permanent, so confirm before an element delete would take one out with it. Both
    // owning types are lockedaftercreate and only ever created with a real uploaded file (see
    // AddJavascriptModal/AddLibraryModal), so a set filename is trusted here rather than checked
    // against the `assets` store — included-library .aslx files are deliberately excluded from
    // that store's listing on most adapters (LocalDraftAdapter/BrowserFileAdapter/ElectronAdapter
    // all filter `.aslx` out of listAssets() to avoid ever surfacing the game's own file as a
    // generic asset), so they'd never match there even though the file is real.
    if (node && ASSET_OWNING_NODE_TYPES.has(node.nodeType) && node.text && node.text !== NO_FILENAME_PLACEHOLDER
        && !assetStillReferenced(key, node.nodeType, node.text)) {
        const ok = await confirmDialog(
            `Delete "${node.text}"? This will also permanently delete that file from your assets — this can't be undone.`,
            { confirmLabel: "Delete", danger: true },
        );
        if (!ok) return;
        performDeleteElement(key);
        // Best-effort: an adapter may throw on a delete of a file that's already gone, which
        // shouldn't block the element delete above from having already gone through.
        try { await deleteAssetByKey(node.text); } catch { /* already gone, or adapter-side 404 */ }
        return;
    }
    performDeleteElement(key);
}

// Asset Manager's delete, for an asset owned by a Javascript/Included Library element — removes
// that element too rather than leaving it pointing at a now-missing file, keeping the two in sync
// regardless of which side (element or asset) the delete was triggered from. No confirm here: the
// caller (AssetManagerModal) already confirmed, naming the owning element in its own message.
export async function deleteAssetAndOwner(key: string): Promise<void> {
    const owner = get(treeNodes).find(n => ASSET_OWNING_NODE_TYPES.has(n.nodeType) && n.text === key);
    if (owner) performDeleteElement(owner.key);
    await deleteAssetByKey(key);
}

function performDeleteElement(key: string) {
    performDeleteElements([key]);
}

// More than one in one transaction, so one Undo brings them all back
function performDeleteElements(keys: string[]) {
    if (!_bridge) return;
    // Same staleness as adding one (see createIncludedLibrary above): a removed library's
    // <editor> panes stay registered in _editorDefinitions until Initialise() re-runs, so a
    // deleted library can leave the editor showing panes for elements that no longer exist.
    if (keys.some(key => get(treeNodes).find(n => n.key === key)?.nodeType === "include")) showLibraryReloadBanner.set(true);
    if (keys.length === 1) _bridge.DeleteElement(keys[0]);
    else _bridge.DeleteElements(JSON.stringify(keys));
    selectedKey.set(null);
    selectedData.set(null);
    // Drop the deleted elements from Back/Forward history too — they no longer resolve to
    // anything, so leaving them in would let navigateBack/Forward select a dead key.
    const deleted = new Set(keys);
    const keptBefore = _navHistory.slice(0, _navIndex + 1).filter(k => !deleted.has(k)).length;
    _navHistory = _navHistory.filter(k => !deleted.has(k));
    _navIndex = keptBefore - 1;
    updateNavFlags();
    refreshTree();
    refreshUndoRedo();
}

// For deleting a child of the currently-selected node (e.g. a room's exit) where the parent's own
// tabs/attributes don't depend on that child's existence — leaves selectedKey/selectedData alone
// so the parent stays selected and PropertyEditor's active tab doesn't reset. deleteElement() above
// always clears the selection, which is right when the deleted item might itself be selected, but
// briefly nulling it out here would make PropertyEditor treat the reselect as a "different node"
// and jump back to its first tab.
// Makes an exit's map length and offsets match its return exit's, as one Undo (the map's fix for
// an exit and its return exit that disagree)
export function matchReturnExit(exitKey: string): void {
    if (!_bridge?.MatchReturnExit(exitKey)) return;
    refreshSelectedData();
    refreshUndoRedo();
}

// The exit back from where an exit leads, the opposite way, or null (EditorCore's ExitPairs)
export function getReturnExit(exitKey: string): string | null {
    return _bridge?.GetReturnExit(exitKey) || null;
}

export function deleteChildElement(key: string) {
    if (!_bridge) return;
    _bridge.DeleteElement(key);
    refreshTree();
    refreshUndoRedo();
}

// Same as deleteChildElement(), but wraps every deletion in one transaction — deleting them one
// at a time would each open/close their own transaction, so a single Undo would only restore the
// last of them.
export function deleteChildElements(keys: string[]) {
    if (!_bridge) return;
    _bridge.DeleteElements(JSON.stringify(keys));
    refreshTree();
    refreshUndoRedo();
}

export function swapElements(key1: string, key2: string): string {
    if (!_bridge) return "error";
    const result = _bridge.SwapElements(key1, key2);
    if (result === "ok") {
        refreshTree();
        // The swap is an undoable transaction that marks the game dirty, so pick that up here
        // too, or nothing autosaves it and closing the editor doesn't offer to save it.
        refreshUndoRedo();
    }
    return result;
}

// ── Move / cut / copy / paste ───────────────────────────────────────────────

export function canMoveElement(key: string): boolean {
    return _bridge?.CanMoveElement(key) ?? false;
}

export function getMovePossibleParents(key: string): string[] {
    if (!_bridge) return [];
    return JSON.parse(_bridge.GetMovePossibleParents(key));
}

export function moveElement(key: string, newParent: string): string {
    if (!_bridge) return "error";
    const result = _bridge.MoveElement(key, newParent);
    if (result === "ok") {
        refreshTree();
        void selectNode(key);
        refreshUndoRedo();
    }
    return result;
}

export function getFunctionFolders(): string[] {
    if (!_bridge) return [];
    return JSON.parse(_bridge.GetFunctionFolders());
}

export function setFunctionFolder(key: string, folder: string): string {
    if (!_bridge) return "error";
    const result = _bridge.SetFunctionFolder(key, folder);
    if (result === "ok") {
        refreshTree();
        refreshUndoRedo();
    }
    return result;
}

// A function's move up/down is a plain adjacent swap (see swapElements) with no concept of
// folders, so these gate that swap to ones that can't split a *different* multi-member folder in
// two by landing the mover between two of its other members - see EditorController's own
// CanMoveFunctionUp/Down for the exact rule.
export function canMoveFunctionUp(key: string): boolean {
    return _bridge?.CanMoveFunctionUp(key) ?? false;
}

export function canMoveFunctionDown(key: string): boolean {
    return _bridge?.CanMoveFunctionDown(key) ?? false;
}

// A folder is always a contiguous run of same-folder functions, so unlike a single function's
// move up/down, moving the whole block past its neighbour can never split anything — these are
// gated only on "is there something on that side at all" (see EditorController's own
// CanMoveFunctionFolderUp/Down).
export function canMoveFunctionFolderUp(folder: string): boolean {
    return _bridge?.CanMoveFunctionFolderUp(folder) ?? false;
}

export function canMoveFunctionFolderDown(folder: string): boolean {
    return _bridge?.CanMoveFunctionFolderDown(folder) ?? false;
}

export function moveFunctionFolderUp(folder: string): void {
    if (!_bridge) return;
    if (_bridge.MoveFunctionFolderUp(folder) === "ok") {
        refreshTree();
        refreshUndoRedo();
    }
}

export function moveFunctionFolderDown(folder: string): void {
    if (!_bridge) return;
    if (_bridge.MoveFunctionFolderDown(folder) === "ok") {
        refreshTree();
        refreshUndoRedo();
    }
}

// Ancestor chain (root-first, ending with elementKey itself) for scoping the "Add Object here"
// create modal's parent picker to just the clicked object's own lineage, rather than every object
// in the game (that's getMovePossibleParents, used by "Move to" instead). Returns [] for anything
// that isn't itself an Object (e.g. a Room, which can't be nested) — see
// EditorController.GetPossibleNewParentsForCurrentSelection.
export function getPossibleNewObjectParents(key: string): string[] {
    if (!_bridge) return [];
    return JSON.parse(_bridge.GetPossibleNewObjectParentsForCurrentSelection(key));
}

// Bumped by copyElements/cutElements so TreePanel's per-node "⋯" menus (computed
// inline from nodeMenuOptions(), not driven by a store) know to recompute their
// "Paste" entry — the clipboard lives entirely in EditorController and mutating it
// doesn't touch treeNodes/selectedKey/anything else Svelte would already react to.
export const clipboardVersion = writable(0);

// Keys currently staged by Cut (not yet pasted) — TreePanel dims these rows so
// a cut element doesn't look untouched. Mirrors EditorController's own
// _lastelementscutout flag: cleared by Copy (a fresh copy isn't a cut) and by
// a completed Paste (the element has landed at its new parent), set by Cut.
export const cutElementKeys = writable<Set<string>>(new Set());

// Cut's undo action changes EditorController's clipboard state directly (see
// CutClipboardUndoAction), not through cutElements()/pasteElements() here, so undo()/redo() call
// this to pull cutElementKeys back in sync with the backend's actual cut-clipboard state.
function refreshCutElementKeys() {
    if (!_bridge) return;
    cutElementKeys.set(new Set(JSON.parse(_bridge.GetCutElementKeys())));
}

export function copyElements(keys: string[]) {
    _bridge?.CopyElements(JSON.stringify(keys));
    cutElementKeys.set(new Set());
    clipboardVersion.update(n => n + 1);
}

export function cutElements(keys: string[]) {
    _bridge?.CutElements(JSON.stringify(keys));
    cutElementKeys.set(new Set(keys));
    clipboardVersion.update(n => n + 1);
    refreshUndoRedo();
}

export function canPasteElements(parentKey: string): boolean {
    return _bridge?.CanPasteElements(parentKey) ?? false;
}

export function pasteElements(parentKey: string): string {
    if (!_bridge) return "error";
    const result = _bridge.PasteElements(parentKey);
    if (result !== "error") {
        cutElementKeys.set(new Set());
        refreshTree();
        void selectNode(result);
        refreshUndoRedo();
    }
    return result;
}

// ── Exits editor ─────────────────────────────────────────────────────────────

export function getExitsData(roomKey: string): ExitsData | null {
    if (!_bridge) return null;
    const json = _bridge.GetExitsData(roomKey);
    return json ? JSON.parse(json) : null;
}

// Deliberately doesn't call selectNode() (unlike the create* helpers above via afterCreate) —
// quick-creating a directional exit should keep the room itself selected/in view.
export function createExitInDirection(roomKey: string, direction: string, to: string, createInverse: boolean): string {
    if (!_bridge) return "error:not loaded";
    const result = _bridge.CreateExitInDirection(roomKey, direction, to, createInverse);
    if (!result.startsWith("error:")) {
        refreshTree();
        refreshUndoRedo();
    }
    return result;
}

// An exit in a direction to a new room, made there and then beside this one (with the same parent),
// with the exit back if createInverse, as one Undo. The exit's key, or "error:{message}".
export function createExitToNewRoom(roomKey: string, direction: string, newRoomName: string, createInverse: boolean): string {
    if (!_bridge) return "error:not loaded";
    const result = _bridge.CreateExitToNewRoom(roomKey, direction, newRoomName.trim(), createInverse);
    if (!result.startsWith("error:")) {
        refreshTree();
        refreshUndoRedo();
    }
    return result;
}

export function createLookExitInDirection(roomKey: string, direction: string): string {
    if (!_bridge) return "error:not loaded";
    const result = _bridge.CreateLookExitInDirection(roomKey, direction);
    if (!result.startsWith("error:")) {
        refreshTree();
        refreshUndoRedo();
    }
    return result;
}

// ── Verbs editor ─────────────────────────────────────────────────────────────

export function getVerbAttributesInfo(): VerbInfo[] {
    if (!_bridge) return [];
    try { return JSON.parse(_bridge.GetVerbAttributesInfo()); }
    catch { return []; }
}

export function getTextProcessorCommands(): TextProcessorCommand[] {
    if (!_bridge) return [];
    try { return JSON.parse(_bridge.GetTextProcessorCommandsJson()); }
    catch { return []; }
}

// ── Expression helper ────────────────────────────────────────────────────────

export function getExpressionFunctions(): ExpressionFunctionInfo[] {
    if (!_bridge) return [];
    try { return JSON.parse(_bridge.GetExpressionFunctions()); }
    catch { return []; }
}

// Every attribute name ever set on any object in the game — feeds the code view's attribute-name
// autocomplete (e.g. inside GetAttribute(obj, "...")).
export function getAttributeNames(): string[] {
    if (!_bridge) return [];
    try { return JSON.parse(_bridge.GetAttributeNames()); }
    catch { return []; }
}

// A new custom verb also creates a game-wide command element (visible under the Commands tree
// node), so unlike createExitInDirection() this needs refreshTree() too, not just refreshSelectedData().
export function addVerb(elementKey: string, verbPattern: string): string {
    if (!_bridge) return "error:not loaded";
    const result = _bridge.AddVerb(elementKey, verbPattern);
    if (result.startsWith("ok:")) {
        refreshTree();
        refreshSelectedData();
        refreshUndoRedo();
    }
    return result;
}
