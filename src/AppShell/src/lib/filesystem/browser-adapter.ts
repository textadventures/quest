import { isJunkAssetName, isLibraryAslxContent, isLibraryFilename, type AssetInfo, type FileAdapter, type LoadedFile, type SaveAsResult } from "./types";
import { toBlob, triggerDownload } from "./download";
import { sameBytes, toBytes, type DiskState } from "./disk-state";

// FSA globals — not in the TS DOM lib at this target version
declare function showDirectoryPicker(options?: {
    id?: string;
    mode?: "read" | "readwrite";
    startIn?: FileSystemHandle | "desktop" | "documents" | "downloads" | "music" | "pictures" | "videos";
}): Promise<FileSystemDirectoryHandle>;
declare function showSaveFilePicker(options?: {
    excludeAcceptAllOption?: boolean;
    suggestedName?: string;
    startIn?: FileSystemHandle | "desktop" | "documents" | "downloads" | "music" | "pictures" | "videos";
    types?: { description?: string; accept?: Record<string, string[]> }[];
}): Promise<FileSystemFileHandle>;

const ASLX_FILE_TYPE = {
    description: "Quest game files",
    accept: { "application/xml": [".aslx"] as `.${string}`[] },
};

// ── Loaders / creators ───────────────────────────────────────────────────────

export function hasFSA(): boolean {
    return "showDirectoryPicker" in window;
}

/**
 * FSA path: opens a directory picker and returns the handle plus all .aslx
 * filenames found inside, minus any Included Library files (not directly
 * openable as a game — see isLibraryAslxContent). The caller is responsible
 * for picking which file to load if there are multiple (e.g. a multi-file game).
 */
export async function openDirectory(): Promise<{ dir: FileSystemDirectoryHandle; files: string[] } | null> {
    try {
        const dir = await showDirectoryPicker({ mode: "readwrite" });
        const files: string[] = [];
        for await (const [name, handle] of dir) {
            if (handle.kind === "file" && name.toLowerCase().endsWith(".aslx") && !(await isLibraryHandle(handle))) {
                files.push(name);
            }
        }
        return { dir, files };
    } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return null;
        throw err;
    }
}

// Only needs the first few hundred bytes to see the root element name.
async function isLibraryHandle(handle: FileSystemFileHandle): Promise<boolean> {
    try {
        return isLibraryAslxContent(await handle.getFile().then(f => f.slice(0, 512).text()));
    } catch {
        return false;
    }
}

/**
 * FSA path: loads a specific .aslx from an already-opened directory handle.
 * Assets are siblings on disk in the same folder.
 */
export async function loadFileFromDirectory(dir: FileSystemDirectoryHandle, filename: string): Promise<LoadedFile> {
    const fh = await dir.getFileHandle(filename);
    const file = await fh.getFile();
    const bytes = new Uint8Array(await file.arrayBuffer());
    return { bytes, adapter: new BrowserFileAdapter(filename, dir, bytes, file.lastModified) };
}

/**
 * Creates a new game file with the given content.
 *
 * FSA path: opens a directory picker, writes the file, and returns a LoadedFile
 * so the editor can open it immediately. Returns null if the user cancels the picker.
 */
export async function createLocalGame(
    filename: string,
    content: string,
): Promise<{ kind: "opened"; loaded: LoadedFile } | null> {
    try {
        const dir = await showDirectoryPicker({ mode: "readwrite" });
        const fh = await dir.getFileHandle(filename, { create: true });
        await writeToHandle(fh, content);
        const bytes = new TextEncoder().encode(content);
        const { lastModified } = await fh.getFile();
        return {
            kind: "opened",
            loaded: { bytes, adapter: new BrowserFileAdapter(filename, dir, bytes, lastModified) },
        };
    } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return null;
        throw err;
    }
}

// ── Adapter ───────────────────────────────────────────────────────────────────

export class BrowserFileAdapter implements FileAdapter {
    // lastKnown is the file as this adapter last read or wrote it, which checkDisk() compares
    // the disk with. File System Access can't watch a file, so this is how the editor finds out
    // that something else has changed it. lastModified is that version's timestamp, which lets
    // checkDisk() skip reading the whole file when it's unchanged: the editor checks every couple
    // of seconds (editor-store.ts's watchForExternalChanges).
    constructor(
        private _filename: string,
        private _dir: FileSystemDirectoryHandle,
        private _lastKnown: Uint8Array | null = null,
        private _lastModified: number | null = null,
    ) {}

    get filename() { return this._filename; }
    get assetFolderName() { return this._dir.name; }
    readonly canSaveAs = true;

