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
    let handle = $state.raw<DebuggerHandle | null>(null);
    const ready = $derived(!!$previewPane?.started && !!$previewPane?.canDebug);

    $effect(() => {
        if (!root) return;
        const source = editorDebugSource((element) => showToast(t("checkPanel.notFoundInPlayTest", { element }), "error"));
        const created = create(root, source, { isShowing: () => true });
        handle = created;
        setDebuggerWatching(true);
        const off = onDebugChanged(() => void created.refresh());
        return () => {
            off();
            setDebuggerWatching(false);
            created.destroy();
            handle = null;
        };
    });

    // Each game the pane starts (a new frame has a new key) starts on the Walkthrough tab, as the
    // player's dialog does when it opens. A restart of the same frame keeps the tab and selection.
    let openedFor: number | null = null;
    $effect(() => {
        const key = ready ? ($previewPane?.key ?? null) : null;
        if (key === null || !handle || key === openedFor) return;
        openedFor = key;
        void handle.open();
    });
</script>

<section class="debugger-panel flex min-h-0 min-w-0 flex-1 flex-col bg-surface-50-950" aria-labelledby="debugger-panel-title">
    <div class="flex shrink-0 items-center gap-2 px-3 py-1.5">
        <h2 id="debugger-panel-title" class="flex-1 text-xs font-semibold uppercase text-surface-600-400">{t("debuggerPanel.title")}</h2>
        <button type="button" class="debugger-panel-close inline-flex size-6 items-center justify-center rounded-container text-surface-600-400 hover:bg-surface-200-800 hover:text-primary-500" title={t("debuggerPanel.close")} aria-label={t("debuggerPanel.close")} onclick={onclose}>
            <X size={14} />
        </button>
    </div>
    {#if !ready}
        <p class="debugger-panel-waiting px-3 pb-2 text-sm text-surface-600-400">{t("debuggerPanel.waiting")}</p>
    {/if}
    <!-- The Debugger draws itself in here (debugger.ts). Kept while there's no game, so its tab,
         selection and column widths are still there when the next one starts. Hidden with a style,
         as debugger.css's display for its root would win over the hidden class. -->
    <div bind:this={root} class="debugger-panel-body flex-1 px-3 pb-2 text-sm" style:display={ready ? null : "none"}></div>
</section>

<style>
    /* Docked, the panel is short and wide: less space between the parts than the player's dialog */
    .debugger-panel-body :global(#qv-debugger-tabs) {
        margin-bottom: 0.5rem;
    }
    .debugger-panel-body :global(.qv-debugger-footer) {
        margin-top: 0.5rem;
        padding-top: 0.5rem;
    }
</style>
