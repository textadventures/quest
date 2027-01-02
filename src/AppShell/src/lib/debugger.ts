// The editor's Debugger panel (DebuggerPanel.svelte, docs/debugger-in-editor.md) is the player's
// own Debugger (src/WasmPlayer/ui-v2/src/debugger), so both stay the same. This is the one place
// the editor reaches it from, as #lib/map.ts is for the map. Vite's server.fs.allow lets the dev
// server serve it.
//
// The game runs in the Preview pane's frame, which in the desktop app is another site from the
// editor, so the game can't reach window.electronApp. The panel reads it over the pane's link,
// and the game's own script can post on that link too. So every answer is checked here and only
// plain strings, numbers and booleans of the expected shape get through; the Debugger escapes
// all of them before they reach the page.
import type { DebugDataItem, DebugError, DebugErrorFrame, DebugSource, DebugView } from "../../../WasmPlayer/ui-v2/src/debugger/types.ts";
import { debugPost, debugRequest, goToProblem } from "./editor-store.js";

export { create } from "../../../WasmPlayer/ui-v2/src/debugger/debugger.ts";
export type { DebuggerHandle } from "../../../WasmPlayer/ui-v2/src/debugger/types.ts";

const NOT_RUNNING = "The game isn't running in the Preview";

const isString = (value: unknown): value is string => typeof value === "string";
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter(isString) : []);
const optionalString = (value: unknown): string | null => (isString(value) ? value : null);

function cleanDataItem(value: unknown): DebugDataItem | null {
    if (!isRecord(value) || !isString(value.Value)) return null;
    return {
        Value: value.Value,
        EditValue: optionalString(value.EditValue),
        CanOverride: value.CanOverride === true,
        IsInherited: value.IsInherited === true,
        Source: optionalString(value.Source),
    };
}

function cleanError(value: unknown): DebugError | null {
    if (!isRecord(value) || !isString(value.Message)) return null;
    return {
        Message: value.Message,
        Element: optionalString(value.Element),
        Attribute: optionalString(value.Attribute),
        Object: optionalString(value.Object),
        Filename: optionalString(value.Filename),
        Statement: optionalString(value.Statement),
        // The engine sends at most 5 (RuntimeError.MaxFrames); a game posting on the link could send any number
        CalledFrom: Array.isArray(value.CalledFrom)
            ? value.CalledFrom.slice(0, 5).map(cleanErrorFrame).filter((f): f is DebugErrorFrame => f !== null)
            : null,
    };
}

function cleanErrorFrame(value: unknown): DebugErrorFrame | null {
    if (!isRecord(value) || !isString(value.Element)) return null;
    return {
        Element: value.Element,
        Attribute: optionalString(value.Attribute),
        Object: optionalString(value.Object),
        Filename: optionalString(value.Filename),
        Statement: optionalString(value.Statement),
    };
}

// The player's answer to a 'debug-query', as a DebugView with nothing else in it, or null if
// it isn't one
export function cleanDebugView(raw: unknown): DebugView | null {
    if (!isRecord(raw) || !Array.isArray(raw.types) || !Array.isArray(raw.items)) return null;
    const view: DebugView = {
        types: strings(raw.types),
        errorCount: typeof raw.errorCount === "number" && Number.isFinite(raw.errorCount) ? raw.errorCount : 0,
        items: strings(raw.items),
        item: optionalString(raw.item),
        running: optionalString(raw.running),
    };
    if (raw.steps !== undefined) view.steps = strings(raw.steps);
    if (isRecord(raw.data)) {
        const data: Record<string, DebugDataItem> = {};
        for (const [name, value] of Object.entries(raw.data)) {
            const item = cleanDataItem(value);
            if (item) data[name] = item;
        }
        view.data = data;
    }
    if (isRecord(raw.errors)) {
        const errors = Array.isArray(raw.errors.errors) ? raw.errors.errors.map(cleanError).filter((e): e is DebugError => e !== null) : [];
        const total = typeof raw.errors.total === "number" && Number.isFinite(raw.errors.total) ? raw.errors.total : errors.length;
        view.errors = { total, errors };
    }
    return view;
}

// What an override or a walkthrough run answered: null, or the error to show
function answerError(answer: Record<string, unknown> | null): string | null {
    if (!answer) return NOT_RUNNING;
    return answer.error == null ? null : String(answer.error);
}

// The panel's DebugSource. showInEditor selects the element, as the Check panel's problems do;
// notFound is told about one that isn't in the editor (the game made it while playing).
export function editorDebugSource(notFound: (element: string) => void): DebugSource {
    return {
        // No game, or no answer it could use: the Debugger keeps what it's showing (its read()
        // catches this) rather than emptying its tabs and selection
        async query(query) {
            const answer = await debugRequest({ type: "debug-query", tab: query.tab, item: query.item });
            const view = answer && cleanDebugView(answer.view);
            if (!view) throw new Error(answer?.error ? String(answer.error) : NOT_RUNNING);
            return view;
        },
        async setAttribute(item, attribute, value) {
            return answerError(await debugRequest({ type: "debug-set", item, attribute, value }));
        },
        async runWalkthrough(name) {
            return answerError(await debugRequest({ type: "debug-run", name }));
        },
        cancelWalkthrough() {
            debugPost({ type: "debug-cancel" });
        },
        showInEditorLinks: () => true,
        async showInEditor(element, attribute) {
            if (!(await goToProblem({ element, attribute }))) notFound(element);
        },
    };
}
