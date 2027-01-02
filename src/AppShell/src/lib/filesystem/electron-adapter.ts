import { isJunkAssetName, isLibraryFilename, type AssetInfo, type FileAdapter, type SaveAsResult } from "./types";
import { guessMimeType } from "./mime";
import { sameBytes, toBytes, type DiskState } from "./disk-state";

const ASLX_FILTER = [{ name: "Quest game files", extensions: ["aslx"] }];

function basename(p: string): string {
    return p.split(/[\\/]/).pop() ?? p;
}

function dirname(p: string): string {
    const idx = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
    return idx >= 0 ? p.slice(0, idx) : "";
}

function electronApp() {
    // Only ever constructed when isElectron() is true (see open/+page.svelte),
    // so window.electronApp is always present here.
    return window.electronApp!;
}

// Mirrors ElectronRecentGame in electron-types.d.ts — not imported by name
// since that type lives inside a `declare global` block, not a module export.
export interface RecentGame {
    dirPath: string;
    filename: string;
    lastOpened: number;
    // "play"-kind only — see ElectronApp's recent-games.ts. undefined = never resolved;
    // null = resolved, no cover; string = the resolved cover as a data: URL.
    coverDataUrl?: string | null;
}

// Mirrors ElectronRecentKind. "edit" (the default below) is every editor
// entry point — open/create/save-as, all in this file; "play" is only
// PlayCatalog.svelte's file picker (via local-play.ts's playElectronFile).
// Kept as separate lists on the main-process side (see ElectronApp's
// recent-games.ts) precisely so a game opened to play never shows up in
// File > Open Recent (which loads into the editor).
export type RecentKind = "edit" | "play";

export async function listRecentGames(kind: RecentKind = "edit"): Promise<RecentGame[]> {
    return electronApp().recent.list(kind);
}

export async function removeRecentGame(dirPath: string, filename: string, kind: RecentKind = "edit"): Promise<void> {
    await electronApp().recent.remove(kind, dirPath, filename);
}

export async function setRecentGameCover(
    dirPath: string,
    filename: string,
    coverDataUrl: string | null,
    kind: RecentKind = "play",
): Promise<void> {
    await electronApp().recent.setCover(kind, dirPath, filename, coverDataUrl);
}

// Best-effort: the recent list is a convenience, so a tracking failure should
// never surface as an error on the actual open/create/save-as/play it followed.
async function trackRecent(dirPath: string, filename: string, kind: RecentKind = "edit"): Promise<void> {
    try {
        await electronApp().recent.add(kind, dirPath, filename);
    } catch {
        // ignore
    }
}

// The main file plus any adjacent .aslx files — the same "any sibling .aslx
// is a candidate included library" rule editor-store.ts's
// preloadAdjacentLibraryAssets uses, just not filtered through listAssets()
// (which deliberately excludes .aslx — see its own filter below).
async function computeWatchList(dirPath: string, mainFilename: string): Promise<string[]> {
    const entries = await electronApp().fs.readDir(dirPath);
    const libraries = entries
        .filter((e) => e.isFile && isLibraryFilename(e.name) && e.name !== mainFilename)
        .map((e) => e.name);
    return [mainFilename, ...libraries];
}

// Best-effort: (re)arms the main process's external-change watch for this
// file and its included libraries (see ElectronApp's ipc/file-watch.ts),
// resetting its baseline to the current on-disk state. Called after every
// point where this adapter's own view of the file syncs with disk — initial
// load, save, save-as, and reload — so the app's own writes are never
// mistaken for an external change. A failure here just means external
// changes won't be detected until the next call; not worth surfacing.
async function armFileWatch(dirPath: string, filename: string): Promise<void> {
    try {
        const filenames = await computeWatchList(dirPath, filename);
        await electronApp().fileWatch.watch(dirPath, filenames);
    } catch {
        // ignore
    }
}

/**
 * FileAdapter backed by Electron's contextBridge (Node fs via IPC), for the
 * desktop app. Same flat single-directory model as BrowserFileAdapter — no
 * nested asset subfolders — just Node fs/dialog instead of the File System
 * Access API, which docs/electron-desktop-app.md rules out inside Electron.
 */
