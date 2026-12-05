// Writes a whole file in OPFS with the synchronous access handle, which is all Safari has
// (see opfs-writer.worker.ts). The handle writes in place, so truncating the game file and then
// writing it leaves it short if the save is cut off between the two: the tab is closed, the page
// is discarded or the device sleeps (#3261). So the new bytes go to a temporary file beside it
// first, and only once they're flushed does move() put that file in the game file's place.
// Chrome's createWritable() already works this way, with a swap file of its own.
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
        handle.write(data, { at: 0 });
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
            return;
        } catch {
            // A browser whose move() won't replace a file that's there (Safari before 2023).
            // Write in place, as before; the complete copy stays until that has worked.
        }
    }

    await writeWhole(await dir.getFileHandle(filename, { create: true }), data);
    await dir.removeEntry(tempName).catch(() => {});
}
