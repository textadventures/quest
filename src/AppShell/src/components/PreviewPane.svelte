<script lang="ts">
    import { onDestroy } from "svelte";
    import { setPreviewTarget } from "#lib/preview-target-store.js";
    import { previewPane, previewPaneFocusPending, connectPreviewPane, previewPaneUnmounted, restartPreview, replayPreview, savePreviewAsWalkthrough, openPreviewDebugger, closePreviewPane, startPreview, debuggerPanelOpen } from "#lib/editor-store.js";
    import { t, tPlural } from "#lib/i18n/index.js";
    import { isElectron } from "#lib/runtime.js";
    import X from "@lucide/svelte/icons/x";
    import ChevronLeft from "@lucide/svelte/icons/chevron-left";
    import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
    import FastForward from "@lucide/svelte/icons/fast-forward";
    import Bug from "@lucide/svelte/icons/bug";
    import ExternalLink from "@lucide/svelte/icons/external-link";
    import ListPlus from "@lucide/svelte/icons/list-plus";

    // The Preview pane (#2937, docs/preview-pane-and-replay.md): the game in a frame beside the
    // properties, playing in the player's embedded mode (?embed=1), which leaves its Restart and
    // Debug buttons to this header. The frame posts 'ready' to this window, and gets one end of a
    // MessageChannel back ('preview-port'), which the editor store uses from then on. The header's
    // buttons send the player messages over it.
    interface Props {
        // On a narrow window the pane is a view of its own, with a way back to the tree
        onback?: () => void;
    }
    const { onback }: Props = $props();

    let frame = $state<HTMLIFrameElement | undefined>();
    const pane = $derived($previewPane);

    // Only this pane's frame gets a port, and only once per frame it loads
    $effect(() => {
        function onMessage(event: MessageEvent) {
            if (!frame || event.source !== frame.contentWindow || event.data?.type !== "ready") return;
            const channel = new MessageChannel();
            const origin = new URL(frame.src, window.location.href).origin;
            frame.contentWindow!.postMessage({ type: "preview-port" }, origin, [channel.port2]);
            void connectPreviewPane(channel.port1);
        }
        window.addEventListener("message", onMessage);
        return () => window.removeEventListener("message", onMessage);
    });

    // The frame is going (the pane closed, or on a narrow window the author went to another
    // view), so its link isn't used again: the next Preview loads a fresh one
    onDestroy(previewPaneUnmounted);

    // A Preview or a Restart is a click on purpose, so the game gets the cursor. The player only
    // takes focus while its frame has it, so if the author clicks back into the editor while the
    // game starts, the cursor stays there. A frame mounted again (moving between the wide and
    // narrow layouts) doesn't take focus by itself.
    $effect(() => {
        if (!$previewPaneFocusPending || !frame) return;
        previewPaneFocusPending.set(false);
        frame.focus();
    });

    // The desktop app opens the Preview in a window of its own
    const newTabLabel = isElectron() ? "previewPane.openInNewWindow" : "previewPane.openInNewTab";

    // What Replay to here would do, after the walkthrough the game started by playing, if any
    const replayTitle = $derived(!pane ? "" : pane.replaying ? t("previewPane.replaying")
        : pane.walkthrough ? (pane.steps > 0 ? tPlural("previewPane.replayWalkthroughTitle", pane.steps, { walkthrough: pane.walkthrough }) : t("previewPane.replayWalkthroughOnly", { walkthrough: pane.walkthrough }))
        : pane.steps > 0 ? tPlural("previewPane.replayTitle", pane.steps) : t("previewPane.replayNothing"));
    const saveTitle = $derived(pane?.walkthrough ? t("previewPane.saveWalkthroughAfter", { walkthrough: pane.walkthrough }) : t("previewPane.saveWalkthroughTitle"));

    // Makes a new tab the toolbar's Preview from then on, as its menu's Open in new tab does
    function openInNewTab() {
        setPreviewTarget("tab");
        void startPreview({ newTab: true });
    }
</script>