export class ElectronFileAdapter implements FileAdapter {
    // lastKnown is the file as this adapter last read or wrote it, which checkDisk() compares
    // the disk with before each save. The main process's watcher (armFileWatch) only raises a
    // notice; this is what stops a save going over a change it reported, or one it missed.
    constructor(
        // Not readonly: Save As into another folder moves the game there (#3259).
        private dirPath: string,
        private _filename: string,
        private _lastKnown: Uint8Array | null = null,
    ) {}

    get filename() { return this._filename; }
    get assetFolderName() { return this.dirPath; }
    readonly canSaveAs = true;

    // Resource names reaching getAsset() can be attacker-controlled — a
    // downloaded game's own <javascript>/image/sound references, forwarded
    // here verbatim from the WasmPlayer 'resource-request' handoff (see
    // local-play.ts and editor-store.ts's previewInWasmPlayer). window
    // .electronApp.path.join is a plain string join with no traversal
    // protection (see preload.ts), so without this a name like
    // "../../../../.ssh/id_rsa" would resolve outside dirPath and getAsset
    // would happily read it. Collapses "." / ".." segments ourselves and
    // rejects anything that would climb above dirPath, rather than trusting
    // the joined path.
    private resolve(name: string, dirPath = this.dirPath): string {
        const sep = dirPath.includes("\\") && !dirPath.includes("/") ? "\\" : "/";
        const segments: string[] = [];
        for (const part of name.replace(/\\/g, "/").split("/")) {
            if (part === "" || part === ".") continue;
            if (part === "..") {
                if (segments.length === 0) throw new Error(`Resource name escapes its game folder: ${name}`);
                segments.pop();
                continue;
            }
            segments.push(part);
        }
        return electronApp().path.join(dirPath, segments.join(sep));
    }

    async saveFile(data: Uint8Array | string): Promise<void> {
        await electronApp().fs.writeFile(this.resolve(this._filename), data);
        this._lastKnown = toBytes(data);
        await armFileWatch(this.dirPath, this._filename);
    }

    async saveFileAs(data: Uint8Array | string, listCarryFiles?: () => Promise<string[]>): Promise<SaveAsResult | null> {
        const path = await electronApp().dialog.saveFile({
            defaultPath: this.resolve(this._filename),
            filters: ASLX_FILTER,
        });
        if (!path) return null;
        const newDir = dirname(path);
        await electronApp().fs.writeFile(path, data);
        // Into another folder, the game moves there: its disk checks, saves, assets and Included
        // Libraries all go to the new folder from now on, so the files it uses are copied along.
        // A file of the same name that's already there is kept, never overwritten.
        // A file that can't be copied doesn't stop the move: the game file is already there.
        const notCarried: string[] = [];
        const notCopied: string[] = [];
        if (newDir !== this.dirPath && listCarryFiles) {
            // The old folder may be gone (the game file went missing with it): then there's
            // nothing to copy, and the game is already saved in the new one. The editor writes
            // the libraries from its own copy. Any other failure to list them stops the move.
            let carry: string[];
            try {
                carry = await listCarryFiles();
            } catch (err) {
                if (await electronApp().fs.exists(this.dirPath)) throw err;
                carry = [];
            }
            for (const name of carry) {
                let bytes: Uint8Array;
                try {
                    bytes = await electronApp().fs.readFile(this.resolve(name));
                } catch {
                    continue; // Gone from the old folder since it was listed: nothing to copy.
                }
                const target = this.resolve(name, newDir);
                if (await electronApp().fs.exists(target)) {
                    // The same bytes, as when the "new" folder is the old one by another path (a
                    // symlink, say), are nothing to tell the author about.
                    const there = await electronApp().fs.readFile(target).catch(() => null);
                    if (!there || !sameBytes(there, bytes)) notCarried.push(name);
                    continue;
                }
                try {
                    await electronApp().fs.writeFile(target, bytes);
                } catch {
                    notCopied.push(name);
                }
            }
        }
        this.dirPath = newDir;
        this._filename = basename(path);
        this._lastKnown = toBytes(data);
        await trackRecent(this.dirPath, this._filename);
        await armFileWatch(this.dirPath, this._filename);
        return { filename: this._filename, notCarried, notCopied };
    }

    async putAsset(key: string, data: Blob): Promise<void> {
        await electronApp().fs.writeFile(this.resolve(key), new Uint8Array(await data.arrayBuffer()));
    }

