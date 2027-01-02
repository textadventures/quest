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
// up, so they are untrusted. As the editor's ElectronFileAdapter.resolve does, a name is always
// read from the game's folder (so "/images/pic.png" is images/pic.png there), and one that climbs
// out of it with ".." is refused; so is one with a drive letter, which Windows would read from
// that drive. pathModule is for the tests, which check Windows paths on any machine.
export function resolveInGameFolder(dirPath: string, name: unknown, pathModule: path.PlatformPath = path): string | null {
    if (typeof name !== "string" || name.includes("\0")) return null;
    const segments: string[] = [];
    for (const part of name.replace(/\\/g, "/").split("/")) {
        if (part === "" || part === ".") continue;
        if (part === "..") {
            // Climbing above the game's folder, even at a drive's root where Windows would stop.
            if (segments.length === 0) return null;
            segments.pop();
            continue;
        }
        segments.push(part);
    }
    if (segments.length === 0 || /^[A-Za-z]:/.test(segments[0])) return null;
    const root = pathModule.resolve(dirPath);
    const resolved = pathModule.join(root, ...segments);
    // A drive or filesystem root already ends in the separator.
    const prefix = root.endsWith(pathModule.sep) ? root : root + pathModule.sep;
    if (!resolved.startsWith(prefix)) return null;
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
    return lower.endsWith(".aslx") || lower.endsWith(".xml") || lower.endsWith(".lib") || lower.endsWith(".qlb");
}

// The game's bytes, and every other .aslx/.xml beside it, which an <include ref> of the game may
// name (as the editor's ElectronFileAdapter.listLibraryCandidates finds them), and every .lib/.qlb,
// which a Quest 4 game's !include may name.
export async function readLocalGame(game: LocalGame): Promise<{ bytes: Uint8Array; filename: string; adjacentFiles: Record<string, Uint8Array> }> {
    const bytes = await fs.readFile(path.join(game.dirPath, game.filename));
    const adjacentFiles: Record<string, Uint8Array> = {};
    for (const entry of await fs.readdir(game.dirPath, { withFileTypes: true })) {
        if (!entry.isFile() || !isLibraryFilename(entry.name) || entry.name === game.filename) continue;
        try {
            adjacentFiles[entry.name] = await fs.readFile(path.join(game.dirPath, entry.name));
        } catch {
            // One that can't be read is left out, as the editor's adapter leaves it: the game
            // only fails if it includes that file.
        }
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
