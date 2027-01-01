import { ipcMain, type IpcMainInvokeEvent, type WebContents } from "electron";
import { readLocalGame, readGameResource, type LocalGame } from "../local-game-files";

// The local game each player window was opened to play (#3368), set by ipc/player.ts's
// player:openWindow. Backs player-preload.ts's window.electronLocalGame: the window gets its
// game, and the files beside it, from main, so it keeps them whatever happens to the editor page
// that opened it.
const games = new WeakMap<WebContents, LocalGame>();

// Only the page main loads into the window has the game, and the same page reloaded, which is how
// the player restarts a game with its own JavaScript (wasm-player.js's restartInFreshPage). Once
// another page has loaded in it (a game can send its window to another player page), no page gets it.
export function setLocalGame(contents: WebContents, game: LocalGame, openedUrl: string): void {
    games.set(contents, game);
    contents.on("did-navigate", (_event, url) => {
        // A link to #somewhere in the game's text changes the address of the same page.
        if (url.split("#")[0] !== openedUrl) games.delete(contents);
    });
}

// The game of the window whose page sent this call, if it's the window's own page and not a frame
// in it (the preload never runs in frames) or a page that has since gone.
function gameOf(event: IpcMainInvokeEvent): LocalGame | null {
    if (!event.senderFrame || event.senderFrame.parent !== null) return null;
    return games.get(event.sender) ?? null;
}

export function registerLocalGameHandlers(): void {
    ipcMain.handle("localgame:get", async (event) => {
        const game = gameOf(event);
        return game ? readLocalGame(game) : null;
    });
    ipcMain.handle("localgame:getResource", async (event, name: unknown) => {
        const game = gameOf(event);
        return game ? readGameResource(game, name) : null;
    });
}
