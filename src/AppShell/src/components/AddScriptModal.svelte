<script lang="ts">
    import type { ScriptCategoryInfo, ScriptCommandInfo } from "#lib/types.js";
    import { t } from "#lib/i18n/index.js";
    import { docsUrlForScriptKeyword, scriptKeywordName } from "#lib/docs-links.js";
    import { isGamebook } from "#lib/editor-store.js";
    import { trapFocus } from "#lib/attachments/trapFocus.js";
    import Search from "@lucide/svelte/icons/search";
    import X from "@lucide/svelte/icons/x";

    interface Props {
        categories: ScriptCategoryInfo[];
        onAdd: (createString: string) => void;
        onClose: () => void;
    }

    let { categories: unorderedCategories, onAdd, onClose }: Props = $props();

    // Keep every command reachable, but stop presenting advanced-only categories as
    // peers of everyday ones — order non-advanced categories first, then the advanced
    // ones after a divider. The filter box searches all categories regardless.
    const categories = $derived([
        ...unorderedCategories.filter((c) => !c.advanced),
        ...unorderedCategories.filter((c) => c.advanced),
    ]);
    const firstAdvancedIndex = $derived(categories.findIndex((c) => c.advanced));

    let dialogEl: HTMLDivElement;

    // Which commands appear as "Quick add" pills, and their labels, are driven
    // entirely by the <common> field on the command's own .aslx editor
    // definition (see Engine/Core/CoreEditorScripts*.aslx) — same source and
    // language files as every other script-command label, rather than a
    // second hardcoded list/translation kept in sync here.
    const shortcuts = $derived(
        categories.flatMap((cat) =>
            cat.commands
                .filter((c) => c.common)
                .map((c) => ({ label: c.common!, createString: c.createString }))
        )
    );

    let selectedCategoryIndex = $state(0);
    let selectedCommand = $state<ScriptCommandInfo | null>(null);

    const selectedCategory = $derived(categories[selectedCategoryIndex] ?? null);
    // Null for commands with no reference entry, and while nothing is selected -
    // which is what hides the footer's "Learn more" link in those cases.
    const selectedCommandDocsUrl = $derived(
        docsUrlForScriptKeyword(selectedCommand?.keyword, $isGamebook)
    );

    // Split the label around its {command} placeholder so the command name can
    // be rendered in a code font. Without that, multi-word commands read as
    // broken grammar ("Learn more about play sound") rather than as the name of
    // a thing. t() with no params returns the template unsubstituted.
    const learnMoreParts = $derived(t("addScriptModal.learnMoreAbout").split("{command}"));

    // Within a mixed category (not already-entirely-advanced, which already got its own
    // category-level divider above), commands are pre-sorted non-advanced-first by the
    // bridge — find where the advanced tail starts so a divider can mark it.
    const firstAdvancedCommandIndex = $derived(
        selectedCategory && !selectedCategory.advanced
            ? selectedCategory.commands.findIndex((c) => c.advanced)
            : -1
    );

    // ── Filtering ──────────────────────────────────────────────────────────────
    // While the box has text, the category sidebar + single-category list is
    // replaced by one flat list of matches across every category, each tagged
    // with its category name, so authors don't need to know where to look.

    let filterText = $state("");
    let filterInputEl = $state<HTMLInputElement | undefined>();
    $effect(() => { filterInputEl?.focus(); });
    const isFiltering = $derived(filterText.trim().length > 0);

    interface MatchedCommand extends ScriptCommandInfo {
        categoryName: string;
    }

    const filteredCommands = $derived.by((): MatchedCommand[] => {
        const query = filterText.trim().toLowerCase();
        if (!query) return [];
        const matches: MatchedCommand[] = [];
        for (const cat of categories) {
            for (const cmd of cat.commands) {
                if (cmd.add.toLowerCase().includes(query)) {
                    matches.push({ ...cmd, categoryName: cat.name });
                }
            }
        }
        return matches;
    });

    // Auto-select first command whenever the active list changes (category
    // switch, or entering/leaving/typing further into the filter)
    $effect(() => {
        if (isFiltering) {
            selectedCommand = filteredCommands[0] ?? null;
        } else {
            const cat = selectedCategory;
            selectedCommand = cat && cat.commands.length > 0 ? cat.commands[0] : null;
        }
    });

    function clearFilter() {
        filterText = "";
        filterInputEl?.focus();
    }

    // ── Keyboard navigation ────────────────────────────────────────────────────
    // Both the flat filtered list and the per-category list are custom listboxes
    // (plain buttons, not a native <select>), so Up/Down to move the selection
    // isn't free — wire it up here rather than only supporting mouse clicks.

    const activeList = $derived<ScriptCommandInfo[]>(isFiltering ? filteredCommands : (selectedCategory?.commands ?? []));
    const selectedIndex = $derived(
        selectedCommand ? activeList.findIndex((c) => c.createString === selectedCommand!.createString) : -1
    );

    let rowEls = $state<(HTMLButtonElement | undefined)[]>([]);
    let commandListEl = $state<HTMLDivElement | undefined>();

    // Switching categories reuses the same scrollable panel, so without this the
    // command list would keep whatever scroll offset the previous category left behind.
    $effect(() => {
        void selectedCategoryIndex;
        commandListEl?.scrollTo(0, 0);
    });

    function moveSelection(delta: number) {
        const list = activeList;
        if (list.length === 0) return;
        const nextIndex = Math.min(Math.max(selectedIndex + delta, 0), list.length - 1);
        selectedCommand = list[nextIndex];
        rowEls[nextIndex]?.scrollIntoView({ block: "nearest" });
    }

    // Up/Down while focus is inside the category sidebar moves between categories instead of
    // between commands — otherwise it's indistinguishable from being focused on the command
    // list, since both are plain buttons and the general handler below can't tell them apart.
    let categoryButtonEls = $state<(HTMLButtonElement | undefined)[]>([]);

    function onCategoryListKeydown(e: KeyboardEvent) {
        if (e.key === "ArrowRight") {
            // Jump across to the command list, landing on whichever row is already selected.
            e.preventDefault();
            e.stopPropagation();
            rowEls[selectedIndex]?.focus();
            return;
        }
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        e.stopPropagation();
        const delta = e.key === "ArrowDown" ? 1 : -1;
        const nextIndex = Math.min(Math.max(selectedCategoryIndex + delta, 0), categories.length - 1);
        selectedCategoryIndex = nextIndex;
        categoryButtonEls[nextIndex]?.focus();
    }

    // Left, with focus in the (non-filtered) command list, jumps back to the category sidebar —
    // there's no equivalent list to jump to from the flat filtered list, since it has no sidebar.
    function onCategoryCommandListKeydown(e: KeyboardEvent) {
        if (e.key !== "ArrowLeft") return;
        e.preventDefault();
        e.stopPropagation();
        categoryButtonEls[selectedCategoryIndex]?.focus();
    }

    function onShortcutClick(createString: string) {
        onAdd(createString);
        onClose();
    }

    function onOk() {
        if (selectedCommand) {
            onAdd(selectedCommand.createString);
            onClose();
        }
    }

    function onKeydown(e: KeyboardEvent) {
        if (e.key === "Escape") {
            if (filterText) {
                e.stopPropagation();
                clearFilter();
                return;
            }
            onClose();
        }
        if (e.key === "Enter" && selectedCommand) {
            // "Enter adds the selected command" is for the filter box and the
            // command list. A focused link or footer button activates itself on
            // Enter, so hijacking it there means Tab-to-the-docs-link + Enter
            // adds the command instead of opening the link (and Enter on Cancel
            // added it instead of cancelling). The command rows are buttons too,
            // but their own click only re-selects - they still need this.
            const target = e.target as HTMLElement | null;
            if (target?.closest("a[href], button") && !target.closest("[role=\"option\"]")) return;
            e.preventDefault();
            onOk();
        }
        if (e.key === "ArrowDown") { e.preventDefault(); moveSelection(1); }
        if (e.key === "ArrowUp") { e.preventDefault(); moveSelection(-1); }
    }

    function onBackdropClick(e: MouseEvent) {
        if (e.target === e.currentTarget) onClose();
    }
