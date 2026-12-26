// Notices when the open game file, or a library beside it, is changed by something other than
// this app. ipc/file-watch.ts connects it to the editor.
//
// Kept free of any electron import so test/file-watcher.test.ts can run it under plain node.
import { promises as fs, watch as fsWatch, type FSWatcher } from "node:fs";
import path from "node:path";

export interface FileWatcherOptions {
    // Many editors emit several writes per save, so a burst of events makes one check. When
    // polling, a change is reported once two looks this far apart find the same thing.
    debounceMs?: number;
    // How often to look at the files when the folder can't be watched.
    pollMs?: number;
    // For the tests, which can't make a real watch fail.
    watchFolder?: (dirPath: string, listener: () => void) => FSWatcher;
}

// One watch() call's state. Each call gets its own, so that anything still running for an
// earlier call can't touch a newer one's.
interface Session {
    dirPath: string;
    baseline: Map<string, number>; // filename -> mtimeMs, or MISSING or UNREACHABLE
    watcher: FSWatcher | null;
    timer: ReturnType<typeof setTimeout> | null; // the debounce, or the next poll
    unsettled: string | null; // the change the last poll saw, until another poll confirms it
}

// Lower than any real time, so a file that comes back counts as changed.
const MISSING = 0;
const UNREACHABLE = -1;

async function statMtime(fullPath: string): Promise<number | null> {
    try {
        return (await fs.stat(fullPath)).mtimeMs;
    } catch {
        // Deleted/renamed mid-edit (e.g. an external editor's atomic-save swap
        // caught between unlink and rename) — best effort, a later event will
        // restat successfully once the file settles.
        return null;
    }
}

// For polling, which is mostly of network shares: a share that has dropped out isn't the same as
// a file that has been deleted. Some systems say "not found" for both, so check the folder too.
async function statForPoll(dirPath: string, filename: string): Promise<{ mtime: number; size: number }> {
    try {
        const stats = await fs.stat(path.join(dirPath, filename));
        return { mtime: stats.mtimeMs, size: stats.size };
    } catch (err) {
        const notFound = (err as NodeJS.ErrnoException).code === "ENOENT";
        const folderThere = notFound && await fs.stat(dirPath).then(() => true, () => false);
        return { mtime: folderThere ? MISSING : UNREACHABLE, size: 0 };
    }
}

export class FileWatcher {
    private session: Session | null = null;
    private readonly onChanged: (filenames: string[]) => void;
    private readonly debounceMs: number;
    private readonly pollMs: number;
    private readonly watchFolder: (dirPath: string, listener: () => void) => FSWatcher;

    constructor(onChanged: (filenames: string[]) => void, options: FileWatcherOptions = {}) {
        this.onChanged = onChanged;
        this.debounceMs = options.debounceMs ?? 400;
        this.pollMs = options.pollMs ?? 2000;
        this.watchFolder = options.watchFolder ?? ((dirPath, listener) => fsWatch(dirPath, listener));
    }

    // Replaces whatever was watched before, and takes the files as they are now as unchanged.
    async watch(dirPath: string, filenames: string[]): Promise<void> {
        this.stop();
        const session: Session = { dirPath, baseline: new Map(), watcher: null, timer: null, unsettled: null };
        this.session = session;
        for (const filename of filenames) {
            session.baseline.set(filename, await statMtime(path.join(dirPath, filename)) ?? MISSING);
        }
        if (this.session !== session) return; // superseded while reading the files

        try {
            const watcher = this.watchFolder(dirPath, () => {
                if (this.session !== session || session.watcher !== watcher) return;
                if (session.timer) clearTimeout(session.timer);
                session.timer = setTimeout(() => {
                    session.timer = null;
                    void this.check(session);
                }, this.debounceMs);
            });
            session.watcher = watcher;
            // A watch can also fail after it has started: Windows does this for some network
            // shares (#3535). With no listener, Node throws the error as an uncaught exception.
            watcher.on("error", () => {
                watcher.close();
                if (this.session !== session || session.watcher !== watcher) return;
                session.watcher = null;
                this.schedulePoll(session);
            });
        } catch {
            this.schedulePoll(session);
        }
    }

    stop(): void {
        const session = this.session;
        this.session = null;
        session?.watcher?.close();
        if (session?.timer) clearTimeout(session.timer);
    }

    // Each poll starts the wait for the next one only when it's done, so they can't pile up on a
    // slow share.
    private schedulePoll(session: Session, delay = this.pollMs): void {
        if (session.timer) clearTimeout(session.timer);
        session.timer = setTimeout(() => {
            session.timer = null;
            void this.poll(session);
        }, delay);
    }

    private async poll(session: Session): Promise<void> {
        const changes = new Map<string, { mtime: number; size: number }>();
        for (const [filename, known] of session.baseline) {
            const now = await statForPoll(session.dirPath, filename);
            if (this.session !== session) return; // superseded by a newer watch() call
            if (now.mtime === UNREACHABLE) {
                // Not reported, but it will be when the share is back: a save may have found the
                // file missing in the meantime, and this is what tells the editor to look again.
                session.baseline.set(filename, UNREACHABLE);
            } else if (now.mtime > known || (now.mtime === MISSING && known !== MISSING)) {
                changes.set(filename, now);
            }
        }
        // Something may still be writing the file, or be about to rename a new copy into place.
        const seen = changes.size > 0 ? JSON.stringify([...changes]) : null;
        if (seen !== session.unsettled) {
            session.unsettled = seen;
            this.schedulePoll(session, seen === null ? this.pollMs : this.debounceMs);
            return;
        }
        session.unsettled = null;
        this.schedulePoll(session);
        if (changes.size === 0) return;
        for (const [filename, { mtime }] of changes) session.baseline.set(filename, mtime);
        this.onChanged([...changes.keys()]);
    }

    private async check(session: Session): Promise<void> {
        const changed: string[] = [];
        for (const [filename, knownMtime] of session.baseline) {
            const mtime = await statMtime(path.join(session.dirPath, filename));
            if (this.session !== session) return; // superseded by a newer watch() call
            if (mtime === null) {
                // Gone: reported too, so the editor can stop its next save from putting the file
                // back. MISSING makes it count as changed again if it comes back.
                if (knownMtime !== MISSING) {
                    session.baseline.set(filename, MISSING);
                    changed.push(filename);
                }
            } else if (mtime > knownMtime) {
                session.baseline.set(filename, mtime);
                changed.push(filename);
            }
        }
        if (changed.length > 0) this.onChanged(changed);
    }
}
