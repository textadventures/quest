import { app } from "electron";
import { promises as fs } from "node:fs";
import path from "node:path";

// Where the editor's Preview button opens the game: in the Preview pane or in a window of its
// own. Persisted separately from AppShell's own localStorage-based store
// (src/AppShell/src/lib/preview-target-store.ts) for the same reason as theme-store.ts:
// static-server.ts's ephemeral port means localStorage set in one session is invisible in the next.
export type PreviewTarget = "pane" | "tab";

function storePath(): string {
    return path.join(app.getPath("userData"), "preview-target.json");
}

export async function readPreviewTarget(): Promise<PreviewTarget | null> {
    try {
        const text = await fs.readFile(storePath(), "utf-8");
        const parsed = JSON.parse(text) as unknown;
        const target = typeof parsed === "object" && parsed !== null ? (parsed as { target?: unknown }).target : null;
        return target === "pane" || target === "tab" ? target : null;
    } catch {
        return null;
    }
}

// Same atomic tmp-file + rename as theme-store.ts's writeTheme.
export async function writePreviewTarget(target: PreviewTarget): Promise<void> {
    if (target !== "pane" && target !== "tab") return;
    const finalPath = storePath();
    const tmpPath = `${finalPath}.tmp-${process.pid}-${Date.now()}`;
    await fs.writeFile(tmpPath, JSON.stringify({ target }));
    await fs.rename(tmpPath, finalPath);
}