</script>

<div
    bind:this={dialogEl}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    class="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4"
    onclick={onBackdropClick}
    onkeydown={onKeydown}
    {@attach trapFocus}
>
    <div class="bg-surface-50-950 rounded-xl shadow-xl w-full max-w-[600px] h-[min(520px,85dvh)] flex flex-col overflow-hidden ring-1 ring-surface-200-800">

        <!-- Header -->
        <div class="px-5 py-3 flex items-center justify-between flex-shrink-0 border-b border-surface-200-800">
            <h2 class="font-semibold text-base">{t("addScriptModal.title")}</h2>
            <button
                type="button"
                onclick={onClose}
                class="text-surface-600-400 hover:text-surface-900-50 text-xl leading-none px-1 transition-colors"
                aria-label={t("common.close")}
            >×</button>
        </div>

        <!-- Shortcut buttons: single row, horizontally scrollable rather than
             wrapping — wrapping ate several lines of vertical space on a
             narrow modal, and each row only fit one or two pills. -->
        {#if shortcuts.length > 0}
            <div class="px-5 py-2 border-b border-surface-200-800 flex-shrink-0 flex items-center gap-2">
                <span class="text-xs font-medium text-surface-600-400 flex-shrink-0">{t("addScriptModal.quickAdd")}</span>
                <div class="flex gap-1.5 overflow-x-auto">
                    {#each shortcuts as shortcut (shortcut.createString)}
                        <button
                            type="button"
                            onclick={() => onShortcutClick(shortcut.createString)}
                            class="btn btn-xs preset-outlined-primary-500 rounded-full px-3 py-0.5 text-xs font-medium flex-shrink-0 whitespace-nowrap"
                        >{shortcut.label}</button>
                    {/each}
                </div>
            </div>
        {/if}

        <!-- Filter box -->
        <div class="px-5 py-2 border-b border-surface-200-800 flex-shrink-0">
            <div class="relative">
                <Search class="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-surface-400 pointer-events-none" />
                <input
                    bind:this={filterInputEl}
                    type="text"
                    autocapitalize="off"
                    bind:value={filterText}
                    placeholder={t("addScriptModal.filterPlaceholder")}
                    aria-label={t("addScriptModal.filterAriaLabel")}
                    class="input text-xs py-1 pl-8 pr-7 w-full"
                />
                {#if filterText}
                    <button
                        type="button"
                        class="absolute right-2 top-1/2 -translate-y-1/2 size-4 flex items-center justify-center text-surface-400 hover:text-surface-900-50"
                        onclick={clearFilter}
                        aria-label={t("common.clearFilter")}
                    ><X class="size-3.5" /></button>
                {/if}
            </div>
        </div>

        <!-- Body: categories + commands, or a flat filtered list -->
        <div class="flex flex-1 min-h-0">
            {#if isFiltering}
                <!-- Flat filtered list across all categories -->
                <div class="flex-1 overflow-y-auto pb-2" role="listbox" aria-label={t("addScriptModal.matchingCommandsAriaLabel")}>
                    {#if filteredCommands.length === 0}
                        <div class="px-5 py-3 text-xs text-surface-600-400">{t("addScriptModal.noMatches")}</div>
                    {/if}
                    {#each filteredCommands as cmd, idx (cmd.createString)}
                        {const isSelected = $derived(selectedCommand?.createString === cmd.createString);}
                        <button
                            bind:this={rowEls[idx]}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            tabindex={isSelected ? 0 : -1}
                            onclick={() => (selectedCommand = cmd)}
                            ondblclick={() => { selectedCommand = cmd; onOk(); }}
                            class="w-full text-left px-5 py-1.5 text-xs flex items-center gap-3 transition-colors {
                                isSelected
                                    ? "bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 font-medium"
                                    : "text-surface-700-300 hover:bg-surface-100-900"
                            }"
                        >
                            <span class="w-4 flex-shrink-0 text-primary-500 {isSelected ? "opacity-100" : "opacity-0"}">●</span>
                            <span class="flex-1">{cmd.add}</span>
                            <span class="flex-shrink-0 text-xs text-surface-600-400">{cmd.categoryName}</span>
                        </button>
                    {/each}
                </div>
            {:else}
                <!-- Category sidebar -->
                <div
                    class="w-40 border-r border-surface-200-800 overflow-y-auto flex-shrink-0"
                    role="listbox"
                    aria-label={t("addScriptModal.categoriesAriaLabel")}
                    tabindex="-1"
                    onkeydown={onCategoryListKeydown}
                >
                    {#each categories as cat, ci (ci)}
                        {const isSelected = $derived(selectedCategoryIndex === ci);}
                        {#if ci === firstAdvancedIndex && ci > 0}
                            <div class="px-4 py-1 text-[10px] font-semibold uppercase tracking-wide text-surface-600-400 border-t border-surface-200-800 mt-1 pt-2">{t("common.advanced")}</div>
                        {/if}
                        <button
                            bind:this={categoryButtonEls[ci]}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            tabindex={isSelected ? 0 : -1}
                            onclick={() => { selectedCategoryIndex = ci; }}
                            class="w-full text-left px-4 py-1.5 text-xs transition-colors {
                                isSelected
                                    ? "font-semibold text-primary-600-400 bg-primary-100 dark:bg-primary-900/40"
                                    : "text-surface-700-300 hover:bg-surface-100-900"
                            }"
                        >{cat.name}</button>
                    {/each}
                </div>

                <!-- Commands list -->
                <div
                    bind:this={commandListEl}
                    class="flex-1 overflow-y-auto pb-2"
                    role="listbox"
                    aria-label={t("addScriptModal.commandsInCategoryAriaLabel", { category: selectedCategory?.name ?? "" })}
                    tabindex="-1"
                    onkeydown={onCategoryCommandListKeydown}
                >
                    {#if selectedCategory}
                        {#each selectedCategory.commands as cmd, idx (cmd.createString)}
                            {const isSelected = $derived(selectedCommand?.createString === cmd.createString);}
                            {#if idx === firstAdvancedCommandIndex && idx > 0}
                                <div class="px-5 py-1 text-[10px] font-semibold uppercase tracking-wide text-surface-600-400 border-t border-surface-200-800 mt-1 pt-2">{t("common.advanced")}</div>
                            {/if}
                            <button
                                bind:this={rowEls[idx]}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                tabindex={isSelected ? 0 : -1}
                                onclick={() => (selectedCommand = cmd)}
                                ondblclick={() => { selectedCommand = cmd; onOk(); }}
                                class="w-full text-left px-5 py-1.5 text-xs flex items-center gap-3 transition-colors {
                                    isSelected
                                        ? "bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 font-medium"
                                        : "text-surface-700-300 hover:bg-surface-100-900"
                                }"
                            >
                                <span class="w-4 flex-shrink-0 text-primary-500 {isSelected ? "opacity-100" : "opacity-0"}">●</span>
                                {cmd.add}
                            </button>
                        {/each}
                    {/if}
                </div>
            {/if}
        </div>

        <!-- Footer -->
        <div class="px-5 py-3 border-t border-surface-200-800 flex items-center justify-end gap-3 flex-shrink-0">
            <!-- Reference link for whichever command is highlighted. Named after
                 the command rather than a bare "Learn more": the list shows the
                 editor's own wording ("Move object"), so the link is the only
                 place the author sees the name they'd actually write in code,
                 and it makes clear the link tracks the selection. Absent for
                 commands with no docs entry, and while nothing is selected. -->
            {#if selectedCommandDocsUrl}
                <a
                    href={selectedCommandDocsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="anchor text-xs mr-auto"
                >{learnMoreParts[0]}<code class="font-mono">{scriptKeywordName(selectedCommand!.keyword)}</code>{learnMoreParts[1] ?? ""}</a>
            {/if}
            <button type="button" onclick={onClose} class="btn btn-xs preset-tonal text-xs">{t("common.cancel")}</button>
            <button
                type="button"
                onclick={onOk}
                class="btn btn-xs preset-filled-primary-500 text-xs"
                disabled={!selectedCommand}
            >{t("common.ok")}</button>
        </div>
    </div>
</div>
