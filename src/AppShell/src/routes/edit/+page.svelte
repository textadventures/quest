<script lang="ts">
    import { onDestroy, onMount } from "svelte";
    import { tick } from "svelte";
    import { goto } from "$app/navigation";
    import { base } from "#lib/base-path.js";
    import { get } from "svelte/store";
    import { isLoaded, isDirty, isEditingField, watchForExternalChanges, markFieldEditing, clearFieldEditing, saveGame, loadingStatus, addElementModal, addJavascriptModalOpen, addLibraryModalOpen, assetManagerOpen, publishModalOpen, codeViewPanelOpen, checkPanelOpen, lastOpenGameError, lastFailedGameBytes, createRoom, createObject, createPage, createFunction, createTimer, createWalkthrough, createWalkthroughFromPreview, createTemplate, createDynamicTemplate, createObjectType, createJavascript, createIncludedLibrary, moveElementModal, moveElement, moveToFolderModal, setFunctionFolder, treePanelVisible, backupReminderFocusPending, codeViewCloseRequested, mapPanelOpen, isGamebook, previewPane, closePreviewPane, debuggerPanelOpen, needsBackup, openDraftGameId } from "#lib/editor-store.js";
    import { holdDraftLock } from "#lib/filesystem/draft-lock.js";
    import { warnBeforeCloseWithoutBackup } from "#lib/backup-warning-store.js";
    import Toolbar from "#components/Toolbar.svelte";
    import UpgradeBanner from "#components/UpgradeBanner.svelte";
    import LibraryReloadBanner from "#components/LibraryReloadBanner.svelte";
    import GamebookSquiffyBanner from "#components/GamebookSquiffyBanner.svelte";
    import FileChangedExternallyBanner from "#components/FileChangedExternallyBanner.svelte";
    import TreePanel from "#components/TreePanel.svelte";
    import PropertyEditor from "#components/PropertyEditor.svelte";
    import CodeViewPanel from "#components/CodeViewPanel.svelte";
    import CheckPanel from "#components/CheckPanel.svelte";
    import MapPanel from "#components/MapPanel.svelte";
    import PreviewPane from "#components/PreviewPane.svelte";
    import DebuggerPanel from "#components/DebuggerPanel.svelte";
    import { storedPaneSize, loadPaneSize, savePaneSize } from "#lib/pane-sizes.js";
    import { mapDock } from "#lib/map-dock-store.js";
    import SafeModeEditor from "#components/SafeModeEditor.svelte";
    import { isNarrow } from "#lib/layout.svelte.js";
    import AddElementModal from "#components/AddElementModal.svelte";
    import AddJavascriptModal from "#components/AddJavascriptModal.svelte";
    import AddLibraryModal from "#components/AddLibraryModal.svelte";
    import MoveElementModal from "#components/MoveElementModal.svelte";
    import MoveToFolderModal from "#components/MoveToFolderModal.svelte";
    import AssetManagerModal from "#components/AssetManagerModal.svelte";
    import PublishModal from "#components/PublishModal.svelte";
    import { t } from "#lib/i18n/index.js";

    // Tracks whether this page instance has ever reached a loaded game, so the
    // final fallback branch below can tell "mid-session reload/switch failed"
    // (isLoaded flips back to false — a real error, see that branch's comment)
    // apart from "haven't started loading yet" (isLoaded is still its initial
    // false because onMount hasn't run yet). Without this, that initial tick
    // would render the same error UI as a genuine failure.
    let hasLoadedOnce = $state(false);
    $effect(() => {
        if ($isLoaded) hasLoadedOnce = true;
    });

    // Session-only (not persisted across reloads), same tradeoff as
    // WasmPlayer's debugger splitter: a panel width isn't worth the
    // complexity of persisting, but should survive for the life of the tab.
    let treeWidth = $state(240); // matches TreePanel's old fixed w-60
    const TREE_MIN_WIDTH = 180;
    const TREE_MAX_WIDTH = 600;

    // Mobile master-detail: tree is the full-screen home, selecting an element
    // pushes a full-screen properties view with a back button. Not reset when
    // isNarrow flips (e.g. rotating a tablet past the breakpoint) — resuming
    // on whichever pane was active is less surprising than snapping back to
    // the tree.
    let mobilePane = $state<"tree" | "props" | "map" | "preview">("tree");

    // The map (MapPanel), for text adventures: on a wide window, beside the properties or above
    // their tabs (#3146, chosen from the map's header and remembered: map-dock-store.ts), and on a
    // narrow one a view of its own, which opening it switches to. Going on from it to the
    // properties closes it there, so the ⋯ menu's Map, which only opens it, can bring it back.
    // While the Preview pane is open, it takes the side and the map goes above the tabs.
    const showMap = $derived($mapPanelOpen && !$isGamebook);
    const showPreview = $derived(!!$previewPane);
    const mapBeside = $derived(showMap && !isNarrow.current && $mapDock === "side" && !showPreview);
    const mapAbove = $derived(showMap && !isNarrow.current && ($mapDock === "top" || showPreview));
    let mapWidth = $state(420);
    const MAP_MIN_WIDTH = 240;
    const MAP_MAX_WIDTH = 1000;
    // Above the tabs it can't take more than 70% of the column (a max-height on it), so the
    // properties always keep some room. It starts tall enough for most games' maps to be drawn at
    // full size (a typical map is a little wider than it is tall), and a height it's dragged to is
    // remembered, like the Preview pane's width (pane-sizes.ts).
    const MAP_MIN_HEIGHT = 120;
    const MAP_MAX_HEIGHT = 1000;
    function mapHeightOrDefault(stored: number | null): number {
        return stored !== null && stored >= MAP_MIN_HEIGHT && stored <= MAP_MAX_HEIGHT ? stored : 320;
    }
    let mapHeight = $state(mapHeightOrDefault(storedPaneSize("mapHeight")));
    $effect(() => {
        if ($mapPanelOpen && isNarrow.current) mobilePane = "map";
    });
    $effect(() => {
        if (!showMap && mobilePane === "map") mobilePane = "tree";
    });

    // The Preview pane (PreviewPane): on a wide window, docked on the right, its width remembered
    // (pane-sizes.ts); on a narrow one a view of its own, which opening it switches to and going
    // back closes, like the map's.
    const PREVIEW_MIN_WIDTH = 280;
    const PREVIEW_MAX_WIDTH = 1400;
    function previewWidthOrDefault(stored: number | null): number {
        return stored !== null && stored >= PREVIEW_MIN_WIDTH && stored <= PREVIEW_MAX_WIDTH ? stored : 480;
    }
    // While the editor shows a local draft, other tabs can tell it's open here (#3481): opening or
    // replacing it there warns first.
    $effect(() => {
        void holdDraftLock($isLoaded ? $openDraftGameId : null);
    });
    onDestroy(() => { void holdDraftLock(null); });
    let previewWidth = $state(previewWidthOrDefault(storedPaneSize("previewWidth")));
    // In Electron the sizes come through IPC, a moment after the page starts. A size dragged to
    // before then wins.
    let paneSizeDragged = { mapHeight: false, previewWidth: false, debuggerHeight: false };
    onMount(() => {
        void loadPaneSize("mapHeight").then(size => {
            if (size !== null && !paneSizeDragged.mapHeight) mapHeight = mapHeightOrDefault(size);
        });
        void loadPaneSize("previewWidth").then(size => {
            if (size !== null && !paneSizeDragged.previewWidth) previewWidth = previewWidthOrDefault(size);
        });
        void loadPaneSize("debuggerHeight").then(size => {
            if (size !== null && !paneSizeDragged.debuggerHeight) debuggerHeight = debuggerHeightOrDefault(size);
        });
    });
    function handlePreviewSplitterPointerDown(e: PointerEvent) {
        paneSizeDragged.previewWidth = true;
        dragSplitter(e, previewWidth, -1, width => { previewWidth = Math.min(PREVIEW_MAX_WIDTH, Math.max(PREVIEW_MIN_WIDTH, width)); }, "x", () => savePaneSize("previewWidth", previewWidth));
    }
    $effect(() => {
        if ($previewPane && isNarrow.current) mobilePane = "preview";
    });
    $effect(() => {
        if (!showPreview && mobilePane === "preview") mobilePane = "tree";
    });

    // The Debugger panel (DebuggerPanel), opened from the Preview pane's header on a wide window:
    // docked below the panels, across the whole window, its height remembered (pane-sizes.ts). On a
    // narrow window the pane's button opens the player's own Debugger in the frame instead, as the
    // frame fills the window there (docs/debugger-in-editor.md).
    const DEBUGGER_MIN_HEIGHT = 120;
    const DEBUGGER_MAX_HEIGHT = 1000;
    function debuggerHeightOrDefault(stored: number | null): number {
        return stored !== null && stored >= DEBUGGER_MIN_HEIGHT && stored <= DEBUGGER_MAX_HEIGHT ? stored : 340;
    }
    let debuggerHeight = $state(debuggerHeightOrDefault(storedPaneSize("debuggerHeight")));
    function handleDebuggerSplitterPointerDown(e: PointerEvent) {
        paneSizeDragged.debuggerHeight = true;
        // It can't take more than 70% of the window (a max-height on it), so start from what's drawn
        const drawn = (e.currentTarget as HTMLElement).nextElementSibling?.getBoundingClientRect().height ?? debuggerHeight;
        dragSplitter(e, drawn, -1, height => { debuggerHeight = Math.min(DEBUGGER_MAX_HEIGHT, Math.max(DEBUGGER_MIN_HEIGHT, height)); }, "y", () => savePaneSize("debuggerHeight", debuggerHeight));
    }

    // The toolbar shows the backup reminder on its "Saved" chip while the tree (and so the
    // reminder card at its foot) isn't on screen.
    $effect(() => {
        treePanelVisible.set(!$codeViewPanelOpen && !(isNarrow.current && mobilePane !== "tree"));
    });
    // Clicking that chip brings the tree back so the card can take focus. Code View is asked to
    // close rather than shut, as it may have edits that haven't been applied.
    $effect(() => {
        if (!$backupReminderFocusPending) return;
        mobilePane = "tree";
        if (get(codeViewPanelOpen)) codeViewCloseRequested.update(n => n + 1);
    });

    function handleSplitterPointerDown(e: PointerEvent) {
        dragSplitter(e, treeWidth, 1, width => { treeWidth = Math.min(TREE_MAX_WIDTH, Math.max(TREE_MIN_WIDTH, width)); });
    }

    // The map's splitter is on its left, so dragging left widens it
    function handleMapSplitterPointerDown(e: PointerEvent) {
        dragSplitter(e, mapWidth, -1, width => { mapWidth = Math.min(MAP_MAX_WIDTH, Math.max(MAP_MIN_WIDTH, width)); });
    }

    // Above the tabs, its splitter is below it, so dragging down makes it taller. It's measured
    // from the height it's drawn at, which its max-height may have made less than mapHeight.
    function handleMapHeightSplitterPointerDown(e: PointerEvent) {
        const drawn = (e.currentTarget as HTMLElement).previousElementSibling?.getBoundingClientRect().height ?? mapHeight;
        paneSizeDragged.mapHeight = true;
        dragSplitter(e, drawn, 1, height => { mapHeight = Math.min(MAP_MAX_HEIGHT, Math.max(MAP_MIN_HEIGHT, height)); }, "y", () => savePaneSize("mapHeight", mapHeight));
    }

    function dragSplitter(e: PointerEvent, startSize: number, direction: 1 | -1, setSize: (size: number) => void, axis: "x" | "y" = "x", onDone?: () => void) {
        e.preventDefault();
        const start = axis === "x" ? e.clientX : e.clientY;
        document.body.style.cursor = axis === "x" ? "col-resize" : "row-resize";
        document.body.style.userSelect = "none";
        // A frame under the pointer (the Preview's) would take the pointer events
        document.body.classList.add("dragging-splitter");

        function onMove(moveEvent: PointerEvent) {
            setSize(startSize + direction * ((axis === "x" ? moveEvent.clientX : moveEvent.clientY) - start));
        }
        // pointercancel too: a touch drag the browser takes over (a pan) ends without a pointerup,
        // which would leave the Preview's frame unclickable (dragging-splitter)
        function onUp() {
            document.removeEventListener("pointermove", onMove);
            document.removeEventListener("pointerup", onUp);
            document.removeEventListener("pointercancel", onUp);
            document.body.style.cursor = "";
            document.body.style.userSelect = "";
            document.body.classList.remove("dragging-splitter");
            onDone?.();
        }
        document.addEventListener("pointermove", onMove);
        document.addEventListener("pointerup", onUp);
        document.addEventListener("pointercancel", onUp);
    }

    // Delegated at the panel level so every field-editing component (property
    // panel, script editor, nested dictionary/list editors, ...) is covered
    // without each one having to wire this up itself. "input"/"focusout" both
    // bubble, unlike "change"/"blur". Elements the user is still just typing
    // into to filter/stage something — not committing a value yet, e.g. the
    // "add new item" boxes in ListEditor/DictionaryEditor — opt out via
    // data-staging so the pill/unload guard don't treat searching as editing.
    function handleFieldInput(e: Event) {
        const target = e.target as HTMLElement;
        if (target.closest("[data-staging]")) return;
        markFieldEditing(target);
    }

    // Best-effort: force any focused field to commit and flush it to storage
    // before the tab actually goes away. saveGame() itself blurs the focused
    // field first (flushing a pending edit into the bridge via its change
    // event) before checking isDirty, so isEditingField only needs to get the
    // listener attached — the actual flush happens inside saveGame(). Can't be
    // awaited here — the page may already be gone by the time an async write
    // settles — so the beforeunload warning below stays as the real safety net
    // for that narrow window.
    // The same question also comes up for a local draft with changes no backup has, when the
    // author has asked for that in Settings (backup-warning-store.ts). Nothing to save then, but
    // saveGame() is a no-op without unsaved edits.
    $effect(() => {
        if (!$isDirty && !$isEditingField && !($warnBeforeCloseWithoutBackup && $needsBackup)) return;
        function handleBeforeUnload(e: BeforeUnloadEvent) {
            void saveGame();
            e.preventDefault();
        }
        window.addEventListener("beforeunload", handleBeforeUnload);
        return () => window.removeEventListener("beforeunload", handleBeforeUnload);
    });

    onMount(() => {
        // Covers tab switches, backgrounding, and the mobile-Safari-style tab
        // closes that don't reliably fire beforeunload.
        function handleVisibilityChange() {
            if (document.hidden && (get(isDirty) || get(isEditingField))) void saveGame();
        }
        document.addEventListener("visibilitychange", handleVisibilityChange);
        const stopWatchingDisk = watchForExternalChanges();

        if (!get(isLoaded) && !get(lastFailedGameBytes)) {
            // Nothing to edit and nothing to recover — /edit is only ever
            // reached with something already loaded (via /open) or a failed
            // load's bytes to fix in Safe Mode (see the template branch below).
            goto(`${base}/open`);
        }

        return () => {
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            stopWatchingDisk();
        };
    });

    async function handleAddConfirm(name: string, target: string | null) {
        const mode = get(addElementModal);
        addElementModal.set(null);
        await tick();
        if (!mode) return;
        if (mode.type === "room") createRoom(name, target ?? mode.parent);
        else if (mode.type === "object") createObject(name, target ?? mode.parent);
        else if (mode.type === "page") createPage(name, mode.parent);
        else if (mode.type === "function") {
            const key = createFunction(name);
            if (!key.startsWith("error:") && target) setFunctionFolder(key, target);
        }
        else if (mode.type === "timer") createTimer(name);
        else if (mode.type === "walkthrough" && mode.fromPreview) createWalkthroughFromPreview(name, mode.parent, mode.fromPreview);
        else if (mode.type === "walkthrough") createWalkthrough(name, mode.parent);
        else if (mode.type === "template") createTemplate(name);
        else if (mode.type === "dynamictemplate") createDynamicTemplate(name);
        else if (mode.type === "type") createObjectType(name);
    }
