import { writable } from "svelte/store";
import { isElectron } from "./runtime";
import { localStorageOrNull } from "./web-storage";

// Where the toolbar's Preview button opens the game: in the Preview pane beside the properties
// ("pane"), or in a tab of its own (a window in Electron, "tab"). It's whichever was used last
// (#3402): opening the Preview the other way, from the button's menu or the pane's own Open in new
// tab, makes that the button's choice from then on. A build without the pane always opens a tab.
export type PreviewTarget = "pane" | "tab";

export const previewTarget = writable<PreviewTarget>("pane");

const STORAGE_KEY = "questviva-preview-target";

function parse(value: unknown): PreviewTarget | null {
    return value === "pane" || value === "tab" ? value : null;
}

// Electron's static server binds to a random port every launch (see theme-store.ts), so
// localStorage (origin-scoped) never survives that — persist to a userData file via IPC there.
async function readStoredPreviewTarget(): Promise<PreviewTarget | null> {
    if (isElectron()) {
        try {
            return parse(await window.electronApp!.previewTarget.get());
        } catch {
            return null;
        }
    }
    const storage = localStorageOrNull();
    if (!storage) return null;
    try {
        return parse(storage.getItem(STORAGE_KEY));
    } catch {
        return null;
    }
}

async function writeStoredPreviewTarget(value: PreviewTarget): Promise<void> {
    if (isElectron()) {
        try {
            await window.electronApp!.previewTarget.set(value);
        } catch {
            // Losing the preference just puts Preview back to the pane next time.
        }
        return;
    }
    const storage = localStorageOrNull();
    if (!storage) return;
    try {
        storage.setItem(STORAGE_KEY, value);
    } catch {
        // Storage can be unavailable (private browsing, quota): same as above.
    }
}

// Called once from +layout.svelte's onMount, alongside initMapDock.
export async function initPreviewTarget(): Promise<void> {
    const stored = await readStoredPreviewTarget();
    if (stored !== null) previewTarget.set(stored);
}

export function setPreviewTarget(value: PreviewTarget): void {
    previewTarget.set(value);
    void writeStoredPreviewTarget(value);
}
