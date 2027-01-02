<script lang="ts">
    import Wand2 from "@lucide/svelte/icons/wand-2";
    import { getExpressionFunctions, validateExpression } from "#lib/editor-store.js";
    import { autoResizeTextarea } from "#lib/auto-resize-textarea.svelte.js";
    import { flattenLineBreaks, joinPastedLines } from "#lib/expression-line-breaks.js";
    import { t } from "#lib/i18n/index.js";
    import { measureTextPx } from "#lib/text-measure.js";
    import type { ExpressionFunctionInfo } from "#lib/types.js";

    interface Props {
        value: string;
        onchange: (value: string) => void;
        // Object names to offer in the "Objects" section — callers that already have this list
        // loaded (e.g. ScriptEditor's script-block state) should pass it through rather than
        // have every field independently re-fetch it.
        objectNames: string[];
        class?: string;
        // When set, the field's own width tracks its typed content (clamped to this ch range)
        // instead of being fixed by `class`'s width utilities - e.g. a template control's
        // expression fallback, which should be no wider than it needs to be by default but grow
        // as the user types a longer expression. Left unset, width is whatever `class` says.
        minCh?: number;
        maxCh?: number;
        ariaLabel?: string;
        // Wraps a long expression in a textbox that grows to fit it, instead of scrolling it
        // sideways. It's still a single line of script: see onBeforeInput.
        multiline?: boolean;
        // Classes for the root element, which gets data-multiline="true" while a multiline
        // field needs more than one line (see autoResizeTextarea).
        rootClass?: string;
    }

    let { value, onchange, objectNames, class: className = "", minCh, maxCh, ariaLabel, multiline = false, rootClass = "min-w-0" }: Props = $props();

    // Mirrors `value` so the width (and the field itself) can react on every keystroke, not just
    // on the commit-triggering change event - `value` only advances when the caller's onchange
    // round-trips a new committed value back down as a prop. A writable $derived: assigning to
    // it below overrides the mirrored value until `value` itself changes, at which point it
    // resets to that (e.g. undo, or switching to a different control).
    let liveText = $derived(value);

    // Mirrors Quest 5's ExpressionControl/WebEditor Element.cs: mismatched brackets or quotes are
    // flagged as the user types and the commit below is refused until they're fixed, rather than
    // silently storing a broken expression that only fails when the script runs. See #2257.
    let error = $derived.by(() => {
        const result = validateExpression(liveText);
        return result === "ok" ? "" : result;
    });

    let inputEl = $state<HTMLInputElement | HTMLTextAreaElement | undefined>();

    function commit(text: string) {
        // Refuse to commit an invalid expression (mismatched brackets/quotes) - the field
        // keeps showing what was typed (liveText already holds it from oninput) so the error
        // stays visible and the user can fix it, matching Quest 5's behaviour.
        if (validateExpression(text) !== "ok") return;
        onchange(text);
    }

    function commitMultiline() {
        liveText = flattenLineBreaks(liveText);
        // Enter commits without leaving the field, so the change event on blur would otherwise
        // commit the same text again.
        if (liveText !== value) commit(liveText);
    }

    // A line break outside a string ends the script command, so a multiline field never lets
    // one in: Enter commits, as it does in a single-line field, and pasted lines are joined.
    // beforeinput rather than keydown, so that it covers on-screen keyboards, and not the Enter
    // that accepts an input method's suggestion.
    function onBeforeInput(e: InputEvent) {
        if (e.inputType !== "insertLineBreak" && e.inputType !== "insertParagraph") return;
        e.preventDefault();
        commitMultiline();
    }

    function onPaste(e: ClipboardEvent) {
        const text = e.clipboardData?.getData("text/plain") ?? "";
        if (!/[\r\n]/.test(text)) return;
        e.preventDefault();
        // Deprecated, but the only way to insert text that the browser's own undo can take back.
        document.execCommand("insertText", false, joinPastedLines(text));
    }

    // Sized to the field's own measured text rather than a `ch`-per-character estimate, which
    // is off by an amount that depends on the actual character mix (a "0"-glyph-width "ch"
    // overestimates a lowercase-and-space-heavy phrase, for instance) - not noticeable for a
    // short value, but visible slack for a long one. `minCh`/`maxCh` stay expressed in roughly
    // character terms for callers, converted using this font's own "0" width. The small flat
    // reserve is this field's own padding - unlike a <select>, there's no dropdown-arrow chrome
    // to leave extra room for.
    let widthStyle = $derived.by(() => {
        if (minCh === undefined || !inputEl) return "";
        const font = getComputedStyle(inputEl).font;
        const chPx = measureTextPx("0", font) || 8;
        const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        const textPx = measureTextPx(liveText, font);
        const minPx = minCh * chPx;
        const maxPx = (maxCh ?? Number.POSITIVE_INFINITY) * chPx;
        return `width: ${Math.max(minPx, Math.min(maxPx, textPx + 0.75 * rootPx))}px;`;
    });
    let buttonEl = $state<HTMLButtonElement | undefined>();
    let popoverRootEl = $state<HTMLDivElement | undefined>();
    let open = $state(false);
    let filter = $state("");
    let functions = $state<ExpressionFunctionInfo[]>([]);
    // These fields commonly sit inside a scrolled panel (a script row, a property tab). An
    // absolutely-positioned popover is still clipped by that panel's overflow regardless of
    // z-index, so the popover is portaled to <body> (see `portal` below) and positioned with
    // `fixed` viewport coordinates computed from the button's rect instead.
    let popoverStyle = $state("");

    function portal(node: HTMLElement) {
        document.body.appendChild(node);
        return () => node.remove();
    }

    // Opens downward by default, flipping upward when there isn't room below — mirrors
    // Combobox.svelte's heuristic. Re-run on scroll/resize while open so the popover tracks the
    // button if the underlying panel scrolls.
    function updatePosition() {
        if (!buttonEl) return;
        const rect = buttonEl.getBoundingClientRect();
        const approxPopoverHeight = 300;
        const spaceBelow = window.innerHeight - rect.bottom;
        const spaceAbove = rect.top;
        const openUpward = spaceBelow < approxPopoverHeight && spaceAbove > spaceBelow;
        const top = openUpward ? rect.top - 4 : rect.bottom + 4;
        popoverStyle = `position: fixed; left: ${rect.right}px; top: ${top}px; transform: translate(-100%, ${openUpward ? "-100%" : "0"});`;
    }

    // A built-in function and a library-defined one can share a name (e.g. "Ask" — a native
    // ExpressionOwner.Ask(caption) plus a CoreFunctions.aslx Ask(question, callback)). Within an
    // expression that's not actually ambiguous: NcalcExpressionEvaluator tries the native
    // ExpressionOwner method by name first and only falls through to WorldModel.Procedure() if no
    // method of that name exists at all — so the built-in always shadows a same-named library
    // function here, and listing both would (a) violate the {#each} block's per-name key and
    // (b) offer an entry that, if inserted, wouldn't run what it appears to call.
    function dedupeByName(fns: ExpressionFunctionInfo[]): ExpressionFunctionInfo[] {
        // Plain object, not Map — this is a throwaway local lookup discarded when the function
        // returns, not component state, so there's no Svelte-reactivity concern here.
        const byName: Record<string, ExpressionFunctionInfo> = {};
        for (const fn of fns) {
            const existing = byName[fn.name];
            if (!existing || (existing.isUserDefined && !fn.isUserDefined)) {
                byName[fn.name] = fn;
            }
        }
        return Object.values(byName);
    }

    function toggle() {
        if (!open) {
            functions = dedupeByName(getExpressionFunctions());
            filter = "";
        }
        open = !open;
    }

    function close() {
        open = false;
    }

    // Splices text into the field at the current cursor position (falling back to the end if
    // the field never had focus), then restores focus/cursor there once Svelte has re-rendered
    // the now-longer value.
    function insertAtCursor(text: string) {
        // Insert into whatever's actually in the field (liveText), not the last-committed
        // `value` prop, so opening the picker mid-typing (before a blur/Enter commit) doesn't
        // discard uncommitted keystrokes.
        const start = inputEl?.selectionStart ?? liveText.length;
        const end = inputEl?.selectionEnd ?? liveText.length;
        const newValue = liveText.slice(0, start) + text + liveText.slice(end);
        const cursorPos = start + text.length;
        close();
        liveText = newValue;
        onchange(newValue);
        requestAnimationFrame(() => {
            inputEl?.focus();
            inputEl?.setSelectionRange(cursorPos, cursorPos);
        });
    }

    function insertFunction(fn: ExpressionFunctionInfo) {
        insertAtCursor(`${fn.name}(${fn.parameters.join(", ")})`);
    }

    let filteredObjects = $derived(
        filter === "" ? objectNames : objectNames.filter(n => n.toLowerCase().includes(filter.toLowerCase()))
    );
    let filteredFunctions = $derived(
        filter === "" ? functions : functions.filter(f => f.name.toLowerCase().includes(filter.toLowerCase()))
    );
    // Game-authored functions are more likely to be what the author wants to call than a
    // built-in or library one, so they get their own section ahead of everything else.
    let filteredGameFunctions = $derived(filteredFunctions.filter(f => f.isUserDefined && !f.isLibrary));
    let filteredLibraryFunctions = $derived(filteredFunctions.filter(f => !f.isUserDefined || f.isLibrary));

    $effect(() => {
        if (!open) return;
        updatePosition();
        function onOutside(e: MouseEvent) {
            const target = e.target as Node;
            if (buttonEl?.contains(target) || popoverRootEl?.contains(target)) return;
            close();
        }
        function onKeydown(e: KeyboardEvent) {
            if (e.key === "Escape") close();
        }
        function onReposition() {
            updatePosition();
        }
        document.addEventListener("mousedown", onOutside);
        document.addEventListener("keydown", onKeydown);
        // capture:true so this also fires for scrolls inside nested scroll containers, not just
        // the window itself.
        window.addEventListener("scroll", onReposition, true);
        window.addEventListener("resize", onReposition);
        return () => {
            document.removeEventListener("mousedown", onOutside);
            document.removeEventListener("keydown", onKeydown);
            window.removeEventListener("scroll", onReposition, true);
            window.removeEventListener("resize", onReposition);
        };
    });
