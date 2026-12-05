// Reads a locally opened game, and the files beside it, for its player window (#3368). Main
// serves these to the window itself (ipc/local-game.ts, through player-preload.ts's
// electronLocalGame), so the window no longer depends on the editor page that opened it: closing
// or reloading that page used to cut an open game off from its pictures, sounds and scripts.
//
// Kept free of any electron import so test/local-game-files.test.ts can run it under plain node.
import { promises as fs } from "node:fs";
import path from "node:path";
import type { LocalGame } from "./player-window-url";

export type { LocalGame };

// The file a game names, inside its folder, or null if the name would leave it. Names come from
// the game's own <javascript>, picture and sound references, which the game's script can make
// up, so they are untrusted: an absolute path, or one that climbs out with "..", is refused.
export function resolveInGameFolder(dirPath: string, name: unknown): string | null {
    if (typeof name !== "string" || name === "" || name.includes("\0")) return null;
    const normalised = name.replace(/\\/g, "/");
    if (normalised.startsWith("/") || /^[A-Za-z]:/.test(normalised)) return null;
    const root = path.resolve(dirPath);
    const resolved = path.resolve(root, normalised);
    if (resolved === root || !resolved.startsWith(root + path.sep)) return null;
    return resolved;
}

// Mirrors AppShell's lib/filesystem/mime.ts and PlayerHelper.cs's MimeTypes: a data: URL needs a
// real type, or <audio> and stylesheets refuse it.
const MIME_TYPES: Record<string, string> = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".bmp": "image/bmp",
    ".png": "image/png",
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".js": "application/javascript",
    ".ttf": "application/font-woff",
    ".svg": "image/svg+xml",
    ".css": "text/css",
    ".json": "application/json",
    ".txt": "text/plain",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
};

export function guessMimeType(name: string): string {
    return MIME_TYPES[path.extname(name).toLowerCase()] ?? "";
}

function isLibraryFilename(name: string): boolean {
    const lower = name.toLowerCase();
    return lower.endsWith(".aslx") || lower.endsWith(".xml");
}

// The game's bytes, and every other .aslx/.xml beside it, which an <include ref> of the game may
// name (as the editor's ElectronFileAdapter.listLibraryCandidates finds them).
export async function readLocalGame(game: LocalGame): Promise<{ bytes: Uint8Array; filename: string; adjacentFiles: Record<string, Uint8Array> }> {
    const bytes = await fs.readFile(path.join(game.dirPath, game.filename));
    const adjacentFiles: Record<string, Uint8Array> = {};
    for (const entry of await fs.readdir(game.dirPath, { withFileTypes: true })) {
        if (!entry.isFile() || !isLibraryFilename(entry.name) || entry.name === game.filename) continue;
        adjacentFiles[entry.name] = await fs.readFile(path.join(game.dirPath, entry.name));
    }
    return { bytes, filename: game.filename, adjacentFiles };
}

// One of the game's files, with its type, or null if the name leaves the folder or there's no
// such file.
export async function readGameResource(game: LocalGame, name: unknown): Promise<{ bytes: Uint8Array; type: string } | null> {
    const filePath = resolveInGameFolder(game.dirPath, name);
    if (!filePath) return null;
    try {
        return { bytes: await fs.readFile(filePath), type: guessMimeType(filePath) };
    } catch {
        return null;
    }
}
