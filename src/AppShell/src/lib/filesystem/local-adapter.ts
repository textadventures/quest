import { unzipSync } from "fflate";
import { isJunkAssetName, isLibraryAslxContent, type AssetInfo, type FileAdapter, type SaveAsResult } from "./types";
import { sameBytes, toBytes, type DiskState } from "./disk-state";
import { resolveOpfsDir, removeOpfsFile, removeOpfsDir, writeOpfsFile } from "./opfs-writer";
import { isOpfsTempFile, OPFS_TEMP_SUFFIX, readFileOrSaved } from "./opfs-safe-write";
import { draftNeedsBackup, persistenceSurvivesRestart } from "./backup-info";
import { withDraftWriteLock } from "./draft-lock";

export { backupZipName, draftNeedsBackup, persistenceSurvivesRestart } from "./backup-info";

// Local drafts live in OPFS under games/<gameId>/, alongside the game's own asset
// files and a small meta.json used by the drafts list so it doesn't need to load
// each game through WASM just to show a filename.
const ROOT = ["games"];

interface DraftMeta {
    filename: string;
    lastModified: number;
    // Counts saveFile() calls. The create/import flow's initial write is #1, so
    // this is >1 only once the user has actually made and saved an edit.
    saveCount?: number;
    // When the draft was first edited: its first save after the create/import
    // write. A draft from before this was kept has none, and counts as old
    // enough for the backup reminder (see shouldShowBackupReminder).
    firstEditedAt?: number;
    // Set once the draft has also been edited on a later local day than
    // firstEditedAt, which is when the backup reminder can first show: a game
    // made a few minutes ago to try something out isn't much of a loss.
    editedOnLaterDay?: boolean;
    // When the backup reminder was last resolved (an actual backup, or Remind me
    // later), so it can come back once some time has passed. Lives on the draft
    // itself, not localStorage, so it travels with the draft and disappears
    // along with it on delete. Keeps its old name so drafts saved before the
    // banner became a reminder card keep their state.
    backupBannerResolvedAt?: number;
    // When the draft was last backed up: downloaded with Backup… in the editor or the download
    // button on the Create tab, or imported from a file, which is a copy of it as it was then.
    // Unlike backupBannerResolvedAt, "Remind me later" doesn't set it. The draft has changes no
    // backup has while lastModified is later, or this is unset (see draftNeedsBackup).
    lastBackupAt?: number;
}

function dirPath(gameId: string): string[] {
    return [...ROOT, gameId];
}

// The files in a draft's folder, by name. A save's temporary file (opfs-safe-write.ts) is left
// out, unless the file it was saving isn't there, when it stands in for it: the save was cut off
// after removing the old file, and the temporary one has all of the new one.
async function draftFiles(dir: FileSystemDirectoryHandle): Promise<Map<string, FileSystemFileHandle>> {
    const files = new Map<string, FileSystemFileHandle>();
    const saving = new Map<string, FileSystemFileHandle>();
    for await (const [name, handle] of dir as unknown as AsyncIterable<[string, FileSystemHandle]>) {
        if (handle.kind !== "file") continue;
        if (isOpfsTempFile(name)) saving.set(name.slice(0, -OPFS_TEMP_SUFFIX.length), handle as FileSystemFileHandle);
        else files.set(name, handle as FileSystemFileHandle);
    }
    for (const [name, handle] of saving) {
        if (!files.has(name)) files.set(name, handle);
    }
    return files;
}

async function readMeta(gameId: string): Promise<DraftMeta | null> {
    try {
        const dir = await resolveOpfsDir(dirPath(gameId), false);
        if (!dir) return null;
        const text = await (await readFileOrSaved(dir, "meta.json")).text();
        return JSON.parse(text) as DraftMeta;
    } catch {
        return null;
    }
}

async function writeMeta(gameId: string, meta: DraftMeta): Promise<void> {
    await writeOpfsFile(dirPath(gameId), "meta.json", new TextEncoder().encode(JSON.stringify(meta)));
}

