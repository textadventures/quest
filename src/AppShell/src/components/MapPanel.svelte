<script lang="ts">
    import { onMount } from "svelte";
    import { get } from "svelte/store";
    import { getMapData, modelVersion, selectNode, selectedKey, treeNodes, resolveAssetUrl, matchReturnExit } from "#lib/editor-store.js";
    import { t, tPlural } from "#lib/i18n/index.js";
    import { createEditorMap, type EditorMap, type Scene } from "#lib/map.js";
    import X from "@lucide/svelte/icons/x";
    import ChevronLeft from "@lucide/svelte/icons/chevron-left";
    import Scan from "@lucide/svelte/icons/scan";
    import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
    import Info from "@lucide/svelte/icons/info";
    import ChevronDown from "@lucide/svelte/icons/chevron-down";

    // A read-only map of the game's rooms (issue #2917), laid out from their exits as the player's
    // map would lay them out, whether or not the game shows the map to players. Clicking a room
    // selects it, and selecting a room (or anything in one) in the tree shows it here. The layout
    // and drawing are the player's own (src/WasmPlayer/ui-v2/src/map, through #lib/map.ts). It redraws from the
    // whole game after every change, so it's never out of step with the properties.
    interface Props {
        onclose: () => void;
        // On a narrow window the map is a view of its own, with a way back to the tree, and
        // clicking a room goes on to its properties
        onback?: () => void;
        onactivate?: () => void;
    }
    const { onclose, onback, onactivate }: Props = $props();

    let container: HTMLDivElement;
    let map: EditorMap | null = null;
    let scene = $state<Scene | null>(null);
    let level = $state(0);
    // What the map is, under the header, for whoever asks
    let showNote = $state(false);
    // A room clicked on the map is selected in the tree too, which shouldn't then move the map
    let clickedRoom: string | null = null;

    // Rooms' pictures are assets, whose URLs take a moment to find. Not state: the map is told
    // to redraw once they're found.
    const imageUrls: Record<string, string> = {};

    function draw(): void {
        const data = getMapData();
        if (!map || !data) return;
        scene = map.show(data);
        level = map.level;
        // Draw without pictures not found yet, then again once they are
        const missing = [...new Set(data.rooms.map(r => r.image).filter((f): f is string => !!f && !(f in imageUrls)))];
        if (missing.length === 0) return;
        void Promise.all(missing.map(async f => {
            const url = await resolveAssetUrl(f);
            if (url) imageUrls[f] = url;
        })).then(() => {
            if (!map || !missing.some(f => f in imageUrls)) return;
            scene = map.show(data);
            level = map.level;
        });
    }

    let pending = 0;
    // Edits come in bursts (typing in a field, an undo that touches many elements), so wait until
    // they settle
    function scheduleDraw(): void {
        clearTimeout(pending);
        pending = window.setTimeout(draw, 150);
    }

    onMount(() => {
        map = createEditorMap(container, {
            imageUrl: file => imageUrls[file],
            onSelect: room => {
                clickedRoom = room;
                void selectNode(room);
                onactivate?.();
            },
            strings: {
                map: t("mapPanel.title"),
                zoomIn: t("mapPanel.zoomIn"),
                zoomOut: t("mapPanel.zoomOut"),
                overlaps: room => t("mapPanel.overlapsTooltip", { room }),
                exitConflict: (room, from, direction) => t("mapPanel.exitConflictTooltip", { room, from, direction }),
                insideConflict: (room, child) => t("mapPanel.insideConflictTooltip", { room, child }),
                pairMismatch: (from, direction, backFrom, backDirection) => t("mapPanel.pairTooltip", { from, direction, backFrom, backDirection }),
            },
        });
        draw();
        return () => {
            clearTimeout(pending);
            map?.destroy();
            map = null;
        };
    });

    $effect(() => {
        void $modelVersion;
        scheduleDraw();
    });

    // The room the selection is, or is in: an object or exit shows the room it's in
    function roomFor(key: string | null, current: Scene): string | null {
        const rooms = new Set(current.rooms.map(r => r.name));
        const parents = new Map(get(treeNodes).map(n => [n.key, n.parent]));
        for (let k = key, steps = 0; k && steps < 100; k = parents.get(k) ?? null, steps++) {
            if (rooms.has(k)) return k;
        }
        return null;
    }

    // Redrawing after an edit keeps the view where it is: only a new selection moves it
    let shownKey: string | null | undefined = undefined;
    $effect(() => {
        const key = $selectedKey;
        if (!scene || !map) return;
        const room = roomFor(key, scene);
        map.select(room, { reveal: key !== shownKey && room !== null && room !== clickedRoom });
        shownKey = key;
        clickedRoom = null;
        level = map.level;
    });

    function changeLevel(z: number): void {
        level = z;
        map?.setLevel(z);
    }

    // Levels are named from the start room's, which is 0: above it 1, 2..., below it -1, -2...
    function levelName(z: number): string {
        return t("mapPanel.levelOption", { level: z > 0 ? `+${z}` : String(z) });
    }

    const overlapCount = $derived(scene?.overlapping.length ?? 0);
    // Exits that disagree with the map: pairs that don't match, and anything else
    const conflictCount = $derived((scene?.mismatchedPairs.length ?? 0) + (scene?.conflicts.length ?? 0));
    // The list of problems, opened from the line that counts them
    let showProblems = $state(false);
    $effect(() => {
        if (overlapCount === 0 && conflictCount === 0) showProblems = false;
    });

    // Going to a problem selects its exit, or its room, as clicking it on the map would
    function goTo(key: string): void {
        void selectNode(key);
        onactivate?.();
    }
