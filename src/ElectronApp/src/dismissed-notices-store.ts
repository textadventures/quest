import { app } from "electron";
import { promises as fs } from "node:fs";
import path from "node:path";

// The one-off editor notices the user has dismissed for good, by id (AppShell's
// dismissed-notices.ts). Persisted separately from AppShell's own localStorage,
// same rationale as update-dismiss-store.ts: static-server.ts's origin isn't
// guaranteed to stay the same across restarts, so localStorage set in one
// session can be invisible in the next.
function storePath(): string {
    return path.join(app.getPath("userData"), "dismissed-notices.json");
}

export async function readDismissedNotices(): Promise<string[]> {
    try {
        const text = await fs.readFile(storePath(), "utf-8");
        const parsed = JSON.parse(text) as unknown;
        return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
    } catch {
        return [];
    }
}

// Same atomic tmp-file + rename as theme-store.ts's writeTheme.
export async function addDismissedNotice(id: string): Promise<void> {
    if (typeof id !== "string" || id.length === 0) return;
    const ids = await readDismissedNotices();
    if (ids.includes(id)) return;
    const finalPath = storePath();
    const tmpPath = `${finalPath}.tmp-${process.pid}-${Date.now()}`;
    await fs.writeFile(tmpPath, JSON.stringify([...ids, id]));
    await fs.rename(tmpPath, finalPath);
}