    async getAsset(key: string): Promise<Blob | null> {
        try {
            const bytes = await electronApp().fs.readFile(this.resolve(key));
            // readFile returns raw bytes with no type, unlike FSA's getFile(), which browsers
            // type from the OS
            return new Blob([bytes.slice()], { type: guessMimeType(key) });
        } catch {
            return null;
        }
    }

    async listAssets(): Promise<AssetInfo[]> {
        const entries = await electronApp().fs.readDir(this.dirPath);
        return entries
            .filter((e) => e.isFile && !isLibraryFilename(e.name) && !isJunkAssetName(e.name))
            .map((e) => ({ key: e.name, size: e.size ?? undefined, modified: e.modified ?? undefined }));
    }

    // See FileAdapter.listLibraryCandidates's own comment for why this can't just be a filtered
    // listAssets() — this folder is an arbitrary real one the user picked, so listAssets() has to
    // hide every .aslx (an unrelated game sharing it would otherwise show up as a deletable
    // "asset" of this one), but that means it can never also double as library discovery.
    async listLibraryCandidates(): Promise<string[]> {
        const entries = await electronApp().fs.readDir(this.dirPath);
        return entries
            .filter((e) => e.isFile && isLibraryFilename(e.name) && e.name !== this._filename)
            .map((e) => e.name);
    }

    async deleteAsset(key: string): Promise<void> {
        await electronApp().fs.unlink(this.resolve(key));
    }

    async reload(): Promise<Uint8Array> {
        const bytes = await electronApp().fs.readFile(this.resolve(this._filename));
        this._lastKnown = bytes;
        await armFileWatch(this.dirPath, this._filename);
        return bytes;
    }

    async checkDisk(): Promise<DiskState> {
        if (!this._lastKnown) return "unchanged";
        const filePath = this.resolve(this._filename);
        let bytes: Uint8Array;
        try {
            bytes = await electronApp().fs.readFile(filePath);
        } catch (err) {
            // Checked with fs:exists rather than by matching "ENOENT", as loadElectronFile does.
            if (!(await electronApp().fs.exists(filePath))) return "missing";
            throw err;
        }
        return sameBytes(bytes, this._lastKnown) ? "unchanged" : "changed";
    }
}

// Reveals a recent-list or currently-open game file in Finder/Explorer/the
// platform file manager.
export async function showItemInFolder(dirPath: string, filename: string): Promise<void> {
    await electronApp().shell.showItemInFolder(electronApp().path.join(dirPath, filename));
}

/**
 * Opens a specific .aslx file via the native file picker. Unlike FSA (which
 * grants permission at the folder level, so browser-adapter.ts's
 * openDirectory() has to pick a whole folder and then disambiguate if there's
 * more than one .aslx inside it), Electron's real filesystem access has no
 * such constraint — the user can pick the exact game file directly, the same
 * as File > Open in any other desktop app.
 */
export async function openElectronFile(): Promise<{ dirPath: string; filename: string } | null> {
    const filePath = await electronApp().dialog.openFile({ filters: ASLX_FILTER });
    if (!filePath) return null;
    return { dirPath: dirname(filePath), filename: basename(filePath) };
}

// Broader than ASLX_FILTER above (which is Save/SaveAs-scoped, and the
// editor only ever opens unpacked .aslx) — Play accepts every format
// WasmPlayer itself can boot, matching the browser build's pickFile(".quest,
// .aslx,.asl,.cas") in PlayCatalog.svelte.
const PLAY_FILTER = [{ name: "Quest game files", extensions: ["quest", "aslx", "asl", "cas"] }];

// A file dragged onto the window, as the same dirPath/filename pair the picker
// gives. null when the File has no on-disk path (dragged from another app).
export function electronDroppedFilePath(file: File): { dirPath: string; filename: string } | null {
    const filePath = electronApp().path.forFile(file);
    if (!filePath) return null;
    return { dirPath: dirname(filePath), filename: basename(filePath) };
}

export async function openElectronPlayFile(): Promise<{ dirPath: string; filename: string } | null> {
    const filePath = await electronApp().dialog.openFile({ filters: PLAY_FILTER });
    if (!filePath) return null;
    return { dirPath: dirname(filePath), filename: basename(filePath) };
}

