<script lang="ts" module>
    type SortColumn = "name" | "value" | "source";

    // Shared by every AttributesEditor, and kept while the editor is open, so
    // a sort chosen on one element is still on for the next, as in the old editor
    const sortState = $state<{ column: SortColumn | null; descending: boolean }>({ column: null, descending: false });

    const sortCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
</script>

<script lang="ts">
    import type { Snippet } from "svelte";
    import { fullAttributeData, selectedKey, removeAttribute, addInheritedType, removeInheritedType, getTypeNames, setAttribute, setObjectReference, changeAttributeType, setPatternAttribute, getObjectNames, listAttributeFocus } from "#lib/editor-store.js";
    import type { AttributeDataItem } from "#lib/types.js";
    import { Switch } from "@skeletonlabs/skeleton-svelte";
    import X from "@lucide/svelte/icons/x";
    import ArrowUp from "@lucide/svelte/icons/arrow-up";
    import ArrowDown from "@lucide/svelte/icons/arrow-down";
    import ScriptEditor from "./ScriptEditor.svelte";
    import ListEditor from "./ListEditor.svelte";
    import DictionaryEditor from "./DictionaryEditor.svelte";
    import ScriptDictionaryEditor from "./ScriptDictionaryEditor.svelte";
    import { t } from "#lib/i18n/index.js";

    // Some elements (e.g. the game element's "Status attributes" string
    // dictionary) have other controls alongside the "attributes" control on
    // the same tab. PropertyEditor renders those and passes them in here so
    // they share the list's scroll region instead of sitting in their own
    // fixed-size block above it, which starved the list of space the same
    // way "Inherited types" used to (see 913b9c6d / f1a62f5f).
    let { extraControls }: { extraControls?: Snippet } = $props();

    const TYPE_OPTIONS = [
        { value: "string",           label: t("attributesEditor.typeOptions.string") },
        { value: "boolean",          label: t("attributesEditor.typeOptions.boolean") },
        { value: "int",              label: t("attributesEditor.typeOptions.int") },
        { value: "double",           label: t("attributesEditor.typeOptions.double") },
        { value: "script",           label: t("attributesEditor.typeOptions.script") },
        { value: "stringlist",       label: t("attributesEditor.typeOptions.stringlist") },
        { value: "object",           label: t("addElementModal.labels.object") },
        { value: "simplepattern",    label: t("attributesEditor.typeOptions.simplepattern") },
        { value: "stringdictionary", label: t("attributesEditor.typeOptions.stringdictionary") },
        { value: "scriptdictionary", label: t("attributesEditor.typeOptions.scriptdictionary") },
        { value: "null",             label: t("attributesEditor.typeOptions.null") },
    ];

    let typeNames = $state<string[]>([]);
    let objectNames = $state<string[]>([]);
    let addTypeValue = $state("");
    let newAttrName = $state("");

    // Track selected attribute by name so selection survives data refreshes
    let selectedAttrName = $state<string | null>(null);

    let selectedAttr = $derived(
        selectedAttrName
            ? ($fullAttributeData?.attributes.find(a => a.name === selectedAttrName) ?? null)
            : null
    );

    // Editing state for string/pattern/number values
    let editingValue = $state("");
    let editingValueOriginal = $state("");
    let editingBool = $state(false);
    let editingObject = $state("");

    // Reset when element changes (selectedKey changes)
    let prevSelectedKey = $state<string | null>(null);
    $effect(() => {
        const key = $selectedKey;
        if (key !== prevSelectedKey) {
            prevSelectedKey = key;
            selectedAttrName = null;
            editingValue = "";
            editingValueOriginal = "";
            editingBool = false;
            editingObject = "";
            newAttrName = "";
        }
    });

    // Selects the attribute a Check game problem is in, when PropertyEditor sends it here. After
    // the reset above, which runs first when this mounts for a newly selected element.
    $effect(() => {
        const focus = $listAttributeFocus;
        if (!focus || focus.key !== $selectedKey) return;
        if (!($fullAttributeData?.attributes ?? []).some(a => a.name === focus.attribute)) return;
        selectedAttrName = focus.attribute;
        listAttributeFocus.set(null);
    });

    // Sync editing state when selectedAttr changes
    $effect(() => {
        const attr = selectedAttr;
        if (!attr) return;
        if (attr.type === "boolean") {
            editingBool = attr.value?.toLowerCase() === "true";
            editingValue = "";
        } else if (attr.type === "object") {
            editingObject = attr.value ?? "";
            editingValue = "";
        } else if (isTextEditable(attr)) {
            const v = attr.value ?? "";
            editingValue = v;
            editingValueOriginal = v;
        } else {
            editingValue = "";
            editingValueOriginal = "";
        }
    });

    $effect(() => {
        typeNames = getTypeNames();
        objectNames = getObjectNames() ?? [];
    });

    // Resizable splitter (pointer events, not mouse — same pattern as
    // routes/edit/+page.svelte's handleSplitterPointerDown, so iPad-width
    // touch devices can drag it too)
    let panelWidth = $state(360);

    function onSplitterPointerDown(e: PointerEvent) {
        e.preventDefault();
        const startX = e.clientX;
        const startWidth = panelWidth;
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";

        function onMove(moveEvent: PointerEvent) {
            const next = startWidth + (startX - moveEvent.clientX);
            panelWidth = Math.max(180, Math.min(900, next));
        }
        function onUp() {
            document.removeEventListener("pointermove", onMove);
            document.removeEventListener("pointerup", onUp);
            document.body.style.cursor = "";
            document.body.style.userSelect = "";
        }
        document.addEventListener("pointermove", onMove);
        document.addEventListener("pointerup", onUp);
    }

    // Scroll the (possibly stacked-below) assignment panel into view whenever
    // an attribute is selected, so picking a row doesn't leave the editor
    // off-screen below a long attributes table on a phone. A no-op when the
    // panel is already fully visible (desktop side-by-side layout).
    let panelEl = $state<HTMLDivElement | undefined>();
    $effect(() => {
        if (selectedAttrName && panelEl) panelEl.scrollIntoView({ block: "nearest" });
    });

    function availableTypes(): string[] {
        const inherited = new Set($fullAttributeData?.inheritedTypes.map(t => t.name) ?? []);
        return typeNames.filter(t => !inherited.has(t));
    }

    function onDeleteInheritedType(typeName: string) {
        if ($selectedKey) removeInheritedType($selectedKey, typeName);
    }

    function onAddType() {
        if ($selectedKey && addTypeValue) {
            addInheritedType($selectedKey, addTypeValue);
            addTypeValue = "";
        }
    }

    function onDeleteAttribute(attr: AttributeDataItem, e: MouseEvent) {
        e.stopPropagation();
        if ($selectedKey) removeAttribute($selectedKey, attr.name);
        if (selectedAttrName === attr.name) selectedAttrName = null;
    }

    let attrTbodyEl = $state<HTMLTableSectionElement | null>(null);

    // Clicking a column header sorts by it: ascending, then descending, then
    // back to the engine's own order. The state lives at module level (see
    // the module script above) so it survives selecting another element,
    // which resets PropertyEditor to its first tab and unmounts this editor.
    function onSortHeaderClick(column: SortColumn) {
        if (sortState.column !== column) {
            sortState.column = column;
            sortState.descending = false;
        } else if (!sortState.descending) {
            sortState.descending = true;
        } else {
            sortState.column = null;
            sortState.descending = false;
        }
    }

    function ariaSort(column: SortColumn): "ascending" | "descending" | "none" {
        if (sortState.column !== column) return "none";
        return sortState.descending ? "descending" : "ascending";
    }

    function sortText(attr: AttributeDataItem, column: SortColumn): string {
        if (column === "name") return attr.name;
        if (column === "source") return attr.source;
        return displayValue(attr);
    }

    // The sorted order of attribute names. It is worked out again only when
    // the sort, the element or the set of attributes changes, not when a value
    // does: otherwise editing a value while sorted by Value moves its row as
    // the field commits on blur, and the click that blurred it lands on
    // whichever row has moved under the pointer. Plain (not $state) on
    // purpose: it is a cache that the derived below fills in.
    let sortOrderCache: { key: string; names: string[] } | null = null;

    let sortedAttributes = $derived.by(() => {
        const attrs = $fullAttributeData?.attributes ?? [];
        const column = sortState.column;
        if (!column) return attrs;
        const descending = sortState.descending;
        const key = [column, descending, $selectedKey, ...attrs.map(a => a.name)].join("\0");
        if (sortOrderCache?.key !== key) {
            const direction = descending ? -1 : 1;
            // Work out each row's sort text once, not in every comparison
            const keyed = attrs.map(a => ({ name: a.name, text: sortText(a, column) }));
            // Ties fall back to the name, so rows with equal values keep a stable order
            keyed.sort((a, b) =>
                direction * (sortCollator.compare(a.text, b.text) || sortCollator.compare(a.name, b.name)));
            sortOrderCache = { key, names: keyed.map(k => k.name) };
        }
        const byName = new Map(attrs.map(a => [a.name, a]));
        return sortOrderCache.names.map(name => byName.get(name)).filter(a => a !== undefined);
    });

    function onSelectAttribute(attr: AttributeDataItem) {
        selectedAttrName = attr.name;
    }

    function focusAttrRow(name: string) {
        const el = attrTbodyEl?.querySelector<HTMLTableRowElement>(`[data-attr="${CSS.escape(name)}"]`);
        el?.focus();
        el?.scrollIntoView({ block: "nearest" });
    }

    function onAttrRowKeydown(e: KeyboardEvent, attr: AttributeDataItem) {
        const attrs = sortedAttributes;
        const idx = attrs.findIndex(a => a.name === attr.name);
        if (e.key === "ArrowDown") {
            e.preventDefault();
            if (idx < attrs.length - 1) { onSelectAttribute(attrs[idx + 1]); focusAttrRow(attrs[idx + 1].name); }
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (idx > 0) { onSelectAttribute(attrs[idx - 1]); focusAttrRow(attrs[idx - 1].name); }
        } else if (e.key === "Home") {
            e.preventDefault();
            if (attrs.length > 0) { onSelectAttribute(attrs[0]); focusAttrRow(attrs[0].name); }
        } else if (e.key === "End") {
            e.preventDefault();
            if (attrs.length > 0) { onSelectAttribute(attrs[attrs.length - 1]); focusAttrRow(attrs[attrs.length - 1].name); }
        } else if (e.key === "Delete" && $selectedKey && canDeleteAttribute(attr)) {
            e.preventDefault();
            removeAttribute($selectedKey, attr.name);
            const next = attrs[idx + 1] ?? attrs[idx - 1];
            if (next) { onSelectAttribute(next); focusAttrRow(next.name); } else { selectedAttrName = null; }
        }
    }

    function onChangeType(newType: string) {
        if ($selectedKey && selectedAttrName) {
            changeAttributeType($selectedKey, selectedAttrName, newType);
        }
    }

    function commitTextEdit() {
        if (!$selectedKey || !selectedAttr) return;
        if (editingValue === editingValueOriginal) return;
        const attr = selectedAttr;
        if (attr.type === "simplepattern") {
            setPatternAttribute($selectedKey, attr.name, editingValue);
        } else if (attr.type === "int") {
            setAttribute($selectedKey, attr.name, "number", editingValue);
        } else if (attr.type === "double") {
            setAttribute($selectedKey, attr.name, "numberdouble", editingValue);
        } else if (attr.type === "string") {
            setAttribute($selectedKey, attr.name, "textbox", editingValue);
        }
        editingValueOriginal = editingValue;
    }

    function onBoolChange(checked: boolean) {
        if ($selectedKey && selectedAttr) {
            setAttribute($selectedKey, selectedAttr.name, "checkbox", checked ? "true" : "false");
        }
    }

    function onObjectChange(value: string) {
        if ($selectedKey && selectedAttr) {
            setObjectReference($selectedKey, selectedAttr.name, value);
        }
    }

    function onAddAttribute() {
        if ($selectedKey && newAttrName.trim()) {
            const name = newAttrName.trim();
            setAttribute($selectedKey, name, "textbox", "");
            newAttrName = "";
            selectedAttrName = name;
            // Focus the new row after Svelte renders it
            Promise.resolve().then(() => requestAnimationFrame(() => focusAttrRow(name)));
        }
    }

    const UNDELETABLE_ATTRIBUTES = new Set(["name", "type", "elementtype"]);
    // elementtype/type identify what kind of element this is and must never be
    // hand-edited; name may only be renamed (via its value), never retyped.
    const LOCKED_ATTRIBUTES = new Set(["elementtype", "type"]);

    function canDeleteAttribute(attr: AttributeDataItem): boolean {
        return !attr.isInherited && !UNDELETABLE_ATTRIBUTES.has(attr.name);
    }

    function isTypeLocked(attr: AttributeDataItem): boolean {
        return attr.isDefaultType || attr.name === "name" || LOCKED_ATTRIBUTES.has(attr.name);
    }

    function isValueLocked(attr: AttributeDataItem): boolean {
        return attr.isDefaultType || LOCKED_ATTRIBUTES.has(attr.name);
    }

    function hasChangeScript(name: string): boolean {
        return ($fullAttributeData?.attributes ?? []).some(a => a.name === "changed" + name);
    }

    // v5's AddChangeScriptAllowed doesn't exclude inherited attributes (only
    // read-only elements and a blank attribute name), so a change script can
    // still be attached to a value this element currently gets from a type —
    // e.g. adding a custom "changedopen" on top of an inherited "open".
    function canAddChangeScript(attr: AttributeDataItem): boolean {
        return !UNDELETABLE_ATTRIBUTES.has(attr.name) && !attr.name.startsWith("changed")
            && !hasChangeScript(attr.name);
    }

    function canGoToChangeScript(attr: AttributeDataItem): boolean {
        return !UNDELETABLE_ATTRIBUTES.has(attr.name) && !attr.name.startsWith("changed")
            && hasChangeScript(attr.name);
    }

    function selectChangeScript(name: string) {
        const changeAttrName = "changed" + name;
        selectedAttrName = changeAttrName;
        Promise.resolve().then(() => requestAnimationFrame(() => focusAttrRow(changeAttrName)));
    }

    function onAddChangeScript(attr: AttributeDataItem) {
        if (!$selectedKey) return;
        changeAttributeType($selectedKey, "changed" + attr.name, "script");
        selectChangeScript(attr.name);
    }

    function isTextEditable(attr: AttributeDataItem): boolean {
        return attr.type === "string" || attr.type === "int" || attr.type === "double" || attr.type === "simplepattern";
    }

    function displayValue(attr: AttributeDataItem): string {
        if (attr.value === null) return "(null)";
        if (attr.type === "stringlist") {
            try {
                const items = JSON.parse(attr.value) as {key: string, value: string}[];
                return items.map(i => i.value).join(", ") || "(empty list)";
            } catch { /* fall through */ }
        }
        if (attr.type === "stringdictionary") {
            try {
                const items = JSON.parse(attr.value) as {key: string, value: string}[];
                return items.map(i => `${i.key}=${i.value}`).join(", ") || "(empty dict)";
            } catch { /* fall through */ }
        }
        if (attr.type === "scriptdictionary") {
            try {
                const items = JSON.parse(attr.value) as {key: string, value: string}[];
                return items.map(i => `${i.key}=${i.value}`).join(", ") || "(empty dict)";
            } catch { /* fall through */ }
        }
        return attr.value;
    }