</script>

<section class="map-panel flex flex-1 min-w-0 flex-col bg-surface-50-950" aria-labelledby="map-panel-title">
    <div class="flex flex-wrap items-center gap-2 border-b border-surface-200-800 px-3 py-1.5">
        {#if onback}
            <button type="button" class="map-panel-back flex items-center gap-1 -ml-1 px-1 text-sm font-medium text-surface-900-50" onclick={onback}>
                <ChevronLeft size={16} /> {t("mapPanel.backToTree")}
            </button>
        {/if}
        <h2 id="map-panel-title" class="flex-1 text-xs font-semibold uppercase text-surface-600-400">{t("mapPanel.title")}</h2>
        {#if scene && scene.levels.length > 1}
            <label class="flex items-center gap-1 text-xs text-surface-600-400">
                {t("mapPanel.level")}
                <select class="map-panel-level select select-sm w-auto py-0 text-xs" value={level} onchange={e => changeLevel(Number((e.currentTarget as HTMLSelectElement).value))}>
                    {#each [...scene.levels].reverse() as z (z)}
                        <option value={z}>{levelName(z)}</option>
                    {/each}
                </select>
            </label>
        {/if}
        <button type="button" class="map-panel-info inline-flex size-6 items-center justify-center rounded-container text-surface-600-400 hover:bg-surface-200-800 hover:text-primary-500" class:map-panel-info-on={showNote} title={t("mapPanel.about")} aria-label={t("mapPanel.about")} aria-expanded={showNote} aria-controls="map-panel-note" onclick={() => { showNote = !showNote; }}>
            <Info size={14} />
        </button>
        <button type="button" class="map-panel-fit inline-flex size-6 items-center justify-center rounded-container text-surface-600-400 hover:bg-surface-200-800 hover:text-primary-500" title={t("mapPanel.fit")} aria-label={t("mapPanel.fit")} onclick={() => map?.fit()}>
            <Scan size={14} />
        </button>
        {#if !onback}
            <button type="button" class="map-panel-close inline-flex size-6 items-center justify-center rounded-container text-surface-600-400 hover:bg-surface-200-800 hover:text-primary-500" title={t("common.close")} aria-label={t("common.close")} onclick={onclose}>
                <X size={14} />
            </button>
        {/if}
    </div>
    <!-- Under the header, so it has the width to say it; opens the list of problems -->
    <div class="border-b border-surface-200-800" class:hidden={overlapCount === 0 && conflictCount === 0}>
        <button type="button" class="map-panel-status flex w-full items-center gap-1 px-3 py-1 text-left text-xs text-warning-600-400 hover:bg-surface-100-900" aria-expanded={showProblems} aria-controls="map-panel-problems" onclick={() => { showProblems = !showProblems; }}>
            <span role="status" class="min-w-0 flex-1">{#if overlapCount > 0 || conflictCount > 0}<TriangleAlert size={12} class="inline align-[-2px]" />
                {[
                    overlapCount > 0 ? tPlural("mapPanel.overlaps", overlapCount) : null,
                    conflictCount > 0 ? tPlural("mapPanel.conflicts", conflictCount) : null,
                ].filter(Boolean).join(" · ")}{/if}</span>
            <ChevronDown size={12} class={["shrink-0 transition-transform", showProblems && "rotate-180"]} />
        </button>
    </div>
    <div class="relative flex-1 min-h-0">
        <div class="qv-map-view absolute inset-0 overflow-hidden" bind:this={container}></div>
        <!-- The problems, over the top of the map like the note. Each goes to its exit or room, and
             an exit and its return exit that don't match can be made to. -->
        {#if showProblems && scene}
            <ul id="map-panel-problems" class="map-panel-problems absolute inset-x-0 top-0 z-20 max-h-[60%] overflow-y-auto border-b border-surface-200-800 bg-surface-50-950/95 py-1 text-xs shadow-sm">
                {#each scene.mismatchedPairs as pair (pair.exit.name)}
                    <li class="map-panel-problem px-3 py-1">
                        <button type="button" class="map-panel-problem-go text-left hover:text-primary-500 hover:underline" onclick={() => goTo(pair.back.name)}>
                            {pair.lengthsDiffer && !pair.offsetsDiffer
                                ? t("mapPanel.pairLengths", { from: pair.exit.from, direction: pair.exit.direction, backFrom: pair.back.from, backDirection: pair.back.direction, length: pair.exit.length, backLength: pair.back.length })
                                : t("mapPanel.pairOffsets", { from: pair.exit.from, direction: pair.exit.direction, backFrom: pair.back.from, backDirection: pair.back.direction })}
                        </button>
                        <span class="mt-1 flex flex-wrap gap-1">
                            {#if pair.lengthsDiffer && !pair.offsetsDiffer}
                                <button type="button" class="map-panel-fix btn btn-xs preset-tonal" onclick={() => matchReturnExit(pair.back.name)}>{t("mapPanel.useLength", { length: pair.exit.length })}</button>
                                <button type="button" class="map-panel-fix btn btn-xs preset-tonal" onclick={() => matchReturnExit(pair.exit.name)}>{t("mapPanel.useLength", { length: pair.back.length })}</button>
                            {:else}
                                <button type="button" class="map-panel-fix btn btn-xs preset-tonal" onclick={() => matchReturnExit(pair.back.name)}>{t("mapPanel.matchExit", { from: pair.exit.from, direction: pair.exit.direction })}</button>
                                <button type="button" class="map-panel-fix btn btn-xs preset-tonal" onclick={() => matchReturnExit(pair.exit.name)}>{t("mapPanel.matchExit", { from: pair.back.from, direction: pair.back.direction })}</button>
                            {/if}
                        </span>
                    </li>
                {/each}
                {#each scene.conflicts as conflict, i (i)}
                    <li class="map-panel-problem px-3 py-1">
                        {#if conflict.exit}
                            <button type="button" class="map-panel-problem-go text-left hover:text-primary-500 hover:underline" onclick={() => goTo(conflict.exit!.name)}>
                                {t("mapPanel.exitConflict", { from: conflict.exit.from, direction: conflict.exit.direction, room: conflict.name })}
                            </button>
                        {:else}
                            <button type="button" class="map-panel-problem-go text-left hover:text-primary-500 hover:underline" onclick={() => goTo(conflict.child ?? conflict.name)}>
                                {t("mapPanel.insideConflict", { child: conflict.child ?? "", room: conflict.name })}
                            </button>
                        {/if}
                    </li>
                {/each}
                {#each scene.overlaps as [room, other] (`${room}\n${other}`)}
                    <li class="map-panel-problem px-3 py-1">
                        <button type="button" class="map-panel-problem-go text-left hover:text-primary-500 hover:underline" onclick={() => goTo(room)}>
                            {t("mapPanel.overlap", { room, other })}
                        </button>
                    </li>
                {/each}
            </ul>
        {/if}
        <!-- Over the top of the map, so showing it doesn't move the map -->
        {#if showNote}
            <p id="map-panel-note" class="map-panel-note absolute inset-x-0 top-0 z-10 border-b border-surface-200-800 bg-surface-50-950/95 px-3 py-1.5 text-xs text-surface-600-400 shadow-sm">{t("mapPanel.note")}</p>
        {/if}
        {#if scene && scene.rooms.length === 0}
            <p class="map-panel-empty absolute inset-x-0 top-4 text-center text-sm text-surface-600-400">{t("mapPanel.empty")}</p>
        {/if}
    </div>
</section>

<style>
    /* The player's map renderer's own classes (v2.css has the player's version), in the editor's
       colours. The game's room and line colours are drawn as the player would see them, except
       that on the dark theme Core's default white rooms and black lines and labels take the
       theme's, as v2 does on its dark scheme. */
    .map-panel {
        --qv-map-name: var(--color-surface-600-400);
        --qv-map-hidden-exit: var(--color-surface-400-600);
        --qv-map-warning: var(--color-error-500);
        --qv-map-selection: var(--color-primary-500);
    }
    .map-panel-info-on {
        background-color: var(--color-surface-200-800);
        color: var(--color-primary-500);
    }
    .map-panel :global(.qv-map-svg) {
        display: block;
        width: 100%;
        height: 100%;
        user-select: none;
        touch-action: none;
        cursor: grab;
    }
    .map-panel :global(.qv-map-svg.qv-map-dragging) {
        cursor: grabbing;
    }
    .map-panel :global(.qv-map-svg:focus-visible) {
        outline: 2px solid var(--color-primary-500);
        outline-offset: -2px;
    }
    .map-panel :global(.qv-map-labels text) {
        font: 12px system-ui, sans-serif;
    }
    .map-panel :global(.qv-map-player[fill="yellow" i][stroke="black" i]) {
        fill: var(--color-primary-500);
        stroke: var(--color-surface-50-950);
    }
    .map-panel :global(.qv-map-zoom) {
        position: absolute;
        right: 0.5rem;
        bottom: 0.5rem;
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }
    .map-panel :global(.qv-map-zoom button) {
        width: 2rem;
        height: 2rem;
        border: 1px solid var(--color-surface-200-800);
        border-radius: var(--radius-container);
        background-color: var(--color-surface-50-950);
        color: var(--color-surface-600-400);
        font: 1rem/1 system-ui, sans-serif;
    }
    .map-panel :global(.qv-map-zoom button:hover) {
        background-color: var(--color-surface-200-800);
        color: var(--color-primary-500);
    }
    :global(.dark) .map-panel :global(.qv-map-svg [fill="white" i]) {
        fill: var(--color-surface-900);
    }
    :global(.dark) .map-panel :global(.qv-map-svg [stroke="black" i]:not(.qv-map-player)) {
        stroke: var(--color-surface-400);
    }
    :global(.dark) .map-panel :global(.qv-map-svg text[fill="black" i]) {
        fill: var(--color-surface-50);
    }
</style>
