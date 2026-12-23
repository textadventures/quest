<script lang="ts">
    import { onMount } from "svelte";
    import { get } from "svelte/store";
    import { assets, getMapData, getExitsData, modelVersion, selectNode, selectedKey, treeNodes, resolveAssetUrl, matchReturnExit, createExitInDirection, deleteElement, setAttribute, goToProblem, previewPane } from "#lib/editor-store.js";
    import { t, tPlural } from "#lib/i18n/index.js";
    import { COMPASS_ORDER, createEditorMap, returnExitFree, type AddExitRequest, type Direction, type EditorMap, type MapData, type MapObject, type Scene } from "#lib/map.js";
    import { showToast } from "#lib/toast.js";
    import MapAddExit from "./MapAddExit.svelte";
    import X from "@lucide/svelte/icons/x";
    import ChevronLeft from "@lucide/svelte/icons/chevron-left";
    import Scan from "@lucide/svelte/icons/scan";
    import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
    import Info from "@lucide/svelte/icons/info";
    import ChevronDown from "@lucide/svelte/icons/chevron-down";
    import PanelRight from "@lucide/svelte/icons/panel-right";
    import PanelTop from "@lucide/svelte/icons/panel-top";
    import Eye from "@lucide/svelte/icons/eye";
    import EyeOff from "@lucide/svelte/icons/eye-off";
    import Settings from "@lucide/svelte/icons/settings";
    import DropdownMenu from "./DropdownMenu.svelte";
    import { mapDock, setMapDock } from "#lib/map-dock-store.js";

    // A map of the game's rooms (issue #2917), laid out from their exits as the player's
    // map would lay them out, whether or not the game shows the map to players. Clicking a room
    // selects it, and selecting a room (or anything in one) in the tree shows it here. The layout
    // and drawing are the player's own (src/WasmPlayer/ui-v2/src/map, through #lib/map.ts). It redraws from the
    // whole game after every change, so it's never out of step with the properties.
    //
    // Rooms and exits can be added on it (issue #3142): the selected room has a handle each way
    // it has no exit yet, which adds an exit (MapAddExit), or connects to another room when
    // dragged onto it. Clicking an exit's line selects it, and Delete deletes it, offering to
    // delete its exit back too, as the tree does.
    //
    // What's in each room is listed in it once it's big enough, or counted until then (issue
    // #3147), and clicking an object selects it.
    interface Props {
        onclose: () => void;
        // On a narrow window the map is a view of its own, with a way back to the tree, and
        // clicking the selected room again goes on to its properties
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
    // A room or exit clicked on the map is selected in the tree too, which shouldn't then move the map
    let clickedKey: string | null = null;
    // Adding an exit from a handle: the popup beside it
    let adding = $state<(AddExitRequest & { left: number; top: number; word: string }) | null>(null);
    let mapArea: HTMLDivElement;
    // Whether players see a map (game.gridmap), which the eye in the header shows, with a menu to
    // turn it on or off and to go to the setting itself, a long way down the game's Interface tab
    let showToPlayers = $state(false);

    // The game's words for the directions, which EditorCore's exits take: the same for every room
    let compassWords: string[] | null = null;
    function directionWord(direction: Direction): string {
        if (!compassWords) {
            const room = scene?.rooms[0]?.name;
            const compass = room ? getExitsData(room)?.compass : undefined;
            if (compass?.length === COMPASS_ORDER.length) compassWords = compass.map(c => c.direction);
        }
        return compassWords?.[COMPASS_ORDER.indexOf(direction)] ?? direction;
    }

    function addExit(request: AddExitRequest): void {
        const area = mapArea.getBoundingClientRect();
        const at = request.anchor.getBoundingClientRect();
        // Below the handle, kept inside the map (the popup is 16rem wide at most)
        const width = Math.min(256, area.width - 16);
        adding = {
            ...request,
            word: directionWord(request.direction),
            left: Math.max(8, Math.min(at.left - area.left, area.width - width - 8)),
            top: Math.max(8, Math.min(at.bottom - area.top + 4, area.height - 220)),
        };
    }

    function closeAdding(): void {
        const anchor = adding?.anchor;
        adding = null;
        if (anchor?.isConnected) anchor.focus();
    }

    // After adding, the room the exit leads to is selected, so the next can be added from there
    function added(to: string): void {
        adding = null;
        void selectNode(to);
    }

    function objectTooltip(object: MapObject): string {
        const label = object.alias ? t("mapPanel.objectAlias", { name: object.name, alias: object.alias }) : object.name;
        const notes = [
            object.character ? t("mapPanel.objectCharacter") : null,
            object.scenery ? t("mapPanel.objectScenery") : null,
            object.visible ? null : t("mapPanel.objectHidden"),
        ].filter(Boolean).join(", ");
        return notes ? t("mapPanel.objectNotes", { object: label, notes }) : label;
    }

    function connect(room: string, direction: Direction, to: string): void {
        const data = getMapData();
        const result = createExitInDirection(room, directionWord(direction), to, !data || returnExitFree(data, to, direction));
        if (result.startsWith("error:")) {
            showToast(result.slice("error:".length));
            return;
        }
        if (result.startsWith("warning:")) showToast(result.slice("warning:".length).split("|")[0], "info");
        // It's in view already, where it was dropped
        clickedKey = to;
        void selectNode(to);
    }

    // Rooms' pictures, and the game's background picture, are assets, whose URLs take a moment to
    // find. Not state: the map is told to redraw once they're found.
    const imageUrls: Record<string, string> = {};
    // So only the latest lookup is used
    let imageGeneration = 0;

    // The edits the map was last drawn after, so opening it draws it once, not again a moment later
    let drawnVersion = -1;

    function draw(): void {
        const data = getMapData();
        if (!map || !data) return;
        drawnVersion = get(modelVersion);
        showToPlayers = data.showToPlayers ?? false;
        scene = map.show(data);
        level = map.level;
        compassWords = null;
        // Draw without pictures not found yet, then again once they are
        if (pictures(data).some(f => !(f in imageUrls))) void findPictures(data);
    }

    function pictures(data: MapData): string[] {
        return [...new Set([...data.rooms.map(r => r.image), data.background?.image].filter((f): f is string => !!f))];
    }

    // Looks up all the map's pictures, and redraws the map if any of their URLs changed
    async function findPictures(data: MapData): Promise<void> {
        const generation = ++imageGeneration;
        const files = pictures(data);
        const found = await Promise.all(files.map(f => resolveAssetUrl(f)));
        if (!map || generation !== imageGeneration) return;
        let changed = false;
        files.forEach((f, i) => {
            const url = found[i];
            if (url === (imageUrls[f] ?? null)) return;
            changed = true;
            if (url) imageUrls[f] = url;
            else delete imageUrls[f];
        });
        // From the latest edits, which may have come in while the pictures were looked up
        if (changed) draw();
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
            editable: true,
            onSelect: (room, again) => {
                clickedKey = room;
                void selectNode(room);
                if (again) onactivate?.();
            },
            onSelectExit: exit => {
                clickedKey = exit;
                void selectNode(exit);
            },
            onSelectObject: (object, again) => {
                clickedKey = object;
                void selectNode(object);
                if (again) onactivate?.();
            },
            onAddExit: addExit,
            onConnect: connect,
            onDeleteExit: exit => { void deleteElement(exit); },
            strings: {
                map: t("mapPanel.title"),
                zoomIn: t("mapPanel.zoomIn"),
                zoomOut: t("mapPanel.zoomOut"),
                roomPosition: (room, x, y, middleX, middleY) => t("mapPanel.roomPositionTooltip", { room, x, y, middleX, middleY }),
                overlaps: room => t("mapPanel.overlapsTooltip", { room }),
                exitConflict: (room, from, direction) => t("mapPanel.exitConflictTooltip", { room, from, direction }),
                insideConflict: (room, child) => t("mapPanel.insideConflictTooltip", { room, child }),
                pairMismatch: (from, direction, backFrom, backDirection) => t("mapPanel.pairTooltip", { from, direction, backFrom, backDirection }),
                direction: directionWord,
                addExit: (direction, room) => t("mapPanel.addExit", { direction, room }),
                addExitTo: (direction, room, to) => t("mapPanel.addExitTo", { direction, room, to }),
                addExitBar: t("mapPanel.addExitBar"),
                deleteExit: (direction, room) => t("mapPanel.deleteExit", { direction, room }),
                moreObjects: count => tPlural("mapPanel.moreObjects", count),
                object: objectTooltip,
                roomObjects: (room, objects) => t("mapPanel.roomObjectsTooltip", { room, objects: objects.join("\n") }),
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
        if ($modelVersion !== drawnVersion) scheduleDraw();
    });

    // Uploading a picture again under the same name, or deleting it, revokes its URL (issue #3449),
    // and changes the asset list, so the pictures are looked up again then
    let shownAssets: unknown = undefined;
    $effect(() => {
        const list = $assets;
        if (shownAssets !== undefined && list !== shownAssets) {
            const data = getMapData();
            if (map && data) void findPictures(data);
        }
        shownAssets = list;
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

    // Redrawing after an edit keeps the view where it is: only a new selection moves it. An exit
    // is shown as its line, where it has one.
    let shownKey: string | null | undefined = undefined;
    $effect(() => {
        const key = $selectedKey;
        if (!scene || !map) return;
        const reveal = key !== shownKey && key !== clickedKey;
        let found = true;
        if (key && get(treeNodes).find(n => n.key === key)?.nodeType === "exit" && scene.exitLines.some(l => l.exit === key)) {
            map.selectExit(key, { reveal });
        } else {
            const room = roomFor(key, scene);
            // An object listed in its room is picked out there
            map.select(room, { reveal: reveal && room !== null, object: key });
            found = room !== null || key === null;
        }
        if (key !== shownKey) adding = null;
        // A room just added isn't drawn until the map redraws, so it's revealed then
        if (found) shownKey = key;
        clickedKey = null;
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

    function gameKey(): string | undefined {
        return get(treeNodes).find(n => n.nodeType === "game")?.key;
    }

    function showMapToPlayers(show: boolean): void {
        const key = gameKey();
        if (!key) return;
        const result = setAttribute(key, "gridmap", "checkbox", show ? "true" : "false");
        if (result.startsWith("error:")) showToast(result.slice("error:".length), "error");
    }

    // The game's map settings, on its Interface tab
    function playerMapSettings(): void {
        const key = gameKey();
        if (key) void goToProblem({ element: key, attribute: "gridmap" });
    }

    // Going to a problem selects its exit, or its room, as clicking it on the map would
    function goTo(key: string): void {
        void selectNode(key);
        onactivate?.();
    }

    // A conflict is shown where the exit would put the room, which can be on another level from
    // the exit's own room, so the selection isn't revealed there (#3250). The list is closed, as it
    // would cover the conflict, and a conflict has nothing to put it right in the list.
    function goToConflict(index: number, key: string): void {
        showProblems = false;
        if (map) {
            map.revealConflict(index);
            level = map.level;
            if (key !== $selectedKey) clickedKey = key;
        }
        goTo(key);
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
        {#if scene}
            <DropdownMenu
                items={[
                    showToPlayers
                        ? { label: t("mapPanel.hideFromPlayers"), icon: EyeOff, action: () => showMapToPlayers(false) }
                        : { label: t("mapPanel.showToPlayers"), icon: Eye, action: () => showMapToPlayers(true) },
                    { label: t("mapPanel.playerMapSettings"), icon: Settings, action: playerMapSettings },
                ]}
            >
                {#snippet trigger(toggle, open)}
                    <button type="button" class="map-panel-players inline-flex size-6 items-center justify-center rounded-container text-surface-600-400 hover:bg-surface-100-800 hover:text-primary-600-400" data-shown={showToPlayers} title={t(showToPlayers ? "mapPanel.playersSee" : "mapPanel.playersDontSee")} aria-label={t(showToPlayers ? "mapPanel.playersSee" : "mapPanel.playersDontSee")} aria-haspopup="menu" aria-expanded={open} onclick={toggle}>
                        {#if showToPlayers}<Eye size={14} />{:else}<EyeOff size={14} />{/if}
                    </button>
                {/snippet}
            </DropdownMenu>
        {/if}
        <button type="button" class={["map-panel-info inline-flex size-6 items-center justify-center rounded-container text-surface-600-400 hover:bg-surface-100-800 hover:text-primary-600-400", { "map-panel-info-on": showNote }]} title={t("mapPanel.about")} aria-label={t("mapPanel.about")} aria-expanded={showNote} aria-controls="map-panel-note" onclick={() => { showNote = !showNote; }}>
            <Info size={14} />
        </button>
        <button type="button" class="map-panel-fit inline-flex size-6 items-center justify-center rounded-container text-surface-600-400 hover:bg-surface-100-800 hover:text-primary-600-400" title={t("mapPanel.fit")} aria-label={t("mapPanel.fit")} onclick={() => map?.fit()}>
            <Scan size={14} />
        </button>
        {#if !onback}
            <!-- Where the map goes on a wide window; on a narrow one it's a view of its own, and
                 while the Preview pane is open it takes the side, so the map is always above the tabs -->
            {#if !$previewPane}
                <DropdownMenu
                    items={[
                        { label: t("mapPanel.dockSide"), icon: PanelRight, checked: $mapDock === "side", action: () => setMapDock("side") },
                        { label: t("mapPanel.dockTop"), icon: PanelTop, checked: $mapDock === "top", action: () => setMapDock("top") },
                    ]}
                >
                    {#snippet trigger(toggle, open)}
                        <button type="button" class="map-panel-dock inline-flex size-6 items-center justify-center rounded-container text-surface-600-400 hover:bg-surface-100-800 hover:text-primary-600-400" title={t("mapPanel.dock")} aria-label={t("mapPanel.dock")} aria-haspopup="menu" aria-expanded={open} onclick={toggle}>
                            {#if $mapDock === "top"}<PanelTop size={14} />{:else}<PanelRight size={14} />{/if}
                        </button>
                    {/snippet}
                </DropdownMenu>
            {/if}
            <button type="button" class="map-panel-close inline-flex size-6 items-center justify-center rounded-container text-surface-600-400 hover:bg-surface-100-800 hover:text-primary-600-400" title={t("common.close")} aria-label={t("common.close")} onclick={onclose}>
                <X size={14} />
            </button>
        {/if}
    </div>
    <!-- Under the header, so it has the width to say it; opens the list of problems -->
    <div class={["border-b border-surface-200-800", { hidden: overlapCount === 0 && conflictCount === 0 }]}>
        <button type="button" class="map-panel-status flex w-full items-center gap-1 px-3 py-1 text-left text-xs text-warning-600-400 hover:bg-surface-100-900" aria-expanded={showProblems} aria-controls="map-panel-problems" onclick={() => { showProblems = !showProblems; }}>
            <span role="status" class="min-w-0 flex-1">{#if overlapCount > 0 || conflictCount > 0}<TriangleAlert size={12} class="inline align-[-2px]" />
                {[
                    overlapCount > 0 ? tPlural("mapPanel.overlaps", overlapCount) : null,
                    conflictCount > 0 ? tPlural("mapPanel.conflicts", conflictCount) : null,
                ].filter(Boolean).join(" · ")}{/if}</span>
            <ChevronDown size={12} class={["shrink-0 transition-transform", showProblems && "rotate-180"]} />
        </button>
    </div>
    <div class="relative flex-1 min-h-0" bind:this={mapArea}>
        <div class="qv-map-view absolute inset-0 overflow-hidden" bind:this={container}></div>
        {#if adding}
            {#key adding}
                <MapAddExit
                    room={adding.room}
                    direction={adding.direction}
                    directionWord={adding.word}
                    occupant={adding.occupant}
                    left={adding.left}
                    top={adding.top}
                    oncreated={added}
                    onclose={closeAdding}
                />
            {/key}
        {/if}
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
                            <button type="button" class="map-panel-problem-go text-left hover:text-primary-500 hover:underline" onclick={() => goToConflict(i, conflict.exit!.name)}>
                                {t("mapPanel.exitConflict", { from: conflict.exit.from, direction: conflict.exit.direction, room: conflict.name })}
                            </button>
                        {:else}
                            <button type="button" class="map-panel-problem-go text-left hover:text-primary-500 hover:underline" onclick={() => goToConflict(i, conflict.child ?? conflict.name)}>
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
        --qv-map-object: var(--color-surface-900-100);
        --qv-map-count: var(--color-surface-500);
        --qv-map-count-text: var(--color-surface-50);
        --qv-map-hidden-exit: var(--color-surface-400-600);
        --qv-map-warning: var(--color-error-500);
        --qv-map-selection: var(--color-primary-500);
    }
    .map-panel-info-on {
        background-color: var(--color-surface-100-800);
        color: var(--color-primary-600-400);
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
        background-color: var(--color-surface-100-800);
        color: var(--color-primary-800-400);
    }
    /* Adding rooms and exits: handles round the selected room, big enough to tap on a touch
       screen, and the bar of up, down, in and out opposite the zoom buttons */
    .map-panel :global(.qv-editor-map-handle),
    .map-panel :global(.qv-editor-map-delete-exit) {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 1.375rem;
        height: 1.375rem;
        border-radius: 9999px;
        border: 1px solid var(--color-primary-500);
        background-color: var(--color-primary-500);
        color: var(--color-primary-contrast-500);
        font: 600 0.875rem/1 system-ui, sans-serif;
        box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
    }
    .map-panel :global(.qv-editor-map-handle:hover),
    .map-panel :global(.qv-editor-map-handle:focus-visible) {
        background-color: var(--color-primary-600);
    }
    /* A room is there already: this one connects to it */
    .map-panel :global(.qv-editor-map-handle-occupied) {
        background-color: var(--color-surface-50-950);
        color: var(--color-primary-500);
    }
    .map-panel :global(.qv-editor-map-handle-occupied:hover) {
        background-color: var(--color-surface-200-800);
    }
    .map-panel :global(.qv-editor-map-delete-exit) {
        border-color: var(--color-error-500);
        background-color: var(--color-error-500);
        color: var(--color-error-contrast-500);
    }
    .map-panel :global(.qv-editor-map-level-bar) {
        display: flex;
        align-items: center;
        gap: 0.25rem;
        padding: 0.25rem;
        border: 1px solid var(--color-surface-200-800);
        border-radius: var(--radius-container);
        background-color: var(--color-surface-50-950);
        font: 0.75rem/1 system-ui, sans-serif;
        color: var(--color-surface-600-400);
    }
    .map-panel :global(.qv-editor-map-level-bar .qv-editor-map-handle) {
        width: auto;
        padding: 0 0.5rem;
        border-radius: var(--radius-base);
        font-size: 0.75rem;
        font-weight: 500;
        /* Words, so outlined rather than filled: small text needs more contrast than the
           filled handles' + has (WCAG AA, 4.5:1) */
        background-color: var(--color-surface-50-950);
        color: var(--color-primary-700-300);
        box-shadow: none;
    }
    .map-panel :global(.qv-editor-map-level-bar .qv-editor-map-handle:hover),
    .map-panel :global(.qv-editor-map-level-bar .qv-editor-map-handle:focus-visible) {
        background-color: var(--color-surface-200-800);
    }
    .map-panel :global(.qv-editor-map-level-bar .qv-editor-map-handle:disabled) {
        border-color: var(--color-surface-200-800);
        background-color: transparent;
        color: var(--color-surface-400-600);
        box-shadow: none;
    }
    .map-panel :global(.qv-editor-map-level-bar-label) {
        padding: 0 0.25rem;
    }
    @media (pointer: coarse) {
        .map-panel :global(.qv-editor-map-handle),
        .map-panel :global(.qv-editor-map-delete-exit) {
            width: 2rem;
            height: 2rem;
            font-size: 1rem;
        }
        .map-panel :global(.qv-editor-map-level-bar .qv-editor-map-handle) {
            height: 2rem;
        }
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
