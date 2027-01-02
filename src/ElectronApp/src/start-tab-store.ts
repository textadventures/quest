import { app } from "electron";
import { promises as fs } from "node:fs";
import path from "node:path";

// Which home tab the desktop app opens on: Play (the default) or Create
// (issue #3018). Desktop-only: in a browser, people can bookmark whichever
// tab they want. Kept in memory once loaded, because initialUrlPath in
// main.ts needs it synchronously when a window is created; persisted to a
// userData file for the same reason as theme-store.ts.
export type StartTab = "play" | "create";

let current: StartTab = "play";

function storePath(): string {
    return path.join(app.getPath("userData"), "start-tab.json");
}

function isStartTab(value: unknown): value is StartTab {
    return value === "play" || value === "create";
}

// Missing file (first run) or corrupt JSON leaves the default.
export async function loadStartTab(): Promise<void> {
    try {
        const parsed = JSON.parse(await fs.readFile(storePath(), "utf-8")) as unknown;
        const tab = typeof parsed === "object" && parsed !== null ? (parsed as { tab?: unknown }).tab : undefined;
        if (isStartTab(tab)) current = tab;
    } catch {
        // Keep the default.
    }
}

export function getStartTab(): StartTab {
    return current;
}

// The route a window opens on when it isn't opening a file.
export function startTabRoute(): string {
    return current === "create" ? "/open" : "/";
}

// Same atomic tmp-file + rename as theme-store.ts's writeTheme.
export async function setStartTab(tab: unknown): Promise<void> {
    if (!isStartTab(tab)) return;
    current = tab;
    const finalPath = storePath();
    const tmpPath = `${finalPath}.tmp-${process.pid}-${Date.now()}`;
    await fs.writeFile(tmpPath, JSON.stringify({ tab }));
    await fs.rename(tmpPath, finalPath);
}
