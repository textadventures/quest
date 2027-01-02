// Writes a whole file in OPFS with the synchronous access handle, which is all Safari has
// (see opfs-writer.worker.ts). The handle writes in place, so truncating the game file and then
// writing it leaves it short if the save is cut off between the two: the tab is closed, the page
// is discarded or the device sleeps (#3261). So the new bytes go to a temporary file beside it
// first, and only once they're flushed does move() put that file in the game file's place.
// Chrome's createWritable() already works this way, with a swap file of its own.
//
// Where move() won't replace a file that's there, the old file is removed first and the new one
// moved into its place. A save cut off between the two leaves no game file, only the complete
// temporary one, so readers use readFileOrSaved, which falls back to it.
//
// This module has no imports, so the worker can use it and node:test can run it as it is
// (test/opfs-safe-write.test.mjs).

/** Ends the name of the temporary file a save writes first. Not a draft's own file. */
export const OPFS_TEMP_SUFFIX = ".qv-saving";

export function isOpfsTempFile(name: string): boolean {
    return name.endsWith(OPFS_TEMP_SUFFIX);
}

// createSyncAccessHandle and move() aren't in this project's TS DOM lib yet
export interface SyncAccessHandle {
    truncate(size: number): void;
    write(buffer: Uint8Array, options?: { at?: number }): number;
    flush(): void;
    close(): void;
}

export interface SafeWriteFileHandle {
    createSyncAccessHandle(): Promise<SyncAccessHandle>;
    move?(destination: SafeWriteDirectory, newName: string): Promise<void>;
}

export interface SafeWriteDirectory {
    getFileHandle(name: string, options?: { create?: boolean }): Promise<SafeWriteFileHandle>;
    removeEntry(name: string): Promise<void>;
}

async function writeWhole(file: SafeWriteFileHandle, data: Uint8Array): Promise<void> {
    const handle = await file.createSyncAccessHandle();
    try {
        handle.truncate(0);
        // Moved over the old file below, so a write that's short (the storage is full) mustn't
        // count as done
        const written = handle.write(data, { at: 0 });
        if (written !== data.length) throw new Error(`Wrote ${written} of ${data.length} bytes`);
        handle.flush();
    } finally {
        handle.close();
    }
}

export async function writeFileSafely(dir: SafeWriteDirectory, filename: string, data: Uint8Array): Promise<void> {
    const tempName = filename + OPFS_TEMP_SUFFIX;
    const temp = await dir.getFileHandle(tempName, { create: true });
    if (typeof temp.move === "function") {
        await writeWhole(temp, data);
        try {
            // Replaces the game file in one step
            await temp.move(dir, filename);
        } catch {
            // A browser whose move() won't replace a file that's there (Safari before 2023)
            await dir.removeEntry(filename).catch(() => {});
            await temp.move(dir, filename);
        }
        return;
    }

    // No move() at all: write in place, as before
    await writeWhole(await dir.getFileHandle(filename, { create: true }), data);
    await dir.removeEntry(tempName).catch(() => {});
}

export interface ReadDirectory {
    getFileHandle(name: string): Promise<{ getFile(): Promise<File> }>;
}

/**
 * Reads a file writeFileSafely wrote. If it isn't there, but its temporary file is, a save was
 * cut off after removing the old file and before moving the new one into its place, so the
 * temporary file has all of the new one. Throws, as getFileHandle does, if neither is there.
 */
export async function readFileOrSaved(dir: ReadDirectory, filename: string): Promise<File> {
    let handle;
    try {
        handle = await dir.getFileHandle(filename);
    } catch (err) {
        try {
            handle = await dir.getFileHandle(filename + OPFS_TEMP_SUFFIX);
        } catch {
            throw err;
        }
    }
    return handle.getFile();
}
