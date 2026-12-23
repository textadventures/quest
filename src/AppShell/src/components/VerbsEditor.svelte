<script lang="ts">
    import { fullAttributeData, scriptVersion, setAttribute, removeAttribute, changeAttributeType, getVerbAttributesInfo, addVerb, listAttributeFocus, getTextProcessorCommands } from "#lib/editor-store.js";
    import type { AttributeDataItem } from "#lib/types.js";
    import ScriptEditor from "./ScriptEditor.svelte";
    import ScriptDictionaryEditor from "./ScriptDictionaryEditor.svelte";
    import Combobox from "./Combobox.svelte";
    import TextProcessorToolbar from "./TextProcessorToolbar.svelte";
    import X from "@lucide/svelte/icons/x";
    import { t } from "#lib/i18n/index.js";

    interface Props {
        elementKey: string;
    }

    let { elementKey }: Props = $props();

    const TYPE_OPTIONS = [
        { value: "string",           label: t("verbsEditor.typeOptions.printMessage") },
        { value: "script",           label: t("verbsEditor.typeOptions.runScript") },
        { value: "scriptdictionary", label: t("verbsEditor.typeOptions.requireObject") },
    ];

    // Property name -> friendly display pattern for every verb in the game. Game-wide (not
    // scoped to this object), so it only needs refreshing when the verb list itself could have
    // changed — on undo/redo (scriptVersion) or when a verb was just added to this object.
    let verbInfo = $state<{attribute: string, displayPattern: string}[]>([]);

    $effect(() => {
        void $scriptVersion;
        void elementKey;
        verbInfo = getVerbAttributesInfo();
    });

    let verbPatternByAttribute = $derived(new Map(verbInfo.map(v => [v.attribute, v.displayPattern])));

    // Only the object's own (non-inherited) attributes that happen to be verbs — matches the
    // Attributes tab's own "added to this object" semantics.
    let verbs = $derived(
        ($fullAttributeData?.attributes ?? []).filter(a => !a.isInherited && verbPatternByAttribute.has(a.name))
    );

    let availableVerbPatterns = $derived(
        Array.from(new Set(verbInfo.map(v => v.displayPattern)))
            .sort((a, b) => a.localeCompare(b))
            .map(p => ({ value: p, label: p }))
    );

    let selectedAttrName = $state<string | null>(null);
    let selectedAttr = $derived(
        selectedAttrName ? (verbs.find(v => v.name === selectedAttrName) ?? null) : null
    );

    let prevElementKey = $state<string | null>(null);
    $effect(() => {
        if (elementKey !== prevElementKey) {
            prevElementKey = elementKey;
            selectedAttrName = null;
            newVerbPattern = "";
            addError = null;
        }
    });

    // Selects the attribute a Check game problem is in, when PropertyEditor sends it here. After
    // the reset above, which runs first when this mounts for a newly selected element.
    $effect(() => {
        const focus = $listAttributeFocus;
        if (!focus || focus.key !== elementKey) return;
        if (!verbs.some(a => a.name === focus.attribute)) return;
        selectedAttrName = focus.attribute;
        listAttributeFocus.set(null);
    });

    // The "Print a message" value buffer. Deliberately NOT kept in sync via a $effect watching
    // selectedAttr — that reactive chain (selectedAttr -> verbs -> fullAttributeData store, plus
    // verbPatternByAttribute derived from the separately-fetched verbInfo) re-runs far more often
    // than selectedAttr actually changes, which was stomping the buffer back to the committed
    // value on every keystroke and made the textarea appear uneditable. Set explicitly instead,
    // at the three points where the edited value actually should change.
    let editingMessage = $state("");
    let editingMessageOriginal = $state("");

    // Like an object's Description, the message is saved as richtext: each line break is stored
    // as a <br/> tag (which the player renders) rather than a raw newline (which it collapses),
    // and shown here as a real line break.
    function syncMessageBuffer(attr: AttributeDataItem | null) {
        editingMessage = attr && attr.type === "string" ? (attr.value ?? "").replace(/<br\s*\/>/g, "\n") : "";
        editingMessageOriginal = editingMessage;
    }

    // Same toolbar as an object's Description. The command list comes from the game's editor
    // library, so it is fixed for as long as this tab is open.
    const textProcessorCommands = getTextProcessorCommands();

    function commitMessage() {
        if (!selectedAttr || editingMessage === editingMessageOriginal) return;
        setAttribute(elementKey, selectedAttr.name, "richtext", editingMessage);
        editingMessageOriginal = editingMessage;
    }

    function onSelectVerb(attr: AttributeDataItem) {
        selectedAttrName = attr.name;
        syncMessageBuffer(attr);
    }

    function onDeleteVerb(attr: AttributeDataItem, e: MouseEvent) {
        e.stopPropagation();
        removeAttribute(elementKey, attr.name);
        if (selectedAttrName === attr.name) selectedAttrName = null;
    }

    function onChangeType(newType: string) {
        if (!selectedAttrName) return;
        changeAttributeType(elementKey, selectedAttrName, newType);
        // ChangeAttributeType resets the backing attribute to a fresh empty string for "string" —
        // reflect that immediately rather than waiting on the async refreshSelectedData() round trip.
        if (newType === "string") {
            editingMessage = "";
            editingMessageOriginal = "";
        }
    }

    // Resizable splitter (matches AttributesEditor's, pointer events not mouse
    // so iPad-width touch devices can drag it) — defaults wider than that one
    // since the verbs list only needs a couple of narrow columns, so most of
    // the width is better spent on the Behaviour panel (script/dictionary
    // editors) rather than left as blank space.
    let panelWidth = $state(480);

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

    // Scroll the (possibly stacked-below) behaviour panel into view whenever a
    // verb is selected — no-op when it's already fully visible (desktop
    // side-by-side layout).
    let panelEl = $state<HTMLDivElement | undefined>();
    $effect(() => {
        if (selectedAttrName && panelEl) panelEl.scrollIntoView({ block: "nearest" });
    });

    let newVerbPattern = $state("");
    let addError = $state<string | null>(null);

    function onAddVerb() {
        const pattern = newVerbPattern.trim();
        if (!pattern) return;
        const result = addVerb(elementKey, pattern);
        if (result.startsWith("error:")) {
            addError = result.slice("error:".length);
            return;
        }
        addError = null;
        newVerbPattern = "";
        verbInfo = getVerbAttributesInfo();
        if (result.startsWith("ok:")) {
            selectedAttrName = result.slice("ok:".length);
            // AddVerb always sets the new verb's value to an empty string ("Print a message").
            editingMessage = "";
            editingMessageOriginal = "";
        }
    }
