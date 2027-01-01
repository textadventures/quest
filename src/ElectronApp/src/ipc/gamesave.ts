import { ipcMain, type IpcMainInvokeEvent, type WebContents } from "electron";
import { listSaves, saveGame, loadGame, deleteSaveSlot, renameSaveSlot, moveSaveSlot, isValidSlotIndex } from "../save-store";
import { SaveScopes } from "../save-scope";

// The player window runs the game's own JavaScript, which can call the bridge
// with any value, so check the slot index before it gets near a file path
// (save-store.ts's blobPath checks again).
function checkSlotIndex(slotIndex: unknown): number {
    if (!isValidSlotIndex(slotIndex)) {
        throw new Error("Invalid save slot index");
    }
    return slotIndex;
}

// Which games' saves each player page may use: see save-scope.ts.
const scopes = new SaveScopes<WebContents>();
const tracked = new WeakSet<WebContents>();

function sameUrl(a: string, b: string): boolean {
    try {
        return new URL(a).href === new URL(b).href;
    } catch {
        return false;
    }
}

// Sets up a player window's saves before its first page loads. openedUrl is
// the page main is about to load into it, which may claim its game's saves.
// Every later page the window loads may only claim the same ones: the player
// reloads the page to restart a game with its own JavaScript, but a game can
// also navigate its window to other player pages, or history.replaceState and
// reload. Every page is locked when openedUrl is null (an editor Preview, which
// never saves).
export function trackSaveScope(contents: WebContents, openedUrl: string | null): void {
    if (tracked.has(contents)) return;
    tracked.add(contents);
    // A Preview's first page may already have loaded by the time it gets here.
    if (openedUrl === null) scopes.lock(contents);
    let opened = false;
    // A main-frame load of a new document (not a history.pushState, which
    // keeps the page and its claim).
    contents.on("did-navigate", (_event, url) => {
        if (openedUrl === null) {
            scopes.lock(contents);
        } else if (!opened && sameUrl(url, openedUrl)) {
            opened = true;
            scopes.reset(contents);
        } else {
            scopes.nextPage(contents);
        }
    });
}

// The window whose page sent this call. Refuses one from a frame inside the
// page (the preload doesn't run in frames, so the player's own code never
// calls from one), and one that arrives after its page has gone: senderFrame
// is null once the frame has navigated away.
function pageOf(event: IpcMainInvokeEvent): WebContents {
    const contents = event.sender;
    if (!tracked.has(contents)) {
        // A window with the player preload that didn't open through
        // trackSaveScope: nothing says which page is its own, so no saves.
        trackSaveScope(contents, null);
    }
    if (!event.senderFrame || event.senderFrame.parent !== null) {
        throw new Error("Saves are only available to the player's own page");
    }
    return contents;
}

function checkGameId(event: IpcMainInvokeEvent, gameId: unknown): string {
    return scopes.check(pageOf(event), gameId);
}

// Backs player-preload.ts's window.electronGameSaves — the player window's
// own bridge (like window.electronTranscripts, registering here doesn't by
// itself expose these to any window; only what a preload bridges via
// contextBridge does — see player-preload.ts's comment).
export function registerGameSaveHandlers(): void {
    ipcMain.handle("gamesave:claim", async (event, gameIds: unknown) => scopes.claim(pageOf(event), gameIds));

    ipcMain.handle("gamesave:list", async (event, gameId: string) => listSaves(checkGameId(event, gameId)));

    ipcMain.handle(
        "gamesave:save",
        async (
            event,
            gameId: string,
            slotIndex: number,
            data: Uint8Array,
            name: string | null,
            chromeStrings?: Record<string, string> | null,
            location?: string | null,
        ) => saveGame(checkGameId(event, gameId), checkSlotIndex(slotIndex), data, name, chromeStrings, location),
    );

    ipcMain.handle("gamesave:rename", async (event, gameId: string, slotIndex: number, name: string | null) =>
        renameSaveSlot(checkGameId(event, gameId), checkSlotIndex(slotIndex), name),
    );

    ipcMain.handle("gamesave:load", async (event, gameId: string, slotIndex: number) =>
        loadGame(checkGameId(event, gameId), checkSlotIndex(slotIndex)),
    );

    ipcMain.handle("gamesave:delete", async (event, gameId: string, slotIndex: number) =>
        deleteSaveSlot(checkGameId(event, gameId), checkSlotIndex(slotIndex)),
    );

    // Both games must be ones the page claimed: the player moves saves from the
    // file name it claimed to its game's own key.
    ipcMain.handle(
        "gamesave:move",
        async (event, fromGameId: string, fromSlotIndex: number, toGameId: string, toSlotIndex: number) =>
            moveSaveSlot(checkGameId(event, fromGameId), checkSlotIndex(fromSlotIndex), checkGameId(event, toGameId), checkSlotIndex(toSlotIndex)),
    );
}