// The initial creation/import write counts as save #1, so a draft has been
// edited once saveCount reaches this.
const EDITED_SAVE_COUNT = 2;
// Once resolved (backed up, or Remind me later), don't ask again until this much
// time has passed and the draft has changed since. A week matches the "Safari
// may clear local drafts after a week" notice on the Open screen, since that's
// the point real data-loss risk starts to rise. When the browser has agreed to
// keep the storage (navigator.storage.persist()), it's less likely to be
// cleared, so the reminder can wait longer.
const REMINDER_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
const PERSISTED_REMINDER_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

function localDay(time: number): string {
    return new Date(time).toDateString();
}

export async function shouldShowBackupReminder(gameId: string, storagePersisted: boolean): Promise<boolean> {
    const meta = await readMeta(gameId);
    if (!meta || (meta.saveCount ?? 0) < EDITED_SAVE_COUNT) return false;
    const oldEnough = meta.firstEditedAt == null || meta.editedOnLaterDay === true;
    if (!oldEnough) return false;
    const resolvedAt = meta.backupBannerResolvedAt;
    if (resolvedAt == null) return true;
    const wait = storagePersisted && persistenceSurvivesRestart() ? PERSISTED_REMINDER_AFTER_MS : REMINDER_AFTER_MS;
    return meta.lastModified > resolvedAt && Date.now() - resolvedAt >= wait;
}

// Every change to a draft's meta.json reads it, changes it and writes it back, and a save, an
// asset change and a backup can all do that at once: one can then write over another's change
// (saveCount, lastModified, lastBackupAt). So each draft's changes take turns, through a queue.
// The editor and the Create tab are the same page, so a queue here covers both of them.
const _metaQueues = new Map<string, Promise<void>>();
function updateMeta(gameId: string, change: (meta: DraftMeta | null) => DraftMeta | null): Promise<void> {
    const next = (_metaQueues.get(gameId) ?? Promise.resolve()).then(async () => {
        const updated = change(await readMeta(gameId));
        if (updated) await writeMeta(gameId, updated);
    });
    // Later changes run whether or not this one failed; its own caller still sees the failure.
    const settled = next.catch(() => {});
    _metaQueues.set(gameId, settled);
    void settled.then(() => { if (_metaQueues.get(gameId) === settled) _metaQueues.delete(gameId); });
    return next;
}

// "Remind me later": puts the reminder off without counting as a backup.
export async function markBackupReminderResolved(gameId: string): Promise<void> {
    await updateMeta(gameId, meta => meta && { ...meta, backupBannerResolvedAt: Date.now() });
}

// A real backup: records it, and puts the reminder off as "Remind me later" does. backedUpAt is
// when the backup started reading the draft, so a change saved while it was reading counts as
// newer than the backup, as it may not be in it.
export async function markDraftBackedUp(gameId: string, backedUpAt = Date.now()): Promise<void> {
    await updateMeta(gameId, meta => meta && { ...meta, backupBannerResolvedAt: backedUpAt, lastBackupAt: backedUpAt });
}

export async function getDraftNeedsBackup(gameId: string): Promise<boolean> {
    const meta = await readMeta(gameId);
    return meta ? draftNeedsBackup(meta) : false;
}

// Asset changes count as changes to the draft, for the drafts list and draftNeedsBackup.
async function touchMeta(gameId: string): Promise<void> {
    await updateMeta(gameId, meta => meta && { ...meta, lastModified: Date.now() });
}

// Asks the browser not to clear this site's storage under storage pressure.
// Firefox asks the user, so this is only called when the backup reminder first
// appears, with its explanation beside the prompt, and at most once per page
// load. Chrome and Safari decide by themselves without asking. It doesn't help
// against Safari's separate 7-day inactivity eviction.
let _persistRequested = false;
export async function requestPersistentStorage(): Promise<boolean> {
    if (_persistRequested) return isStoragePersisted();
    _persistRequested = true;
    try {
        return (await navigator.storage?.persist?.()) ?? false;
    } catch {
        return false;
    }
}

export async function isStoragePersisted(): Promise<boolean> {
    try {
        return (await navigator.storage?.persisted?.()) ?? false;
    } catch {
        return false;
    }
}

export interface LocalDraftSummary {
    gameId: string;
    filename: string;
    lastModified: number;
    lastBackupAt?: number;
}