// Thrown by loadElectronFile when the file isn't there any more, so callers can
// say so plainly (and offer to drop it from Recent) instead of showing Node's
// ENOENT text wrapped in Electron's "Error invoking remote method" prefix.
export class FileNotFoundError extends Error {
    constructor(readonly dirPath: string, readonly filename: string) {
        super(`File not found: ${filename}`);
        this.name = "FileNotFoundError";
    }
}

// Electron rejects a failed ipcRenderer.invoke with "Error invoking remote method
// 'fs:readFile': Error: <the real message>", which String(err) then prefixes with
// another "Error: ". Keeps only the real message for showing to the user.
export function describeElectronError(err: unknown): string {
    const message = err instanceof Error ? err.message : String(err);
    return message.replace(/^Error invoking remote method '[^']*': (?:\w*Error: )?/, "");
}

// kind defaults to "edit" for the /open (editor) callers; local-play.ts
// passes "play" explicitly so a game opened to play tracks into its own
// Recently Played list instead of the editor's Recent — see RecentKind above.
export async function loadElectronFile(
    dirPath: string,
    filename: string,
    kind: RecentKind = "edit",
): Promise<{ bytes: Uint8Array; adapter: ElectronFileAdapter }> {
    const filePath = electronApp().path.join(dirPath, filename);
    let bytes: Uint8Array;
    try {
        bytes = await electronApp().fs.readFile(filePath);
    } catch (err) {
        // Most often a Recent entry whose file has since been moved, renamed or
        // deleted. Checked with fs:exists rather than by matching "ENOENT" in the
        // message, which is Node's wording passed through Electron's IPC wrapper.
        if (!(await electronApp().fs.exists(filePath))) throw new FileNotFoundError(dirPath, filename);
        throw err;
    }
    await trackRecent(dirPath, filename, kind);
    if (kind === "edit") await armFileWatch(dirPath, filename);
    return { bytes, adapter: new ElectronFileAdapter(dirPath, filename, bytes) };
}

// Documents/Quest Games — matches Quest 5's desktop editor, which proposes
// this as the default new-game location rather than always prompting.
export async function getDefaultGamesDir(): Promise<string> {
    return electronApp().paths.defaultGamesDir();
}

// Escape hatch from the default games dir, for a new game that should live
// somewhere else (a synced folder, a different drive, ...). Returns null if
// the user cancels — caller keeps whatever location it already had.
export async function pickGameLocation(defaultPath?: string): Promise<string | null> {
    return electronApp().dialog.openDirectory({
        defaultPath,
        title: "Choose a location for your new game",
        // macOS's NSOpenPanel doesn't render a custom title at all — message
        // (darwin-only) is what actually shows there; see dialog.ts.
        message: "Choose a location for your new game",
        buttonLabel: "Select Folder",
    });
}

/**
 * Creates a new game file with the given content, inside a new subfolder
 * named after the game under parentDir — IDE-"new project" style — instead
 * of writing directly into parentDir the way browser-adapter.ts's
 * createLocalGame() (FSA) has to (there's no way to create a folder via the
 * FSA picker itself — the picker's target *is* the game folder).
 *
 * Throws if a folder with that name already exists under parentDir (caller
 * surfaces this as an error — see open/+page.svelte's handleCreateLocal —
 * rather than silently reusing or renaming it, since either could put new
 * content in an existing, unrelated folder).
 */
export async function createElectronGame(
    parentDir: string,
    filename: string,
    content: string,
): Promise<{ bytes: Uint8Array; adapter: ElectronFileAdapter }> {
    // filename is already sanitized (safeFilename() in open/+page.svelte),
    // so this is just stripping the extension, not re-sanitizing.
    const folderName = filename.replace(/\.aslx$/i, "");
    const dirPath = electronApp().path.join(parentDir, folderName);
    if (await electronApp().fs.exists(dirPath)) {
        throw new Error(`A folder named "${folderName}" already exists there — choose a different game name or a different location.`);
    }
    await electronApp().fs.mkdir(dirPath);
    const filePath = electronApp().path.join(dirPath, filename);
    await electronApp().fs.writeFile(filePath, content);
    await trackRecent(dirPath, filename);
    await armFileWatch(dirPath, filename);
    const bytes = new TextEncoder().encode(content);
    return { bytes, adapter: new ElectronFileAdapter(dirPath, filename, bytes) };
}
