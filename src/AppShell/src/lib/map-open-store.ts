import { isElectron } from "./runtime";
import { localStorageOrNull } from "./web-storage";
import { buildScene, type MapData } from "./map";

// Whether the editor's map (MapPanel) is open when a game is opened. Each game remembers whether
// its author last had the map open or closed. The first time a game is opened, it opens with the
// map when players see one (game.gridmap), or when its map has no overlaps or exits that disagree
// with it, as a new game's has, and that's remembered from then on. Many older games' exits don't
// agree with a grid, and those open without it, rather than with a map full of warnings.
//
// Stored per game like the tree's state (tree-state.ts): in localStorage, or in Electron's
// ui-state file, whose entries are keyed by gameid and hold a list of strings, under "map:" and
// the gameid there, holding "open" or "closed".
const STORAGE_KEY_PREFIX = "questviva-map-open-";
const ELECTRON_KEY_PREFIX = "map:";

export async function loadMapOpen(gameId: string): Promise<boolean | null> {
    let value: unknown;
    if (isElectron()) {
        try {
            value = (await window.electronApp!.uiState.get())[ELECTRON_KEY_PREFIX + gameId]?.[0];
        } catch {
            return null;
        }
    } else {
        try {
            value = localStorageOrNull()?.getItem(STORAGE_KEY_PREFIX + gameId);
        } catch {
            return null;
        }
    }
    return value === "open" ? true : value === "closed" ? false : null;
}

export function saveMapOpen(gameId: string, open: boolean): void {
    const value = open ? "open" : "closed";
    if (isElectron()) {
        try {
            void window.electronApp!.uiState.set(ELECTRON_KEY_PREFIX + gameId, [value]).catch(() => {
                // Losing it just means the game opens with the map as it would by default
            });
        } catch {
            // As above
        }
        return;
    }
    try {
        localStorageOrNull()?.setItem(STORAGE_KEY_PREFIX + gameId, value);
    } catch {
        // Storage can be unavailable (private browsing, quota): as above
    }
}

/** Whether a game with nothing remembered opens with the map. */
export function mapOpenByDefault(data: MapData | null): boolean {
    if (!data || data.rooms.length === 0) return false;
    if (data.showToPlayers) return true;
    const scene = buildScene(data);
    return scene.overlapping.length === 0 && scene.conflicts.length === 0 && scene.mismatchedPairs.length === 0;
}
