import { app } from "electron";
import { promises as fs } from "node:fs";
import path from "node:path";

// Where the editor's map docks: beside the properties or above their tabs. Persisted
// separately from AppShell's own localStorage-based store (src/AppShell/src/lib/map-dock-store.ts)
// for the same reason as theme-store.ts: static-server.ts's ephemeral port means localStorage
// set in one session is invisible in the next.
export type MapDock = "side" | "top";

function storePath(): string {
    return path.join(app.getPath("userData"), "map-dock.json");
}

export async function readMapDock(): Promise<MapDock | null> {
    try {
        const text = await fs.readFile(storePath(), "utf-8");
        const parsed = JSON.parse(text) as unknown;
        const dock = typeof parsed === "object" && parsed !== null ? (parsed as { dock?: unknown }).dock : null;
        return dock === "side" || dock === "top" ? dock : null;
    } catch {
        return null;
    }
}

// Same atomic tmp-file + rename as theme-store.ts's writeTheme.
export async function writeMapDock(dock: MapDock): Promise<void> {
    if (dock !== "side" && dock !== "top") return;
    const finalPath = storePath();
    const tmpPath = `${finalPath}.tmp-${process.pid}-${Date.now()}`;
    await fs.writeFile(tmpPath, JSON.stringify({ dock }));
    await fs.rename(tmpPath, finalPath);
}
