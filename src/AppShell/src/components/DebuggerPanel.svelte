<script lang="ts">
    import { previewPane, setDebuggerWatching, onDebugChanged } from "#lib/editor-store.js";
    import { create, editorDebugSource, type DebuggerHandle } from "#lib/debugger.js";
    import { showToast } from "#lib/toast.js";
    import { t } from "#lib/i18n/index.js";
    import X from "@lucide/svelte/icons/x";

    // The Debugger docked below the editor's panels (docs/debugger-in-editor.md): the player's own
    // Debugger (#lib/debugger.ts), reading the game in the Preview pane over the pane's link. While
    // it's open it watches, so the player says after every turn that it should read the game again.
    // It shows only while the pane's game has started and allows debugging; otherwise it says how
    // to get it, and fills again when the next game starts.
    interface Props {
        onclose: () => void;
    }
    const { onclose }: Props = $props();

    let root = $state<HTMLDivElement | undefined>();
    // The title and close button go on the Debugger's tab row (tabsStart, tabsEnd), so the panel
    // spends no height on a header. They're put back here before the Debugger goes.
    let holder = $state<HTMLDivElement | undefined>();
    let tabsStart = $state<HTMLDivElement | undefined>();
    let tabsEnd = $state<HTMLDivElement | undefined>();
    let handle = $state.raw<DebuggerHandle | null>(null);
    const ready = $derived(!!$previewPane?.started && !!$previewPane?.canDebug);

    $effect(() => {
        if (!root || !holder || !tabsStart || !tabsEnd) return;
        const source = editorDebugSource((element) => showToast(t("checkPanel.notFoundInPlayTest", { element }), "error"));
        const created = create(root, source, { isShowing: () => true, tabsStart, tabsEnd, tabClass });
        const [home, start, end] = [holder, tabsStart, tabsEnd];
        handle = created;
        setDebuggerWatching(true);
        const off = onDebugChanged(() => void created.refresh());
        return () => {
            off();
            setDebuggerWatching(false);
            home.append(start, end);
            created.destroy();
            handle = null;
        };
    });

    // Each game the pane starts (a new frame has a new key) starts on the Walkthrough tab, as the
    // player's dialog does when it opens. A restart of the same frame keeps the tab and selection.
    let openedFor: number | null = null;

    // The Debugger's tabs look like the property editor's (PropertyEditor.svelte's tabClass)
    function tabClass(selected: boolean): string {
        return selected
            ? "px-3 py-1.5 text-xs whitespace-nowrap transition-colors text-primary-600-400 border-b-2 border-primary-500 font-medium"
            : "px-3 py-1.5 text-xs whitespace-nowrap transition-colors text-surface-600-400 hover:text-surface-900-100";
    }
    $effect(() => {
        const key = ready ? ($previewPane?.key ?? null) : null;
        if (key === null || !handle || key === openedFor) return;
        openedFor = key;
        void handle.open();
    });
</script>

<section class={["debugger-panel flex min-h-0 min-w-0 flex-1 flex-col bg-surface-50-950 px-3 pt-1.5 pb-2", { waiting: !ready }]} aria-labelledby="debugger-panel-title">
    <!-- The Debugger draws itself in here (debugger.ts), with the title and close button from the
         holder on its tab row. Kept while there's no game, so its tab, selection and column widths
         are still there when the next one starts: only its tabs and panes are hidden then. -->
    <div bind:this={root} class="debugger-panel-body min-h-0 flex-1"></div>
    <div bind:this={holder} hidden>
        <div bind:this={tabsStart} class="debugger-panel-start flex min-w-0 items-center gap-3">
            <h2 id="debugger-panel-title" class="text-xs font-semibold uppercase text-surface-600-400">{t("debuggerPanel.title")}</h2>
            {#if !ready}
                <p class="debugger-panel-waiting min-w-0 truncate text-sm text-surface-600-400">{t("debuggerPanel.waiting")}</p>
            {/if}
        </div>
        <div bind:this={tabsEnd} class="ml-auto shrink-0">
            <button type="button" class="debugger-panel-close inline-flex size-6 items-center justify-center rounded-container text-surface-600-400 hover:bg-surface-100-800 hover:text-primary-600-400" title={t("debuggerPanel.close")} aria-label={t("debuggerPanel.close")} onclick={onclose}>
                <X size={14} />
            </button>
        </div>
    </div>
</section>

<style>
    /* Docked, the panel is short and wide, so it spends as little height as it can on anything but
       the attribute table: less space between the parts than the player's dialog, and the override
       box in a column beside the table rather than below it. */
    /* The editor's own size (its tree, fields and inputs are text-xs in this theme): Skeleton's
       table, button and input classes would make the Debugger's text bigger than the editor's
       around it. The column headings stay a little smaller, as they're in capitals. */
    .debugger-panel-body,
    .debugger-panel-body :global(:is(.btn, .table, .qv-debugger-list-item, .qv-debugger-input, #qv-debugger-override *, #qv-debugger-detail *)) {
        font-size: var(--text-xs);
    }
    .debugger-panel-body :global(:is(.qv-debugger-table thead th, .qv-debugger-table thead th *, #qv-debugger-list-sort, #qv-debugger-list-sort *)) {
        font-size: calc(var(--text-xs) * 0.875);
    }
    /* A strip with a line under it, as the property editor's tabs have */
    .debugger-panel-body :global(#qv-debugger-tabbar) {
        margin-bottom: 0.5rem;
        border-bottom: 1px solid var(--color-surface-200-800);
    }
    .debugger-panel-body :global(#qv-debugger-tabs) {
        gap: 0;
        flex-wrap: nowrap;
        overflow-x: auto;
        align-self: stretch;
    }
    .debugger-panel-body :global(.qv-debugger-footer) {
        margin-top: 0.5rem;
        padding-top: 0.5rem;
    }
    .debugger-panel-body :global(#qv-debugger-detail:has(> #qv-debugger-override)) {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(14rem, 22rem);
        grid-template-rows: auto minmax(0, 1fr);
        column-gap: 1rem;
    }
    .debugger-panel-body :global(#qv-debugger-detail > #qv-debugger-override) {
        grid-column: 2;
        grid-row: 1 / span 2;
        margin-top: 0;
        padding-top: 0;
        border-top: none;
        border-left: 1px solid var(--color-surface-300-700);
        padding-left: 1rem;
    }
    /* One line a row, cut short with an ellipsis: the whole value is in the row's title, and in the
       column beside the table when the row is selected */
    .debugger-panel-body :global(.qv-debugger-table tbody td) {
        padding-block: 0.25rem;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .debugger-panel-body :global(#qv-debugger-detail > #qv-debugger-override) {
        overflow-y: auto;
    }
    /* The Debugger's own words are English, as in the player's dialog */
    .debugger-panel-body :global(#qv-debugger-detail > #qv-debugger-override:empty)::before {
        content: "Click an attribute to change its value.";
        font-size: 0.75rem;
        color: var(--color-surface-600-400);
    }
    .debugger-panel-body :global(#qv-debugger-detail > :first-child) {
        grid-column: 1;
    }
    .debugger-panel-body :global(#qv-debugger-detail > .qv-debugger-scroll) {
        grid-column: 1;
        grid-row: 2;
    }
    /* With no game, only the title, the message and the close button */
    .debugger-panel.waiting :global(#qv-debugger-tabs),
    .debugger-panel.waiting :global(#qv-debugger-panes) {
        display: none;
    }
</style>