export async function listLocalDrafts(): Promise<LocalDraftSummary[]> {
    const root = await resolveOpfsDir(ROOT, true);
    if (!root) return [];
    const drafts: LocalDraftSummary[] = [];
    for await (const [name, handle] of root as unknown as AsyncIterable<[string, FileSystemHandle]>) {
        if (handle.kind !== "directory") continue;
        const meta = await readMeta(name);
        if (meta) drafts.push({ gameId: name, filename: meta.filename, lastModified: meta.lastModified, lastBackupAt: meta.lastBackupAt });
    }
    return drafts;
}

export async function deleteLocalDraft(gameId: string): Promise<void> {
    await removeOpfsDir(dirPath(gameId));
}

export async function loadLocalDraft(gameId: string): Promise<{ bytes: Uint8Array; adapter: LocalDraftAdapter } | null> {
    const meta = await readMeta(gameId);
    if (!meta) return null;
    const dir = await resolveOpfsDir(dirPath(gameId), false);
    if (!dir) return null;
    const file = await readFileOrSaved(dir, meta.filename);
    const bytes = new Uint8Array(await file.arrayBuffer());
    return { bytes, adapter: new LocalDraftAdapter(gameId, meta.filename, bytes, file.lastModified) };
}

// Creates a draft in OPFS from already-loaded content — used for both "create
// new game" and "import a file" flows, which both land here so that every local
// game becomes a persistent draft rather than a one-shot session. Refuses to
// write over a draft that already has this gameid unless replace is set.
//
// Replacing writes over the draft in place: the new game file first, then a
// fresh meta.json pointing at it, and only then is the old game file removed
// if its name was different. Nothing is deleted before the new game file is
// written, so a failed write can't lose the draft, and the draft's assets are
// kept, since a bare .aslx brings none of its own (a zip's assets are then
// written over them by name).
export async function createLocalDraft(
    gameId: string,
    filename: string,
    bytes: Uint8Array | string,
    options?: { replace?: boolean },
): Promise<LocalDraftAdapter> {
    const existing = await readMeta(gameId);
    if (existing) {
        if (!options?.replace) throw new DraftExistsError(gameId);
        const data = toBytes(bytes);
        // Another tab may have the draft open, and save it (#3481)
        return withDraftWriteLock(gameId, async () => {
            await writeOpfsFile(dirPath(gameId), filename, data);
            await updateMeta(gameId, () => ({ filename, lastModified: Date.now(), saveCount: 1 }));
            if (existing.filename !== filename) await removeGameFile(gameId, existing.filename);
            return new LocalDraftAdapter(gameId, filename, data, await gameFileModified(gameId, filename));
        });
    }
    const adapter = new LocalDraftAdapter(gameId, filename);
    await adapter.saveFile(bytes);
    return adapter;
}

async function removeGameFile(gameId: string, filename: string): Promise<void> {
    await removeOpfsFile(dirPath(gameId), filename);
    await removeOpfsFile(dirPath(gameId), filename + OPFS_TEMP_SUFFIX);
}

// The game file's timestamp, or null if it can't be read (checkDisk then reads the whole file).
async function gameFileModified(gameId: string, filename: string): Promise<number | null> {
    try {
        const dir = await resolveOpfsDir(dirPath(gameId), false);
        return dir ? (await readFileOrSaved(dir, filename)).lastModified : null;
    } catch {
        return null;
    }
}

export class DraftExistsError extends Error {
    constructor(readonly gameId: string) {
        super(`Another local draft already uses the game ID ${gameId}.`);
        this.name = "DraftExistsError";
    }
}

// What to do when an imported game has the same gameid as a draft that's
// already here: write over that draft, import it as a copy with a new gameid,
// or (null) not import it at all.
export type DraftClashChoice = "replace" | "copy" | null;
export type ResolveDraftClash = (existing: LocalDraftSummary) => Promise<DraftClashChoice>;

async function existingDraft(gameId: string): Promise<LocalDraftSummary | null> {
    const meta = await readMeta(gameId);
    return meta ? { gameId, filename: meta.filename, lastModified: meta.lastModified } : null;
}