</script>

<div class="flex flex-col gap-0.5 {rootClass}" data-expression-input>
    <!-- The insert button is joined to the box's right-hand end, sharing its border, so it
         reads as part of the input rather than a separate control next to it (e.g. the
         script editor's fx toggle on the box's other side). -->
    <div class="flex items-stretch min-w-0">
        {#if multiline}
            <textarea
                bind:this={inputEl}
                rows="1"
                autocapitalize="off"
                class={className + " resize-none overflow-hidden rounded-r-none" + (error ? " !border-error-500" : "")}
                value={liveText}
                aria-label={ariaLabel}
                aria-invalid={error ? "true" : undefined}
                {@attach autoResizeTextarea(() => liveText, (node) => node.closest<HTMLElement>("[data-expression-input]")!)}
                oninput={(e) => (liveText = (e.target as HTMLTextAreaElement).value)}
                onbeforeinput={onBeforeInput}
                onpaste={onPaste}
                onchange={commitMultiline}
            ></textarea>
        {:else}
            <input
                bind:this={inputEl}
                type="text"
                autocapitalize="off"
                class={(className || "input text-xs py-0.5 px-1.5 w-full") + " rounded-r-none" + (error ? " !border-error-500" : "")}
                style={widthStyle}
                value={liveText}
                aria-label={ariaLabel}
                aria-invalid={error ? "true" : undefined}
                oninput={(e) => (liveText = (e.target as HTMLInputElement).value)}
                onchange={(e) => commit((e.target as HTMLInputElement).value)}
            />
        {/if}
        <button
            bind:this={buttonEl}
            type="button"
            class="flex-shrink-0 -ml-px flex items-center px-1 rounded-r-base border border-surface-300-700 bg-surface-50-950 text-surface-600-400 hover:preset-tonal-surface hover:text-primary-600-400 focus-visible:z-10"
            title={t("expressionInput.insertTitle")}
            onclick={toggle}
        ><Wand2 size={13} aria-hidden="true" /></button>
        {#if open}
            <div
                bind:this={popoverRootEl}
                {@attach portal}
                style={popoverStyle}
                class="z-50 w-64 max-h-72 flex flex-col rounded border border-surface-200-800 bg-white dark:bg-surface-800 shadow-lg"
            >
                <input
                    type="text"
                    autocapitalize="off"
                    placeholder={t("expressionInput.filterPlaceholder")}
                    class="input text-xs py-1 px-2 rounded-none border-0 border-b border-surface-200-800"
                    bind:value={filter}
                />
                <div class="overflow-y-auto flex-1">
                    {#if filteredObjects.length > 0}
                        <div class="px-2 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase text-surface-600-400 sticky top-0 bg-white dark:bg-surface-800">{t("expressionInput.objectsHeading")}</div>
                        {#each filteredObjects as name (name)}
                            <button
                                type="button"
                                class="block w-full text-left px-2 py-1 text-xs hover:bg-surface-100-900 truncate"
                                onclick={() => insertAtCursor(name)}
                            >{name}</button>
                        {/each}
                    {/if}
                    {#if filteredGameFunctions.length > 0}
                        <div class="px-2 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase text-surface-600-400 sticky top-0 bg-white dark:bg-surface-800">{t("expressionInput.gameFunctionsHeading")}</div>
                        {#each filteredGameFunctions as fn (fn.name)}
                            <button
                                type="button"
                                class="block w-full text-left px-2 py-1 text-xs hover:bg-surface-100-900 truncate"
                                onclick={() => insertFunction(fn)}
                            >{fn.name}<span class="text-surface-600-400">({fn.parameters.join(", ")})</span></button>
                        {/each}
                    {/if}
                    {#if filteredLibraryFunctions.length > 0}
                        <div class="px-2 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase text-surface-600-400 sticky top-0 bg-white dark:bg-surface-800">{t("expressionInput.libraryFunctionsHeading")}</div>
                        {#each filteredLibraryFunctions as fn (fn.name)}
                            <button
                                type="button"
                                class="block w-full text-left px-2 py-1 text-xs hover:bg-surface-100-900 truncate"
                                onclick={() => insertFunction(fn)}
                            >{fn.name}<span class="text-surface-600-400">({fn.parameters.join(", ")})</span></button>
                        {/each}
                    {/if}
                    {#if filteredObjects.length === 0 && filteredFunctions.length === 0}
                        <p class="px-2 py-2 text-xs text-surface-600-400 italic">{t("expressionInput.noMatches")}</p>
                    {/if}
                </div>
            </div>
        {/if}
    </div>
    {#if error}
        <p class="text-xs text-error-600-400" role="alert">{error}</p>
    {/if}
</div>