    async saveFile(data: Uint8Array | string): Promise<void> {
        const fh = await this._dir.getFileHandle(this._filename, { create: true });
        await writeToHandle(fh, data);
        this._lastKnown = toBytes(data);
        this._lastModified = (await fh.getFile()).lastModified;
    }

    // The editor follows the game to its new name only within its own folder: File System Access
    // gives no way to get the folder of a file picked anywhere else, so assets and Included
    // Libraries couldn't be read or copied there, and the disk check would look for the new name
    // in the old folder (#3259). A file saved anywhere else is a copy, and editing carries on
    // where the game was. Nothing to carry, so listCarryFiles goes unused.
    async saveFileAs(data: Uint8Array | string): Promise<SaveAsResult | null> {
        if ("showSaveFilePicker" in window) {
            let handle: FileSystemFileHandle;
            try {
                handle = await showSaveFilePicker({
                    suggestedName: this._filename,
                    types: [ASLX_FILE_TYPE],
                    // Start in the game folder so the user doesn't have to navigate there
                    startIn: this._dir,
                });
            } catch (err: unknown) {
                if (err instanceof Error && err.name === "AbortError") return null;
                throw err;
            }
            // [name] for a file directly in the game's folder, a longer path for one in a
            // subfolder of it, null for one anywhere else.
            const path = await this._dir.resolve(handle);
            await writeToHandle(handle, data);
            if (path?.length !== 1) return { filename: handle.name, copyOnly: true };
            this._filename = handle.name;
            this._lastKnown = toBytes(data);
            this._lastModified = (await handle.getFile()).lastModified;
            return { filename: handle.name };
        }
        triggerDownload(data, this._filename);
        return { filename: this._filename, copyOnly: true };
    }

    async putAsset(key: string, data: Blob): Promise<void> {
        const fh = await this._dir.getFileHandle(key, { create: true });
        const writable = await fh.createWritable();
        await writable.write(data);
        await writable.close();
    }

    async getAsset(key: string): Promise<Blob | null> {
        try {
            return await (await this._dir.getFileHandle(key)).getFile();
        } catch {
            return null;
        }
    }

    async listAssets(): Promise<AssetInfo[]> {
        try {
            const assets: AssetInfo[] = [];
            for await (const [name, handle] of this._dir) {
                if (handle.kind === "file" && !isLibraryFilename(name) && !isJunkAssetName(name)) {
                    // One that's gone since the folder was read (an editor's save-by-rename) is left out,
                    // rather than failing the whole list
                    const file = await (handle as FileSystemFileHandle).getFile().catch(() => null);
                    if (file) assets.push({ key: name, size: file.size, modified: file.lastModified });
                }
            }
            return assets;
        } catch {
            return [];
        }
    }

    // See FileAdapter.listLibraryCandidates's own comment for why this can't just be a filtered
    // listAssets() — this directory is an arbitrary real folder the user picked via FSA, so
    // listAssets() has to hide every .aslx (an unrelated game sharing it would otherwise show up
    // as a deletable "asset" of this one), but that means it can never also double as library
    // discovery.
    async listLibraryCandidates(): Promise<string[]> {
        try {
            const libraries: string[] = [];
            for await (const [name, handle] of this._dir) {
                if (handle.kind === "file" && isLibraryFilename(name) && name !== this._filename) {
                    libraries.push(name);
                }
            }
            return libraries;
        } catch {
            return [];
        }
    }

    async deleteAsset(key: string): Promise<void> {
        await this._dir.removeEntry(key);
    }

    async reload(): Promise<Uint8Array> {
        const fh = await this._dir.getFileHandle(this._filename);
        const file = await fh.getFile();
        const bytes = new Uint8Array(await file.arrayBuffer());
        this._lastKnown = bytes;
        this._lastModified = file.lastModified;
        return bytes;
    }

    async checkDisk(): Promise<DiskState> {
        if (!this._lastKnown) return "unchanged";
        let file: File;
        try {
            file = await (await this._dir.getFileHandle(this._filename)).getFile();
        } catch (err: unknown) {
            if (err instanceof DOMException && err.name === "NotFoundError") return "missing";
            throw err;
        }
        if (file.lastModified === this._lastModified && file.size === this._lastKnown.length) return "unchanged";
        if (!sameBytes(new Uint8Array(await file.arrayBuffer()), this._lastKnown)) return "changed";
        // Touched but the same, so the next check can skip reading it again.
        this._lastModified = file.lastModified;
        return "unchanged";
    }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function writeToHandle(handle: FileSystemFileHandle, data: Uint8Array | string): Promise<void> {
    const writable = await handle.createWritable();
    await writable.write(toBlob(data));
    await writable.close();
}