// Works out which gameid an import is written under, asking resolveClash when
// a draft already has the game's own one, and the filename it's kept as: a
// copy gets " (copy)" added, so the drafts list can tell the two apart. Null
// when the user cancelled.
async function resolveImportGameId(
    raw: Uint8Array,
    filename: string,
    resolveClash: ResolveDraftClash,
    idSeed?: string,
): Promise<{ bytes: Uint8Array; gameId: string; filename: string; replace: boolean } | null> {
    const { bytes, gameId } = ensureGameId(raw, idSeed === undefined ? crypto.randomUUID() : await seededGameId(idSeed, raw));
    const existing = await existingDraft(gameId);
    if (!existing) return { bytes, gameId, filename, replace: false };
    const choice = await resolveClash(existing);
    if (choice === "replace") return { bytes, gameId, filename, replace: true };
    if (choice === "copy") return { ...replaceGameId(bytes), filename: copyFilename(filename), replace: false };
    return null;
}

function copyFilename(filename: string): string {
    const dot = filename.lastIndexOf(".");
    return dot > 0 ? `${filename.slice(0, dot)} (copy)${filename.slice(dot)}` : `${filename} (copy)`;
}

export type ZipEntries = Record<string, Uint8Array>;

// Zipping a folder in Finder ("Compress") adds a __MACOSX/ sidecar directory
// with AppleDouble resource-fork files (._Foo.aslx) mirroring every real entry,
// plus sometimes a bare .DS_Store — none of these are real game content.
function isMacZipJunk(name: string): boolean {
    const base = name.slice(name.lastIndexOf("/") + 1);
    return name.startsWith("__MACOSX/") || isJunkAssetName(base);
}

// Zipping a folder also means every entry is prefixed with that folder's name
// (e.g. "Test June/Gamebook.aslx"). OPFS filenames can't contain "/" — flatten
// to the basename, matching the flat, single-directory model FSA mode already
// assumes (games don't have nested asset subfolders).
function basename(name: string): string {
    return name.slice(name.lastIndexOf("/") + 1);
}

// Imports a picked File — a plain .aslx, or a .zip (our own backup, or any zip a
// user put together by hand) — into a new local draft, keyed by the gameid found
// inside the chosen game file. A zip may contain more than one .aslx (split-file
// games, custom libraries) — in that case the caller needs to ask the user which
// one to open, same as the FSA folder-picker does for a multi-.aslx directory.
//
// resolveClash is asked what to do when a draft already has the game's gameid.
//
// idSeed is for a game that comes from the same place each time, and says which game it is: if it has
// no gameid, it's given the same one on every import, so a second import finds the first one's draft.
export async function createLocalDraftFromFile(file: File, resolveClash: ResolveDraftClash, idSeed?: string): Promise<
    | { kind: "opened"; bytes: Uint8Array; adapter: LocalDraftAdapter }
    | { kind: "chooseEntry"; entries: ZipEntries; names: string[] }
    | { kind: "cancelled" }
> {
    const raw = new Uint8Array(await file.arrayBuffer());

    if (!file.name.toLowerCase().endsWith(".zip")) {
        const target = await resolveImportGameId(raw, file.name, resolveClash, idSeed);
        if (!target) return { kind: "cancelled" };
        const adapter = await createLocalDraft(target.gameId, target.filename, target.bytes, { replace: target.replace });
        await markImportBackedUp(adapter, new Set());
        return { kind: "opened", bytes: target.bytes, adapter };
    }

    const entries = unzipSync(raw);
    const names = Object.keys(entries)
        .filter(name => !name.endsWith("/") && !isMacZipJunk(name) && name.toLowerCase().endsWith(".aslx"))
        .filter(name => !isLibraryAslxContent(new TextDecoder().decode(entries[name].slice(0, 512))))
        .sort();
    if (names.length === 0) throw new Error("No .aslx game file found in the zip.");
    if (names.length > 1) return { kind: "chooseEntry", entries, names };

    const [entryName] = names;
    const opened = await openZipEntry(entries, entryName, resolveClash, basename(entryName), idSeed);
    return opened ? { kind: "opened", ...opened } : { kind: "cancelled" };
}

// Continues an import after the user picked which .aslx entry to open from a
// multi-file zip (see the "chooseEntry" case above). Null when the user
// cancelled at the gameid clash prompt.
export function createLocalDraftFromZipEntry(entries: ZipEntries, gameEntryName: string, resolveClash: ResolveDraftClash, idSeed?: string) {
    return openZipEntry(entries, gameEntryName, resolveClash, basename(gameEntryName), idSeed);
}

