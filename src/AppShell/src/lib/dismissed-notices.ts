import { isElectron } from "./runtime";
import { localStorageOrNull } from "./web-storage";

// One-off notices the user has dismissed for good, by id (e.g. "gamebook-squiffy").
// Electron persists them to a userData file over IPC rather than localStorage: its
// static server binds to a random port each launch, so localStorage (origin-scoped)
// doesn't survive a relaunch — see ElectronApp's dismissed-notices-store.ts.
const STORAGE_KEY = "questviva-dismissed-notices";

function readLocal(): string[] {
    try {
        const parsed = JSON.parse(localStorageOrNull()?.getItem(STORAGE_KEY) ?? "[]") as unknown;
        return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
    } catch {
        return [];
    }
}

export async function isNoticeDismissed(id: string): Promise<boolean> {
    if (isElectron()) {
        try {
            return (await window.electronApp!.dismissedNotices.get()).includes(id);
        } catch {
            return false;
        }
    }
    return readLocal().includes(id);
}

export async function dismissNotice(id: string): Promise<void> {
    if (isElectron()) {
        try {
            await window.electronApp!.dismissedNotices.add(id);
        } catch {
            // Losing it just means the notice comes back next time, not fatal.
        }
        return;
    }
    const ids = readLocal();
    if (ids.includes(id)) return;
    try {
        localStorageOrNull()?.setItem(STORAGE_KEY, JSON.stringify([...ids, id]));
    } catch {
        // Storage full or blocked — the notice just comes back next time.
    }
}
