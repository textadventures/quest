import { ipcMain } from "electron";
import { listSaves, saveGame, loadGame, deleteSaveSlot, renameSaveSlot, moveSaveSlot, isValidSlotIndex } from "../save-store";

// The player window runs the game's own JavaScript, which can call the bridge
// with any value, so check the slot index before it gets near a file path
// (save-store.ts's blobPath checks again).
function checkSlotIndex(slotIndex: unknown): number {
    if (!isValidSlotIndex(slotIndex)) {
        throw new Error("Invalid save slot index");
    }
    return slotIndex;
}

// Backs player-preload.ts's window.electronGameSaves — the player window's
// own bridge (like window.electronTranscripts, registering here doesn't by
// itself expose these to any window; only what a preload bridges via
// contextBridge does — see player-preload.ts's comment).
export function registerGameSaveHandlers(): void {
    ipcMain.handle("gamesave:list", async (_event, gameId: string) => listSaves(gameId));

    ipcMain.handle(
        "gamesave:save",
        async (
            _event,
            gameId: string,
            slotIndex: number,
            data: Uint8Array,
            name: string | null,
            chromeStrings?: Record<string, string> | null,
            location?: string | null,
        ) => saveGame(gameId, checkSlotIndex(slotIndex), data, name, chromeStrings, location),
    );

    ipcMain.handle("gamesave:rename", async (_event, gameId: string, slotIndex: number, name: string | null) =>
        renameSaveSlot(gameId, checkSlotIndex(slotIndex), name),
    );

    ipcMain.handle("gamesave:load", async (_event, gameId: string, slotIndex: number) => loadGame(gameId, checkSlotIndex(slotIndex)));

    ipcMain.handle("gamesave:delete", async (_event, gameId: string, slotIndex: number) => deleteSaveSlot(gameId, checkSlotIndex(slotIndex)));

    ipcMain.handle(
        "gamesave:move",
        async (_event, fromGameId: string, fromSlotIndex: number, toGameId: string, toSlotIndex: number) =>
            moveSaveSlot(fromGameId, checkSlotIndex(fromSlotIndex), toGameId, checkSlotIndex(toSlotIndex)),
    );
}