async function openZipEntry(
    entries: ZipEntries,
    gameEntryName: string,
    resolveClash: ResolveDraftClash,
    displayFilename: string = gameEntryName,
    idSeed?: string,
): Promise<{ bytes: Uint8Array; adapter: LocalDraftAdapter } | null> {
    const rawGameBytes = entries[gameEntryName];
    if (!rawGameBytes) throw new Error(`Zip is missing ${gameEntryName}.`);
    const target = await resolveImportGameId(rawGameBytes, displayFilename, resolveClash, idSeed);
    if (!target) return null;
    const gameBytes = target.bytes;

    // The assets go first, then the game file. A tab that has the draft open reloads it once the
    // game file changes (#3481), and the game may need its included libraries to load.
    const fromFile = new Set<string>();
    for (const [name, bytes] of Object.entries(entries)) {
        if (name === gameEntryName || name.endsWith("/") || isMacZipJunk(name)) continue;
        await writeOpfsFile(dirPath(target.gameId), basename(name), new Uint8Array(bytes));
        fromFile.add(basename(name));
    }
    const adapter = await createLocalDraft(target.gameId, target.filename, gameBytes, { replace: target.replace });
    // After the assets, which count as changes.
    await markImportBackedUp(adapter, fromFile);
    return { bytes: gameBytes, adapter };
}

// An imported draft is backed up: the file it came from has just what the draft has. Unless it
// replaced a draft that keeps assets the file doesn't have (replacing keeps the old draft's
// assets), which may then be in no backup.
async function markImportBackedUp(adapter: LocalDraftAdapter, assetsFromFile: Set<string>): Promise<void> {
    const kept = (await adapter.listAssets()).some(asset => !assetsFromFile.has(asset.key));
    if (!kept) await markDraftBackedUp(adapter.gameId);
}

// Pulls the <gameid> value out of raw .aslx XML before the game is loaded through
// WASM — needed up front to know which OPFS directory a game belongs to.
export function parseGameIdFromAslx(xmlText: string): string | null {
    try {
        const doc = new DOMParser().parseFromString(xmlText, "application/xml");
        if (doc.querySelector("parsererror")) return null;
        return doc.getElementsByTagName("gameid")[0]?.textContent?.trim() || null;
    } catch {
        return null;
    }
}

// A gameid that's the same for the same seed and file. The file's contents are part of it so that
// nobody else can work it out: textadventures.co.uk refuses to publish a game under a gameid that
// someone else's game already has.
async function seededGameId(seed: string, raw: Uint8Array): Promise<string> {
    const prefix = new TextEncoder().encode(`${seed}\n`);
    const data = new Uint8Array(prefix.length + raw.length);
    data.set(prefix);
    data.set(raw, prefix.length);
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data)).slice(0, 16);
    // The version and variant bits of a UUID made in a way of our own (version 8)
    hash[6] = (hash[6] & 0x0f) | 0x80;
    hash[8] = (hash[8] & 0x3f) | 0x80;
    const hex = Array.from(hash, byte => byte.toString(16).padStart(2, "0")).join("");
    return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

// Older games (pre-v500-ish exports, or anything hand-assembled) can be missing
// <gameid> entirely — EditorController.cs does the same repair once a game is
// already loaded through WASM (WorldModelVersion.v500 check), but the OPFS
// draft needs a gameid up front, before WASM ever sees the file. Rather than
// hard-erroring on import, mint one the same way the "Generate" button in
// PropertyEditor.svelte does (crypto.randomUUID(), same v4-UUID shape as the
// C# side's Guid.NewGuid()) and splice it into the raw XML as the first child
// of <game>, leaving everything else in the file untouched.
export function ensureGameId(raw: Uint8Array, newGameId: string = crypto.randomUUID()): { bytes: Uint8Array; gameId: string } {
    const text = new TextDecoder().decode(raw);
    const existing = parseGameIdFromAslx(text);
    if (existing) return { bytes: raw, gameId: existing };

    const gameTag = text.match(/<game\b[^>]*>/);
    if (!gameTag || gameTag.index === undefined) throw new Error("Could not find a gameid in the imported file.");

    const gameId = newGameId;
    const insertAt = gameTag.index + gameTag[0].length;
    const patched = text.slice(0, insertAt) + `<gameid>${gameId}</gameid>` + text.slice(insertAt);
    return { bytes: new TextEncoder().encode(patched), gameId };
}

