import { app } from "electron";
import { promises as fs } from "node:fs";
import path from "node:path";

// Mirrors the [gameId, slotIndex] keying GameSaver's IndexedDB store used
// (playercore.js) — one directory per game under userData/saves, holding a
// small JSON manifest (name/timestamp per slot, cheap to read-modify-write —
// see recent-games.ts, which this queuing/atomic-write approach copies) plus
// one binary file per slot (never round-tripped through JSON/base64 — see
// the WasmPlayer save-perf work this migration inherits that concern from).
export interface SaveSlot {
    slotIndex: number;
    name: string | null;
    timestamp: number | null;
    // Snapshot of the game's own translated chrome strings at the moment it
    // was saved (see ChromeStrings.Resolve in PlayerCore) — lets the boot-time
    // "Continue your game?" prompt show the right language next session,
    // before anything is parsed into a WorldModel. Absent on saves made
    // before this field existed, and on non-Electron (IndexedDB) saves — both
    // fall back to English, no version/schema handling needed.
    chromeStrings?: Record<string, string> | null;
    // Where the player was when they saved (the game's location bar text). Absent on older saves.
    location?: string | null;
}

const MANIFEST_FILE = "manifest.json";

// Same single-path-segment escaping as transcript-store.ts's filenameFor —
// a game's id (its "ifid:<gameid>", its file name, or its textadventures.co.uk
// id — see "Save key" in wasm-player.js) is untrusted
// input, and this keeps it from ever landing outside userData/saves.
function gameDirName(gameId: string): string {
    return encodeURIComponent(gameId);
}

function gameDir(gameId: string): string {
    const dirName = gameDirName(gameId);
    // encodeURIComponent leaves "." and ".." as they are, and either would
    // name the saves folder itself or its parent rather than a folder in it.
    if (typeof gameId !== "string" || dirName === "" || dirName === "." || dirName === "..") {
        throw new Error(`Invalid game id for saves: ${String(gameId)}`);
    }
    return path.join(app.getPath("userData"), "saves", dirName);
}

function manifestPath(gameId: string): string {
    return path.join(gameDir(gameId), MANIFEST_FILE);
}

// slotIndex reaches here from the player window's electronGameSaves bridge,
// which game JavaScript can call directly with any value, so it is untrusted
// input like gameId above. Only a non-negative safe integer names a slot; a
// string such as "../../x" would otherwise let path.join leave the saves
// folder and read or write any .bin file on disk.
export function isValidSlotIndex(slotIndex: unknown): slotIndex is number {
    return Number.isSafeInteger(slotIndex) && (slotIndex as number) >= 0;
}

function assertValidSlotIndex(slotIndex: unknown): asserts slotIndex is number {
    if (!isValidSlotIndex(slotIndex)) {
        throw new Error(`Invalid save slot index: ${String(slotIndex)}`);
    }
}

function blobPath(gameId: string, slotIndex: number): string {
    assertValidSlotIndex(slotIndex);
    const dir = gameDir(gameId);
    const filePath = path.join(dir, `${slotIndex}.bin`);
    // Second check, in case the validation above is ever loosened.
    if (path.dirname(filePath) !== dir) {
        throw new Error(`Save slot path escapes the game's save folder: ${filePath}`);
    }
    return filePath;
}

async function readManifest(gameId: string): Promise<SaveSlot[]> {
    try {
        const text = await fs.readFile(manifestPath(gameId), "utf-8");
        const parsed = JSON.parse(text) as unknown;
        // Drop any slot that isn't a plain slot index (one written before
        // slot indexes were checked), so it can't block new saves.
        return Array.isArray(parsed) ? (parsed as SaveSlot[]).filter((s) => isValidSlotIndex(s?.slotIndex)) : [];
    } catch {
        return [];
    }
}

