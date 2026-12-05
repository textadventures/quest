import { contextBridge, ipcRenderer } from "electron";

// The one preload for player windows (see ipc/player.ts's player:openWindow
// handler and main.ts's Preview popup override, both of which point their
// webPreferences.preload here) — the only IPC surface ever exposed to a
// window that runs untrusted, game-supplied <javascript> resources via eval
// (see ipc/player.ts's existing comment on why these windows otherwise get
// no preload at all). Electron only allows one preload script per window, so
// both bridges this untrusted context needs — transcripts and game saves —
// live in this single file rather than one each (and the player's settings).
//
// electronTranscripts.append: writes a chunk of text to the game's own named
// transcript. transcript-store.ts always escapes `name` into a single path
// segment before touching disk, so a game can't traverse outside
// userData/transcripts or reach another transcript beyond appending to
// whichever one it names. electronTranscripts.any: whether any transcript
// is kept, so the player's toolbar can offer the viewer (wasm-player.js's
// updateTranscriptsButton) - a yes or no, which tells a game nothing of what
// they hold.
//
// electronGameSaves: save/list/load/rename/delete/move, keyed by [gameId, slotIndex]
// exactly like the IndexedDB store this replaces (see save-store.ts). claim
// says which games' saves the page uses: the player's own startGame calls it
// once, before any game script can run, and main refuses a second claim and
// any call for a game the claim doesn't name (save-scope.ts). So a game can
// only touch its own save slots, not another game's (#3268).
//
// electronPlayerSettings: the player's light or dark choice, shared by every game, which a
// browser keeps in localStorage (v2's scheme.ts). Main only stores or returns one of its three
// values (player-settings-store.ts), so a game can do no more than change it.
//
// Neither bridge exposes list/read/delete for transcripts, or any operation
// on another game's saves — those stay on transcript-viewer-preload.ts's
// separate, trusted-content-only bridge (there's no equivalent save-browsing
// UI outside the player window itself, so no second bridge is needed there).
contextBridge.exposeInMainWorld("electronTranscripts", {
    append: (name: string, data: string): Promise<void> => ipcRenderer.invoke("transcript:append", name, data),
    any: (): Promise<boolean> => ipcRenderer.invoke("transcript:any"),
});

contextBridge.exposeInMainWorld("electronGameSaves", {
    claim: (gameIds: string[]): Promise<void> => ipcRenderer.invoke("gamesave:claim", gameIds),
    list: (
        gameId: string,
    ): Promise<
        {
            slotIndex: number;
            name: string | null;
            timestamp: number | null;
            chromeStrings: Record<string, string> | null;
            location?: string | null;
        }[]
    > =>
        ipcRenderer.invoke("gamesave:list", gameId),
    save: (
        gameId: string,
        slotIndex: number,
        data: Uint8Array,
        name: string | null,
        chromeStrings?: Record<string, string> | null,
        location?: string | null,
    ): Promise<void> => ipcRenderer.invoke("gamesave:save", gameId, slotIndex, data, name, chromeStrings, location),
    rename: (gameId: string, slotIndex: number, name: string | null): Promise<void> =>
        ipcRenderer.invoke("gamesave:rename", gameId, slotIndex, name),
    load: (gameId: string, slotIndex: number): Promise<Uint8Array | null> =>
        ipcRenderer.invoke("gamesave:load", gameId, slotIndex),
    delete: (gameId: string, slotIndex: number): Promise<void> => ipcRenderer.invoke("gamesave:delete", gameId, slotIndex),
    move: (fromGameId: string, fromSlotIndex: number, toGameId: string, toSlotIndex: number): Promise<void> =>
        ipcRenderer.invoke("gamesave:move", fromGameId, fromSlotIndex, toGameId, toSlotIndex),
});

contextBridge.exposeInMainWorld("electronPlayerSettings", {
    getColourScheme: (): string | null => ipcRenderer.sendSync("playersettings:getColourSchemeSync") as string | null,
    setColourScheme: (value: string): Promise<void> => ipcRenderer.invoke("playersettings:setColourScheme", value),
});
