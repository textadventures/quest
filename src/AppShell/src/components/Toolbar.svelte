<script lang="ts">
    // The editor's toolbar: back/forward, home, the game's name and save state on the left; on
    // the right, in groups, as a menu bar would be: File, then Add and Delete, then images,
    // Undo/Redo and Code view, then Preview and the overflow menu. The right-hand group sits just
    // after the game's name rather than at the screen's right edge, so its menus open from their
    // button's left edge, as a menu bar's do, unless that would go off the screen.
    import { AppBar } from "@skeletonlabs/skeleton-svelte";
    import { get } from "svelte/store";
    import { goto } from "$app/navigation";
    import { base } from "#lib/base-path.js";
    import {
        gameFilename, isLoaded, isDirty, isSaving, isEditingField, getLastEditedElement, saveError, retrySave, saveGame, saveGameAs, canSaveAs, backupGame, canBackup,
        publishModalOpen,
        openCheckPanel,
        startPreview,
        previewPaneAvailable,
        undo, redo, canUndo, canRedo,
        navigateBack, navigateForward, canGoBack, canGoForward,
        treeNodes, selectedKey, isGamebook, openAddModal,
        createExit, createTurnScript, createCommand, createVerb,
        deleteElement,
        assetManagerOpen,
        codeViewPanelOpen, mapPanelOpen,
        codeViewCloseRequested,
        applyPendingCodeViewEdits,
        showBackupReminder, treePanelVisible, revealBackupReminder, needsBackup,
    } from "#lib/editor-store.js";
    import { hasActiveCmView, cmUndo, cmRedo } from "#lib/code-editor-registry.js";
    import { settingsModalOpen } from "#lib/settings-store.js";
    import { t } from "#lib/i18n/index.js";
    import { isElectron } from "#lib/runtime.js";
    import { previewTarget, setPreviewTarget } from "#lib/preview-target-store.js";
    import type { TreeNode } from "#lib/types.js";
    import Home from "@lucide/svelte/icons/home";
    import ArrowLeft from "@lucide/svelte/icons/arrow-left";
    import ArrowRight from "@lucide/svelte/icons/arrow-right";
    import ImageIcon from "@lucide/svelte/icons/image";
    import Undo2 from "@lucide/svelte/icons/undo-2";
    import Redo2 from "@lucide/svelte/icons/redo-2";
    import Plus from "@lucide/svelte/icons/plus";
    import ChevronDown from "@lucide/svelte/icons/chevron-down";
    import PanelRight from "@lucide/svelte/icons/panel-right";
    import Trash2 from "@lucide/svelte/icons/trash-2";
    import Save from "@lucide/svelte/icons/save";
    import Download from "@lucide/svelte/icons/download";
    import Package from "@lucide/svelte/icons/package";
    import ListChecks from "@lucide/svelte/icons/list-checks";
    import Play from "@lucide/svelte/icons/play";
    import ExternalLink from "@lucide/svelte/icons/external-link";
    import Check from "@lucide/svelte/icons/check";
    import LoaderCircle from "@lucide/svelte/icons/loader-circle";
    import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
    import Circle from "@lucide/svelte/icons/circle";
    import Ellipsis from "@lucide/svelte/icons/ellipsis";
    import FileCode from "@lucide/svelte/icons/file-code";
    import MapIcon from "@lucide/svelte/icons/map";
    import SettingsIcon from "@lucide/svelte/icons/settings";
    import BookOpen from "@lucide/svelte/icons/book-open";
    import MessagesSquare from "@lucide/svelte/icons/messages-square";
    import DiscordIcon from "#components/DiscordIcon.svelte";
    import GithubIcon from "#components/GithubIcon.svelte";
    import DropdownMenu from "#components/DropdownMenu.svelte";
    import type { DropdownMenuItem } from "#components/DropdownMenu.svelte";
    import { isNarrow } from "#lib/layout.svelte.js";
    import { DOCS_URL } from "#lib/docs-links.js";

    const DISCORD_URL = "https://textadventures.co.uk/community/discord";
    const FORUM_URL = "https://textadventures.co.uk/forum";
    const GITHUB_URL = "https://github.com/textadventures/quest";
    function openLink(url: string) {
        window.open(url, "_blank", "noopener,noreferrer");
    }

    let saving = $state(false);

    // Edits autosave continuously, so this just flushes the current game
    // first, matching the File > New/Open flush pattern in +layout.svelte.
    async function handleHome() {
        if (get(isLoaded)) await saveGame();
        void goto(`${base}/open`);
    }

    // Clicking the chip itself steals focus away from whatever field the
    // author was mid-edit in — put it back once the save completes.
    async function handleSaveNow() {
        const field = getLastEditedElement();
        if (!(await applyPendingCodeViewEdits())) return;
        await saveGame();
        field?.focus();
    }

    async function handleSaveAs() {
        if (!(await applyPendingCodeViewEdits())) return;
        saving = true;
        try { await saveGameAs(); } finally { saving = false; }
    }

    // Nothing unsaved, saving or failed, any of which takes the save chip's place first.
    const saveStateQuiet = $derived(!$saveError && !$isSaving && !$isDirty && !$isEditingField);
    // When the "Saved" chip stands in for the backup reminder card.
    const reminderChipShown = $derived(
        saveStateQuiet && !!$gameFilename && $showBackupReminder && !$treePanelVisible,
    );
    // The "Not backed up" chip. Below lg there's room for only one chip: there it takes the
    // "Saved" chip's place (it says the game is saved too), and gives way to the other states.
    const notBackedUpChipShown = $derived(!!$gameFilename && $needsBackup && !reminderChipShown);

    async function handleBackup() {
        if (!(await applyPendingCodeViewEdits())) return;
        saving = true;
        try { await backupGame(); } finally { saving = false; }
    }

    async function handlePublish() {
        if (!(await applyPendingCodeViewEdits())) return;
        publishModalOpen.set(true);
    }

    // Applies Code View's edits and saves first (startPreview). The main action opens the Preview
    // where it was last opened (previewTarget, #3402): the pane (or restarts it), or a new tab.
    function handlePreview() {
        void startPreview({ newTab: !previewPaneAvailable || $previewTarget === "tab" });
    }

    // The split button's menu offers the other place, and choosing it makes that the main action's
    function handlePreviewElsewhere() {
        const target = $previewTarget === "tab" ? "pane" : "tab";
        setPreviewTarget(target);
        void startPreview({ newTab: target === "tab" });
    }

    const newTabLabel = isElectron() ? "toolbar.previewInNewWindow" : "toolbar.previewInNewTab";
    const previewMenuItems: DropdownMenuItem[] = $derived([
        $previewTarget === "tab"
            ? { label: t("toolbar.previewInPane"), action: handlePreviewElsewhere, icon: PanelRight }
            : { label: t(newTabLabel), action: handlePreviewElsewhere, icon: ExternalLink },
    ]);
    const previewTitle = $derived(previewPaneAvailable && $previewTarget === "tab"
        ? t(isElectron() ? "toolbar.previewGameInNewWindow" : "toolbar.previewGameInNewTab")
        : t("toolbar.previewGame"));

    // While a CodeEditor (per-script Code view, or the raw XML panel) is on screen and editable,
    // Undo/Redo act on its own CodeMirror history instead of Quest's model — otherwise these
    // buttons would silently undo/redo the last applied model change in the background while the
    // author is still looking at unrelated, not-yet-committed text.
    function handleUndo() {
        if (get(hasActiveCmView)) { cmUndo(); return; }
        undo();
    }
    function handleRedo() {
        if (get(hasActiveCmView)) { cmRedo(); return; }
        redo();
    }

    // Acts as a toggle: opens the raw XML panel if closed, or — if it's already open — asks it to
    // attempt closing (CodeViewPanel prompts to Apply/Discard first when there are unsaved edits,
    // rather than this just forcing it shut).
    function handleToggleCodeView() {
        if (get(codeViewPanelOpen)) {
            codeViewCloseRequested.update(n => n + 1);
        } else {
            codeViewPanelOpen.set(true);
        }
    }

    // Derive the currently selected tree node
    let selectedNode = $derived<TreeNode | null>(
        $treeNodes.find(n => n.key === $selectedKey) ?? null
    );

    let nt = $derived(selectedNode?.nodeType ?? "");
    // selectedNode.canDelete is authoritative (mirrors EditorController.CanDelete exactly —
    // "game", the gamebook player, and any built-in library are all already false there).
    // "header"/"other" and library-origin content are kept as extra client-side guards since
    // CanDelete doesn't know about tree presentation concerns.
    let canDelete = $derived(
        nt !== "" && nt !== "header" && nt !== "other" && !selectedNode?.isLibrary && !!selectedNode?.canDelete
    );

    // Context-sensitive add options. Function/Timer/Walkthrough/Library/Template/
    // Dynamic Template/Type/JavaScript live under the "Advanced" tree node instead
    // (see PropertyEditor's ADVANCED_ADDERS) — they're rare enough that they don't
    // earn a slot in this always-visible dropdown.
    type AddOption = { label: string; action: () => void };
    // Gamebook pages are always flat (no rooms/objects/exits/verbs/commands), so
    // the only add option is a single top-level "Add Page".
    let addOptions = $derived<AddOption[]>($isGamebook ? [
        { label: t("toolbar.addPage"), action: () => openAddModal("page", null) },
    ] : [
        // Always available
        { label: t("toolbar.addRoom"), action: () => openAddModal("room", null) },
        // Context-sensitive: when a room or object is selected (but not a read-only
        // library-origin one — same restriction as the tree's own "…" menu).
        ...(!selectedNode?.isLibrary && (nt === "room" || nt === "object") ? [
            { label: t("toolbar.addObjectIn", { name: selectedNode!.text }), action: () => openAddModal("object", selectedNode!.key) },
        ] : []),
        ...(!selectedNode?.isLibrary && nt === "room" ? [
            { label: t("toolbar.addRoomIn", { name: selectedNode!.text }), action: () => openAddModal("room", selectedNode!.key) },
            { label: t("toolbar.addExitFrom", { name: selectedNode!.text }), action: () => createExit(selectedNode!.key) },
        ] : []),
        ...(!selectedNode?.isLibrary && (nt === "room" || nt === "object") ? [
            { label: t("toolbar.addCommandTo", { name: selectedNode!.text }), action: () => createCommand(selectedNode!.key) },
            { label: t("toolbar.addVerbTo", { name: selectedNode!.text }), action: () => createVerb(selectedNode!.key) },
            { label: t("toolbar.addTurnScriptTo", { name: selectedNode!.text }), action: () => createTurnScript(selectedNode!.key) },
        ] : []),
        // A turn script under the game runs everywhere (the game's Scripts tab has the same adder).
        ...(nt === "game" ? [
            { label: t("toolbar.addTurnScriptTo", { name: selectedNode!.text }), action: () => createTurnScript(selectedNode!.key) },
        ] : []),
        // Text Adventure dialogue pages. Created under the selected room/object/page
        // when there is one — the natural authoring structure for dialogue — and at
        // the top level otherwise.
        !selectedNode?.isLibrary && (nt === "room" || nt === "object" || nt === "page")
            ? { label: t("toolbar.addPageIn", { name: selectedNode!.text }), action: () => openAddModal("page", selectedNode!.key) }
            : { label: t("toolbar.addPage"), action: () => openAddModal("page", null) },
    ]);

    // File menu (desktop): Save As / Backup / Check game / Publish, each only present under
    // the same conditions the old individual buttons used.
    let fileMenuItems = $derived.by((): DropdownMenuItem[] => {
        const items: DropdownMenuItem[] = [];
        if ($canSaveAs) items.push({ label: t("toolbar.saveAs"), action: handleSaveAs, icon: Save, disabled: saving });
        if ($canBackup) items.push({ label: t("toolbar.backup"), action: handleBackup, icon: Download, disabled: saving });
        // Not while Code View is open: the check can't see its unapplied edits.
        items.push({ label: t("toolbar.checkGame"), action: openCheckPanel, icon: ListChecks, disabled: $codeViewPanelOpen });
        if ($gameFilename) items.push({ label: t("toolbar.publish"), action: handlePublish, icon: Package });
        return items;
    });

    // Overflow (⋯) menu: on desktop just the community links (reserved future
    // home for anything that doesn't earn a top-level slot). On mobile it also
    // absorbs everything that doesn't fit the collapsed toolbar — Delete,
    // Assets/Undo/Redo, and the File menu's items — since Add and Preview stay
    // as visible icon-only buttons.
    let overflowItems = $derived.by((): DropdownMenuItem[] => {
        const links: DropdownMenuItem[] = [
            { label: t("toolbar.documentation"), action: () => openLink(DOCS_URL), icon: BookOpen },
            { label: t("toolbar.discord"), action: () => openLink(DISCORD_URL), icon: DiscordIcon },
            { label: t("toolbar.forum"), action: () => openLink(FORUM_URL), icon: MessagesSquare },
            { label: t("toolbar.github"), action: () => openLink(GITHUB_URL), icon: GithubIcon },
            { label: t("common.settings"), action: () => settingsModalOpen.set(true), icon: SettingsIcon },
        ];
        if (!isNarrow.current) return links;

        const fileItems = fileMenuItems;
        if (fileItems.length > 0) fileItems[0] = { ...fileItems[0], divider: true };
        links[0] = { ...links[0], divider: true };

        return [
            { label: t("common.delete"), action: () => selectedNode && deleteElement(selectedNode.key), icon: Trash2, disabled: $codeViewPanelOpen || !canDelete },
            { label: t("toolbar.manageAssets"), action: () => assetManagerOpen.set(true), icon: ImageIcon, divider: true },
            { label: $hasActiveCmView ? t("toolbar.undoInCodeEditor") : t("toolbar.undo"), action: handleUndo, icon: Undo2, disabled: $hasActiveCmView ? false : !$canUndo },
            { label: $hasActiveCmView ? t("toolbar.redoInCodeEditor") : t("toolbar.redo"), action: handleRedo, icon: Redo2, disabled: $hasActiveCmView ? false : !$canRedo },
            { label: t("toolbar.rawXmlCodeView"), action: handleToggleCodeView, icon: FileCode },
            ...(!$isGamebook ? [{ label: t("toolbar.map"), action: () => mapPanelOpen.set(true), icon: MapIcon, disabled: $codeViewPanelOpen }] : []),
            ...fileItems,
            ...links,
        ];
    });