// Gives a game a new gameid, so it can be imported as a copy of a draft that
// already has its own one. Replaces the first <gameid> element's text, the one
// parseGameIdFromAslx reads, and leaves the rest of the file untouched. Comments
// and CDATA sections are matched only to be skipped, since DOMParser doesn't
// see a <gameid> inside one either.
export function replaceGameId(raw: Uint8Array): { bytes: Uint8Array; gameId: string } {
    const text = new TextDecoder().decode(raw);
    const gameId = crypto.randomUUID();
    let replaced = false;
    const patched = text.replace(
        /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<gameid\b[^>]*>[\s\S]*?<\/gameid>/g,
        match => {
            if (replaced || !match.startsWith("<gameid")) return match;
            replaced = true;
            return `<gameid>${gameId}</gameid>`;
        },
    );
    if (!replaced) throw new Error("Could not find a gameid in the imported file.");
    return { bytes: new TextEncoder().encode(patched), gameId };
}

export class LocalDraftAdapter implements FileAdapter {
    // lastKnown is the game file as this adapter last read or wrote it, which checkDisk() compares
    // the draft with. Nothing outside the editor can change a draft, but the editor in another tab
    // or window can: it may have the same draft open, or replace it with an import (#3481).
    // lastModified is that version's timestamp, which lets checkDisk() skip reading the whole file
    // when it's unchanged, as BrowserFileAdapter does.
    constructor(
        private _gameId: string,
        private _filename: string,
        private _lastKnown: Uint8Array | null = null,
        private _lastModified: number | null = null,
    ) {}

    get filename() { return this._filename; }
    get gameId() { return this._gameId; }

    // No real "save as" for a local draft — Backup (see editor-store.backupGame) is
    // the equivalent of taking a copy out to a real file.
    readonly canSaveAs = false;

    async saveFile(data: Uint8Array | string): Promise<void> {
        const bytes = toBytes(data);
        await writeOpfsFile(dirPath(this._gameId), this._filename, bytes);
        this._lastKnown = bytes;
        this._lastModified = await gameFileModified(this._gameId, this._filename);
        // Another tab replaced this draft with a game file of another name, and the author kept
        // this tab's copy: that file would otherwise be left in the folder, where it shows up as
        // an asset.
        const previous = await readMeta(this._gameId);
        if (previous && previous.filename !== this._filename) await removeGameFile(this._gameId, previous.filename);
        // Preserve the existing meta (backupBannerResolvedAt and the rest) rather than
        // overwriting wholesale. This runs on every save, so clobbering here would
        // silently reset the backup reminder's state on the very next edit.
        const filename = this._filename;
        await updateMeta(this._gameId, existing => {
            const now = Date.now();
            const previousSaveCount = existing?.saveCount ?? 0;
            const saveCount = previousSaveCount + 1;
            let firstEditedAt = existing?.firstEditedAt;
            let editedOnLaterDay = existing?.editedOnLaterDay;
            if (saveCount >= EDITED_SAVE_COUNT) {
                if (firstEditedAt == null) {
                    // Already edited before firstEditedAt was kept: old enough.
                    if (previousSaveCount >= EDITED_SAVE_COUNT) editedOnLaterDay = true;
                    firstEditedAt = now;
                } else if (!editedOnLaterDay && localDay(now) !== localDay(firstEditedAt)) {
                    editedOnLaterDay = true;
                }
            }
            return {
                ...existing,
                filename,
                lastModified: now,
                saveCount,
                firstEditedAt,
                editedOnLaterDay,
            };
        });
    }

    // See withDraftWriteLock: editor-store.ts's doPersist checks the draft and saves it in here.
    writeLock<T>(fn: () => Promise<T>): Promise<T> {
        return withDraftWriteLock(this._gameId, fn);
    }

    async saveFileAs(data: Uint8Array | string): Promise<SaveAsResult | null> {
        await this.saveFile(data);
        return { filename: this._filename };
    }

    async putAsset(key: string, data: Blob): Promise<void> {
        const bytes = new Uint8Array(await data.arrayBuffer());
        await writeOpfsFile(dirPath(this._gameId), key, bytes);
        await touchMeta(this._gameId);
    }

