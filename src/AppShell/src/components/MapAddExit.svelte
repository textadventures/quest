<script lang="ts">
    import { onMount } from "svelte";
    import { createExitInDirection, createExitToNewRoom, getExitsData, getMapData } from "#lib/editor-store.js";
    import { returnExitFree, type Direction } from "#lib/map.js";
    import { showToast } from "#lib/toast.js";
    import { t } from "#lib/i18n/index.js";
    import Combobox from "./Combobox.svelte";

    // Adding an exit from a handle on the map (issue #3142): to a new room, made there and then,
    // or to one that exists, with the exit back, as the Exits tab does it. A handle whose square
    // already has a room offers that room first, rather than a new room on top of it.
    interface Props {
        room: string;
        direction: Direction;
        // The game's own word for the direction, which EditorCore takes
        directionWord: string;
        occupant?: string;
        // Where to show it, in pixels from the map's top left
        left: number;
        top: number;
        // The exit was made, to this room
        oncreated: (to: string) => void;
        onclose: () => void;
    }
    const { room, direction, directionWord, occupant, left, top, oncreated, onclose }: Props = $props();

    // svelte-ignore state_referenced_locally
    const rooms = getExitsData(room)?.objects ?? [];
    // svelte-ignore state_referenced_locally
    let toNew = $state(!occupant || rooms.length === 0);
    // svelte-ignore state_referenced_locally
    let to = $state(occupant ?? "");
    let newRoomName = $state("");
    let error = $state<string | null>(null);
    // The exit back, unless the room it leads to has an exit that way already
    const backFree = $derived(toNew || !to || (() => {
        const data = getMapData();
        return !data || returnExitFree(data, to, direction);
    })());
    // Follows backFree, until the author unticks it
    let createBack = $derived(backFree);
    const canCreate = $derived(toNew ? !!newRoomName.trim() : !!to);

    let form: HTMLDivElement;
    onMount(() => {
        // The new room's name, or Create for the room already there (focusing the list of rooms
        // would empty it to show them all)
        form.querySelector<HTMLElement>(toNew ? ".map-add-exit-name" : ".map-add-exit-create")?.focus();
    });

    function create(): void {
        if (!canCreate) return;
        const result = toNew
            ? createExitToNewRoom(room, directionWord, newRoomName, createBack)
            : createExitInDirection(room, directionWord, to, createBack);
        if (result.startsWith("error:")) {
            error = result.slice("error:".length);
            return;
        }
        if (result.startsWith("warning:")) showToast(result.slice("warning:".length).split("|")[0], "info");
        oncreated(toNew ? newRoomName.trim() : to);
    }

    function keydown(e: KeyboardEvent): void {
        if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onclose();
        }
    }
</script>

<div
    bind:this={form}
    class="map-add-exit absolute z-30 flex w-64 max-w-[calc(100%-1rem)] flex-col gap-1.5 rounded-container border border-primary-300-700 bg-surface-50-950 p-2.5 text-xs shadow-lg"
    style:left="{left}px"
    style:top="{top}px"
    role="dialog"
    aria-label={t("mapPanel.addExitHeading", { direction: directionWord, room })}
    tabindex="-1"
    onkeydown={keydown}
>
    <div class="flex items-center justify-between gap-2">
        <span class="font-medium text-surface-600-400">{t("mapPanel.addExitHeading", { direction: directionWord, room })}</span>
        <button type="button" class="text-surface-600-400 hover:text-primary-500" title={t("common.close")} aria-label={t("common.close")} onclick={onclose}>✕</button>
    </div>
    <div class="flex flex-wrap gap-x-3 gap-y-1" role="radiogroup" aria-label={t("exitsEditor.leadsTo")}>
        <label class="flex cursor-pointer items-center gap-1.5">
            <input type="radio" class="map-add-exit-new radio size-3.5" name="map-add-exit-to" checked={toNew} onchange={() => { toNew = true; error = null; }} />
            {t("exitsEditor.toNewRoom")}
        </label>
        <label class="flex cursor-pointer items-center gap-1.5">
            <input type="radio" class="map-add-exit-existing radio size-3.5" name="map-add-exit-to" checked={!toNew} disabled={rooms.length === 0} onchange={() => { toNew = false; error = null; }} />
            {t("exitsEditor.toExistingRoom")}
        </label>
    </div>
    {#if toNew}
        <input
            type="text"
            class="map-add-exit-name input px-1.5 py-0.5 text-xs"
            placeholder={t("exitsEditor.newRoomName")}
            aria-label={t("exitsEditor.newRoomName")}
            bind:value={newRoomName}
            oninput={() => { error = null; }}
            data-staging
            onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); create(); } }}
        />
    {:else}
        <Combobox
            value={to}
            options={rooms}
            strict
            ariaLabel={t("exitsEditor.toExistingRoom")}
            onchange={(v) => { to = v; error = null; }}
            onEnter={create}
            class="map-add-exit-room input w-full px-1.5 py-0.5 text-xs"
        />
    {/if}
    <label class={["flex cursor-pointer items-center gap-1.5", { "opacity-60": !backFree }]}>
        <input type="checkbox" class="map-add-exit-back checkbox size-3.5" bind:checked={createBack} disabled={!backFree} />
        {t("exitsEditor.alsoCreateReturnExit")}
    </label>
    {#if !backFree}
        <p class="text-surface-600-400">{t("mapPanel.returnExitTaken", { room: to })}</p>
    {/if}
    <div class="flex items-center gap-2">
        <button type="button" class="map-add-exit-create btn btn-xs preset-filled-primary-500" disabled={!canCreate} onclick={create}>{t("exitsEditor.createExitButton")}</button>
        <button type="button" class="btn btn-xs preset-tonal" onclick={onclose}>{t("common.cancel")}</button>
    </div>
    {#if error}
        <p class="text-warning-600-400" role="alert">{error}</p>
    {/if}
</div>
