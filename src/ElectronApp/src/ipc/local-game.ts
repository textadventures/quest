import { ipcMain, type IpcMainInvokeEvent, type WebContents } from "electron";
import { readLocalGame, readGameResource, type LocalGame } from "../local-game-files";

// The local game each player window was opened to play (#3368), set by ipc/player.ts's
// player:openWindow. Backs player-preload.ts's window.electronLocalGame: the window gets its
// game, and the files beside it, from main, so it keeps them whatever happens to the editor page
// that opened it.
const games = new WeakMap<WebContents, LocalGame>();

// Only the page main loads into the window has the game: a later page in it (a game can send its
// window to another player page) gets nothing, as with saves (save-scope.ts).
export function setLocalGame(contents: WebContents, game: LocalGame, openedUrl: string): void {
    games.set(contents, game);
    let opened = false;
    contents.on("did-navigate", (_event, url) => {
        if (!opened && url === openedUrl) {
            opened = true;
        } else {
            games.delete(contents);
        }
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
