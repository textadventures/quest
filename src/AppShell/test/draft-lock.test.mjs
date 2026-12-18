// Tests for the lock that tells tabs with the same local draft open about each other
// (../src/lib/filesystem/draft-lock.ts, #3481), against an in-memory stand-in for the Web Locks
// API that several "tabs" share. Run with `npm test` in src/AppShell.

import assert from 'node:assert/strict';
import { test } from 'node:test';

// One LockManager per tab, all sharing the same held locks, as a browser's tabs do. Only shared
// mode is needed: it's granted at once.
const held = [];
function lockManager(clientId) {
    return {
        async request(name, options, callback) {
            const lock = { name, mode: options.mode, clientId };
            held.push(lock);
            try {
                return await callback(lock);
            } finally {
                held.splice(held.indexOf(lock), 1);
            }
        },
        async query() {
            return { held: held.map(lock => ({ ...lock })), pending: [] };
        },
    };
}

Object.defineProperty(globalThis, 'navigator', { value: { locks: lockManager('this-tab') }, configurable: true });
const { holdDraftLock, isDraftOpenElsewhere } = await import('../src/lib/filesystem/draft-lock.ts');

// Another tab, which holds a lock until it lets it go.
async function otherTabOpens(gameId) {
    let release;
    const released = new Promise(resolve => { release = resolve; });
    let granted;
    const isGranted = new Promise(resolve => { granted = resolve; });
    void lockManager('other-tab').request(`questviva-draft:${gameId}`, { mode: 'shared' }, () => {
        granted();
        return released;
    });
    await isGranted;
    return release;
}

test('a draft open only in this tab is not open elsewhere', async () => {
    await holdDraftLock('a');
    assert.equal(await isDraftOpenElsewhere('a'), false);
    await holdDraftLock(null);
    assert.equal(held.length, 0);
});

test('a draft open in another tab is open elsewhere, whether or not this tab has it open', async () => {
    const release = await otherTabOpens('b');
    assert.equal(await isDraftOpenElsewhere('b'), true);
    await holdDraftLock('b');
    assert.equal(await isDraftOpenElsewhere('b'), true);
    assert.equal(await isDraftOpenElsewhere('c'), false);
    release();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(await isDraftOpenElsewhere('b'), false);
    await holdDraftLock(null);
});

test('switching drafts releases the lock for the old one', async () => {
    await holdDraftLock('d');
    await holdDraftLock('e');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(held.map(lock => lock.name), ['questviva-draft:e']);
    // Holding the same draft again doesn't take a second lock
    await holdDraftLock('e');
    assert.equal(held.length, 1);
    await holdDraftLock(null);
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(held.length, 0);
});

test('quick switches leave only the last lock held', async () => {
    void holdDraftLock('f');
    void holdDraftLock('g');
    await holdDraftLock('h');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(held.map(lock => lock.name), ['questviva-draft:h']);
    await holdDraftLock(null);
});

test('with no Web Locks, nothing is open elsewhere and holding does nothing', async () => {
    const locks = navigator.locks;
    delete navigator.locks;
    try {
        await holdDraftLock('i');
        assert.equal(await isDraftOpenElsewhere('i'), false);
        await holdDraftLock(null);
    } finally {
        navigator.locks = locks;
    }
});
