// What the Debugger (debugger.ts) shows, and where it gets it from. The player's dialog reads the
// running game through the bridge (wasm-player.js's queryDebugView); the editor's panel asks the
// player in its Preview pane over the editor's link (docs/debugger-in-editor.md). Everything
// here is plain data, so it can cross a MessagePort as it is.

// One attribute of an object, as WasmPlayerBridge.GetDebugDataJson gives it (IGameDebug.cs's
// DebugDataItem). Value is for display; EditValue is the same value as script syntax, ready for
// the override box, and is only offered when CanOverride is true.
export interface DebugDataItem {
    Value: string;
    EditValue?: string | null;
    CanOverride: boolean;
    IsInherited: boolean;
    Source?: string | null;
}

// A script error, as WasmPlayerBridge.GetRecentErrorsJson gives it. Only Message is set for an
// error outside a script.
export interface DebugError {
    Message: string;
    Element?: string | null;
    Attribute?: string | null;
    Object?: string | null;
    Filename?: string | null;
    Statement?: string | null;
    // The scripts that called the one that failed, nearest first (#3403)
    CalledFrom?: DebugErrorFrame[] | null;
}

// A script that called the one that failed, at the statement that made the call
export interface DebugErrorFrame {
    Element: string;
    Attribute?: string | null;
    Object?: string | null;
    Filename?: string | null;
    Statement?: string | null;
}

export interface DebugQuery {
    // 'Walkthrough', 'Errors', 'Layout' or one of the game's object types (DebugView.types)
    tab: string;
    // The selected walkthrough or object, or null
    item: string | null;
}

export interface DebugView {
    types: string[];
    errorCount: number;
    // The tab's walkthroughs or objects, in the game's order. Empty for Errors and Layout.
    items: string[];
    // The query's item if it's still in items, or null when there was none or it has gone (a turn
    // destroyed the object, or a timer removed itself)
    item: string | null;
    // For item: a walkthrough's steps, or an object's attributes
    steps?: string[];
    data?: Record<string, DebugDataItem>;
    // For the Errors tab: the newest errors, oldest first, and how many there have been in all
    errors?: { total: number; errors: DebugError[] };
    // The walkthrough the Debugger is running, or null
    running: string | null;
}

export type LayoutRow = [label: string, value: string | number];

export interface DebugSource {
    query(query: DebugQuery): Promise<DebugView>;
    // Each resolves to null, or the error to show
    setAttribute(item: string, attribute: string, value: string): Promise<string | null>;
    runWalkthrough(name: string): Promise<string | null>;
    cancelWalkthrough(): void;
    // Whether an error with a known element gets a "Show in editor" link. A link has the class
    // qv-show-in-editor and data-element (and data-attribute) attributes. If showInEditor is set,
    // the Debugger handles its click, and the selected object or walkthrough gets a "Show in
    // editor" button too; otherwise the page handles the links (the player's document listener).
    showInEditorLinks(): boolean;
    showInEditor?(element: string, attribute: string | null): void;
    // The Layout tab, last, with these rows: the player's dialog only, as it measures the page
    // it's on.
    layoutRows?(): LayoutRow[];
}

export interface DebuggerOptions {
    // Whether the Debugger is on screen: the Layout tab keeps up with the page only while it is.
    isShowing(): boolean;
    // The width the attribute table's columns start at, for a narrow screen
    narrow?: boolean;
    // Put before and after the tabs, on the same row
    tabsStart?: HTMLElement;
    tabsEnd?: HTMLElement;
    // The classes for a tab, so they can look like the page's own tabs (the editor's). By default
    // they're buttons, the selected one filled.
    tabClass?(selected: boolean): string;
}

export interface DebuggerHandle {
    // Back to the Walkthrough tab, on the walkthrough that's running if there is one, and reads
    // everything again. For when it's opened.
    open(): Promise<void>;
    // Reads what's showing again, keeping the selection where it can: after a turn or a restart.
    refresh(): Promise<void>;
    destroy(): void;
}
