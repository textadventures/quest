<script lang="ts">
    import { untrack } from "svelte";
    import { EditorState, Compartment, Prec, Transaction } from "@codemirror/state";
    import { EditorView, keymap, lineNumbers, highlightActiveLine, placeholder as placeholderText } from "@codemirror/view";
    import { history, defaultKeymap, historyKeymap, indentWithTab, isolateHistory } from "@codemirror/commands";
    import { bracketMatching, indentOnInput, codeFolding, foldGutter, foldKeymap } from "@codemirror/language";
    import { closeBrackets, closeBracketsKeymap, autocompletion, completionKeymap, acceptCompletion } from "@codemirror/autocomplete";
    import { editorSearch, editorSearchKeymap } from "@textadventures/editor-search";
    import { javascript } from "@codemirror/lang-javascript";
    import { css } from "@codemirror/lang-css";
    import { questScript } from "#lib/quest-script-lang.js";
    import { xmlWithScript } from "#lib/xml-with-script-lang.js";
    import { questEditorExtensions } from "#lib/codemirror-theme.js";
    import { registerActiveCmView } from "#lib/code-editor-registry.js";

    interface Props {
        value: string;
        language: "xml" | "quest-script" | "javascript" | "css";
        // The text area's accessible name, such as "Raw XML of game.aslx": CodeMirror's editable
        // element has no label of its own (#2962)
        ariaLabel: string;
        readonly?: boolean;
        // Whether the toolbar's Undo and Redo act on this editor's text (code-editor-registry).
        // Right for a buffer that isn't applied to the game yet (Code view, the raw XML panel);
        // wrong for one that writes each change to the game (the stylesheet on the Appearance
        // tab), which the game's own undo already covers - and which, mounted on a tab of other
        // options, would otherwise take Undo away from all of them.
        toolbarUndo?: boolean;
        onChange?: (value: string) => void;
        // Tidies the text when it's applied (on blur or Mod-S), before onChange sees it, such as
        // Code view straightening curly quotes. The tidy is an ordinary edit, so Undo takes it back.
        normalise?: (value: string) => string;
        // Shown while the text is empty, such as an example of what to write
        placeholder?: string;
        minHeight?: string;
        class?: string;
    }

    let { value, language, ariaLabel, readonly = false, toolbarUndo = true, onChange, normalise, placeholder, minHeight = "10rem", class: className = "" }: Props = $props();

    let editorEl = $state<HTMLDivElement | null>(null);
    let view: EditorView | null = null;

    const languageCompartment = new Compartment();
    const readonlyCompartment = new Compartment();
    const labelCompartment = new Compartment();

    function labelExtension(label: string) {
        return EditorView.contentAttributes.of({ "aria-label": label });
    }

    function languageExtension(lang: "xml" | "quest-script" | "javascript" | "css") {
        if (lang === "xml") return xmlWithScript();
        if (lang === "javascript") return javascript();
        if (lang === "css") return css();
        return questScript();
    }

    function readonlyExtension(ro: boolean) {
        return [EditorState.readOnly.of(ro), EditorView.editable.of(!ro)];
    }

    // Mounts once when the host element first appears, and never again — value/language/readonly
    // are read via untrack() here so prop changes don't retrigger a full remount (which would
    // otherwise wipe CodeMirror's own cursor position and undo history on every parent re-render).
    // Later prop changes are instead applied surgically by the two $effects below.
    $effect(() => {
        if (!editorEl) return;

        const initialValue = untrack(() => value);
        const initialLanguage = untrack(() => language);
        const initialReadonly = untrack(() => readonly);

        view = new EditorView({
            doc: initialValue,
            parent: editorEl,
            extensions: [
                lineNumbers(),
                foldGutter(),
                codeFolding(),
                highlightActiveLine(),
                history(),
                bracketMatching(),
                closeBrackets(),
                indentOnInput(),
                // Find and Replace, and Go to line, in place of CodeMirror's own unstyled panels
                // (#2907). Shared with Squiffy's editor, from textadventures/editor-kit.
                editorSearch(),
                // The completion keymap is registered below instead of CodeMirror's default
                // one, so Enter can be left out of it (#2669).
                autocompletion({ defaultKeymap: false }),
                EditorView.lineWrapping,
                labelCompartment.of(labelExtension(untrack(() => ariaLabel))),
                ...(untrack(() => placeholder) ? [placeholderText(untrack(() => placeholder)!)] : []),
                // Ahead of the main keymap so the arrow keys move through an open completion
                // list rather than the cursor. Enter is left out: the list opens by itself as
                // you type, so Enter at the end of a line would otherwise swap a finished word
                // for the selected suggestion (game.pov -> game.pov_alias) without the author
                // noticing. Enter always inserts a newline; Tab accepts.
                Prec.highest(keymap.of(completionKeymap.filter(b => b.key !== "Enter"))),
                keymap.of([
                    ...closeBracketsKeymap,
                    ...defaultKeymap,
                    ...historyKeymap,
                    ...editorSearchKeymap,
                    ...foldKeymap,
                    // Tab accepts a completion (Enter doesn't, see above) — acceptCompletion only
                    // returns true while a suggestion is open, so otherwise this falls through
                    // to indentWithTab below.
                    { key: "Tab", run: acceptCompletion },
                    indentWithTab,
                    {
                        key: "Mod-s",
                        preventDefault: true,
                        run: v => {
                            commit(v);
                            return true;
                        },
                    },
                ]),
                EditorView.domEventHandlers({
                    blur: (_event, v) => {
                        commit(v);
                    },
                }),
                languageCompartment.of(languageExtension(initialLanguage)),
                readonlyCompartment.of(readonlyExtension(initialReadonly)),
                EditorView.theme({
                    "&": { minHeight, height: "100%" },
                    ".cm-scroller": { overflow: "auto" },
                }),
                ...questEditorExtensions,
            ],
        });

        return () => {
            if (toolbarUndo) registerActiveCmView(null);
            view?.destroy();
            view = null;
        };
    });

    // Reconfigure language/readonly in place on prop change — avoids the remount above. Also
    // (re)registers this view as the toolbar's active Undo/Redo target whenever it's editable, so
    // those buttons operate on the text actually on screen instead of Quest's own undo stack —
    // except while readonly (locked/inherited scripts), where there's nothing here to undo and
    // the toolbar should keep acting on the real model as normal.
    $effect(() => {
        if (!view) return;
        view.dispatch({
            effects: [
                languageCompartment.reconfigure(languageExtension(language)),
                readonlyCompartment.reconfigure(readonlyExtension(readonly)),
            ],
        });
        if (toolbarUndo) registerActiveCmView(readonly ? null : view);
    });

    // The name can change without a remount, such as the raw XML panel switching file
    $effect(() => {
        if (!view) return;
        view.dispatch({ effects: labelCompartment.reconfigure(labelExtension(ariaLabel)) });
    });

    function commit(v: EditorView) {
        const text = v.state.doc.toString();
        const tidied = normalise && !readonly ? normalise(text) : text;
        if (tidied !== text) {
            // Only the span that differs, so the cursor stays put. Its own Undo step, not merged
            // into the edit just before it.
            let from = 0;
            while (from < text.length && from < tidied.length && text[from] === tidied[from]) from++;
            let end = 0;
            while (end < text.length - from && end < tidied.length - from
                && text[text.length - 1 - end] === tidied[tidied.length - 1 - end]) end++;
            v.dispatch({
                changes: { from, to: text.length - end, insert: tidied.slice(from, tidied.length - end) },
                annotations: isolateHistory.of("full"),
            });
        }
        onChange?.(tidied);
    }

    // External value sync: only replace the doc when the incoming prop actually differs from
    // what the editor already shows, so this doesn't fight in-progress typing or clobber
    // CodeMirror's own undo stack every time onChange echoes the same text back through this prop.
    // The replacement is explicitly non-undoable (Transaction.addToHistory.of(false)): it's a
    // programmatic reload of the buffer, not a user edit, so it mustn't pollute the history —
    // otherwise async file loads that land after mount (e.g. the raw XML panel or a library file
    // fetched over the bridge) make the toolbar's Undo revert to the empty pre-load doc.
    $effect(() => {
        if (!view) return;
        if (value !== view.state.doc.toString()) {
            view.dispatch({
                changes: { from: 0, to: view.state.doc.length, insert: value },
                annotations: Transaction.addToHistory.of(false),
            });
        }
    });
</script>

<div bind:this={editorEl} class="code-editor rounded border border-surface-200-800 overflow-hidden h-full {className}"></div>
