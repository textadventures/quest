<script lang="ts">
    // An "orderedlist" control: some things in an order, each shown or hidden, such as the panes
    // on the Interface tab or the lines of the room description. Drag a row by its handle, or use
    // its arrow buttons (Alt+↑/↓ from the keyboard), to move it; untick it to hide it, which moves
    // it below the shown ones. A fixed item, such as the map among the panes, has no checkbox.
    // EditorCore's OrderedLists keeps each change, as one undo step, in whatever attributes the
    // game uses for them.
    // With blankLineAfter (the lines of the room description), each shown row also has a button
    // that puts a blank line after it, and the list leaves a gap below a row that has one.
    import { tick } from "svelte";
    import { selectedData, getOrderedList, setOrderedList } from "#lib/editor-store.js";
    import { t } from "#lib/i18n/index.js";
    import type { ControlOption, OrderedListItem } from "#lib/types.js";
    import GripVertical from "@lucide/svelte/icons/grip-vertical";
    import ChevronUp from "@lucide/svelte/icons/chevron-up";
    import ChevronDown from "@lucide/svelte/icons/chevron-down";
    import BetweenHorizontalEnd from "@lucide/svelte/icons/between-horizontal-end";

    let { elementKey, source, labels, caption, onresult, blankLineAfter = null, getBool, setBool }: {
        elementKey: string;
        // Which list (OrderedLists.Get)
        source: string;
        // Each item's ID and caption, from the control's <validvalues>
        labels: ControlOption[];
        caption: string | null;
        onresult: (result: string) => void;
        // The boolean attribute that puts a blank line after an item, with "{id}" for its ID
        blankLineAfter?: string | null;
        getBool?: (attribute: string) => boolean;
        setBool?: (attribute: string, value: boolean) => void;
    } = $props();

    const gapAttribute = (id: string) => blankLineAfter ? blankLineAfter.replaceAll("{id}", id) : null;
    const hasGap = (id: string) => {
        const attribute = gapAttribute(id);
        return !!attribute && !!getBool?.(attribute);
    };

    // Read again whenever the element's data changes, after an undo as well as an edit here
    let saved = $derived.by(() => {
        void $selectedData;
        return getOrderedList(elementKey, source);
    });

    // While a row is dragged, the order it would make, shown as it goes
    let dragging = $state<{ id: string; order: OrderedListItem[]; pointerId: number } | null>(null);
    let items = $derived(dragging?.order ?? saved);
    let shownCount = $derived(items.filter(i => i.shown).length);

    let list = $state<HTMLUListElement>();
    let announcement = $state("");

    const label = (id: string) => labels.find(l => l.value === id)?.label ?? id;

    function commit(next: OrderedListItem[], message: string) {
        if (next.map(i => `${i.id}:${i.shown}`).join() === saved.map(i => `${i.id}:${i.shown}`).join()) return;
        // Reordering the rows moves their elements, and moving the focused one takes its focus
        // away, so put it back on the same control of the same row
        const focused = document.activeElement instanceof HTMLElement && list?.contains(document.activeElement)
            ? { item: document.activeElement.closest<HTMLElement>("[data-item]")?.dataset.item, part: document.activeElement.dataset.part }
            : null;
        onresult(setOrderedList(elementKey, source, next));
        announcement = message;
        if (focused?.item && focused.part) {
            void tick().then(() => list?.querySelector<HTMLElement>(
                `[data-item="${CSS.escape(focused.item!)}"] [data-part="${focused.part}"]`)?.focus());
        }
    }

    function place(id: string, order: OrderedListItem[]): string {
        const shown = order.filter(i => i.shown);
        const position = shown.findIndex(i => i.id === id) + 1;
        return t("orderedList.position", { name: label(id), position, count: shown.length });
    }

    // Ticking puts an item at the end of the shown ones, unticking at the top of the hidden ones:
    // either way, just after what stays shown
    function toggle(id: string, shown: boolean) {
        const rest = items.filter(i => i.id !== id);
        const at = rest.filter(i => i.shown).length;
        const next = [...rest.slice(0, at), { id, shown }, ...rest.slice(at)];
        commit(next, shown ? place(id, next) : t("orderedList.hidden", { name: label(id) }));
    }

    function move(id: string, by: number) {
        const from = items.findIndex(i => i.id === id);
        const to = from + by;
        if (!items[from]?.shown || to < 0 || to >= shownCount) return;
        const next = [...items];
        [next[from], next[to]] = [next[to], next[from]];
        commit(next, place(id, next));
    }

    function onkeydown(e: KeyboardEvent, id: string) {
        if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
        e.preventDefault();
        move(id, e.key === "ArrowUp" ? -1 : 1);
    }

    // Dragging: the row goes before the first other shown row whose middle is below the pointer
    function onpointerdown(e: PointerEvent, id: string) {
        if (e.button !== 0 || dragging) return;
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        dragging = { id, order: [...saved], pointerId: e.pointerId };
    }

    function onpointermove(e: PointerEvent) {
        if (!dragging || e.pointerId !== dragging.pointerId || !list) return;
        const { id } = dragging;
        const others = dragging.order.filter(i => i.shown && i.id !== id);
        let at = 0;
        for (const item of others) {
            const row = list.querySelector<HTMLElement>(`[data-item="${CSS.escape(item.id)}"]`);
            if (!row) continue;
            const rect = row.getBoundingClientRect();
            if (e.clientY > rect.top + rect.height / 2) at++;
        }
        const moved = dragging.order.find(i => i.id === id)!;
        const hidden = dragging.order.filter(i => !i.shown);
        const order = [...others.slice(0, at), moved, ...others.slice(at), ...hidden];
        if (order.map(i => i.id).join() !== dragging.order.map(i => i.id).join()) {
            dragging = { ...dragging, order };
        }
    }

    function onpointerup(e: PointerEvent) {
        if (!dragging || e.pointerId !== dragging.pointerId) return;
        const { id, order } = dragging;
        dragging = null;
        commit(order, place(id, order));
    }

    function onpointercancel() {
        dragging = null;
    }