</script>

{#if $lastFailedGameBytes}
    <!-- Checked before $loadingStatus so a retry attempt from within Safe Mode (success or
         failure) never unmounts SafeModeEditor while it's running — openGame() sets loadingStatus
         for the duration of Initialise(), and this store isn't cleared until that call resolves,
         so it stays truthy (and this branch keeps matching) throughout. An unmount here would
         reset SafeModeEditor's per-file buffers, silently discarding any library fix the author
         hadn't clicked Save on yet. SafeModeEditor shows its own "applying" spinner internally for
         this same window instead. -->
    <SafeModeEditor />
{:else if $loadingStatus}
    <main class="flex flex-col items-center justify-center min-h-svh gap-6 p-8">
        <div class="size-10 rounded-full border-4 border-surface-300-700 border-t-primary-500 animate-spin"></div>
        <p class="text-surface-600-400 text-sm">{$loadingStatus}</p>
    </main>
{:else if $isLoaded}
    <a
        href="#workspace-content"
        class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[1000] focus:rounded focus:bg-primary-500 focus:text-white focus:px-3 focus:py-2 focus:text-sm"
    >{t("editPage.skipToContent")}</a>
    <main class="flex flex-col h-dvh overflow-hidden safe-area-inset">
        <Toolbar />
        <UpgradeBanner />
        <LibraryReloadBanner />
        <GamebookSquiffyBanner />
        <FileChangedExternallyBanner />
        <div id="workspace-content" tabindex="-1" class="flex flex-1 overflow-hidden" oninput={handleFieldInput} onfocusout={clearFieldEditing}>
            {#if $codeViewPanelOpen}
                <CodeViewPanel onclose={() => codeViewPanelOpen.set(false)} />
            {:else}
                <!-- Both panes stay mounted (display toggled, not {#if}'d away) so tree
                     expansion state and property tab state survive switching panes on
                     mobile. -->
                <div class={isNarrow.current && mobilePane !== "tree" ? "hidden" : "contents"}>
                    <TreePanel
                        width={isNarrow.current ? undefined : treeWidth}
                        onactivate={() => { mobilePane = "props"; }}
                    />
                </div>
                {#if !isNarrow.current}
                    <div
                        role="separator"
                        aria-orientation="vertical"
                        class="w-1 shrink-0 touch-none cursor-col-resize hover:bg-primary-500/50 active:bg-primary-500/70 transition-colors"
                        onpointerdown={handleSplitterPointerDown}
                    ></div>
                {/if}
                <!-- A column on a wide window, so the map can go above the tabs. The same element
                     either way, so switching where the map goes keeps the properties' state. -->
                <div class={isNarrow.current ? (mobilePane !== "props" ? "hidden" : "contents") : "flex flex-1 min-w-0 flex-col overflow-hidden"}>
                    {#if mapAbove}
                        <div class="map-dock-top flex shrink-0 max-h-[70%] border-b border-surface-200-800" style:height="{mapHeight}px">
                            <MapPanel onclose={() => mapPanelOpen.set(false)} />
                        </div>
                        <div
                            role="separator"
                            aria-orientation="horizontal"
                            class="h-1 shrink-0 touch-none cursor-row-resize hover:bg-primary-500/50 active:bg-primary-500/70 transition-colors"
                            onpointerdown={handleMapHeightSplitterPointerDown}
                        ></div>
                    {/if}
                    <PropertyEditor onback={isNarrow.current ? () => { mobilePane = "tree"; } : undefined} />
                </div>
                {#if mapBeside}
                    <div
                        role="separator"
                        aria-orientation="vertical"
                        class="w-1 shrink-0 touch-none cursor-col-resize hover:bg-primary-500/50 active:bg-primary-500/70 transition-colors"
                        onpointerdown={handleMapSplitterPointerDown}
                    ></div>
                    <div class="map-dock-side flex shrink-0 border-l border-surface-200-800" style:width="{mapWidth}px">
                        <MapPanel onclose={() => mapPanelOpen.set(false)} />
                    </div>
                {:else if showMap && isNarrow.current && mobilePane === "map"}
                    <MapPanel
                        onclose={() => mapPanelOpen.set(false)}
                        onback={() => { mapPanelOpen.set(false); mobilePane = "tree"; }}
                        onactivate={() => { mobilePane = "props"; mapPanelOpen.set(false); }}
                    />
                {/if}
            {/if}
            <!-- Outside Code View's branch, so opening Code View doesn't stop the game -->
            {#if showPreview && !isNarrow.current}
                <div
                    role="separator"
                    aria-orientation="vertical"
                    class="w-1 shrink-0 touch-none cursor-col-resize hover:bg-primary-500/50 active:bg-primary-500/70 transition-colors"
                    onpointerdown={handlePreviewSplitterPointerDown}
                ></div>
                <div class="preview-dock flex shrink-0 border-l border-surface-200-800" style:width="{previewWidth}px" style:max-width="60%">
                    <PreviewPane />
                </div>
            {:else if showPreview && isNarrow.current && mobilePane === "preview" && !$codeViewPanelOpen}
                <!-- Not with Code View, which takes the whole of a narrow window: the pane's frame
                     goes, and Preview loads a fresh one -->
                <PreviewPane onback={() => { closePreviewPane(); mobilePane = "tree"; }} />
            {/if}
        </div>
        {#if $debuggerPanelOpen && !isNarrow.current}
            <div
                role="separator"
                aria-orientation="horizontal"
                class="h-1 shrink-0 touch-none cursor-row-resize hover:bg-primary-500/50 active:bg-primary-500/70 transition-colors"
                onpointerdown={handleDebuggerSplitterPointerDown}
            ></div>
            <div class="debugger-dock flex shrink-0 max-h-[70%] border-t border-surface-200-800" style:height="{debuggerHeight}px">
                <DebuggerPanel onclose={() => debuggerPanelOpen.set(false)} />
            </div>
        {/if}
        <!-- Hidden while Code View is open: its unapplied edits aren't in what was checked, and a
             problem can't be shown there. -->
        {#if $checkPanelOpen && !$codeViewPanelOpen}
            <CheckPanel onclose={() => checkPanelOpen.set(false)} onnavigate={() => { mobilePane = "props"; }} />
        {/if}
    </main>

    {#if $addElementModal}
        <AddElementModal
            elementType={$addElementModal.type}
            parent={$addElementModal.parent}
            folder={$addElementModal.folder}
            inParent={$addElementModal.inParent}
            saveFromPreview={!!$addElementModal.fromPreview}
            onconfirm={handleAddConfirm}
            oncancel={() => addElementModal.set(null)}
        />
    {/if}

    {#if $addJavascriptModalOpen}
        <AddJavascriptModal
            onconfirm={(src) => { addJavascriptModalOpen.set(false); createJavascript(src); }}
            oncancel={() => addJavascriptModalOpen.set(false)}
        />
    {/if}

    {#if $addLibraryModalOpen}
        <AddLibraryModal
            onconfirm={(filename) => { addLibraryModalOpen.set(false); void createIncludedLibrary(filename); }}
            oncancel={() => addLibraryModalOpen.set(false)}
        />
    {/if}

    {#if $moveElementModal}
        <MoveElementModal
            elementKey={$moveElementModal}
            onconfirm={(parent) => { moveElement($moveElementModal!, parent); moveElementModal.set(null); }}
            oncancel={() => moveElementModal.set(null)}
        />
    {/if}

    {#if $moveToFolderModal}
        <MoveToFolderModal
            elementKey={$moveToFolderModal}
            onconfirm={(folder) => { setFunctionFolder($moveToFolderModal!, folder); moveToFolderModal.set(null); }}
            oncancel={() => moveToFolderModal.set(null)}
        />
    {/if}

    {#if $assetManagerOpen}
        <AssetManagerModal oncancel={() => assetManagerOpen.set(false)} />
    {/if}

    {#if $publishModalOpen}
        <PublishModal oncancel={() => publishModalOpen.set(false)} />
    {/if}
{:else if hasLoadedOnce}
    <!-- Defensive fallback: shouldn't normally be reached now that a genuine openGame() failure
         is caught by the lastFailedGameBytes branch above, but kept in case isLoaded somehow
         flips false without that store being set. -->
    <main class="flex flex-col items-center justify-center min-h-svh gap-6 p-8">
        <p class="text-error-600-400 max-w-[40ch] text-center whitespace-pre-wrap">{$lastOpenGameError ?? t("editPage.loadError")}</p>
        <button type="button" class="btn preset-filled-primary-500" onclick={() => goto(`${base}/open`)}>{t("editPage.backToHome")}</button>
    </main>
{:else}
    <!-- The page hasn't reached any terminal state yet: onMount hasn't run far enough to
         redirect away. Show the same spinner shell as the $loadingStatus branch rather than
         falling through to the error UI above. -->
    <main class="flex flex-col items-center justify-center min-h-svh gap-6 p-8">
        <div class="size-10 rounded-full border-4 border-surface-300-700 border-t-primary-500 animate-spin"></div>
        <p class="text-surface-600-400 text-sm">{t("editorStore.startingEditor")}</p>
    </main>
{/if}
