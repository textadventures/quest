// The page a new player window opens (ipc/player.ts's player:openWindow).
// Kept free of any electron import so test/player-window-url.test.ts can run
// it under plain node.
import path from "node:path";

export interface LocalGame {
    dirPath: string;
    filename: string;
}

// A request to play a local game, from the editor page (trusted): an absolute folder, and a file
// name in it with no path of its own. Null for anything else.
export function parseLocalGame(value: unknown): LocalGame | null {
    const v = value as Partial<LocalGame> | null | undefined;
    if (!v || typeof v.dirPath !== "string" || typeof v.filename !== "string") return null;
    if (!path.isAbsolute(v.dirPath) || v.filename === "" || v.filename !== path.basename(v.filename)) return null;
    if (v.filename === "." || v.filename === "..") return null;
    return { dirPath: v.dirPath, filename: v.filename };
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
