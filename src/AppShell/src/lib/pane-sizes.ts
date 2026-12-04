import { isElectron } from "./runtime";
import { localStorageOrNull } from "./web-storage";

// The sizes the editor's panes were dragged to (routes/edit/+page.svelte): the map's height above
// the properties' tabs, the Preview pane's width, and the Debugger panel's height. In a browser they're in localStorage. In
// Electron the page's origin changes every launch (static-server.ts's ephemeral port, see
// theme-store.ts), so they're in a userData file instead, through IPC (ElectronApp's
// pane-sizes-store.ts).
export type PaneSizeName = "mapHeight" | "previewWidth" | "debuggerHeight";

const STORAGE_KEYS: Record<PaneSizeName, string> = {
    mapHeight: "questviva-map-height",
    previewWidth: "questviva-preview-width",
    debuggerHeight: "questviva-debugger-height",
};

/** The size a pane was left at in this browser, or null. Always null in Electron: see loadPaneSize. */
export function storedPaneSize(name: PaneSizeName): number | null {
    if (isElectron()) return null;
    try {
        const value = Number(localStorageOrNull()?.getItem(STORAGE_KEYS[name]));
        return value > 0 ? value : null;
    } catch {
        return null;
    }
}

/** In Electron, the size a pane was left at, which takes a moment to ask for. Null in a browser. */
export async function loadPaneSize(name: PaneSizeName): Promise<number | null> {
    if (!isElectron()) return null;
    try {
        return (await window.electronApp!.paneSizes.get())[name] ?? null;
    } catch {
        return null;
    }
}

export function savePaneSize(name: PaneSizeName, value: number): void {
    if (isElectron()) {
        try {
            void window.electronApp!.paneSizes.set(name, value).catch(() => {
                // Losing it just means the pane starts at its default next time
            });
        } catch {
            // As above
        }
        return;
    }
    try {
        localStorageOrNull()?.setItem(STORAGE_KEYS[name], String(value));
    } catch {
        // Storage can be unavailable (private browsing, quota): the size lasts for this page
    }
}
