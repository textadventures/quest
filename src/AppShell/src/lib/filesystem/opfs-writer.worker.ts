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

// Writes to one file wait for the one before, as they share a temporary file and a sync
// access handle can't be opened on a file that has one open
const queues = new Map<string, Promise<void>>();

async function write({ path, filename, data }: WriteMsg): Promise<void> {
    const dir = await resolveDir(path);
    await writeFileSafely(dir as unknown as SafeWriteDirectory, filename, new Uint8Array(data));
}

self.onmessage = (e: MessageEvent<WriteMsg>) => {
    const { id } = e.data;
    const key = JSON.stringify([...e.data.path, e.data.filename]);
    const done = (queues.get(key) ?? Promise.resolve())
        .then(() => write(e.data))
        .then(
            () => self.postMessage({ id, ok: true }),
            err => self.postMessage({ id, ok: false, error: String(err) }),
        );
    queues.set(key, done);
    void done.then(() => {
        if (queues.get(key) === done) queues.delete(key);
    });
};