    async getAsset(key: string): Promise<Blob | null> {
        const dir = await resolveOpfsDir(dirPath(this._gameId), false);
        if (!dir) return null;
        try {
            return await readFileOrSaved(dir, key);
        } catch {
            return null;
        }
    }

    async listAssets(): Promise<AssetInfo[]> {
        const dir = await resolveOpfsDir(dirPath(this._gameId), false);
        if (!dir) return [];
        const assets: AssetInfo[] = [];
        for (const [name, handle] of await draftFiles(dir)) {
            // Unlike BrowserFileAdapter/ElectronAdapter (arbitrary real folders that could contain
            // other, unrelated .aslx files a blanket filter is right to hide), this OPFS directory
            // is exclusively owned by this one draft — the only .aslx that can ever be in here
            // besides an uploaded Included Library file is the draft's own main file, so exclude
            // just that by name rather than every .aslx (which used to hide library files too,
            // leaving them untracked and un-cleanable — see AddLibraryModal/deleteElement).
            if (name === "meta.json" || name === this._filename) continue;
            // One that's gone since the folder was read is left out, rather than failing the list
            const file = await handle.getFile().catch(() => null);
            if (file) assets.push({ key: name, size: file.size, modified: file.lastModified });
        }
        return assets;
    }

    async deleteAsset(key: string): Promise<void> {
        await removeOpfsFile(dirPath(this._gameId), key);
        await removeOpfsFile(dirPath(this._gameId), key + OPFS_TEMP_SUFFIX);
        await touchMeta(this._gameId);
    }

    async reload(): Promise<Uint8Array> {
        const dir = await resolveOpfsDir(dirPath(this._gameId), false);
        if (!dir) throw new Error(`Draft folder for ${this._gameId} is gone.`);
        // Replacing the draft in another tab can give it a game file of another name.
        const meta = await readMeta(this._gameId);
        if (meta) this._filename = meta.filename;
        const file = await readFileOrSaved(dir, this._filename);
        const bytes = new Uint8Array(await file.arrayBuffer());
        this._lastKnown = bytes;
        this._lastModified = file.lastModified;
        return bytes;
    }

    // Whether another tab has saved or replaced this draft, or deleted it, since this adapter last
    // read or wrote it (see the constructor).
    async checkDisk(): Promise<DiskState> {
        if (!this._lastKnown) return "unchanged";
        const meta = await readMeta(this._gameId);
        if (!meta) return "missing";
        if (meta.filename !== this._filename) return "changed";
        const dir = await resolveOpfsDir(dirPath(this._gameId), false);
        if (!dir) return "missing";
        let file: File;
        try {
            file = await readFileOrSaved(dir, this._filename);
        } catch (err: unknown) {
            if (err instanceof DOMException && err.name === "NotFoundError") return "missing";
            throw err;
        }
        if (file.lastModified === this._lastModified && file.size === this._lastKnown.length) return "unchanged";
        if (!sameBytes(new Uint8Array(await file.arrayBuffer()), this._lastKnown)) return "changed";
        // Written again but the same, so the next check can skip reading it.
        this._lastModified = file.lastModified;
        return "unchanged";
    }

    // Moves this draft to a new OPFS directory keyed by a new GameId — needed when
    // the user regenerates the gameid field mid-edit (PropertyEditor.svelte's
    // "Generate" button), so the next save doesn't silently start a second, empty
    // draft under the new id and orphan the one under the old id.
    // Refuses an id another draft already has: copying this draft's files into
    // that draft's directory would overwrite its game file and meta.json, and
    // the other draft would vanish from the list.
    async rekey(newGameId: string): Promise<void> {
        if (newGameId === this._gameId) return;
        if (await readMeta(newGameId)) throw new DraftExistsError(newGameId);
        const oldDir = await resolveOpfsDir(dirPath(this._gameId), false);
        if (oldDir) {
            for (const [name, handle] of await draftFiles(oldDir)) {
                const file = await handle.getFile();
                const bytes = new Uint8Array(await file.arrayBuffer());
                await writeOpfsFile(dirPath(newGameId), name, bytes);
            }
            await removeOpfsDir(dirPath(this._gameId));
        }
        this._gameId = newGameId;
    }
}
