<script lang="ts">
    import { untrack } from "svelte";
    import { SvelteSet } from "svelte/reactivity";
    import ScriptEditor from "./ScriptEditor.svelte";
    import AddScriptModal from "./AddScriptModal.svelte";
    import DropdownMenu, { type DropdownMenuItem } from "./DropdownMenu.svelte";
    import Ellipsis from "@lucide/svelte/icons/ellipsis";
    import ChevronDown from "@lucide/svelte/icons/chevron-down";
    import AssetPicker from "./AssetPicker.svelte";
    import CodeEditor from "./CodeEditor.svelte";
    import Combobox from "./Combobox.svelte";
    import ColourInput from "./ColourInput.svelte";
    import ExpressionInput from "./ExpressionInput.svelte";
    import { t, tPlural } from "#lib/i18n/index.js";
    import { docsUrlForScriptKeyword } from "#lib/docs-links.js";
    import { showToast } from "#lib/toast.js";
    import { get } from "svelte/store";
    import {
        scriptVersion,
        scriptChangeAffects,
        everyScriptChanged,
        scriptClipboardHasContent,
        getScriptData,
        getScriptCode,
        getScriptsCode,
        setScriptCode,
        straightenScriptQuotes,
        copyScripts,
        cutScripts,
        deleteScripts,
        pasteScripts,
        setScriptParameter,
        setIfExpression,
        setElseIfExpression,
        addScript,
        deleteScript,
        moveScript,
        moveScriptRange,
        addElse,
        addElseIf,
        removeElse,
        removeElseIf,
        getScriptCommandCategories,
        getObjectNames,
        getExitNames,
        getTimerNames,
        getPageNames,
        getExpressionTemplates,
        getExpressionTemplateData,
        makeScriptEditable,
        getExpressionFunctions,
        addScriptListItem,
        removeScriptListItem,
        updateScriptListItem,
        setScriptListItemCount,
        addScriptDictCase,
        removeScriptDictCase,
        renameScriptDictCase,
        isGamebook,
    } from "#lib/editor-store.js";
    import { defaultCodeView } from "#lib/code-view-store.js";
    import { forumSnippet, scriptSource } from "#lib/forum-snippet.js";
    import { displayVersion } from "#lib/channel.js";
    import { measureTextPx } from "#lib/text-measure.js";
    import type {
        ScriptBlockData,
        ScriptNodeData,
        ScriptControlData,
        ScriptCategoryInfo,
        ExpressionTemplateData,
        ExpressionTemplateControlData,
        ExpressionTemplate,
        ExpressionFunctionInfo,
        CaseScriptData,
        ControlOption,
    } from "#lib/types.js";

    interface Props {
        elementKey: string;
        attribute: string;
        containerPath?: string;
        // Pre-loaded data for nested blocks (avoids extra WASM round-trips)
        initialData?: ScriptNodeData[] | null;
        depth?: number;
        // False when the caller already draws its own nesting frame (a switch case's
        // bordered box), so the nested editor doesn't add a second indent inside it.
        indent?: boolean;
        isLocked?: boolean;
        // What a nested block is ("then", "else", "Run script" ...), so its Add script
        // button can say which block it adds to (#2663). Unset for the root.
        blockLabel?: string;
    }

    let {
        elementKey,
        attribute,
        containerPath = "",
        initialData = null,
        depth = 0,
        indent = true,
        isLocked = false,
        blockLabel = "",
    }: Props = $props();

    let scriptData = $state<ScriptBlockData | null>(null);
    // Set when the bridge can't build the visual editor's data for this script, so the
    // author sees why (and that Code view still works) instead of an endless "Loading
    // commands…" - an exception here used to abort the load effect before it got that far.
    let loadError = $state<string | null>(null);
    let categories = $state<ScriptCategoryInfo[]>([]);
    let showAddModal = $state(false);
    // Where the Add script modal inserts: null adds at the end of this block, otherwise the
    // index the new script takes (from a row's "Add script above/below", #2664).
    let addAtIndex = $state<number | null>(null);
    let isRoot = $derived(initialData === null);
    let codeViewMode = $state(false);
    let scriptCode = $state("");
    let codeViewError = $state<string | null>(null);
    const selectedIndices = new SvelteSet<number>();
    // Set before a move mutation so the $effect restores it instead of clearing
    let nextSelection: Set<number> | null = null;
    // Tracks which expression controls the user has explicitly forced into expression mode,
    // overriding the default simple-mode detection based on value shape.
    const expressionOverrides = new SvelteSet<string>();
    // Same idea as expressionOverrides, but for a single parameter *inside* an expression
    // template (e.g. RandomChance's "percentile") rather than a whole script command param -
    // keyed by `${overrideKey}::${ctrl.name}`, see expressionField/templateParamKey.
    const templateParamOverrides = new SvelteSet<string>();
    // Tracks which switch cases (scriptdictionary control entries) are expanded, keyed by
    // `${scriptIndex}:${paramAttribute}:${caseKey}` - see switchCasesEditor.
    const expandedCases = new SvelteSet<string>();
    // Nested blocks the author has collapsed (#2661): an if's then/else if/else branches
    // and a command's own script parameter (for, while, firsttime, show menu ...). Keyed
    // by the owning script's id, not its index, so a collapsed block stays collapsed when
    // an edit reloads the script data or a script above it is added, moved or removed:
    // EditableScripts wraps each IScript once, so its id survives a scriptVersion bump.
    // Kept per editor instance, so it resets when the author opens another element.
    const collapsedBlocks = new SvelteSet<string>();

    function toggleCollapsed(key: string) {
        if (collapsedBlocks.has(key)) collapsedBlocks.delete(key); else collapsedBlocks.add(key);
    }
    // Staged "add case" key text, keyed by `${scriptIndex}:${paramAttribute}` - one row of
    // scriptdictionary controls can only appear once per script node, so this is unambiguous.
    let newCaseKeys = $state<Record<string, string>>({});
    let categoriesLoaded = false;
    // The element the name lists below were last loaded for.
    let namesLoadedFor: string | null = null;
    let objectNames = $state<string[]>([]);
    let exitNames = $state<string[]>([]);
    let pageNames = $state<string[]>([]);
    let timerNames = $state<string[]>([]);
    // Functions callable from a Call function script (WorldModel.Procedure() only resolves aslx
    // Function elements, not native built-ins) — kept as full ExpressionFunctionInfo, not just
    // names, so the picker can group game-authored functions ahead of library ones and the
    // parameter-list editor can look up a selected function's declared arity/param names.
    let functionInfos = $state<ExpressionFunctionInfo[]>([]);
    // Expression templates ("insert a common expression" pickers), keyed by expressionType.
    // "if" is synthesized by IfExpressionControlDefinition for if/else-if conditions; "set" and
    // "foreach" come from <usetemplates> on ordinary "expression" controls (e.g. "Set variable"'s
    // value, "for each"'s list) - see CoreEditorScriptsVariables.aslx / CoreEditorScriptsScripts.aslx.
    const EXPRESSION_TEMPLATE_TYPES = ["if", "set", "foreach"];
    let templatesByType = $state<Record<string, ExpressionTemplate[]>>({});

    function templatesFor(expressionType: string | null | undefined): ExpressionTemplate[] {
        return (expressionType && templatesByType[expressionType]) || [];
    }

    // Only root instances show the code-view toggle (nested if/for/case
    // sub-editors share the root's `attribute` script, so their own
    // codeViewMode is never read — see the isRoot guards below and on the
    // scriptCode effect). The setting is a standing preference, not a
    // per-panel choice: changing it flips every root ScriptEditor currently
    // on screen, overriding whatever any of them was individually showing.
    $effect(() => {
        if (isRoot) codeViewMode = $defaultCodeView;
    });

    // What the root's scriptData was last loaded for, so a scriptVersion bump from an edit to
    // some other script doesn't reload (and re-render) this one's whole tree (#2747).
    let loadedVersion = -1;
    // What expressionOverrides was last checked against, in every instance, nested ones included.
    let overridesVersion = -1;
    let loadedKey: string | null = null;
    let loadedAttribute: string | null = null;

    // Load on mount, when the element/attribute changes, and whenever scriptVersion bumps for
    // this script (an edit to it, undo/redo, or a reload from disk)
    $effect(() => {
        const version = $scriptVersion; // track for reactivity on undo/redo
        const key = elementKey;
        const attr = attribute;
        if (isRoot) {
            const shown = key === loadedKey && attr === loadedAttribute;
            if (!shown || (version !== loadedVersion && scriptChangeAffects(key, attr))) {
                loadedKey = key;
                loadedAttribute = attr;
                scriptData = loadScriptData();
            }
            loadedVersion = version;
        }
        // Which fields the author switched to expression mode is kept by position, so after an
        // undo/redo or a reload from disk it could belong to a different command now. An edit
        // to one script clears it through refresh() instead, in the instance that made it.
        let namesStale = key !== namesLoadedFor;
        if (version !== overridesVersion) {
            if (overridesVersion !== -1 && untrack(everyScriptChanged)) {
                namesStale = true;
                expressionOverrides.clear();
                templateParamOverrides.clear();
            }
            overridesVersion = version;
        }
        // Any cut/delete/undo just removed the currently-selected rows, so a selection can't
        // survive a scriptVersion bump — except a move, which pre-sets nextSelection (see
        // onMoveUp/DownSelected) to shift it instead. Nested blocks (if/for/while ... then,
        // else, etc.) have their own checkboxes and selection toolbar too, so this applies to
        // every level, not just the root.
        selectedIndices.clear();
        for (const i of nextSelection ?? []) selectedIndices.add(i);
        nextSelection = null;
        // Not on every scriptVersion bump: with a big nested script there's one instance per
        // nested block, and a list that's legitimately empty (a game with no exits or pages) was
        // fetched again by every one of them on every edit (#2747).
        if (!categoriesLoaded) {
            categoriesLoaded = true;
            void getScriptCommandCategories().then(cats => {
                if (cats) categories = cats.categories;
            });
        }
        // An instance is reused when the selection moves between elements of the same kind, so
        // the names are loaded again then, to include one that was just added (a new timer whose
        // own script disables it). An undo/redo or a reload from disk can change them too.
        if (namesStale) {
            namesLoadedFor = key;
            objectNames = getObjectNames() ?? [];
            exitNames = getExitNames() ?? [];
            pageNames = getPageNames() ?? [];
            timerNames = getTimerNames() ?? [];
            functionInfos = getExpressionFunctions().filter(f => f.isUserDefined);
        }
        for (const type of EXPRESSION_TEMPLATE_TYPES) {
            if (!(type in templatesByType)) {
                const templates = getExpressionTemplates(type);
                if (templates) templatesByType[type] = templates;
            }
        }
    });

    // Code view has its own separately-fetched buffer (scriptCode), so it needs its own
    // reactive refresh when the selected element/attribute changes (e.g. picking a different
    // command in the tree while code view is already open) - the scriptData effect above only
    // covers the visual editor's data.
    $effect(() => {
        if (!isRoot) return;
        const inCodeView = codeViewMode;
        const key = elementKey;
        const attr = attribute;
        // Code view applies an edit when it loses focus, which is usually the click that picks
        // another element or switches back to the visual view. If that edit didn't parse, the
        // inline error and the author's text are about to go, so say so where it'll still be
        // seen (#2695).
        untrack(() => {
            if (codeViewError) {
                showToast(t("scriptEditor.codeViewNotApplied", { error: codeViewError }));
                codeViewError = null;
            }
        });
        if (inCodeView) {
            scriptCode = getScriptCode(key, attr);
        }
    });

    // The same, when picking another element unmounts this editor instead of reusing it.
    $effect(() => () => {
        if (isRoot && codeViewError) {
            showToast(t("scriptEditor.codeViewNotApplied", { error: codeViewError }));
        }
    });

    function siblingScriptId(index: number): string {
        return scripts()[index]?.id ?? String(index);
    }

    function scripts(): ScriptNodeData[] {
        if (!isRoot && initialData !== null) return initialData;
        return scriptData?.scripts ?? [];
    }

    function loadScriptData(): ScriptBlockData | null {
        try {
            loadError = null;
            return getScriptData(elementKey, attribute);
        } catch (e) {
            loadError = e instanceof Error ? e.message : String(e);
            return null;
        }
    }

    function refresh() {
        if (isRoot) {
            scriptData = loadScriptData();
            // An edit has already bumped scriptVersion by now, so the load effect needn't
            // reload the same data again.
            loadedVersion = get(scriptVersion);
        }
        expressionOverrides.clear();
        templateParamOverrides.clear();
    }

    function mutate(fn: () => string): boolean {
        const result = fn();
        if (result === "ok") {
            refresh();
            return true;
        }
        return false;
    }

    // Expression / simple-mode helpers

    function exprKey(scriptIndex: number, attr: string): string {
        return `${containerPath}/${scriptIndex}/${attr}`;
    }

    function objectOptions(names: string[]): ControlOption[] {
        return [{ value: "", label: "" }, ...names.map(name => ({ value: name, label: name }))];
    }

    function namesForControl(ctrl: ScriptControlData): string[] {
        if (ctrl.objectType === "exit") return exitNames;
        if (ctrl.objectType === "page") return pageNames;
        // Timers aren't objects, so the timer commands say <source>timer</source> instead of
        // giving an <objecttype>.
        if (ctrl.source === "timer") return timerNames;
        return objectNames;
    }

    // Loosened to a minimal structural shape (rather than ScriptControlData specifically) so
    // this same simple/expression-shape check works for both an ordinary script command param
    // and a control nested inside an expression template (e.g. RandomChance's "percentile") -
    // see inTemplateParamSimpleMode below, which is the only other caller of this shape.
    type SimpleValueLike = { simpleEditor?: string | null; value?: string | null };

    function isSimpleValue(ctrl: SimpleValueLike, names: string[]): boolean {
        const v = ctrl.value ?? "";
        switch (ctrl.simpleEditor) {
            case "boolean":
                return v === "true" || v === "false";
            case "number":
            case "numberdouble":
                return v !== "" && Number.isFinite(Number(v));
            case "objects":
                // Checked against the picker's own list rather than an identifier regex: element
                // names may contain spaces and non-ASCII letters, which a regex rejected, forcing
                // e.g. MakeExitInvisible(trap door) into expression mode.
                return v === "" || names.includes(v);
            default:
                // textbox, dropdown, file: simple only when the *entire* value is a single
                // quoted string literal, not just "starts and ends with a quote" - that laxer
                // check also matched a compound expression like `"a" + b + "c"` that merely
                // starts and ends with a string literal, silently reclassifying it as simple
                // and (via toSimpleDisplay's slice(1,-1)) mangling it into garbled literal text.
                return /^"(?:[^"\\]|\\.)*"$/.test(v);
        }
    }

    function inSimpleMode(ctrl: ScriptControlData, scriptIndex: number): boolean {
        if (!ctrl.simpleEditor) return false;
        const key = exprKey(scriptIndex, ctrl.attribute!);
        if (expressionOverrides.has(key)) return false;
        return isSimpleValue(ctrl, namesForControl(ctrl));
    }

    // Same intent as onSwitchToSimple's inline switch below, but as a pure function (a template
    // control's toggle has no scriptIndex/onSetParam to hang that logic off) and with "objects"
    // broken out from the default case: an object reference resets to a bare "" (nothing
    // selected), not the quoted empty string a textbox/dropdown simple editor wants.
    function defaultSimpleValue(simpleEditor: string): string {
        switch (simpleEditor) {
            case "number":
            case "numberdouble":
                return "0";
            case "objects":
                return "";
            default:
                return '""';
        }
    }

    function templateOptionValue(index: number): string {
        return `template:${index}`;
    }

    function templateParamKey(overrideKey: string, ctrlName: string): string {
        return `${overrideKey}::${ctrlName}`;
    }

    function inTemplateParamSimpleMode(overrideKey: string, ctrl: ExpressionTemplateControlData): boolean {
        if (!ctrl.simpleEditor) return false;
        if (templateParamOverrides.has(templateParamKey(overrideKey, ctrl.name))) return false;
        return isSimpleValue(ctrl, objectNames);
    }

    // A field with a simple and an expression mode is drawn as "name [fx] [value]": a plain
    // label names it, and the fx button only switches between the simple widget and an
    // expression, so the name stays put in both modes. A field right after a label control
    // (e.g. "Draw line from X1 [...]") is already named by it, so it gets no label of its own,
    // but that label's text still gives the toggle its accessible name.
    type NamedControl = { controlType: string; caption?: string | null; simpleLabel?: string | null };

    function fieldNames(controls: readonly NamedControl[], index: number): { visible: string | null; accessible: string | null } {
        const ctrl = controls[index];
        const prev = index > 0 ? controls[index - 1] : undefined;
        if (prev?.controlType === "label") {
            const text = (prev.caption ?? "").replace(/^[\s,;:]+|[\s,;:]+$/g, "");
            return { visible: null, accessible: text || ctrl.simpleLabel || ctrl.caption || null };
        }
        const name = ctrl.simpleLabel ?? ctrl.caption ?? null;
        return { visible: name, accessible: name };
    }

    // Attachment: sizes a <select> (the condition/template picker, or a template control's
    // object picker) to fit its own currently selected text rather than a fixed Tailwind max-w
    // class - a plain width class either truncates a long value or, since a native <select>
    // without an explicit width sizes to its widest *option* rather than the selected one, stays
    // wide even once a short option is picked (e.g. Got(#object#) offering an object list that
    // includes some long name).
    //
    // A canvas-measured text width plus a guessed flat reserve for the select's own native
    // dropdown-arrow chrome was tried here first and still clipped the last character or so in
    // practice - that chrome's actual footprint is drawn by the OS/browser itself, not something
    // any fixed constant can promise to match everywhere. Instead, this asks the browser
    // directly: an offscreen probe <select> - same classes, single option matching the real
    // text, width left to size itself naturally - lays out exactly as wide as this browser wants
    // to render that text with its own arrow, on this exact system. `minCh`/`maxCh` stay
    // expressed in roughly character terms for callers, converted using this element's own
    // "0"-glyph width (measureTextPx), since only they still need an actual estimate.
    //
    // The options come as a function, read in an effect of their own, so a change re-measures
    // rather than running the whole attachment (and building the probe) again.
    type AutoWidthOptions = { text: string; minCh: number; maxCh: number };
    function autoWidthSelect(getOptions: () => AutoWidthOptions) {
        return (node: HTMLSelectElement) => {
            const probe = document.createElement("select");
            probe.className = node.className;
            probe.style.width = "auto";
            probe.style.position = "fixed";
            probe.style.visibility = "hidden";
            probe.style.left = "-9999px";
            probe.setAttribute("aria-hidden", "true");
            probe.tabIndex = -1;
            document.body.appendChild(probe);

            $effect(() => {
                const o = getOptions();
                probe.innerHTML = "";
                const opt = document.createElement("option");
                opt.textContent = o.text || " ";
                probe.appendChild(opt);
                const naturalWidth = probe.getBoundingClientRect().width;
                const chPx = measureTextPx("0", getComputedStyle(node).font) || 8;
                const minPx = o.minCh * chPx;
                const maxPx = o.maxCh * chPx;
                node.style.width = `${Math.max(minPx, Math.min(maxPx, naturalWidth))}px`;
            });
            return () => probe.remove();
        };
    }

    // Grows a multiline textbox to exactly fit its content (one line when empty/single-line,
    // taller as more lines are typed) instead of a fixed row count that leaves blank space.
    // It also sets data-multiline while the text needs more than one line beside its name,
    // whether from a line break or from wrapping, live as it's typed, so a textbox can sit
    // beside its name until then. That's always measured in the place beside the name, even
    // if the textbox is below it now: the line below is wider, so measuring there could
    // make a textbox flip between the two.
    function autoResizeTextarea(getValue: () => string) {
        return (node: HTMLTextAreaElement) => {
            // The width of the row when the textbox was last measured, or 0 if it still needs
            // measuring, as there's nothing to measure while its panel is hidden.
            let measuredWidth = 0;
            function resize() {
                const row = node.parentElement!;
                measuredWidth = row.clientWidth;
                if (measuredWidth === 0) return;
                // Holds the row's height while the textbox is collapsed to measure it. If the
                // content got shorter, even for a moment, the panel's scroll could jump.
                row.style.minHeight = `${row.getBoundingClientRect().height}px`;
                node.dataset.multiline = "false";
                node.style.height = "auto";
                // With rows="1", clientHeight is the height of one line.
                node.dataset.multiline = String(node.scrollHeight > node.clientHeight + 1);
                node.style.height = `${node.scrollHeight}px`;
                row.style.minHeight = "";
            }
            // The textbox moves within its row while it's measured, so the browser mustn't pick
            // it to anchor the panel's scroll to, or the scroll would move with it.
            node.parentElement!.style.setProperty("overflow-anchor", "none");
            node.addEventListener("input", resize);
            // Re-measures after an external change (an undo, say) too. Effects run once the
            // markup is up to date, so the new value is already in the textbox. $derived, as
            // every edit replaces all the script's controls: only a textbox whose text changed
            // should re-measure, since collapsing a tall one can make the panel's scroll jump.
            const value = $derived(getValue());
            $effect(() => {
                void value;
                resize();
            });
            // Wrapping depends on the row's width too, which changes with the window or a pane.
            // The row rather than the textbox, whose own width changes as it moves. In a frame
            // of its own, as resizing the row inside the observer's callback is reported as an
            // error ("ResizeObserver loop completed with undelivered notifications").
            // A hidden row has no width: its textbox keeps the height it had for when it's shown.
            let frame = 0;
            const observer = new ResizeObserver(() => {
                const width = node.parentElement?.clientWidth ?? 0;
                if (width === 0 || width === measuredWidth) return;
                cancelAnimationFrame(frame);
                frame = requestAnimationFrame(resize);
            });
            observer.observe(node.parentElement!);
            return () => {
                node.removeEventListener("input", resize);
                observer.disconnect();
                cancelAnimationFrame(frame);
            };
        };
    }

    function toSimpleDisplay(ctrl: SimpleValueLike): string {
        const v = ctrl.value ?? "";
        switch (ctrl.simpleEditor) {
            case "boolean":
            case "number":
            case "numberdouble":
            case "objects":
                return v;
            default: {
                if (v.length < 2) return "";
                return v.slice(1, -1).replace(/<br\/>/g, "\n").replace(/\\"/g, '"');
            }
        }
    }

    function fromSimpleToExpression(simpleValue: string, simpleEditor: string): string {
        switch (simpleEditor) {
            case "boolean":
            case "number":
            case "numberdouble":
            case "objects":
                return simpleValue;
            default: {
                const escaped = simpleValue.replace(/"/g, '\\"').replace(/\n/g, "<br/>");
                return `"${escaped}"`;
            }
        }
    }

    function setExpressionOverride(scriptIndex: number, attr: string) {
        expressionOverrides.add(exprKey(scriptIndex, attr));
    }

    function clearExpressionOverride(scriptIndex: number, attr: string) {
        expressionOverrides.delete(exprKey(scriptIndex, attr));
    }

    function onSwitchToExpression(scriptIndex: number, ctrl: ScriptControlData) {
        setExpressionOverride(scriptIndex, ctrl.attribute!);
    }

    function onSwitchToSimple(scriptIndex: number, ctrl: ScriptControlData) {
        clearExpressionOverride(scriptIndex, ctrl.attribute!);
        // If the current value is not a valid simple value, reset to a default simple value
        if (!isSimpleValue(ctrl, namesForControl(ctrl))) {
            switch (ctrl.simpleEditor) {
                case "boolean":
                    onSetParam(scriptIndex, ctrl.attribute!, "true");
                    break;
                case "number":
                case "numberdouble":
                    onSetParam(scriptIndex, ctrl.attribute!, "0");
                    break;
                case "objects":
                    // An object reference resets to a bare "" (nothing selected), not the
                    // quoted empty string a textbox/dropdown simple editor wants - see
                    // defaultSimpleValue's identical case.
                    onSetParam(scriptIndex, ctrl.attribute!, "");
                    break;
                default:
                    onSetParam(scriptIndex, ctrl.attribute!, '""');
            }
        }
    }

    function onSimpleValueChange(scriptIndex: number, ctrl: ScriptControlData, simpleValue: string) {
        onSetParam(scriptIndex, ctrl.attribute!, fromSimpleToExpression(simpleValue, ctrl.simpleEditor!));
    }

    function buildTemplateExpression(tmpl: ExpressionTemplateData, changedName: string, changedValue: string): string {
        let result = tmpl.originalPattern;
        for (const ctrl of tmpl.controls) {
            const value = ctrl.name === changedName ? changedValue : (ctrl.value ?? "");
            result = result.replace(`#${ctrl.name}#`, value);
        }
        return result;
    }

    function onToggleCodeView() {
        codeViewMode = !codeViewMode;
        if (codeViewMode) {
            scriptCode = getScriptCode(elementKey, attribute);
            codeViewError = null;
        } else {
            refresh();
        }
    }

    function onCodeViewSave(value: string) {
        const result = setScriptCode(elementKey, attribute, value);
        if (result === "ok") {
            scriptCode = value;
            codeViewError = null;
        } else {
            // Parse failure — leave the model untouched and keep the author's text on screen
            // (scriptCode tracks the buffer, not just the last-saved value) so it isn't lost.
            scriptCode = value;
            codeViewError = result;
        }
    }

    function sortedSelection(): number[] {
        return [...selectedIndices].sort((a, b) => a - b);
    }

    // The row last ticked or unticked, for shift-click range selection (#2662).
    let lastToggled: number | null = null;

    function toggleSelection(i: number, checked: boolean, shiftKey = false) {
        if (shiftKey && lastToggled !== null && lastToggled < scripts().length) {
            // Shift-click sets every row from the last one toggled to this one the same way.
            const [from, to] = lastToggled < i ? [lastToggled, i] : [i, lastToggled];
            for (let r = from; r <= to; r++) {
                if (checked) selectedIndices.add(r); else selectedIndices.delete(r);
            }
        } else if (checked) {
            selectedIndices.add(i);
        } else {
            selectedIndices.delete(i);
        }
        lastToggled = i;
    }

    // Ticks every row from the first ticked one to the end of this block.
    function onSelectToEnd() {
        const [first] = sortedSelection();
        for (let r = first; r < scripts().length; r++) selectedIndices.add(r);
    }

    function onSelectAll() {
        for (let r = 0; r < scripts().length; r++) selectedIndices.add(r);
    }

    // The selected-count menu: ways to widen the selection that would add something, and
    // Copy for forum, which is out of the toolbar so the toolbar still fits a phone.
    function selectionMenuItems(sel: number[]): DropdownMenuItem[] {
        const items: DropdownMenuItem[] = [];
        const count = scripts().length;
        if (sel.length < count - sel[0]) items.push({ label: t("scriptEditor.selectToEnd"), action: onSelectToEnd });
        if (sel.length < count) items.push({ label: t("scriptEditor.selectAll"), action: onSelectAll });
        items.push({ label: t("scriptEditor.copyForForum"), action: onCopySelectedForForum, divider: items.length > 0 });
        return items;
    }

    // Copy for forum (#3486): the code on the system clipboard as a Markdown code block, to
    // paste into a forum post. Unlike Copy, it's text for elsewhere, not scripts to paste here.
    async function copyForForum(code: string) {
        try {
            await navigator.clipboard.writeText(forumSnippet(code, scriptSource(elementKey, attribute), displayVersion));
            showToast(t("scriptEditor.copiedForForum"), "info", 4000);
        } catch (e) {
            showToast(t("scriptEditor.copyForForumFailed", { error: e instanceof Error ? e.message : String(e) }));
        }
    }

    function onCopySelectedForForum() {
        void copyForForum(getScriptsCode(elementKey, attribute, containerPath, sortedSelection()));
    }

    // Whether the visual editor's script is empty. With nothing to copy, the ⋯ menu isn't
    // shown, as Copy for forum is all it has. Code view always shows it: scriptCode is only
    // the text as of the editor's last blur, so it can't say whether the text on screen is
    // empty, and clicking ⋯ blurs the editor and applies the text before the menu opens.
    function scriptMenuHidden(): boolean {
        return !codeViewMode && scripts().length === 0;
    }

    // The whole script's ⋯ menu, at the foot of the root block
    function scriptMenuItems(): DropdownMenuItem[] {
        // In Code view, the text on screen: it may not have applied, and code that doesn't
        // parse is just what someone would ask the forum about
        const code = () => codeViewMode ? scriptCode : getScriptCode(elementKey, attribute);
        // Worked out as the menu opens, after the blur has applied Code view's text
        const empty = codeViewMode && scriptCode.trim() === "";
        return [{ label: t("scriptEditor.copyForForum"), action: () => void copyForForum(code()), disabled: empty }];
    }

    // How many scripts sit inside these ones (an if's branches, a wait's body, switch
    // cases ...), counted all the way down.
    function nestedCount(nodes: ScriptNodeData[]): number {
        let total = 0;
        for (const node of nodes) {
            const children: ScriptNodeData[] = [
                ...(node.thenScripts ?? []),
                ...(node.elseIfClauses ?? []).flatMap(e => e.scripts ?? []),
                ...(node.elseScripts ?? []),
                ...(node.controls ?? []).flatMap(c => [
                    ...(c.scripts ?? []),
                    ...(c.cases ?? []).flatMap(cs => cs.scripts ?? []),
                ]),
            ];
            total += children.length + nestedCount(children);
        }
        return total;
    }

    // Says what Copy or Cut took, counting what's nested inside it, so taking a block
    // with its body isn't mistaken for taking the scripts after it (#2662).
    function clipboardToast(key: string, nodes: ScriptNodeData[]) {
        const nested = nestedCount(nodes);
        let text = tPlural(key, nodes.length);
        if (nested > 0) text += " " + tPlural("scriptEditor.nestedInside", nested);
        showToast(text, "info", 4000);
    }

    function onCopySelected() {
        const sel = sortedSelection();
        if (copyScripts(elementKey, attribute, containerPath, sel) === "ok") clipboardToast("scriptEditor.copiedToast", sel.map(i => scripts()[i]));
        // Copy doesn't bump scriptVersion, so clear the ticks here: the next tick is then
        // the row to paste beside (Paste above/below), not added to the copied ones.
        selectedIndices.clear();
    }

    function onCutSelected() {
        // selectedIndices cleared by $effect when scriptVersion bumps
        const sel = sortedSelection();
        // Counted before the cut, while the rows are still there.
        const nodes = sel.map(i => scripts()[i]);
        if (cutScripts(elementKey, attribute, containerPath, sel) === "ok") clipboardToast("scriptEditor.cutToast", nodes);
    }

    function onDeleteSelected() {
        deleteScripts(elementKey, attribute, containerPath, sortedSelection());
    }

    // index: where the pasted scripts go; omitted pastes at the end of this block.
    function onPaste(index = -1) {
        pasteScripts(elementKey, attribute, containerPath, index);
    }

    // Whether the ticked rows are one unbroken run, so Move up/down can move them together.
    function isContiguous(sel: number[]): boolean {
        return sel.length > 0 && sel[sel.length - 1] - sel[0] === sel.length - 1;
    }

    function moveSelected(delta: -1 | 1) {
        const sel = sortedSelection();
        if (!isContiguous(sel)) return;
        const start = sel[0];
        if (start + delta < 0 || sel[sel.length - 1] + delta >= scripts().length) return;
        nextSelection = new Set(sel.map(i => i + delta));
        mutate(() => moveScriptRange(elementKey, attribute, containerPath, start, sel.length, delta));
    }

    function onMoveUpSelected() {
        moveSelected(-1);
    }

    function onMoveDownSelected() {
        moveSelected(1);
    }

    // index: where the new script goes; null adds it at the end of this block.
    function openAddModal(index: number | null) {
        addAtIndex = index;
        showAddModal = true;
    }

    function onAddScript(createString: string) {
        const index = addAtIndex ?? -1;
        addAtIndex = null;
        mutate(() => addScript(elementKey, attribute, containerPath, createString, index));
    }

    // The row's ⋯ menu: add or paste beside this row rather than at the end of the block.
    function rowMenuItems(i: number): DropdownMenuItem[] {
        const items: DropdownMenuItem[] = [
            { label: t("scriptEditor.addAbove"), action: () => openAddModal(i) },
            { label: t("scriptEditor.addBelow"), action: () => openAddModal(i + 1) },
        ];
        if ($scriptClipboardHasContent) {
            items.push(
                { label: t("scriptEditor.pasteAbove"), action: () => onPaste(i), divider: true },
                { label: t("scriptEditor.pasteBelow"), action: () => onPaste(i + 1) },
            );
        }
        // Move and delete are also hover buttons, but repeated here for touch, where the
        // menu is all a row shows.
        items.push(
            { label: t("common.moveUp"), action: () => onMoveUp(i), disabled: i === 0, divider: true },
            { label: t("common.moveDown"), action: () => onMoveDown(i), disabled: i === scripts().length - 1 },
        );
        const docsUrl = docsUrlFor(scripts()[i]);
        if (docsUrl) items.push({ label: t("common.help"), action: () => openDocs(docsUrl), divider: true });
        items.push({ label: t("common.delete"), action: () => onDelete(i), divider: !docsUrl });
        return items;
    }

    function onDelete(index: number) {
        mutate(() => deleteScript(elementKey, attribute, containerPath, index));
    }

    function onMoveUp(index: number) {
        if (index === 0) return;
        mutate(() => moveScript(elementKey, attribute, containerPath, index, index - 1));
    }

    function onMoveDown(index: number) {
        const list = scripts();
        if (index >= list.length - 1) return;
        mutate(() => moveScript(elementKey, attribute, containerPath, index, index + 1));
    }

    function onSetParam(scriptIndex: number, paramName: string, value: string) {
        mutate(() => setScriptParameter(elementKey, attribute, containerPath, scriptIndex, paramName, value));
    }

    // Game-authored functions first (most likely to be what the author wants to call), then
    // library/built-in ones — mirrors ExpressionInput's Functions grouping.
    function functionPickerOptions(): {value: string; label: string; group: string}[] {
        const game = functionInfos.filter(f => !f.isLibrary);
        const library = functionInfos.filter(f => f.isLibrary);
        return [
            ...game.map(f => ({ value: f.name, label: f.name, group: t("expressionInput.gameFunctionsHeading") })),
            ...library.map(f => ({ value: f.name, label: f.name, group: t("scriptEditor.libraryFunctionsGroup") })),
        ];
    }

    // Sets the Call function picker's function-name attribute, then — if the chosen name
    // matches a known function — resizes the sibling parameter list to that function's declared
    // arity. Functions have a fixed parameter count (FunctionCallScript matches positionally
    // against ParamNames, and modern game versions require an exact count), so this is safe:
    // there's no "variable number of parameters" case to preserve a manual +/- for here, beyond
    // names the picker doesn't recognise at all (kept on the manual list UI in paramListEditor).
    function onSelectFunction(scriptIndex: number, paramName: string, siblingControls: ScriptControlData[], value: string) {
        const paramsCtrl = siblingControls.find(c => c.isFunctionParams);
        const fn = functionInfos.find(f => f.name === value);
        mutate(() => {
            const result = setScriptParameter(elementKey, attribute, containerPath, scriptIndex, paramName, value);
            if (result !== "ok" || !fn || !paramsCtrl?.attribute) return result;
            return setScriptListItemCount(elementKey, attribute, containerPath, scriptIndex, paramsCtrl.attribute, fn.parameters.length);
        });
    }

    // The function a functionparams list control is currently showing labelled boxes for, or
    // undefined if it's on the manual +/- fallback (name doesn't match a known function, or the
    // list hasn't been resized to match yet — see onSelectFunction). Shared by paramListEditor
    // (which boxes to render) and inlineControl's "With parameters:" label (hidden once the
    // boxes are self-labelled, since the label adds nothing at that point).
    function matchedFunctionFor(ctrl: ScriptControlData, siblingControls: ScriptControlData[]): ExpressionFunctionInfo | undefined {
        if (!ctrl.isFunctionParams) return undefined;
        const pickerValue = siblingControls.find(c => c.isFunctionPicker)?.value;
        const fn = functionInfos.find(f => f.name === pickerValue);
        if (!fn) return undefined;
        const items = parseListItems(ctrl.value);
        return fn.parameters.length === items.length ? fn : undefined;
    }

    function onAddParam(scriptIndex: number, paramAttribute: string, value: string) {
        mutate(() => addScriptListItem(elementKey, attribute, containerPath, scriptIndex, paramAttribute, value));
    }

    function onRemoveParam(scriptIndex: number, paramAttribute: string, key: string) {
        mutate(() => removeScriptListItem(elementKey, attribute, containerPath, scriptIndex, paramAttribute, key));
    }

    function onUpdateParam(scriptIndex: number, paramAttribute: string, key: string, value: string) {
        mutate(() => updateScriptListItem(elementKey, attribute, containerPath, scriptIndex, paramAttribute, key, value));
    }

    function parseListItems(value: string | null | undefined): {key: string, value: string}[] {
        try { return JSON.parse(value ?? "[]"); } catch { return []; }
    }

    function caseGroupKey(scriptIndex: number, paramAttribute: string): string {
        return `${scriptIndex}:${paramAttribute}`;
    }

    function onAddCase(scriptIndex: number, paramAttribute: string) {
        const groupKey = caseGroupKey(scriptIndex, paramAttribute);
        const key = (newCaseKeys[groupKey] ?? "").trim();
        if (!key) return;
        const added = mutate(() => addScriptDictCase(elementKey, attribute, containerPath, scriptIndex, paramAttribute, key));
        if (added) {
            expandedCases.add(`${groupKey}:${key}`);
            newCaseKeys[groupKey] = "";
        }
    }

    function onRemoveCase(scriptIndex: number, paramAttribute: string, key: string) {
        mutate(() => removeScriptDictCase(elementKey, attribute, containerPath, scriptIndex, paramAttribute, key));
    }

    function onRenameCase(scriptIndex: number, paramAttribute: string, oldKey: string, newKey: string) {
        const trimmed = newKey.trim();
        if (!trimmed || trimmed === oldKey) return;
        const groupKey = caseGroupKey(scriptIndex, paramAttribute);
        const renamed = mutate(() => renameScriptDictCase(elementKey, attribute, containerPath, scriptIndex, paramAttribute, oldKey, trimmed));
        if (renamed && expandedCases.has(`${groupKey}:${oldKey}`)) {
            expandedCases.delete(`${groupKey}:${oldKey}`);
            expandedCases.add(`${groupKey}:${trimmed}`);
        }
    }

    function toggleCaseExpanded(scriptIndex: number, paramAttribute: string, key: string) {
        const fullKey = `${caseGroupKey(scriptIndex, paramAttribute)}:${key}`;
        if (expandedCases.has(fullKey)) expandedCases.delete(fullKey); else expandedCases.add(fullKey);
    }

    function scriptsForCase(ctrl: ScriptControlData, key: string): ScriptNodeData[] {
        return ctrl.cases?.find((c: CaseScriptData) => c.key === key)?.scripts ?? [];
    }

    function onSetIfExpr(scriptIndex: number, expression: string) {
        mutate(() => setIfExpression(elementKey, attribute, containerPath, scriptIndex, expression));
    }

    function onSetElseIfExpr(scriptIndex: number, elseIfIndex: number, expression: string) {
        mutate(() => setElseIfExpression(elementKey, attribute, containerPath, scriptIndex, elseIfIndex, expression));
    }

    function onAddElse(scriptIndex: number) {
        mutate(() => addElse(elementKey, attribute, containerPath, scriptIndex));
    }

    function onAddElseIf(scriptIndex: number) {
        mutate(() => addElseIf(elementKey, attribute, containerPath, scriptIndex));
    }

    function onRemoveElse(scriptIndex: number) {
        mutate(() => removeElse(elementKey, attribute, containerPath, scriptIndex));
    }

    function onRemoveElseIf(scriptIndex: number, elseIfIndex: number) {
        mutate(() => removeElseIf(elementKey, attribute, containerPath, scriptIndex, elseIfIndex));
    }

    // Nested container path helpers
    function thenPath(scriptIndex: number): string {
        return containerPath ? `${containerPath}/${scriptIndex}/then` : `${scriptIndex}/then`;
    }
    function elsePath(scriptIndex: number): string {
        return containerPath ? `${containerPath}/${scriptIndex}/else` : `${scriptIndex}/else`;
    }
    function elseIfPath(scriptIndex: number, elseIfIndex: number): string {
        const base = containerPath ? `${containerPath}/${scriptIndex}` : `${scriptIndex}`;
        return `${base}/elseif/${elseIfIndex}`;
    }
    function paramPath(scriptIndex: number, paramAttr: string): string {
        const base = containerPath ? `${containerPath}/${scriptIndex}` : `${scriptIndex}`;
        return `${base}/param/${paramAttr}`;
    }
    function casePath(scriptIndex: number, paramAttr: string, key: string): string {
        const base = containerPath ? `${containerPath}/${scriptIndex}` : `${scriptIndex}`;
        // The key is percent-encoded since it's an arbitrary case-match expression that may
        // contain "/" - see ResolveContainer's "case" segment on the WasmEditorBridge side.
        return `${base}/case/${paramAttr}/${encodeURIComponent(key)}`;
    }

    // No margin of its own: nested blocks already sit inside their parent row's
    // padding, and nestedBlockOutdent pulls them back under the parent's checkbox
    // column, so each level only adds this rule + the row's own padding (~18px).
    // It used to be ~56px a level, which squeezed deep nesting to nothing (#2586).
    const indentClass = $derived(depth > 0 && indent ? "border-l border-surface-300-700 pl-2" : "");

    // Null for commands with no reference entry (syntax like `=` and `//`), which
    // is what hides the help affordance for them rather than linking to a 404.
    function docsUrlFor(script: ScriptNodeData): string | null {
        return docsUrlForScriptKeyword(script.keyword, $isGamebook);
    }

    // Right padding reserving room for the action cluster, so it never overlaps the
    // row's own controls: 7rem fits its four min-w-6 buttons, their gaps and the
    // cluster's right-1 inset (6.625rem) with a little to spare, and on touch, where
    // only ⋯ shows, 1.75rem fits that.
    // Set as --row-actions-pad so full-width nested blocks below the first line
    // (nestedBlockWidth) can reclaim it: the cluster only sits at the top-right,
    // and reserving it at every nesting level squeezed deep nesting (#2544).
    const rowActionsPadding = "[--row-actions-pad:7rem] pointer-coarse:[--row-actions-pad:1.75rem]";

    // Pulls a nested block (below its row's first line, so never beside the checkbox)
    // left by the width of the row's checkbox column: the label's pl-1.5 + the
    // checkbox's size-3.5 + pr-0.5 = 1.375rem. Without this, every nesting level
    // repeated that column's width as extra indent. An if's else/else-if lines and
    // its add buttons use it too, so they line up with the blocks between them.
    const nestedBlockOutdent = "-ml-[1.375rem]";

    // Widens a full-width nested block (script/case editor) back out over the
    // row's reserved action-cluster padding, leaving the same 0.5rem inset as the left,
    // and over the checkbox column it's outdented into.
    const nestedBlockWidth = `shrink-0 ${nestedBlockOutdent} w-[calc(100%_+_var(--row-actions-pad,0.5rem)_-_0.5rem_+_1.375rem)]`;

    function openDocs(url: string) {
        window.open(url, "_blank", "noopener,noreferrer");
    }
</script>

<!-- Not shown for an empty script in the visual editor (see scriptMenuHidden). In a wrapper so the block's
     focus highlight can leave out the menu's button and items. The menu opens from the button's left edge,
     like the buttons before it read, unless that would run off the window. -->
{#snippet scriptMenu()}
    {#if !scriptMenuHidden()}
        <span class="script-menu-wrap contents">
            <DropdownMenu items={scriptMenuItems()} align="left" fixed>
                {#snippet trigger(toggle, open)}
                    <button
                        type="button"
                        class="script-menu btn btn-xs preset-outlined-primary-500 text-xs px-1 py-0.5 flex-shrink-0 not-italic"
                        title={t("scriptEditor.scriptMenu")}
                        aria-label={t("scriptEditor.scriptMenu")}
                        aria-haspopup="menu"
                        aria-expanded={open}
                        onclick={toggle}
                    ><!-- One line of text tall, so the button is as tall as the text buttons beside it
                    --><span class="inline-flex items-center h-[1lh]"><Ellipsis size={14} /></span></button>
                {/snippet}
            </DropdownMenu>
        </span>
    {/if}
{/snippet}

<div class="script-block {indentClass}">
    {#if isRoot && isLocked}
        <div class="flex items-center gap-2 py-1 px-2 mb-1 text-xs text-surface-600-400 italic border border-surface-200-800 rounded">
            <span class="flex-1">{t("scriptEditor.inheritedReadOnly")}</span>
            <button
                type="button"
                class="btn btn-xs preset-outlined-primary-500 text-xs px-2 py-0.5 flex-shrink-0 not-italic"
                onclick={onToggleCodeView}
            >{codeViewMode ? t("scriptEditor.visualView") : t("scriptEditor.codeView")}</button>
            <button
                type="button"
                class="btn btn-xs preset-outlined-primary-500 text-xs px-2 py-0.5 flex-shrink-0 not-italic"
                onclick={() => makeScriptEditable(elementKey, attribute)}
            >{t("common.makeEditableCopy")}</button>
            {@render scriptMenu()}
        </div>
    {/if}
    {#if codeViewMode}
        {#if codeViewError}
            <div class="px-2 py-1 mb-1 bg-error-100-900 border border-error-300-700 rounded text-xs text-error-600-400 whitespace-pre-wrap">{codeViewError}</div>
        {/if}
        <CodeEditor
            value={scriptCode}
            language="quest-script"
            ariaLabel={t("scriptEditor.codeEditorLabel")}
            readonly={isLocked}
            onChange={onCodeViewSave}
            normalise={straightenScriptQuotes}
            minHeight="auto"
        />
    {:else}
        {#if isRoot && loadError}
            <div class="px-2 py-1 mb-1 bg-error-100-900 border border-error-300-700 rounded text-xs text-error-600-400 whitespace-pre-wrap">{t("scriptEditor.loadFailed", { error: loadError })}</div>
        {/if}
        <div role="region" inert={isLocked || undefined} class={isLocked ? "opacity-60" : ""}>
            {#each scripts() as script, i (script.id)}
                <div class="script-row group relative border border-surface-200-800 rounded mb-1 bg-surface-50-950 flex items-start">
                    <label class="flex items-start pt-1.5 pl-1.5 pr-0.5 cursor-pointer flex-shrink-0">
                        <input
                            type="checkbox"
                            class="checkbox size-3.5"
                            checked={selectedIndices.has(i)}
                            title={t("scriptEditor.selectRow")}
                            aria-label={t("scriptEditor.selectRowLabel", { command: script.displayString ?? "" })}
                            onclick={(e) => toggleSelection(i, (e.currentTarget as HTMLInputElement).checked, e.shiftKey)}
                        />
                    </label>
                    <div class="flex-1 min-w-0">
                        <!-- Script row actions. On hover: move up/down, delete, and a ⋯ menu with
                             the rest (add/paste above or below, help). On touch there's no hover,
                             so only ⋯ shows, always, and its menu repeats move and delete. While
                             the menu is open the cluster stays visible and sits above the
                             clusters of the rows after it, which would otherwise cover the menu. -->
                        <div class="absolute right-1 top-1 flex gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100 has-[[aria-expanded=true]]:opacity-100 has-[[aria-expanded=true]]:z-30 transition-opacity z-10">
                            <button
                                type="button"
                                class="btn btn-xs preset-outlined-primary-500 min-w-6 px-1 py-0 text-xs leading-none pointer-coarse:hidden"
                                title={t("common.moveUp")}
                                disabled={i === 0}
                                onclick={() => onMoveUp(i)}
                            >↑</button>
                            <button
                                type="button"
                                class="btn btn-xs preset-outlined-primary-500 min-w-6 px-1 py-0 text-xs leading-none pointer-coarse:hidden"
                                title={t("common.moveDown")}
                                disabled={i === scripts().length - 1}
                                onclick={() => onMoveDown(i)}
                            >↓</button>
                            <button
                                type="button"
                                class="btn btn-xs preset-outlined-error-500 min-w-6 px-1 py-0 text-xs leading-none pointer-coarse:hidden"
                                title={t("common.delete")}
                                onclick={() => onDelete(i)}
                            >×</button>
                            <DropdownMenu items={rowMenuItems(i)} fixed>
                                {#snippet trigger(toggle, open)}
                                    <button
                                        type="button"
                                        class="btn btn-xs preset-outlined-primary-500 min-w-6 px-0.5 py-0 text-xs leading-none h-full"
                                        title={t("scriptEditor.moreActions")}
                                        aria-label={t("scriptEditor.moreActions")}
                                        aria-haspopup="menu"
                                        aria-expanded={open}
                                        onclick={toggle}
                                    ><Ellipsis size={12} /></button>
                                {/snippet}
                            </DropdownMenu>
                        </div>

                        {#if script.type === "if"}
                            {@render ifBlock(script, i)}
                        {:else}
                            {@render normalBlock(script, i)}
                        {/if}
                    </div>
                </div>
            {/each}

            <!-- Selection toolbar: one horizontally-scrollable row (rather than
                 the buttons getting clipped, or wrapping onto more lines)
                 when it doesn't fit a narrow screen. Cut, Copy and Delete are
                 px-2, a little narrower than btn-xs's own padding, so it fits a
                 375px phone with the count's menu (scripteditor-selection-toolbar). -->
            {#if selectedIndices.size > 0}
                {const sel = $derived(sortedSelection());}
                {const selectionItems = $derived(selectionMenuItems(sel));}
                <div class="flex items-center gap-1 mb-1 px-1 py-1 bg-surface-100-900/60 rounded border border-surface-200-800 text-xs overflow-x-auto">
                    <button
                        type="button"
                        class="btn btn-xs preset-outlined-primary-500 text-xs px-2 py-0.5 flex-shrink-0"
                        onclick={onCutSelected}
                    >{t("common.cut")}</button>
                    <button
                        type="button"
                        class="btn btn-xs preset-outlined-primary-500 text-xs px-2 py-0.5 flex-shrink-0"
                        onclick={onCopySelected}
                    >{t("common.copy")}</button>
                    <button
                        type="button"
                        class="btn btn-xs preset-tonal-error text-xs px-2 py-0.5 flex-shrink-0"
                        onclick={onDeleteSelected}
                    >{t("common.delete")}</button>
                    {#if isContiguous(sel)}
                        <button
                            type="button"
                            class="btn btn-xs preset-outlined-primary-500 text-xs px-1.5 py-0.5 flex-shrink-0 ml-1"
                            title={t("common.moveUp")}
                            aria-label={t("common.moveUp")}
                            disabled={sel[0] === 0}
                            onclick={onMoveUpSelected}
                        >↑</button>
                        <button
                            type="button"
                            class="btn btn-xs preset-outlined-primary-500 text-xs px-1.5 py-0.5 flex-shrink-0"
                            title={t("common.moveDown")}
                            aria-label={t("common.moveDown")}
                            disabled={sel[sel.length - 1] === scripts().length - 1}
                            onclick={onMoveDownSelected}
                        >↓</button>
                    {/if}
                    <!-- The count opens a menu for widening the selection and Copy for forum, which
                         keeps those actions off the toolbar itself so it fits a phone without scrolling.
                         It sits in the span that pushes it right, as an empty span before it would
                         cost the toolbar another gap. -->
                    <span class="ml-auto flex-shrink-0">
                        <DropdownMenu items={selectionItems} fixed>
                            {#snippet trigger(toggle, open)}
                                <button
                                    type="button"
                                    class="selection-menu btn btn-xs px-1 py-0.5 text-xs flex-shrink-0 text-surface-600-400 hover:text-primary-600-400 gap-0.5"
                                    aria-haspopup="menu"
                                    aria-expanded={open}
                                    onclick={toggle}
                                >{t("scriptEditor.selectedCount", { count: sel.length })} <ChevronDown size={12} /></button>
                            {/snippet}
                        </DropdownMenu>
                    </span>
                    <button
                        type="button"
                        class="btn btn-xs px-1 py-0.5 text-xs leading-none flex-shrink-0 text-surface-600-400 hover:text-primary-600-400"
                        title={t("scriptEditor.deselectAll")}
                        aria-label={t("scriptEditor.deselectAll")}
                        onclick={() => selectedIndices.clear()}
                    >×</button>
                </div>
            {/if}
        </div>
    {/if}

    {#if !(isRoot && isLocked)}
        <!-- Add script row. Hovering Add script or Paste highlights the block they add to
             (see the style block), and a nested block's button names that block (#2663). -->
        <div class="add-row flex items-center gap-1 mt-1 flex-wrap">
            {#if !codeViewMode && categories.length > 0}
                <button
                    type="button"
                    class="add-script btn btn-xs preset-outlined-primary-500 text-xs py-0.5"
                    title={blockLabel ? t("scriptEditor.addScriptTo", { block: blockLabel }) : undefined}
                    aria-label={blockLabel ? t("scriptEditor.addScriptTo", { block: blockLabel }) : undefined}
                    onclick={() => openAddModal(null)}
                >+ {t("scriptEditor.addScript")}</button>
            {:else if !codeViewMode && isRoot}
                <span class="text-xs text-surface-600-400 italic">{t("scriptEditor.loadingCommands")}</span>
            {/if}
            {#if $scriptClipboardHasContent && !codeViewMode}
                <button
                    type="button"
                    class="paste-script btn btn-xs preset-outlined-primary-500 text-xs py-0.5"
                    onclick={() => onPaste()}
                >{t("common.paste")}</button>
            {/if}
            {#if isRoot}
                <button
                    type="button"
                    class="code-view-toggle btn btn-xs preset-outlined-primary-500 text-xs py-0.5"
                    onclick={onToggleCodeView}
                >{codeViewMode ? t("scriptEditor.visualEditor") : t("scriptEditor.codeView")}</button>
                {@render scriptMenu()}
            {/if}
        </div>

        {#if showAddModal}
            <AddScriptModal
                {categories}
                onAdd={onAddScript}
                onClose={() => { showAddModal = false; addAtIndex = null; }}
            />
        {/if}
    {/if}
</div>

{#snippet normalBlock(script: ScriptNodeData, i: number)}
    <div class="px-2 py-1 {rowActionsPadding} pr-(--row-actions-pad) flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs">
        {#each script.controls ?? [] as ctrl, ci (ci)}
            {@render inlineControl(ctrl, i, script.controls ?? [], ci)}
        {/each}
    </div>
{/snippet}

{#snippet inlineControl(ctrl: ScriptControlData, scriptIndex: number, siblingControls: ScriptControlData[], controlIndex: number)}
    {#if ctrl.breakBefore}
        <!-- <breakbefore/> - a full-width, zero-height flex item forces everything after it
             onto a new row within the controls' flex-wrap container, without needing to
             restructure the controls around it. -->
        <span class="basis-full h-0"></span>
    {/if}
    {#if ctrl.controlType === "label"}
        {const nextCtrl = $derived(siblingControls[controlIndex + 1]);}
        {const labelIsRedundant = $derived(nextCtrl?.isFunctionParams && matchedFunctionFor(nextCtrl, siblingControls) !== undefined);}
        {#if !labelIsRedundant}
            <span class="text-surface-600-400 select-none">{ctrl.caption ?? ""}</span>
        {/if}
    {:else if ctrl.controlType === "script" && ctrl.attribute != null}
        <!-- Nested script block for commands like for/while/foreach/firsttime -->
        {const blockKey = $derived(`${siblingScriptId(scriptIndex)}/param/${ctrl.attribute}`);}
        {const collapsed = $derived(collapsedBlocks.has(blockKey));}
        <div class="{nestedBlockWidth} mt-0.5">
            <!-- The toggle sits in the outdented checkbox column (0.375rem + w-3 + gap-1
                 = 1.375rem), so the caption still lines up with the row's own text. -->
            <div class="flex items-center gap-1 pl-1.5 text-xs">
                {@render collapseToggle(blockKey, collapsed)}
                {#if ctrl.caption}
                    <span class="text-surface-600-400 italic">{ctrl.caption}:</span>
                {/if}
                {#if collapsed}
                    {@render blockCount(ctrl.scripts ?? [])}
                {/if}
            </div>
            {#if !collapsed}
                <ScriptEditor
                    {elementKey}
                    {attribute}
                    containerPath={paramPath(scriptIndex, ctrl.attribute)}
                    initialData={ctrl.scripts ?? []}
                    depth={depth + 1}
                    blockLabel={ctrl.caption || (scripts()[scriptIndex]?.displayString ?? "")}
                />
            {/if}
        </div>
    {:else if ctrl.attribute != null}
        {@render valueControl(ctrl, scriptIndex, siblingControls, controlIndex)}
    {/if}
{/snippet}

{#snippet fieldNameLabel(name: string | null)}
    {#if name}
        <span class="text-surface-600-400 select-none">{name}</span>
    {/if}
{/snippet}

{#snippet modeToggle(expression: boolean, accessibleName: string | null, onToggle: () => void)}
    {const label = $derived(accessibleName ? t("scriptEditor.useExpressionFor", { field: accessibleName }) : t("scriptEditor.useExpression"));}
    <button
        type="button"
        class="shrink-0 min-w-6 min-h-6 inline-flex items-center justify-center rounded-sm border px-1 text-xs leading-4 italic font-serif {expression
            ? "border-primary-500 preset-filled-primary-500"
            : "border-surface-400-600 text-surface-600-400 hover:preset-tonal-surface"}"
        aria-pressed={expression}
        aria-label={label}
        title={label}
        data-mode-toggle
        onclick={onToggle}
    >
        <!-- eslint-disable-next-line local/no-raw-ui-text -- the expression symbol, named by aria-label -->
        fx
    </button>
{/snippet}

{#snippet valueControl(ctrl: ScriptControlData, scriptIndex: number, siblingControls: ScriptControlData[], controlIndex: number)}
    {#if ctrl.controlType === "expression" && ctrl.simpleEditor != null}
        {const simple = $derived(inSimpleMode(ctrl, scriptIndex));}
        {const names = $derived(fieldNames(siblingControls, controlIndex));}
        {#if ctrl.simpleEditor === "boolean"}
            <!-- Boolean: yes / no / expression dropdown (no separate widget). Its options are
                 the values themselves, so it never named the field: the label does. -->
            {@render fieldNameLabel(names.visible)}
            <select
                aria-label={names.accessible ?? undefined}
                class="select text-xs py-0 px-1 max-w-32"
                value={simple ? ctrl.value : "expression"}
                onchange={(e) => {
                    const v = (e.target as HTMLSelectElement).value;
                    if (v === "expression") {
                        onSwitchToExpression(scriptIndex, ctrl);
                    } else {
                        clearExpressionOverride(scriptIndex, ctrl.attribute!);
                        onSetParam(scriptIndex, ctrl.attribute!, v);
                    }
                }}
            >
                <option value="true">{t("scriptEditor.yesOption")}</option>
                <option value="false">{t("scriptEditor.noOption")}</option>
                <option value="expression">{t("scriptEditor.expressionOption")}</option>
            </select>
            {#if !simple}
                <input
                    type="text"
                    autocapitalize="off"
                    aria-label={names.accessible ?? undefined}
                    class="input text-xs py-0 px-1 min-w-16 max-w-48 flex-1"
                    value={ctrl.value ?? ""}
                    onchange={(e) => onSetParam(scriptIndex, ctrl.attribute!, (e.target as HTMLInputElement).value)}
                />
            {/if}
        {:else}
            <!-- Textbox / dropdown / number: name, fx toggle, widget -->
            {@render fieldNameLabel(names.visible)}
            {@render modeToggle(!simple, names.accessible, () => {
                if (simple) {
                    onSwitchToExpression(scriptIndex, ctrl);
                } else {
                    onSwitchToSimple(scriptIndex, ctrl);
                }
            })}
            {#if simple}
                {#if ctrl.simpleEditor === "objects"}
                    <Combobox
                        value={ctrl.value ?? ""}
                        options={objectOptions(namesForControl(ctrl))}
                        onchange={(v) => onSimpleValueChange(scriptIndex, ctrl, v)}
                        strict
                        ariaLabel={names.accessible ?? undefined}
                        class="input text-xs py-0 px-1 max-w-40"
                    />
                {:else if ctrl.simpleEditor === "colour"}
                    <ColourInput
                        value={toSimpleDisplay(ctrl)}
                        options={ctrl.options ?? []}
                        onchange={(v) => onSimpleValueChange(scriptIndex, ctrl, v)}
                        ariaLabel={names.accessible ?? undefined}
                        class="input text-xs py-0 px-1 max-w-40"
                    />
                {:else if ctrl.simpleEditor === "dropdown" && ctrl.options && ctrl.freetext}
                    <!-- <freetext/> - lets the user type a value not in the list. -->
                    <Combobox
                        value={toSimpleDisplay(ctrl)}
                        options={ctrl.options}
                        onchange={(v) => onSimpleValueChange(scriptIndex, ctrl, v)}
                        ariaLabel={names.accessible ?? undefined}
                        class="input text-xs py-0 px-1 max-w-32"
                    />
                {:else if ctrl.simpleEditor === "dropdown" && ctrl.options}
                    <select
                        aria-label={names.accessible ?? undefined}
                        class="select text-xs py-0 px-1 max-w-32"
                        value={toSimpleDisplay(ctrl)}
                        onchange={(e) => onSimpleValueChange(scriptIndex, ctrl, (e.target as HTMLSelectElement).value)}
                    >
                        {#each ctrl.options as opt, oi (oi)}
                            <option value={opt.value}>{opt.label}</option>
                        {/each}
                    </select>
                {:else if ctrl.simpleEditor === "number" || ctrl.simpleEditor === "numberdouble"}
                    <input
                        type="number"
                        min={ctrl.minimum ?? undefined}
                        max={ctrl.maximum ?? undefined}
                        step={ctrl.increment ?? (ctrl.simpleEditor === "numberdouble" ? "any" : undefined)}
                        aria-label={names.accessible ?? undefined}
                        class="input text-xs py-0 px-1 min-w-12 max-w-24"
                        value={ctrl.value ?? "0"}
                        onchange={(e) => onSetParam(scriptIndex, ctrl.attribute!, (e.target as HTMLInputElement).value)}
                    />
                {:else if ctrl.simpleEditor === "file"}
                    <AssetPicker
                        value={toSimpleDisplay(ctrl)}
                        source={ctrl.source}
                        onchange={(v) => onSimpleValueChange(scriptIndex, ctrl, v)}
                        class="input text-xs py-0 px-1 min-w-16 max-w-48"
                    />
                {:else if ctrl.multiline}
                    <!-- multiline textbox (e.g. Print's message) - keeps embedded newlines,
                         auto-sized to the height of its content rather than a fixed row count.
                         One line of text sits beside the name. Once it needs more, from a
                         line break or from wrapping, it takes a line of its own below, and
                         as that line is clear of the row's action buttons, it also takes the
                         room kept for them, keeping the 0.5rem inset that the left has. -->
                    <textarea
                        aria-label={names.accessible ?? undefined}
                        autocapitalize="off"
                        rows="1"
                        class="input text-xs py-0.5 px-1 min-w-32 flex-1 resize-none overflow-hidden data-[multiline=true]:basis-[calc(100%_+_var(--row-actions-pad)_-_0.5rem)] data-[multiline=true]:-mr-[calc(var(--row-actions-pad)_-_0.5rem)]"
                        value={toSimpleDisplay(ctrl)}
                        {@attach autoResizeTextarea(() => toSimpleDisplay(ctrl))}
                        onchange={(e) => onSimpleValueChange(scriptIndex, ctrl, (e.target as HTMLTextAreaElement).value)}
                    ></textarea>
                {:else}
                    <!-- textbox (default for message, text, colour, etc.) -->
                    <input
                        type="text"
                        autocapitalize="off"
                        aria-label={names.accessible ?? undefined}
                        class={"input text-xs py-0 px-1 min-w-16 flex-1" + (ctrl.expand ? " w-full" : " max-w-48")}
                        value={toSimpleDisplay(ctrl)}
                        onchange={(e) => onSimpleValueChange(scriptIndex, ctrl, (e.target as HTMLInputElement).value)}
                    />
                {/if}
            {:else}
                <!-- Expression mode: raw expression text input. ExpressionInput's own root
                     element isn't a flex item that grows on its own, so it needs a growing
                     wrapper here to actually fill the row when expand is set. -->
                <div class={ctrl.expand ? "flex-1 min-w-0" : "flex-none"}>
                    <ExpressionInput
                        value={ctrl.value ?? ""}
                        onchange={(v) => onSetParam(scriptIndex, ctrl.attribute!, v)}
                        {objectNames}
                        ariaLabel={names.accessible ?? undefined}
                        class={"input text-xs py-0 px-1 min-w-16" + (ctrl.expand ? " w-full" : " max-w-48")}
                    />
                </div>
            {/if}
        {/if}
    {:else if ctrl.controlType === "expression"}
        {@render expressionField(
            ctrl.value ?? "",
            (v) => onSetParam(scriptIndex, ctrl.attribute!, v),
            ctrl.useTemplates ?? null,
            exprKey(scriptIndex, ctrl.attribute!),
            "input text-xs py-0 px-1 min-w-16 max-w-48 flex-1",
        )}
    {:else if ctrl.controlType === "addparametersbutton"}
        <!-- Reveals a sibling parameter control that <relatedattribute>/<relatedattributedisplaytype>
             hides while its attribute is empty (e.g. do/invoke's parameter dictionary) - see
             CoreEditorScriptsScripts.aslx's "addparametersbutton" controls. -->
        <button
            type="button"
            class="btn btn-xs preset-outlined-primary-500 text-xs py-0 px-1.5 leading-none"
            onclick={() => onSetParam(scriptIndex, ctrl.attribute!, "{}")}
        >+ {ctrl.caption}</button>
    {:else if ctrl.controlType === "textbox" && ctrl.isFunctionPicker}
        {const functionOptions = $derived(functionPickerOptions());}
        <Combobox
            value={ctrl.value ?? ""}
            options={functionOptions}
            onchange={(v) => onSelectFunction(scriptIndex, ctrl.attribute!, siblingControls, v)}
            class="input text-xs py-0 px-1"
            wrapperClass="min-w-32 max-w-96 flex-1"
        />
    {:else if (ctrl.controlType === "textbox" || ctrl.controlType === "richtext") && ctrl.multiline}
        <!-- multiline textbox (e.g. @failed's fallback-script text, a // comment) - keeps
             embedded newlines, auto-sized to the height of its content. -->
        <textarea
            aria-label={fieldNames(siblingControls, controlIndex).accessible ?? undefined}
            autocapitalize="off"
            rows="1"
            class={"input text-xs py-0.5 px-1 min-w-16 resize-none overflow-hidden" + (ctrl.expand ? " w-full" : " max-w-48")}
            style={ctrl.colour ? `color: ${ctrl.colour}` : undefined}
            value={ctrl.value ?? ""}
            {@attach autoResizeTextarea(() => ctrl.value ?? "")}
            onchange={(e) => onSetParam(scriptIndex, ctrl.attribute!, (e.target as HTMLTextAreaElement).value)}
        ></textarea>
    {:else if ctrl.controlType === "textbox" || ctrl.controlType === "richtext"}
        <input
            type="text"
            aria-label={fieldNames(siblingControls, controlIndex).accessible ?? undefined}
            autocapitalize="off"
            class={"input text-xs py-0 px-1 min-w-16 flex-1" + (ctrl.expand ? " w-full" : " max-w-48")}
            style={ctrl.colour ? `color: ${ctrl.colour}` : undefined}
            value={ctrl.value ?? ""}
            onchange={(e) => onSetParam(scriptIndex, ctrl.attribute!, (e.target as HTMLInputElement).value)}
        />
    {:else if ctrl.controlType === "list"}
        {@render paramListEditor(ctrl, scriptIndex, siblingControls)}
    {:else if ctrl.controlType === "scriptdictionary"}
        {@render switchCasesEditor(ctrl, scriptIndex)}
    {:else if ctrl.controlType === "checkbox"}
        <input
            type="checkbox"
            class="checkbox"
            checked={ctrl.value === "True" || ctrl.value === "true"}
            onchange={(e) => onSetParam(scriptIndex, ctrl.attribute!, (e.target as HTMLInputElement).checked.toString())}
        />
        {#if ctrl.caption}<span class="text-surface-600-400">{ctrl.caption}</span>{/if}
    {:else if ctrl.controlType === "dropdown" && ctrl.options && ctrl.freetext}
        <Combobox
            value={ctrl.value ?? ""}
            options={ctrl.options}
            onchange={(v) => onSetParam(scriptIndex, ctrl.attribute!, v)}
            class="input text-xs py-0 px-1 max-w-32"
        />
    {:else if ctrl.controlType === "dropdown" && ctrl.options}
        <select
            class="select text-xs py-0 px-1 max-w-32"
            value={ctrl.value ?? ""}
            onchange={(e) => onSetParam(scriptIndex, ctrl.attribute!, (e.target as HTMLSelectElement).value)}
        >
            {#each ctrl.options as opt, oi (oi)}
                <option value={opt.value}>{opt.label}</option>
            {/each}
        </select>
    {:else}
        <span class="text-surface-600-400 italic text-xs">[{ctrl.controlType}]</span>
    {/if}
{/snippet}

{#snippet paramListEditor(ctrl: ScriptControlData, scriptIndex: number, siblingControls: ScriptControlData[])}
    {const items = $derived(parseListItems(ctrl.value));}
    {const matchedFn = $derived(matchedFunctionFor(ctrl, siblingControls));}
    {#if matchedFn}
        <!-- Known, fixed-arity function (see onSelectFunction): one labelled box per declared
             parameter, kept in sync with the signature, instead of the generic +/- list. -->
        <span class="flex flex-wrap items-center gap-2">
            {#each matchedFn.parameters as paramName, pi (pi)}
                <span class="flex items-center gap-1">
                    <span class="text-surface-600-400 text-[10px] whitespace-nowrap">{paramName}:</span>
                    <ExpressionInput
                        value={items[pi].value}
                        onchange={(v) => onUpdateParam(scriptIndex, ctrl.attribute!, items[pi].key, v)}
                        {objectNames}
                        class="input text-xs py-0 px-1 w-20"
                    />
                </span>
            {/each}
        </span>
    {:else}
        <span class="flex flex-wrap items-center gap-1">
            {#each items as item (item.key)}
                <span class="flex items-center gap-0.5">
                    <ExpressionInput
                        value={item.value}
                        onchange={(v) => onUpdateParam(scriptIndex, ctrl.attribute!, item.key, v)}
                        {objectNames}
                        class="input text-xs py-0 px-1 w-20"
                    />
                    <button
                        type="button"
                        class="btn btn-xs preset-tonal-error px-1 py-0 text-xs leading-none"
                        title={t("scriptEditor.removeParameter")}
                        onclick={() => onRemoveParam(scriptIndex, ctrl.attribute!, item.key)}
                    >×</button>
                </span>
            {/each}
            <button
                type="button"
                class="btn btn-xs preset-outlined-primary-500 text-xs py-0 px-1.5 leading-none"
                onclick={() => onAddParam(scriptIndex, ctrl.attribute!, "")}
            >+ {t("scriptEditor.addParam")}</button>
        </span>
    {/if}
{/snippet}

{#snippet switchCasesEditor(ctrl: ScriptControlData, scriptIndex: number)}
    {const paramAttribute = $derived(ctrl.attribute!);}
    {const groupKey = $derived(caseGroupKey(scriptIndex, paramAttribute));}
    {const items = $derived(parseListItems(ctrl.value));}
    <div class="{nestedBlockWidth} flex flex-col gap-1 mt-0.5">
        {#each items as item (item.key)}
            {const expanded = $derived(expandedCases.has(`${groupKey}:${item.key}`));}
            <div class="border border-surface-200-800 rounded">
                <div class="flex items-center gap-1 px-2 py-1">
                    <button
                        type="button"
                        class="text-surface-600-400 hover:text-primary-600-400 text-xs"
                        aria-expanded={expanded}
                        title={expanded ? t("scriptEditor.collapseBlock") : t("scriptEditor.expandBlock")}
                        aria-label={expanded ? t("scriptEditor.collapseBlock") : t("scriptEditor.expandBlock")}
                        onclick={() => toggleCaseExpanded(scriptIndex, paramAttribute, item.key)}
                    >{expanded ? "▼" : "▶"}</button>
                    <ExpressionInput
                        value={item.key}
                        onchange={(v) => onRenameCase(scriptIndex, paramAttribute, item.key, v)}
                        {objectNames}
                        ariaLabel={t("scriptEditor.caseKeyAriaLabel")}
                        class="input text-xs py-0 px-1 min-w-16 max-w-48"
                    />
                    <button
                        type="button"
                        class="btn btn-xs preset-tonal-error px-1 py-0 text-xs leading-none"
                        title={t("scriptEditor.removeCase")}
                        onclick={() => onRemoveCase(scriptIndex, paramAttribute, item.key)}
                    >×</button>
                </div>
                {#if expanded}
                    <div class="px-1 pt-1 pb-1 border-t border-surface-100-900">
                        <ScriptEditor
                            {elementKey}
                            {attribute}
                            containerPath={casePath(scriptIndex, paramAttribute, item.key)}
                            initialData={scriptsForCase(ctrl, item.key)}
                            depth={depth + 1}
                            blockLabel={item.key}
                            indent={false}
                        />
                    </div>
                {/if}
            </div>
        {/each}
        <div class="flex items-center gap-1">
            <input
                type="text"
                autocapitalize="off"
                class="input text-xs py-0 px-1 min-w-16 max-w-48"
                placeholder={t("scriptEditor.addCaseKeyPlaceholder")}
                aria-label={t("scriptEditor.addCaseKeyAriaLabel")}
                value={newCaseKeys[groupKey] ?? ""}
                oninput={(e) => (newCaseKeys[groupKey] = (e.target as HTMLInputElement).value)}
                onkeydown={(e) => { if (e.key === "Enter") onAddCase(scriptIndex, paramAttribute); }}
            />
            <button
                type="button"
                class="btn btn-xs preset-outlined-primary-500 text-xs px-2 py-0.5"
                disabled={!(newCaseKeys[groupKey] ?? "").trim()}
                onclick={() => onAddCase(scriptIndex, paramAttribute)}
            >{t("common.add")}</button>
        </div>
    </div>
{/snippet}

{#snippet expressionField(
    value: string,
    onchange: (v: string) => void,
    expressionType: string | null,
    overrideKey: string,
    inputClass: string,
)}
    {const templates = $derived(templatesFor(expressionType));}
    {const tmplData = $derived(expressionType && templates.length > 0 ? getExpressionTemplateData(value, expressionType) : null);}
    {const inTemplateMode = $derived(tmplData !== null && !expressionOverrides.has(overrideKey));}
    {#if templates.length > 0}
        <!-- Template / expression mode toggle - sized to the selected label (not a fixed
             max-width) for the same reason as the object picker below: a native <select>
             otherwise sizes to its widest *option* (e.g. "player answers a yes/no question"),
             staying that wide even once a much shorter condition like "random chance" is picked. -->
        <select
            class="select text-xs py-0 px-1"
            {@attach autoWidthSelect(() => ({
                text: inTemplateMode ? tmplData!.templateName : t("scriptEditor.expressionOption"),
                minCh: 8,
                maxCh: 36,
            }))}
            value={inTemplateMode ? templateOptionValue(templates.findIndex(tpl => tpl.name === tmplData!.templateName)) : "expression"}
            onchange={(e) => {
                const v = (e.target as HTMLSelectElement).value;
                if (v === "expression") {
                    expressionOverrides.add(overrideKey);
                } else {
                    expressionOverrides.delete(overrideKey);
                    const tpl = templates.find((_, i) => templateOptionValue(i) === v);
                    if (tpl) onchange(tpl.createExpression);
                }
            }}
        >
            <!-- Option values are fixed keys, not the (translated) template names, so no name
                 can ever collide with the "expression" option. -->
            <option value="expression">{t("scriptEditor.expressionOption")}</option>
            {#each templates as tpl, i (tpl.name)}
                <option value={templateOptionValue(i)}>{tpl.name}</option>
            {/each}
        </select>
    {/if}
    {#if inTemplateMode && tmplData}
        <!-- Template controls (e.g. object picker for Got(#object#)) -->
        {#each tmplData.controls as ctrl, ci (ctrl.name)}
            {const names = $derived(fieldNames(tmplData.controls, ci));}
            {#if ctrl.breakBefore}
                <!-- <breakbefore/> - see the matching break in the script controls loop above. -->
                <span class="basis-full h-0"></span>
            {/if}
            {#if ctrl.controlType === "label"}
                <!-- Static caption between controls, e.g. RandomChance's "% of the time" -->
                <span class="text-surface-600-400 select-none">{ctrl.caption ?? ""}</span>
            {:else if ctrl.simpleEditor === "boolean"}
                {const boolSimple = $derived(inTemplateParamSimpleMode(overrideKey, ctrl));}
                <!-- Boolean: yes / no / expression dropdown, no separate widget - mirrors
                     valueControl's non-template boolean handling. -->
                {@render fieldNameLabel(names.visible)}
                <select
                    aria-label={names.accessible ?? undefined}
                    class="select text-xs py-0 px-1 max-w-32"
                    value={boolSimple ? ctrl.value : "expression"}
                    onchange={(e) => {
                        const v = (e.target as HTMLSelectElement).value;
                        const paramKey = templateParamKey(overrideKey, ctrl.name);
                        if (v === "expression") {
                            templateParamOverrides.add(paramKey);
                        } else {
                            templateParamOverrides.delete(paramKey);
                            onchange(buildTemplateExpression(tmplData!, ctrl.name, v));
                        }
                    }}
                >
                    <option value="true">{t("scriptEditor.yesOption")}</option>
                    <option value="false">{t("scriptEditor.noOption")}</option>
                    <option value="expression">{t("scriptEditor.expressionOption")}</option>
                </select>
                {#if !boolSimple}
                    <ExpressionInput
                        value={ctrl.value ?? ""}
                        onchange={(v) => onchange(buildTemplateExpression(tmplData!, ctrl.name, v))}
                        {objectNames}
                        class="input text-xs py-0 px-1"
                        minCh={16}
                        maxCh={64}
                    />
                {/if}
            {:else if ctrl.simpleEditor}
                {const paramKey = $derived(templateParamKey(overrideKey, ctrl.name));}
                {const paramSimple = $derived(inTemplateParamSimpleMode(overrideKey, ctrl));}
                <!-- Name + fx toggle - every simple editor gets one, since even a plain
                     quoted-string field (e.g. GetBoolean's "flag name") needs an escape hatch to
                     an arbitrary expression, not just object/number pickers whose own widget
                     can't hold one at all. -->
                {@render fieldNameLabel(names.visible)}
                {@render modeToggle(!paramSimple, names.accessible, () => {
                    if (paramSimple) {
                        templateParamOverrides.add(paramKey);
                    } else {
                        templateParamOverrides.delete(paramKey);
                        // Switching back to the simple widget only takes effect visually if
                        // the stored value is already simple-shaped (see
                        // inTemplateParamSimpleMode) - an arbitrary leftover expression (e.g. a
                        // function call) would otherwise leave the toggle off while the
                        // expression box stays put, since paramSimple is re-derived from the
                        // value's shape on every render. Reset to a blank/zero default so the
                        // switch is visible immediately, mirroring onSwitchToSimple's
                        // non-template twin.
                        if (!isSimpleValue(ctrl, objectNames)) {
                            onchange(buildTemplateExpression(tmplData!, ctrl.name, defaultSimpleValue(ctrl.simpleEditor!)));
                        }
                    }
                })}
                {#if paramSimple && ctrl.simpleEditor === "objects"}
                    <Combobox
                        value={ctrl.value ?? ""}
                        options={objectOptions(objectNames)}
                        onchange={(v) => onchange(buildTemplateExpression(tmplData!, ctrl.name, v))}
                        strict
                        class="input text-xs py-0 px-1 max-w-40"
                    />
                {:else if paramSimple && (ctrl.simpleEditor === "number" || ctrl.simpleEditor === "numberdouble")}
                    <input
                        type="number"
                        min={ctrl.minimum ?? undefined}
                        max={ctrl.maximum ?? undefined}
                        step={ctrl.increment ?? (ctrl.simpleEditor === "numberdouble" ? "any" : undefined)}
                        class="input text-xs py-0 px-1 min-w-16 max-w-32 flex-1"
                        placeholder={ctrl.simpleLabel ?? ctrl.name}
                        value={ctrl.value ?? ""}
                        onchange={(e) => {
                            const newVal = (e.target as HTMLInputElement).value;
                            onchange(buildTemplateExpression(tmplData!, ctrl.name, newVal));
                        }}
                    />
                {:else if paramSimple}
                    <!-- textbox (default): quoted NCalc string literal <-> plain text, matching
                         valueControl's own textbox handling. -->
                    <input
                        type="text"
                        autocapitalize="off"
                        class="input text-xs py-0 px-1 min-w-16 max-w-48 flex-1"
                        placeholder={ctrl.simpleLabel ?? ctrl.name}
                        value={toSimpleDisplay(ctrl)}
                        onchange={(e) => {
                            const newVal = fromSimpleToExpression((e.target as HTMLInputElement).value, ctrl.simpleEditor!);
                            onchange(buildTemplateExpression(tmplData!, ctrl.name, newVal));
                        }}
                    />
                {:else}
                    <ExpressionInput
                        value={ctrl.value ?? ""}
                        onchange={(v) => onchange(buildTemplateExpression(tmplData!, ctrl.name, v))}
                        {objectNames}
                        class="input text-xs py-0 px-1"
                        minCh={16}
                        maxCh={64}
                    />
                {/if}
            {:else}
                <!-- No <simple>/<simpleeditor> at all (e.g. HasAttribute's "object" field, or
                     #object#.#property# = #value#'s "value") - there's no simple mode to toggle
                     to, so always show the full expression editor, same as this snippet's own
                     top-level fallback below. -->
                {@render fieldNameLabel(names.visible)}
                <ExpressionInput
                    value={ctrl.value ?? ""}
                    onchange={(v) => onchange(buildTemplateExpression(tmplData!, ctrl.name, v))}
                    {objectNames}
                    class="input text-xs py-0 px-1"
                    minCh={16}
                    maxCh={64}
                />
            {/if}
        {/each}
    {:else}
        <ExpressionInput {value} {onchange} {objectNames} class={inputClass} />
    {/if}
{/snippet}

{#snippet ifBlock(script: ScriptNodeData, i: number)}
    {const thenKey = $derived(`${script.id}/then`);}
    {const thenCollapsed = $derived(collapsedBlocks.has(thenKey));}
    <div class="px-2 py-1 text-xs {rowActionsPadding}">
        <!-- If condition - the only line the hover action cluster can overlap -->
        <div class="flex items-center gap-1 flex-wrap pr-[calc(var(--row-actions-pad)_-_0.5rem)]">
            {@render collapseToggle(thenKey, thenCollapsed)}
            <span class="text-surface-600-400 font-medium select-none">{t("scriptEditor.ifKeyword")}</span>
            {@render expressionField(
                script.expression ?? "",
                (v) => onSetIfExpr(i, v),
                "if",
                `if/${i}`,
                "input text-xs py-0 px-1 min-w-24 max-w-64 flex-1",
            )}
            <span class="text-surface-600-400 select-none">{t("scriptEditor.thenKeyword")}</span>
            {#if thenCollapsed}
                {@render blockCount(script.thenScripts ?? [])}
            {/if}
        </div>

        <!-- Then block -->
        {#if !thenCollapsed}
            <div class="mt-1 {nestedBlockOutdent}">
                <ScriptEditor
                    {elementKey}
                    {attribute}
                    containerPath={thenPath(i)}
                    initialData={script.thenScripts ?? []}
                    depth={depth + 1}
                    blockLabel={`${t("scriptEditor.ifKeyword")} ${script.expression ?? ""}`}
                />
            </div>
        {/if}

        <!-- Else-if blocks -->
        {#each script.elseIfClauses ?? [] as elseIf, ei (elseIf.id)}
            {const elseIfKey = $derived(`${script.id}/elseif/${elseIf.id}`);}
            {const elseIfCollapsed = $derived(collapsedBlocks.has(elseIfKey));}
            <div class="mt-1 {nestedBlockOutdent} flex items-center gap-1 flex-wrap">
                {@render collapseToggle(elseIfKey, elseIfCollapsed)}
                <span class="text-surface-600-400 font-medium select-none">{t("scriptEditor.elseIfKeyword")}</span>
                {@render expressionField(
                    elseIf.expression ?? "",
                    (v) => onSetElseIfExpr(i, ei, v),
                    "if",
                    `elseif/${i}/${ei}`,
                    "input text-xs py-0 px-1 min-w-24 max-w-64 flex-1",
                )}
                <span class="text-surface-600-400 select-none">{t("scriptEditor.thenKeyword")}</span>
                {#if elseIfCollapsed}
                    {@render blockCount(elseIf.scripts)}
                {/if}
                <button
                    type="button"
                    class="btn btn-xs preset-tonal-error px-1 py-0 text-xs leading-none ml-auto"
                    title={t("scriptEditor.removeElseIf")}
                    onclick={() => onRemoveElseIf(i, ei)}
                >×</button>
            </div>
            {#if !elseIfCollapsed}
                <div class="mt-1 {nestedBlockOutdent}">
                    <ScriptEditor
                        {elementKey}
                        {attribute}
                        containerPath={elseIfPath(i, ei)}
                        initialData={elseIf.scripts}
                        depth={depth + 1}
                        blockLabel={`${t("scriptEditor.elseIfKeyword")} ${elseIf.expression ?? ""}`}
                    />
                </div>
            {/if}
        {/each}

        <!-- Else block -->
        {#if script.elseScripts !== null && script.elseScripts !== undefined}
            {const elseKey = $derived(`${script.id}/else`);}
            {const elseCollapsed = $derived(collapsedBlocks.has(elseKey));}
            <div class="mt-1 {nestedBlockOutdent} flex items-center gap-1">
                {@render collapseToggle(elseKey, elseCollapsed)}
                <span class="text-surface-600-400 font-medium select-none">{t("scriptEditor.elseKeyword")}</span>
                {#if elseCollapsed}
                    {@render blockCount(script.elseScripts)}
                {/if}
                <button
                    type="button"
                    class="btn btn-xs preset-tonal-error px-1 py-0 text-xs leading-none ml-auto"
                    title={t("scriptEditor.removeElse")}
                    onclick={() => onRemoveElse(i)}
                >×</button>
            </div>
            {#if !elseCollapsed}
                <div class="mt-1 {nestedBlockOutdent}">
                    <ScriptEditor
                        {elementKey}
                        {attribute}
                        containerPath={elsePath(i)}
                        initialData={script.elseScripts}
                        depth={depth + 1}
                        blockLabel={t("scriptEditor.elseKeyword")}
                    />
                </div>
            {/if}
        {/if}

        <!-- Add else if / Add else buttons -->
        <div class="flex gap-1 mt-1 {nestedBlockOutdent}">
            <button
                type="button"
                class="btn btn-xs preset-outlined-primary-500 text-xs py-0.5"
                onclick={() => onAddElseIf(i)}
            >+ {t("scriptEditor.addElseIf")}</button>
            {#if script.elseScripts === null || script.elseScripts === undefined}
                <button
                    type="button"
                    class="btn btn-xs preset-outlined-primary-500 text-xs py-0.5"
                    onclick={() => onAddElse(i)}
                >+ {t("scriptEditor.addElse")}</button>
            {/if}
        </div>
    </div>
{/snippet}

{#snippet collapseToggle(key: string, collapsed: boolean)}
    <button
        type="button"
        class="w-3 flex-shrink-0 text-surface-600-400 hover:text-primary-600-400 text-xs leading-none"
        aria-expanded={!collapsed}
        title={collapsed ? t("scriptEditor.expandBlock") : t("scriptEditor.collapseBlock")}
        aria-label={collapsed ? t("scriptEditor.expandBlock") : t("scriptEditor.collapseBlock")}
        onclick={() => toggleCollapsed(key)}
    >{collapsed ? "▶" : "▼"}</button>
{/snippet}

{#snippet blockCount(scripts: ScriptNodeData[])}
    <span class="text-surface-600-400 italic select-none">({tPlural("scriptEditor.blockCount", scripts.length)})</span>
{/snippet}

<style>
    /* #2663: show which block the author is working in. The row holding focus, and the
       innermost block holding it, get the primary colour (an outer row or block that only
       holds focus through a nested one doesn't), and that block's Add script button is
       tinted so the author can find it. Hovering Add script or Paste lights up only the
       frame of the block they add to, not the button, so all the buttons in that row
       react to hover alike. Code view adds nothing, so it highlights nothing. */
    .script-row:focus-within:not(:has(.script-row:focus-within)) {
        border-color: var(--color-primary-500);
    }
    /* #2662: a ticked row is tinted all the way down, so it's clear that Copy or Cut
       takes everything nested inside it too. */
    .script-row:has(> label > input:checked) {
        border-color: var(--color-primary-500);
        background-color: color-mix(in oklab, var(--color-primary-500) 8%, var(--color-surface-50-950));
    }
    /* Not while Code view or the script's ⋯ menu (its button or items) has the focus, as
       neither adds to the block */
    .script-block:focus-within:not(:has(.script-block:focus-within, > .add-row .code-view-toggle:focus, .script-menu-wrap :global(:focus))),
    .script-block:has(> .add-row :is(.add-script, .paste-script):hover) {
        border-left-color: var(--color-primary-500);
        /* A second pixel outside the 1px rule, so the highlight is visible without the
           block's contents shifting. */
        box-shadow: -1px 0 0 var(--color-primary-500);
    }
    .script-block:focus-within:not(:has(.script-block:focus-within, > .add-row .code-view-toggle:focus, .script-menu-wrap :global(:focus))) > .add-row .add-script {
        background-color: color-mix(in oklab, var(--color-primary-500) 15%, transparent);
    }
</style>
