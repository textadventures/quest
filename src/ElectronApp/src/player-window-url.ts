// The page a new player window opens (ipc/player.ts's player:openWindow).
// Kept free of any electron import so test/player-window-url.test.ts can run
// it under plain node.
import path from "node:path";

export interface LocalGame {
    dirPath: string;
    filename: string;
}

// A request to play a local game, from the editor page (trusted): an absolute folder, and a file
// name in it with no path of its own. Null for anything else. A game at the root of a Windows
// drive comes with the folder "E:" (the editor's dirname), which is the drive's current folder
// rather than its root, so it becomes "E:\\". pathModule is for the tests, which check Windows
// paths on any machine.
export function parseLocalGame(value: unknown, pathModule: path.PlatformPath = path): LocalGame | null {
    const v = value as Partial<LocalGame> | null | undefined;
    if (!v || typeof v.dirPath !== "string" || typeof v.filename !== "string") return null;
    const dirPath = pathModule.sep === "\\" && /^[A-Za-z]:$/.test(v.dirPath) ? v.dirPath + "\\" : v.dirPath;
    if (!pathModule.isAbsolute(dirPath) || v.filename === "" || v.filename !== pathModule.basename(v.filename)) return null;
    if (v.filename === "." || v.filename === "..") return null;
    return { dirPath, filename: v.filename };
}

export interface PlayerWindowRequest {
    // A catalog game (textadventures.co.uk id).
    id?: string;
    // A locally opened game: its folder and file name. Main hands the window
    // the game and the files beside it itself (ipc/local-game.ts, #3368), so
    // nothing else on the origin takes part. See wasm-player.js's
    // `source=local` boot branch.
    local?: { dirPath: string; filename: string };
}

// Null for a request that names neither.
export function playerWindowUrl(origin: string, request: unknown): string | null {
    const req = (request ?? {}) as PlayerWindowRequest;
    if (typeof req.id === "string" && req.id !== "") {
        return `${origin}/player/?id=${encodeURIComponent(req.id)}`;
    }
    if (parseLocalGame(req.local)) {
        return `${origin}/player/?source=local`;
    }
    return null;
}
