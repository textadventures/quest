import { writable } from "svelte/store";
import { isElectron } from "./runtime";
import { localStorageOrNull } from "./web-storage";

// Where the editor's map (MapPanel) docks on a wide window: beside the properties ("side"), or
// above their tabs, spanning the properties column ("top"), which suits long, flat maps. On a
// narrow window the map is a view of its own either way.
export type MapDock = "side" | "top";

export const mapDock = writable<MapDock>("side");

const STORAGE_KEY = "questviva-map-dock";

function parse(value: unknown): MapDock | null {
    return value === "side" || value === "top" ? value : null;
}

// Electron's static server binds to a random port every launch (see theme-store.ts), so
// localStorage (origin-scoped) never survives that — persist to a userData file via IPC there.
async function readStoredMapDock(): Promise<MapDock | null> {
    if (isElectron()) {
        try {
            return parse(await window.electronApp!.mapDock.get());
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

async function writeStoredMapDock(value: MapDock): Promise<void> {
    if (isElectron()) {
        try {
            await window.electronApp!.mapDock.set(value);
        } catch {
            // Losing the preference just puts the map back beside the properties next time.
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

// Called once from +layout.svelte's onMount, alongside initDefaultCodeView.
export async function initMapDock(): Promise<void> {
    const stored = await readStoredMapDock();
    if (stored !== null) mapDock.set(stored);
}

export function setMapDock(value: MapDock): void {
    mapDock.set(value);
    void writeStoredMapDock(value);
}