{#if pane}
    <section class="preview-pane flex flex-1 min-w-0 flex-col bg-surface-50-950" aria-label={t("previewPane.title")}>
        <header class="flex shrink-0 items-center gap-1 border-b border-surface-200-800 px-2 py-1">
            {#if onback}
                <button type="button" class="preview-pane-btn" onclick={onback} title={t("previewPane.back")} aria-label={t("previewPane.back")}><ChevronLeft size={16} /></button>
            {/if}
            <!-- Styled as the Map panel's title, which can sit beside it -->
            <h2 class="flex-1 truncate text-xs font-semibold uppercase text-surface-600-400">{t("previewPane.title")}</h2>
            <!-- Replay to here (docs/preview-pane-and-replay.md, decision 6): what it would replay, and
                 whether it can, come from the player's 'state' -->
            <button
                type="button"
                class="preview-pane-replay"
                onclick={replayPreview}
                disabled={!pane.canReplay}
                title={replayTitle}
            ><FastForward size={14} /> <span class="truncate">{pane.replaying ? t("previewPane.replaying") : t("previewPane.replay")}</span></button>
            <!-- Save as walkthrough (#3320): the steps Replay to here would replay, as a new walkthrough -->
            <button
                type="button"
                class="preview-pane-btn preview-pane-save-walkthrough"
                onclick={savePreviewAsWalkthrough}
                disabled={!pane.canReplay || pane.steps === 0}
                title={saveTitle}
                aria-label={t("previewPane.saveWalkthrough")}
            ><ListPlus size={16} /></button>
            <button type="button" class="preview-pane-btn" onclick={restartPreview} title={t("previewPane.restart")} aria-label={t("previewPane.restart")}><RotateCcw size={16} /></button>
            {#if pane.canDebug}
                <!-- On a wide window the editor's Debugger panel, docked below; on a narrow one, where the
                     frame fills the window, the player's own Debugger in the frame -->
                {#if onback}
                    <button type="button" class="preview-pane-btn" onclick={openPreviewDebugger} title={t("previewPane.debugger")} aria-label={t("previewPane.debugger")}><Bug size={16} /></button>
                {:else}
                    <button type="button" class="preview-pane-btn preview-pane-debugger" class:active={$debuggerPanelOpen} onclick={() => debuggerPanelOpen.update(open => !open)} title={t("previewPane.debugger")} aria-label={t("previewPane.debugger")} aria-pressed={$debuggerPanelOpen}><Bug size={16} /></button>
                {/if}
            {/if}
            <button type="button" class="preview-pane-btn" onclick={openInNewTab} title={t(newTabLabel)} aria-label={t(newTabLabel)}><ExternalLink size={16} /></button>
            {#if !onback}
                <button type="button" class="preview-pane-btn" onclick={closePreviewPane} title={t("previewPane.close")} aria-label={t("previewPane.close")}><X size={16} /></button>
            {/if}
        </header>
        <!-- In the desktop app the frame is another origin (static-server.ts), which gets none of these
             unless they're allowed here: a game's controller, sound and videos -->
        {#key pane.key}
            <iframe
                bind:this={frame}
                class="preview-pane-frame flex-1 w-full border-0"
                src={pane.src}
                title={t("previewPane.frameTitle")}
                allow="clipboard-write; fullscreen; autoplay; gamepad; encrypted-media"
            ></iframe>
        {/key}
    </section>
{/if}

<style>
    .preview-pane-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 1.75rem;
        height: 1.75rem;
        border-radius: var(--radius-container);
        color: var(--color-surface-600-400);
    }
    .preview-pane-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
    .preview-pane-btn:hover:not(:disabled) {
        background-color: var(--color-surface-100-800);
        color: var(--color-primary-600-400);
    }
    .preview-pane-btn.active {
        background-color: var(--color-surface-100-800);
        color: var(--color-primary-600-400);
    }
    .preview-pane-replay {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        min-width: 0;
        height: 1.75rem;
        padding: 0 0.5rem;
        border-radius: var(--radius-container);
        font-size: 0.75rem;
        color: var(--color-surface-700-300);
    }
    .preview-pane-replay:hover:not(:disabled) {
        background-color: var(--color-surface-100-800);
        color: var(--color-primary-800-400);
    }
    .preview-pane-replay:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
</style>