</script>

<AppBar>
    <!-- Two columns: the lead, and the buttons straight after it -->
    <AppBar.Toolbar class="grid-cols-[auto_1fr]">
        <AppBar.Lead class="flex-1 min-w-0">
            <div class="flex items-center min-w-0">
                {#if $isLoaded}
                    <button
                        type="button"
                        class="toolbar-icon-btn shrink-0"
                        onclick={() => navigateBack()}
                        disabled={!$canGoBack}
                        title={t("toolbar.back")}
                        aria-label={t("toolbar.back")}
                    ><ArrowLeft size={16} /></button>
                    <button
                        type="button"
                        class="toolbar-icon-btn mr-2 shrink-0"
                        onclick={() => navigateForward()}
                        disabled={!$canGoForward}
                        title={t("toolbar.forward")}
                        aria-label={t("toolbar.forward")}
                    ><ArrowRight size={16} /></button>
                {/if}
                <button
                    type="button"
                    class="toolbar-icon-btn mr-2 shrink-0"
                    onclick={handleHome}
                    title={t("toolbar.backToHome")}
                    aria-label={t("toolbar.backToHome")}
                ><Home size={16} /></button>
                {#if $gameFilename}
                    <span class="font-mono text-sm font-medium truncate min-w-0">{$gameFilename}</span>
                {/if}
                <span role="status" aria-live="polite" class="contents">
                    {#if $saveError}
                        <button
                            type="button"
                            class="save-chip save-chip-error shrink-0"
                            onclick={() => retrySave()}
                            title={$saveError}
                        ><TriangleAlert size={13} /> <span class="hidden lg:inline">{t("toolbar.saveFailedRetry")}</span></button>
                    {:else if $isSaving}
                        <span class="save-chip save-chip-saving shrink-0"><LoaderCircle size={13} class="animate-spin" /> <span class="hidden lg:inline">{t("toolbar.saving")}</span></span>
                    {:else if $isDirty || $isEditingField}
                        <button
                            type="button"
                            class="save-chip save-chip-unsaved shrink-0"
                            onclick={handleSaveNow}
                            title={t("toolbar.saveNow")}
                        ><Circle size={8} fill="currentColor" /> <span class="hidden lg:inline">{t("toolbar.unsaved")}</span></button>
                    {:else if reminderChipShown}
                        <!-- Stands in for the backup reminder card while the tree isn't shown. The
                             download icon takes the check's place, so the chip keeps its width. -->
                        <button
                            type="button"
                            class="save-chip save-chip-saved save-chip-backup shrink-0"
                            onclick={revealBackupReminder}
                            title={t("backupReminder.chipTitle")}
                            aria-label={t("backupReminder.chipTitle")}
                        ><Download size={13} /> <span class="hidden lg:inline">{t("toolbar.saved")}</span></button>
                    {:else if $gameFilename}
                        <span class="save-chip save-chip-saved shrink-0" class:save-chip-wide-only={notBackedUpChipShown}><Check size={13} /> <span class="hidden lg:inline">{t("toolbar.saved")}</span></span>
                    {/if}
                </span>
                <!-- A local draft with changes no backup has: saved, but only in this browser,
                     which may clear it (see backup-warning-store.ts). Downloads a backup. Not while
                     the "Saved" chip stands in for the reminder card, which says the same. Outside
                     the status region, so it isn't read out after every save. -->
                {#if notBackedUpChipShown}
                    <button
                        type="button"
                        class="save-chip save-chip-not-backed-up shrink-0"
                        class:save-chip-wide-only={!saveStateQuiet}
                        onclick={handleBackup}
                        disabled={saving}
                        title={t("toolbar.notBackedUpTitle")}
                    ><Download size={13} /> <span class="hidden xl:inline">{t("toolbar.notBackedUp")}</span></button>
                {/if}
            </div>
        </AppBar.Lead>
        <AppBar.Trail>
            <div class="flex gap-1.5 items-center">
                <!-- File menu: desktop only — its items are folded into the ⋯ menu on mobile -->
                {#if fileMenuItems.length > 0}
                    <div class="hidden md:block">
                        <DropdownMenu items={fileMenuItems} align="left">
                            {#snippet trigger(toggle, open)}
                                <button type="button" class="btn btn-xs preset-outlined-primary-500" onclick={toggle} disabled={saving} title={t("toolbar.file")}
                                    aria-haspopup="menu" aria-expanded={open}
                                >{t("toolbar.file")} <ChevronDown size={12} /></button>
                            {/snippet}
                        </DropdownMenu>
                    </div>
                    <div class="toolbar-divider hidden md:block"></div>
                {/if}
                <!-- Add dropdown: icon-only below md. Disabled while the raw XML panel is open —
                     there's no tree selection context there, and the tree itself isn't even
                     mounted (see edit/+page.svelte), so these actions have nothing to act on. -->
                <DropdownMenu items={addOptions} align="left">
                    {#snippet trigger(toggle, open)}
                        <button
                            type="button"
                            class="btn btn-xs preset-outlined-primary-500"
                            onclick={toggle}
                            disabled={$codeViewPanelOpen}
                            title={t("toolbar.addElement")}
                            aria-haspopup="menu"
                            aria-expanded={open}
                        ><Plus size={14} /> <span class="hidden md:inline">{t("toolbar.add")}</span> <ChevronDown size={12} class="hidden md:inline" /></button>
                    {/snippet}
                </DropdownMenu>
                <!-- Delete button: always rendered, disabled when nothing deletable is
                     selected (or the raw XML panel is open — see the Add dropdown above), so
                     surrounding buttons don't shift as selection changes.
                     Desktop only — folded into the ⋯ menu on mobile — and icon-only below lg,
                     where the toolbar needs the room. -->
                <button
                    type="button"
                    class="btn btn-xs preset-outlined-error-500 hidden md:inline-flex"
                    onclick={() => selectedNode && deleteElement(selectedNode.key)}
                    disabled={$codeViewPanelOpen || !canDelete}
                    title={canDelete ? t("toolbar.deleteTitleNamed", { name: selectedNode?.text ?? "" }) : t("toolbar.deleteTitle")}
                    aria-label={t("common.delete")}
                ><Trash2 size={14} /> <span class="hidden lg:inline">{t("common.delete")}</span></button>
                <div class="toolbar-divider hidden md:block"></div>
                <button type="button" class="toolbar-icon-btn !hidden md:!inline-flex" onclick={() => assetManagerOpen.set(true)} title={t("toolbar.manageAssets")} aria-label={t("toolbar.manageAssets")}><ImageIcon size={16} /></button>
                <button type="button" class="toolbar-icon-btn !hidden md:!inline-flex" onclick={handleUndo} disabled={$hasActiveCmView ? false : !$canUndo} title={$hasActiveCmView ? t("toolbar.undoInCodeEditor") : t("toolbar.undo")} aria-label={$hasActiveCmView ? t("toolbar.undoInCodeEditor") : t("toolbar.undo")}><Undo2 size={16} /></button>
                <button type="button" class="toolbar-icon-btn !hidden md:!inline-flex" onclick={handleRedo} disabled={$hasActiveCmView ? false : !$canRedo} title={$hasActiveCmView ? t("toolbar.redoInCodeEditor") : t("toolbar.redo")} aria-label={$hasActiveCmView ? t("toolbar.redoInCodeEditor") : t("toolbar.redo")}><Redo2 size={16} /></button>
                <button type="button" class="toolbar-icon-btn !hidden md:!inline-flex" onclick={handleToggleCodeView} title={t("toolbar.rawXmlCodeView")} aria-label={t("toolbar.rawXmlCodeView")}><FileCode size={16} /></button>
                {#if !$isGamebook}
                    <!-- The room map, beside the properties (MapPanel). Not while the raw XML panel
                         is open, which takes the place of the whole workspace. -->
                    <button type="button" class="toolbar-icon-btn toolbar-map-btn !hidden md:!inline-flex" class:toolbar-icon-btn-on={$mapPanelOpen} onclick={() => mapPanelOpen.update(open => !open)} disabled={$codeViewPanelOpen} title={t("toolbar.map")} aria-label={t("toolbar.map")} aria-pressed={$mapPanelOpen}><MapIcon size={16} /></button>
                {/if}
                <div class="toolbar-divider hidden md:block"></div>
                {#if $gameFilename}
                    {#if previewPaneAvailable}
                        <!-- A split button: the Preview where it was last opened, or the other place from the menu -->
                        <div class="inline-flex">
                            <button type="button" class="btn btn-xs preset-filled-primary-500 rounded-r-none" onclick={handlePreview} title={previewTitle}><Play size={14} /> <span class="hidden min-[800px]:inline">{t("toolbar.preview")}</span></button>
                            <DropdownMenu items={previewMenuItems} align="left">
                                {#snippet trigger(toggle, open)}
                                    <button type="button" class="btn btn-xs preset-filled-primary-500 rounded-l-none border-l border-primary-700 px-1 min-w-6 h-full" onclick={toggle} title={t("toolbar.previewOptions")} aria-label={t("toolbar.previewOptions")} aria-haspopup="menu" aria-expanded={open}><ChevronDown size={14} /></button>
                                {/snippet}
                            </DropdownMenu>
                        </div>
                    {:else}
                        <button type="button" class="btn btn-xs preset-filled-primary-500" onclick={handlePreview} title={t("toolbar.previewGame")}><Play size={14} /> <span class="hidden md:inline">{t("toolbar.preview")}</span></button>
                    {/if}
                {/if}
                <!-- Overflow menu: community links + Settings on desktop; also Delete/Assets/
                     Undo/Redo/File-menu items on mobile (see overflowItems) -->
                <DropdownMenu items={overflowItems} align="left">
                    {#snippet trigger(toggle, open)}
                        <button type="button" class="toolbar-icon-btn" onclick={toggle} title={t("toolbar.more")} aria-label={t("toolbar.more")} aria-haspopup="menu" aria-expanded={open}><Ellipsis size={16} /></button>
                    {/snippet}
                </DropdownMenu>
            </div>
        </AppBar.Trail>
    </AppBar.Toolbar>
</AppBar>

<style>
    .toolbar-icon-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 2rem;
        height: 2rem;
        border-radius: var(--radius-container);
        color: var(--color-surface-600-400);
    }
    .toolbar-icon-btn:hover:not(:disabled) {
        background-color: var(--color-surface-100-800);
        color: var(--color-primary-600-400);
    }
    .toolbar-icon-btn-on {
        background-color: var(--color-surface-100-800);
        color: var(--color-primary-600-400);
    }
    .toolbar-icon-btn:disabled {
        opacity: 0.4;
    }
    .toolbar-divider {
        width: 1px;
        height: 1.25rem;
        background-color: var(--color-surface-200-800);
        margin: 0 0.25rem;
    }
    .save-chip {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        margin-left: 0.75rem;
        padding: 0.15rem 0.55rem 0.15rem 0.45rem;
        border: none;
        border-radius: 999px;
        font: inherit;
        font-size: 0.75rem;
        font-weight: 600;
        line-height: 1.4;
        white-space: nowrap;
    }
    .save-chip-saved,
    .save-chip-saving,
    .save-chip-unsaved {
        min-width: 6.25rem;
        justify-content: center;
    }
    /* Just the icon below lg, where the toolbar's buttons need the room */
    @media (max-width: 1023px) {
        .save-chip-saved,
        .save-chip-saving,
        .save-chip-unsaved {
            min-width: 0;
        }
        .save-chip-wide-only {
            display: none;
        }
    }
    .save-chip-saved {
        color: var(--color-success-600-400);
        background-color: color-mix(in srgb, var(--color-success-500) 12%, transparent);
    }
    .save-chip-saving {
        color: var(--color-surface-600-400);
    }
    .save-chip-unsaved {
        color: var(--color-warning-600-400);
        background-color: color-mix(in srgb, var(--color-warning-500) 12%, transparent);
        cursor: pointer;
    }
    .save-chip-unsaved:hover {
        text-decoration: underline;
    }
    .save-chip-backup {
        cursor: pointer;
    }
    /* Not a warning, but not the all-clear green either. Next to the "Saved" chip, so it doesn't
       need that chip's left margin. */
    .save-chip-not-backed-up {
        margin-left: 0.375rem;
        color: var(--color-primary-700-300);
        background-color: color-mix(in srgb, var(--color-primary-500) 12%, transparent);
        cursor: pointer;
    }
    .save-chip-not-backed-up:hover {
        text-decoration: underline;
    }
    /* Alone below lg (see notBackedUpChipShown), so it keeps the other chips' margin there */
    @media (max-width: 1023px) {
        .save-chip-not-backed-up {
            margin-left: 0.75rem;
        }
    }
    .save-chip-backup:hover {
        text-decoration: underline;
    }
    .save-chip-error {
        color: var(--color-error-600-400);
        background-color: color-mix(in srgb, var(--color-error-500) 12%, transparent);
        cursor: pointer;
    }
    .save-chip-error:hover {
        text-decoration: underline;
    }
</style>