</script>

<div class="flex flex-col @2xl:flex-row text-xs">
    <!-- Left: verbs list, with "Add Verb" directly beneath it. Deliberately NOT stretched to
         fill the tab's height (unlike AttributesEditor, which is normally packed with rows) —
         verbs lists are usually short or empty, and forcing this column to fill all available
         height pinned "Add Verb" far below the list under a wall of blank space. This sizes to
         content instead, scrolling with the rest of the tab if the list ever gets long. -->
    <div class="flex flex-col flex-1 min-w-0 overflow-hidden">
        <div class="px-3 py-1.5 border-b border-surface-100-900">
            <span class="font-semibold text-surface-600-400 uppercase tracking-wide">{t("verbsEditor.header")}</span>
        </div>
        <div>
            <!-- table-fixed (with overflow-hidden on the column above) so the columns are
                 allocated out of the container's width and the verb cell's truncate absorbs
                 the excess. Under auto layout the table grew to its own min-content width
                 instead, and a wide row - a multi-pattern verb like "speak to; speak; talk
                 to; talk" - pushed the row highlight and its delete button out across the
                 splitter and under the Behaviour panel. -->
            <table class="w-full table-fixed">
                <thead class="sticky top-0 bg-surface-50-950 z-10">
                    <tr class="text-surface-600-400 border-b border-surface-200-800">
                        <th class="text-left py-1 px-3 font-medium">{t("verbsEditor.verbColumn")}</th>
                        <th class="text-left py-1 px-3 font-medium">{t("verbsEditor.behaviour")}</th>
                        <th class="w-6"></th>
                    </tr>
                </thead>
                <tbody>
                    {#each verbs as attr (attr.name)}
                        {const isSelected = $derived(selectedAttrName === attr.name);}
                        {const display = $derived(verbPatternByAttribute.get(attr.name) ?? attr.name);}
                        <!-- The attribute name is what do and HasScript take, and often differs from
                             what the author typed ("sit on" is stored as sit), so show it. -->
                        {const storedAs = $derived(display === attr.name ? null : t("verbsEditor.storedAs", { name: attr.name }));}
                        <tr
                            class="border-b border-surface-100-900 cursor-pointer
                                {isSelected ? "bg-primary-100-900" : "hover:bg-surface-100-900"}"
                            onclick={() => onSelectVerb(attr)}
                        >
                            <!-- The pattern truncates first, so a long list of patterns doesn't hide the attribute name. -->
                            <td class="py-0.5 px-3 max-w-36" title={storedAs ? `${display} (${storedAs})` : display}>
                                <div class="flex items-baseline min-w-0">
                                    <span class="font-medium truncate min-w-0">{display}</span>
                                    {#if storedAs}<span class="text-surface-600-400 text-xs ml-1.5 flex-shrink-0 whitespace-nowrap">{storedAs}</span>{/if}
                                </div>
                            </td>
                            <td class="py-0.5 px-3 text-surface-600-400">
                                {TYPE_OPTIONS.find(opt => opt.value === attr.type)?.label ?? attr.type}
                            </td>
                            <td class="py-0.5 pr-2 text-right">
                                <button
                                    type="button"
                                    class="text-error-600-400 hover:text-error-800-200"
                                    onclick={(e) => onDeleteVerb(attr, e)}
                                    title={t("verbsEditor.removeVerb")}
                                >✕</button>
                            </td>
                        </tr>
                    {:else}
                        <tr><td colspan="3" class="py-2 px-3 text-surface-600-400 italic">{t("verbsEditor.noVerbsYet")}</td></tr>
                    {/each}
                </tbody>
            </table>
        </div>

        <!-- Add verb -->
        <div class="px-3 py-1.5 flex-shrink-0 border-t border-surface-200-800 flex flex-col gap-1">
            <div class="flex items-center gap-2">
                <Combobox
                    value={newVerbPattern}
                    options={availableVerbPatterns}
                    onchange={(v) => { newVerbPattern = v; }}
                    oninput={(v) => { newVerbPattern = v; }}
                    class="input text-xs py-0.5 px-1.5 flex-1"
                />
                <button
                    type="button"
                    disabled={!newVerbPattern.trim()}
                    onclick={onAddVerb}
                    class="btn btn-xs preset-outlined-primary-500 text-xs px-2 py-0.5 flex-shrink-0"
                >{t("elementAdders.verb")}</button>
            </div>
            {#if addError}
                <p class="text-xs text-error-600-400">{addError}</p>
            {/if}
        </div>
    </div>

    <!-- Splitter: desktop only -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
        class="hidden @2xl:block w-1 flex-shrink-0 cursor-col-resize bg-surface-200-800 hover:bg-primary-400 transition-colors"
        onpointerdown={onSplitterPointerDown}
    ></div>

    <!-- Right: selected verb's behaviour -->
    <div
        bind:this={panelEl}
        class="w-full @2xl:w-[var(--panel-width)] @2xl:flex-shrink-0 flex flex-col overflow-hidden border-l border-surface-200-800"
        style="--panel-width: {panelWidth}px"
    >
        <div class="px-3 py-1.5 border-b border-surface-100-900 font-semibold text-surface-600-400 uppercase tracking-wide flex-shrink-0 flex items-center justify-between">
            <span>{t("verbsEditor.behaviour")}</span>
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
            {const attr = $derived(selectedAttr);}
            <div class="p-3 flex flex-col gap-2 overflow-y-auto">
                <div class="font-medium text-surface-700-300 truncate flex-shrink-0" title={verbPatternByAttribute.get(attr.name) ?? attr.name}>
                    {verbPatternByAttribute.get(attr.name) ?? attr.name}
                    {#if (verbPatternByAttribute.get(attr.name) ?? attr.name) !== attr.name}
                        <span class="font-normal text-surface-600-400 text-xs ml-1">{t("verbsEditor.storedAs", { name: attr.name })}</span>
                    {/if}
                </div>

                <div class="flex flex-col gap-1 flex-shrink-0">
                    <span class="text-surface-600-400 uppercase tracking-wide text-xs">{t("addElementModal.labels.type")}</span>
                    <select
                        class="select text-xs py-0 px-1.5 h-7"
                        value={attr.type}
                        onchange={(e) => onChangeType((e.target as HTMLSelectElement).value)}
                    >
                        {#each TYPE_OPTIONS as opt (opt.value)}
                            <option value={opt.value}>{opt.label}</option>
                        {/each}
                    </select>
                </div>

                <div class="flex flex-col gap-1">
                    <span class="text-surface-600-400 uppercase tracking-wide text-xs flex-shrink-0">{t("propertyEditor.valueFallback")}</span>
                    {#if attr.type === "script"}
                        <div class="min-h-48">
                            <ScriptEditor elementKey={elementKey} attribute={attr.name} />
                        </div>
                    {:else if attr.type === "scriptdictionary"}
                        <ScriptDictionaryEditor elementKey={elementKey} attribute={attr.name} value={attr.value} keySource="object" />
                    {:else}
                        {#if textProcessorCommands.length}
                            <TextProcessorToolbar
                                commands={textProcessorCommands}
                                textareaId="verb-message"
                                onchange={(v) => { editingMessage = v; commitMessage(); }}
                            />
                        {/if}
                        <textarea
                            id="verb-message"
                            autocapitalize="off"
                            class="input text-xs py-1 px-1.5 w-full resize-none"
                            rows="4"
                            value={editingMessage}
                            oninput={(e) => { editingMessage = (e.target as HTMLTextAreaElement).value; }}
                            onblur={commitMessage}
                        ></textarea>
                    {/if}
                </div>
            </div>
        {:else}
            <p class="p-3 text-surface-600-400 italic">{t("verbsEditor.selectPrompt")}</p>
        {/if}
    </div>
</div>