// Same atomic tmp-file + rename as recent-games.ts's writeAll, for the same
// reason (no reader ever observes a torn manifest write).
async function writeManifest(gameId: string, slots: SaveSlot[]): Promise<void> {
    const finalPath = manifestPath(gameId);
    const tmpPath = `${finalPath}.tmp-${process.pid}-${Date.now()}`;
    await fs.writeFile(tmpPath, JSON.stringify(slots));
    await fs.rename(tmpPath, finalPath);
}

// Keyed by gameId (encoded) — every read/write below for a given game is
// chained onto this so a save/delete never races another for the same game,
// while different games never wait on each other. Same shape as
// recent-games.ts's per-kind writeQueues / transcript-store.ts's per-file one.
const writeQueues = new Map<string, Promise<unknown>>();

function enqueue<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = writeQueues.get(key) ?? Promise.resolve();
    const next = previous.then(task, task);
    writeQueues.set(key, next.catch(() => undefined));
    return next;
}

export function listSaves(gameId: string): Promise<SaveSlot[]> {
    return enqueue(gameDirName(gameId), () => readManifest(gameId));
}

export function saveGame(
    gameId: string,
    slotIndex: number,
    data: Uint8Array,
    name: string | null,
    chromeStrings?: Record<string, string> | null,
    location?: string | null,
): Promise<void> {
    return enqueue(gameDirName(gameId), async () => {
        await fs.mkdir(gameDir(gameId), { recursive: true });
        await fs.writeFile(blobPath(gameId, slotIndex), data);
        const slots = await readManifest(gameId);
        const remaining = slots.filter((s) => s.slotIndex !== slotIndex);
        remaining.push({ slotIndex, name, timestamp: Date.now(), chromeStrings: chromeStrings ?? null, location: location ?? null });
        await writeManifest(gameId, remaining);
    });
}

export function renameSaveSlot(gameId: string, slotIndex: number, name: string | null): Promise<void> {
    return enqueue(gameDirName(gameId), async () => {
        const slots = await readManifest(gameId);
        const slot = slots.find((s) => s.slotIndex === slotIndex);
        if (!slot) return;
        slot.name = name;
        await writeManifest(gameId, slots);
    });
}

export function loadGame(gameId: string, slotIndex: number): Promise<Uint8Array | null> {
    return enqueue(gameDirName(gameId), async () => {
        try {
            return await fs.readFile(blobPath(gameId, slotIndex));
        } catch {
            return null;
        }
    });
}

export function deleteSaveSlot(gameId: string, slotIndex: number): Promise<void> {
    return enqueue(gameDirName(gameId), async () => {
        try {
            await fs.unlink(blobPath(gameId, slotIndex));
        } catch {
            // Already gone — fine.
        }
        const slots = (await readManifest(gameId)).filter((s) => s.slotIndex !== slotIndex);
        await writeManifest(gameId, slots);
    });
}

// Moves a save to another game id and slot, keeping its name, time, location
// and chrome strings: how WasmPlayer moves saves kept under a game's file name
// to its IFID (#3247). Queued on the destination's queue; the source's slot is
// removed through its own queue afterwards, by deleteSaveSlot.
export async function moveSaveSlot(
    fromGameId: string,
    fromSlotIndex: number,
    toGameId: string,
    toSlotIndex: number,
): Promise<void> {
    const slot = (await listSaves(fromGameId)).find((s) => s.slotIndex === fromSlotIndex);
    const data = await loadGame(fromGameId, fromSlotIndex);
    if (!slot || !data) return;
    await enqueue(gameDirName(toGameId), async () => {
        await fs.mkdir(gameDir(toGameId), { recursive: true });
        await fs.writeFile(blobPath(toGameId, toSlotIndex), data);
        const slots = (await readManifest(toGameId)).filter((s) => s.slotIndex !== toSlotIndex);
        slots.push({ ...slot, slotIndex: toSlotIndex });
        await writeManifest(toGameId, slots);
    });
    await deleteSaveSlot(fromGameId, fromSlotIndex);
}
