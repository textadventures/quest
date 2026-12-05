// Safari doesn't support FileSystemFileHandle.createWritable() on the main thread —
// only the synchronous createSyncAccessHandle(), which is worker-only. This worker
// exists purely so opfs-writer.ts has somewhere to route writes on browsers like that.

import { writeFileSafely, type SafeWriteDirectory } from "./opfs-safe-write";

interface WriteMsg {
    id: number;
    path: string[];
    filename: string;
    data: ArrayBuffer;
}

async function resolveDir(path: string[]): Promise<FileSystemDirectoryHandle> {
    let dir: FileSystemDirectoryHandle = await navigator.storage.getDirectory();
    for (const segment of path) {
        dir = await dir.getDirectoryHandle(segment, { create: true });
    }
    return dir;
}

self.onmessage = async (e: MessageEvent<WriteMsg>) => {
    const { id, path, filename, data } = e.data;
    try {
        const dir = await resolveDir(path);
        await writeFileSafely(dir as unknown as SafeWriteDirectory, filename, new Uint8Array(data));
        self.postMessage({ id, ok: true });
    } catch (err) {
        self.postMessage({ id, ok: false, error: String(err) });
    }
};
