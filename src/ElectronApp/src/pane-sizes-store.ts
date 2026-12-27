import { app } from "electron";
import { promises as fs } from "node:fs";
import path from "node:path";

// The sizes the editor's panes were dragged to: the map's height above the properties' tabs, the
// Preview pane's width, the Debugger panel's height, and the panel widths in the Verbs and
// Attributes tabs. AppShell keeps them in localStorage in a browser
// (src/AppShell/src/lib/pane-sizes.ts), which doesn't last here for the same reason as
// theme-store.ts: static-server.ts's ephemeral port means localStorage set in one session is
// invisible in the next.
export const PANE_SIZE_NAMES = ["mapHeight", "previewWidth", "debuggerHeight", "verbsPanelWidth", "attributesPanelWidth"] as const;
export type PaneSizeName = (typeof PANE_SIZE_NAMES)[number];
export type PaneSizes = Partial<Record<PaneSizeName, number>>;

function storePath(): string {
    return path.join(app.getPath("userData"), "pane-sizes.json");
}

function isName(name: unknown): name is PaneSizeName {
    return PANE_SIZE_NAMES.includes(name as PaneSizeName);
}

// Pixels, which the renderer clamps to its own limits; this only keeps out what can't be one
function isSize(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value) && value > 0 && value < 100000;
}

export async function readPaneSizes(): Promise<PaneSizes> {
    try {
        const parsed = JSON.parse(await fs.readFile(storePath(), "utf-8")) as unknown;
        if (typeof parsed !== "object" || parsed === null) return {};
        const sizes: PaneSizes = {};
        for (const [name, value] of Object.entries(parsed)) {
            if (isName(name) && isSize(value)) sizes[name] = value;
        }
        return sizes;
    } catch {
        return {};
    }
}

// Serialized read-modify-write, as ui-state-store.ts's setUiState: the map and the Preview pane
// could be resized close together. Atomic tmp-file + rename as theme-store.ts's writeTheme.
let writeQueue: Promise<void> = Promise.resolve();

export function writePaneSize(name: unknown, value: unknown): Promise<void> {
    if (!isName(name) || !isSize(value)) return writeQueue;
    writeQueue = writeQueue.then(async () => {
        const sizes = await readPaneSizes();
        sizes[name] = Math.round(value);
        const finalPath = storePath();
        const tmpPath = `${finalPath}.tmp-${process.pid}-${Date.now()}`;
        await fs.writeFile(tmpPath, JSON.stringify(sizes));
        await fs.rename(tmpPath, finalPath);
    }).catch(() => {
        // Losing a size just means the pane starts at its default next time
    });
    return writeQueue;
}
