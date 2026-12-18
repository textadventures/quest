// Tells tabs that have the same local draft open about each other (#3481). While the editor shows
// a draft, its tab holds a Web Lock named after the draft's gameid, in shared mode, so it never
// keeps another tab waiting. Opening or replacing a draft first asks whether another tab holds
// that lock, and warns if one does.
//
// The lock only warns. What stops one tab saving over another's changes is the disk check
// (LocalDraftAdapter.checkDisk), which works whether or not the browser has Web Locks.

const LOCK_PREFIX = "questviva-draft:";

interface HeldLock {
    gameId: string;
    release: () => void;
}

let _held: HeldLock | null = null;
// Changes to which lock is held take turns, so a quick switch can't leave two held.
let _queue: Promise<void> = Promise.resolve();

function locks(): LockManager | null {
    return typeof navigator !== "undefined" && navigator.locks ? navigator.locks : null;
}

// Holds the lock for this draft, or for none (null), releasing any other this tab held.
export function holdDraftLock(gameId: string | null): Promise<void> {
    _queue = _queue.then(() => switchLock(gameId)).catch(() => {});
    return _queue;
}

async function switchLock(gameId: string | null): Promise<void> {
    if (_held?.gameId === gameId) return;
    _held?.release();
    _held = null;
    const manager = locks();
    if (!gameId || !manager) return;
    let release!: () => void;
    const released = new Promise<void>(resolve => { release = resolve; });
    // request() resolves only when the lock is released, so wait for it to be granted instead.
    await new Promise<void>((granted, failed) => {
        manager.request(LOCK_PREFIX + gameId, { mode: "shared" }, () => {
            granted();
            return released;
        }).catch(failed);
    });
    _held = { gameId, release };
}

// Whether a tab other than this one has this draft open in the editor. False when the browser
// has no Web Locks.
export async function isDraftOpenElsewhere(gameId: string): Promise<boolean> {
    const manager = locks();
    if (!manager) return false;
    await _queue;
    try {
        const { held = [] } = await manager.query();
        const holders = held.filter(lock => lock.name === LOCK_PREFIX + gameId).length;
        return holders > (_held?.gameId === gameId ? 1 : 0);
    } catch {
        return false;
    }
}