</script>

<!-- relative: the sr-only announcement below is absolutely positioned, and with no positioned
     ancestor it would sit against the page, not the editor pane that scrolls, so a long tab
     would make the whole page scroll -->
<div class="relative px-3 py-1.5">
    <ul bind:this={list} class="flex flex-col gap-1" aria-label={caption ?? undefined} data-ordered-list={source}>
        {#each items as item, index (item.id)}
            {const name = $derived(label(item.id));}
            <li
                class={["flex items-center gap-1.5 rounded-container border border-surface-200-800 bg-surface-50-950 pl-1 pr-1 min-h-8", {
                    "opacity-60": !item.shown,
                    "ordered-list-dragging": dragging?.id === item.id,
                    "ordered-list-gap": item.shown && hasGap(item.id),
                }]}
                data-item={item.id}
                data-shown={item.shown}
            >
                {#if item.shown}
                    <span
                        class="ordered-list-handle flex items-center justify-center w-6 h-7 text-surface-500 cursor-grab"
                        title={t("orderedList.drag", { name })}
                        aria-hidden="true"
                        onpointerdown={(e) => onpointerdown(e, item.id)}
                        {onpointermove}
                        {onpointerup}
                        {onpointercancel}
                    ><GripVertical size={14} /></span>
                {:else}
                    <span class="w-6" aria-hidden="true"></span>
                {/if}
                {#if item.fixed}
                    <span class="flex flex-1 items-center gap-2 py-1">
                        <span class="w-5 flex-shrink-0" aria-hidden="true"></span>
                        <span class="text-xs">{name}</span>
                    </span>
                {:else}
                    <label class="flex flex-1 items-center gap-2 cursor-pointer py-1">
                        <input
                            type="checkbox"
                            data-part="toggle"
                            class="checkbox flex-shrink-0"
                            checked={item.shown}
                            aria-keyshortcuts={item.shown ? "Alt+ArrowUp Alt+ArrowDown" : undefined}
                            onchange={(e) => toggle(item.id, e.currentTarget.checked)}
                            onkeydown={(e) => onkeydown(e, item.id)}
                        />
                        <span class="text-xs">{name}</span>
                    </label>
                {/if}
                {#if item.shown && blankLineAfter && setBool}
                    {const gap = $derived(hasGap(item.id));}
                    <button
                        type="button"
                        class="btn-icon btn-icon-sm {gap ? "preset-tonal-primary" : "hover:preset-tonal text-surface-500"}"
                        data-part="gap"
                        aria-pressed={gap}
                        aria-label={t("orderedList.blankLineAfter", { name })}
                        title={t("orderedList.blankLineAfter", { name })}
                        onclick={() => setBool(gapAttribute(item.id)!, !gap)}
                        onkeydown={(e) => onkeydown(e, item.id)}
                    ><BetweenHorizontalEnd size={14} /></button>
                {/if}
                {#if item.shown}
                    <!-- aria-disabled rather than disabled, so a button keeps focus when its row
                         reaches the end it moves towards -->
                    <button
                        type="button"
                        class="btn-icon btn-icon-sm hover:preset-tonal aria-disabled:opacity-30 aria-disabled:pointer-events-none"
                        data-part="up"
                        aria-label={t("orderedList.moveUp", { name })}
                        title={t("orderedList.moveUp", { name })}
                        aria-disabled={index === 0}
                        onclick={() => move(item.id, -1)}
                        onkeydown={(e) => onkeydown(e, item.id)}
                    ><ChevronUp size={14} /></button>
                    <button
                        type="button"
                        class="btn-icon btn-icon-sm hover:preset-tonal aria-disabled:opacity-30 aria-disabled:pointer-events-none"
                        data-part="down"
                        aria-label={t("orderedList.moveDown", { name })}
                        title={t("orderedList.moveDown", { name })}
                        aria-disabled={index === shownCount - 1}
                        onclick={() => move(item.id, 1)}
                        onkeydown={(e) => onkeydown(e, item.id)}
                    ><ChevronDown size={14} /></button>
                {/if}
            </li>
        {/each}
    </ul>
    <div class="sr-only" aria-live="polite">{announcement}</div>
</div>

<style>
    .ordered-list-handle {
        touch-action: none;
    }

    /* A blank line after this row: a gap below it, with a dashed line across the gap */
    .ordered-list-gap {
        position: relative;
        margin-bottom: 0.9rem;
    }

    .ordered-list-gap::after {
        content: "";
        position: absolute;
        left: 0.5rem;
        right: 0.5rem;
        bottom: calc(-0.5rem - 1px);
        border-top: 1px dashed rgb(128 128 128 / 0.5);
    }

    .ordered-list-dragging {
        box-shadow: 0 2px 8px rgb(0 0 0 / 0.2);
        cursor: grabbing;
    }
</style>