</script>

{#snippet sortHeader(column: SortColumn, label: string, extraClass: string)}
    <th class="{extraClass} text-left py-0 px-0 font-medium" aria-sort={ariaSort(column)}>
        <button
            type="button"
            class="w-full flex items-center gap-1 py-1 px-3 text-left hover:text-surface-950-50"
            onclick={() => onSortHeaderClick(column)}
        >
            <span>{label}</span>
            {#if sortState.column === column}
                {#if sortState.descending}
                    <ArrowDown size={12} aria-hidden="true" />
                {:else}
                    <ArrowUp size={12} aria-hidden="true" />
                {/if}
            {/if}
        </button>
    </th>
{/snippet}

<div class="flex flex-col flex-1 min-h-0 text-xs">
    <!-- Attributes section: split pane. Stacks list-above-panel below the
         @2xl container breakpoint (the properties pane's own width, not the
         viewport — it can be narrow on desktop too when the splitter is
         dragged in). Bounded (flex-1 min-h-0) at every width, in both
         directions, so the list and the assignment panel each get their own
         real allocated space and internal scroll — never "panel appended
         after the whole list", which on a long list meant scrolling past
         every row just to reach the panel you just opened. -->
    <div class="flex flex-col @2xl:flex-row flex-1 min-h-0">
        <!-- Left: inherited types + attributes list, sharing one scroll region.
             Giving "Inherited types" its own fixed/dedicated space (as a
             sibling above this split, sized to its own content) starved the
             attributes list on a short viewport (e.g. iPhone landscape) even
             when there were only one or two inherited types — so instead they
             flow and scroll together here, each taking only the space its
             own content actually needs. -->
        <div class="flex flex-col flex-1 min-h-0 min-w-0 overflow-hidden">
            <div class="overflow-y-auto flex-1">
                {#if extraControls}
                    <div class="border-b border-surface-200-800">
                        {@render extraControls()}
                    </div>
                {/if}

                <!-- Inherited types -->
                <div class="border-b border-surface-200-800">
                    <div class="px-3 py-1.5 border-b border-surface-100-900">
                        <span class="font-semibold text-surface-600-400 uppercase tracking-wide">{t("attributesEditor.inheritedTypes")}</span>
                    </div>
                    <table class="w-full">
                        <thead>
                            <tr class="text-surface-600-400 border-b border-surface-100-900">
                                <th class="text-left py-1 px-3 font-medium">{t("addElementModal.nameLabel")}</th>
                                <th class="text-left py-1 px-3 font-medium">{t("attributesEditor.sourceColumn")}</th>
                                <th class="w-6"></th>
                            </tr>
                        </thead>
                        <tbody>
                            {#each $fullAttributeData?.inheritedTypes ?? [] as inheritedType (inheritedType.name)}
                                <tr class="border-b border-surface-100-900">
                                    <td class="py-0.5 px-3">{inheritedType.name}</td>
                                    <td class="py-0.5 px-3 text-surface-600-400">{inheritedType.source}</td>
                                    <td class="py-0.5 pr-2 text-right">
                                        {#if !inheritedType.isDefaultType}
                                            <button
                                                type="button"
                                                class="text-error-600-400 hover:text-error-800-200"
                                                onclick={() => onDeleteInheritedType(inheritedType.name)}
                                                title={t("attributesEditor.removeType")}
                                            >✕</button>
                                        {/if}
                                    </td>
                                </tr>
                            {:else}
                                <tr><td colspan="3" class="py-1 px-3 text-surface-600-400 italic">{t("attributesEditor.noInheritedTypes")}</td></tr>
                            {/each}
                        </tbody>
                    </table>
                    <div class="px-3 py-1.5">
                        <div class="flex items-center gap-2 max-w-xs">
                            <select
                                class="select text-xs py-0 px-1.5 h-6 flex-1"
                                bind:value={addTypeValue}
                            >
                                <option value="">{t("attributesEditor.addTypePlaceholder")}</option>
                                {#each availableTypes() as typeName (typeName)}
                                    <option value={typeName}>{typeName}</option>
                                {/each}
                            </select>
                            <button
                                type="button"
                                disabled={!addTypeValue}
                                onclick={onAddType}
                                class="btn btn-xs preset-outlined-primary-500 text-xs px-2 py-0 h-6 flex-shrink-0"
                            >{t("common.add")}</button>
                        </div>
                    </div>
                </div>

                <!-- Attributes -->
                <div class="px-3 py-1.5 border-b border-surface-100-900">
                    <span class="font-semibold text-surface-600-400 uppercase tracking-wide">{t("attributesEditor.attributesHeader")}</span>
                </div>
                <table class="w-full">
                    <thead class="sticky top-0 bg-surface-50-950 z-10">
                        <tr class="text-surface-600-400 border-b border-surface-200-800">
                            {@render sortHeader("name", t("addElementModal.nameLabel"), "")}
                            {@render sortHeader("value", t("propertyEditor.valueFallback"), "")}
                            {@render sortHeader("source", t("attributesEditor.sourceColumn"), "hidden @lg:table-cell")}
                            <th class="w-6"></th>
                        </tr>
                    </thead>
                    <tbody bind:this={attrTbodyEl}>
                        {#each sortedAttributes as attr (attr.name)}
                            {@const dimmed = attr.isInherited || attr.isDefaultType}
                            {@const isSelected = selectedAttrName === attr.name}
                            <tr
                                class="border-b border-surface-100-900 cursor-pointer outline-none
                                    focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500
                                    {isSelected ? "bg-primary-100-900" : "hover:bg-surface-100-900"}
                                    {dimmed ? "text-surface-600-400" : ""}"
                                tabindex={isSelected ? 0 : -1}
                                data-attr={attr.name}
                                onclick={() => onSelectAttribute(attr)}
                                onkeydown={(e) => onAttrRowKeydown(e, attr)}
                            >
                                <td class="py-0.5 px-3 truncate max-w-36 {!dimmed ? "font-medium" : ""}" title={attr.name}>{attr.name}</td>
                                <td class="py-0.5 px-3 max-w-40 truncate" title={attr.value ?? ""}>{displayValue(attr)}</td>
                                <td class="hidden @lg:table-cell py-0.5 px-3 text-surface-600-400 truncate" title={attr.source}>{attr.source}</td>
                                <td class="py-0.5 pr-2 text-right">
                                    {#if canDeleteAttribute(attr)}
                                        <button
                                            type="button"
                                            tabindex="-1"
                                            class="text-error-600-400 hover:text-error-800-200"
                                            onclick={(e) => onDeleteAttribute(attr, e)}
                                            title={t("attributesEditor.removeAttributeTitle")}
                                        >✕</button>
                                    {/if}
                                </td>
                            </tr>
                        {:else}
                            <tr><td colspan="4" class="py-2 px-3 text-surface-600-400 italic">{t("attributesEditor.noAttributes")}</td></tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        </div>

        <!-- Splitter: desktop only (the @2xl split above only applies past this
             breakpoint, where there's a row to drag between) -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
            class="hidden @2xl:block w-1 flex-shrink-0 cursor-col-resize bg-surface-200-800 hover:bg-primary-400 transition-colors"
            onpointerdown={onSplitterPointerDown}
        ></div>

        <!-- Right (desktop) / bottom (stacked) panel: reserves a real, always-
             visible share of the split area's height once a row is selected
             (evenly with the list, both scrolling internally) — pinned in
             place rather than trailing after the list, which on a long list
             meant scrolling past every row to reach the panel you just
             opened. Content-sized (not flex-1) when nothing is selected, so
             the idle "Select an attribute…" message doesn't reserve that
             space up front. -->
        <div
            bind:this={panelEl}
            class="w-full @2xl:w-[var(--panel-width)] @2xl:flex-shrink-0 @2xl:min-h-0 flex flex-col overflow-hidden"
            class:flex-1={!!selectedAttr}
            class:min-h-0={!!selectedAttr}
            class:flex-shrink-0={!selectedAttr}
            style="--panel-width: {panelWidth}px"
        >
            <div class="px-3 py-1.5 border-b border-surface-100-900 font-semibold text-surface-600-400 uppercase tracking-wide flex-shrink-0 flex items-center justify-between">
                <span>{t("attributesEditor.assignmentHeader")}</span>
                {#if selectedAttr}
                    <button
                        type="button"
                        class="normal-case text-surface-600-400 hover:text-surface-900-50"
                        onclick={() => { selectedAttrName = null; }}
                        title={t("common.close")}
                        aria-label={t("common.close")}
                    ><X size={14} /></button>
                {/if}
            </div>
            {#if selectedAttr}
                {@const attr = selectedAttr}
                <div class="p-3 flex flex-col gap-2 overflow-y-auto flex-1 min-h-0">
                    <div class="font-medium text-surface-700-300 truncate flex-shrink-0" title={attr.name}>{attr.name}</div>

                    {#if attr.isInherited || attr.isDefaultType}
                        <p class="text-surface-600-400 italic text-xs flex-shrink-0">{t("attributesEditor.inheritedFrom", { source: attr.source })}</p>
                    {/if}

                    <!-- Type selector -->
                    <div class="flex flex-col gap-1 flex-shrink-0">
                        <span class="text-surface-600-400 uppercase tracking-wide text-xs">{t("addElementModal.labels.type")}</span>
                        <select
                            class="select text-xs py-0 px-1.5 h-7"
                            value={attr.type}
                            onchange={(e) => onChangeType((e.target as HTMLSelectElement).value)}
                            disabled={isTypeLocked(attr)}
                        >
                            {#each TYPE_OPTIONS as opt (opt.value)}
                                <option value={opt.value}>{opt.label}</option>
                            {/each}
                        </select>
                    </div>

                    {#if canAddChangeScript(attr)}
                        <button
                            type="button"
                            onclick={() => onAddChangeScript(attr)}
                            class="btn btn-xs preset-outlined-primary-500 text-xs px-2 py-0 h-6 self-start flex-shrink-0"
                        >{t("attributesEditor.addChangeScript")}</button>
                    {:else if canGoToChangeScript(attr)}
                        <button
                            type="button"
                            onclick={() => selectChangeScript(attr.name)}
                            class="btn btn-xs preset-outlined-surface-500 text-xs px-2 py-0 h-6 self-start flex-shrink-0"
                        >{t("attributesEditor.goToChangeScript")}</button>
                    {/if}

                    <!-- Value editor -->
                    <div
                        class="flex flex-col gap-1"
                        class:flex-1={attr.type === "string" || attr.type === "simplepattern"}
                        class:min-h-0={attr.type === "string" || attr.type === "simplepattern"}
                    >
                        <span class="text-surface-600-400 uppercase tracking-wide text-xs flex-shrink-0">{t("propertyEditor.valueFallback")}</span>
                        {#if attr.type === "null"}
                            <p class="text-surface-600-400 italic">{t("attributesEditor.noValueParenthetical")}</p>
                        {:else if attr.type === "boolean"}
                            <Switch
                                checked={editingBool}
                                disabled={isValueLocked(attr)}
                                onCheckedChange={(e) => { editingBool = e.checked; onBoolChange(editingBool); }}
                            >
                                <Switch.Control><Switch.Thumb /></Switch.Control>
                                <Switch.HiddenInput />
                                <Switch.Label>{editingBool ? t("common.true") : t("common.false")}</Switch.Label>
                            </Switch>
                        {:else if attr.type === "script"}
                            <div class="min-h-48">
                                {#if $selectedKey}
                                    <ScriptEditor elementKey={$selectedKey} attribute={attr.name} isLocked={attr.isInherited || isValueLocked(attr)} />
                                {/if}
                            </div>
                        {:else if attr.type === "scriptdictionary"}
                            {#if $selectedKey}
                                <ScriptDictionaryEditor elementKey={$selectedKey} attribute={attr.name} value={attr.value} isLocked={attr.isInherited || isValueLocked(attr)} />
                            {/if}
                        {:else if attr.type === "stringlist"}
                            {#if $selectedKey}
                                <ListEditor elementKey={$selectedKey} attribute={attr.name} value={attr.value} />
                            {/if}
                        {:else if attr.type === "stringdictionary"}
                            {#if $selectedKey}
                                <DictionaryEditor elementKey={$selectedKey} attribute={attr.name} value={attr.value} />
                            {/if}
                        {:else if attr.type === "object"}
                            <select
                                class="select text-xs py-0 px-1.5 h-7"
                                bind:value={editingObject}
                                disabled={isValueLocked(attr)}
                                onchange={(e) => onObjectChange((e.target as HTMLSelectElement).value)}
                            >
                                {#each objectNames as name (name)}
                                    <option value={name}>{name}</option>
                                {/each}
                            </select>
                        {:else if attr.type === "int" || attr.type === "double"}
                            <input
                                type="number"
                                class="input text-xs py-1 px-1.5 w-full"
                                step={attr.type === "double" ? "any" : "1"}
                                value={editingValue}
                                disabled={isValueLocked(attr)}
                                oninput={(e) => { editingValue = (e.target as HTMLInputElement).value; }}
                                onblur={commitTextEdit}
                                onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); commitTextEdit(); } }}
                            />
                        {:else}
                            <!-- string, simplepattern -->
                            <textarea
                                autocapitalize="off"
                                class="input text-xs py-1 px-1.5 w-full flex-1 min-h-24 resize-y"
                                value={editingValue}
                                disabled={isValueLocked(attr)}
                                oninput={(e) => { editingValue = (e.target as HTMLTextAreaElement).value; }}
                                onblur={commitTextEdit}
                                onkeydown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); commitTextEdit(); } }}
                            ></textarea>
                        {/if}
                    </div>
                </div>
            {:else}
                <p class="p-3 text-surface-600-400 italic">{t("attributesEditor.selectPrompt")}</p>
            {/if}
        </div>
    </div>

    <!-- Add new attribute -->
    <div class="px-3 py-1.5 flex-shrink-0 border-t border-surface-200-800">
        <div class="flex items-center gap-2 max-w-xs">
            <input
                type="text"
                autocapitalize="off"
                placeholder={t("attributesEditor.addAttributePlaceholder")}
                class="input text-xs py-0 px-1.5 h-6 flex-1 min-w-0"
                data-staging
                bind:value={newAttrName}
                onkeydown={(e) => { if (e.key === "Enter") onAddAttribute(); }}
            />
            <button
                type="button"
                disabled={!newAttrName.trim()}
                onclick={onAddAttribute}
                class="btn btn-xs preset-outlined-primary-500 text-xs px-2 py-0 h-6 flex-shrink-0"
            >{t("common.add")}</button>
        </div>
    </div>
</div>
