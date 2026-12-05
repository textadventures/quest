// Tests for the Safari draft-save path (../src/lib/filesystem/opfs-safe-write.ts), against an
// in-memory stand-in for an OPFS directory. Run with `npm test` in src/AppShell: Node runs the
// TypeScript directly, so they need no npm install.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isOpfsTempFile, OPFS_TEMP_SUFFIX, writeFileSafely } from '../src/lib/filesystem/opfs-safe-write.ts';

const bytes = text => new TextEncoder().encode(text);
const text = data => new TextDecoder().decode(data);

/**
 * A directory of files held in memory. A sync handle writes straight into the file, like OPFS's.
 * failWrite: the name of a file whose next write stops part-way, as a save cut off would.
 * move: false for a browser with no move(), 'no-replace' for one whose move() won't replace a
 * file that's there.
 */
function memoryDirectory({ failWrite, move = true } = {}) {
    const files = new Map();
    const dir = {
        files,
        async getFileHandle(name, { create = false } = {}) {
            if (!files.has(name)) {
                if (!create) throw new Error(`NotFoundError: ${name}`);
                files.set(name, new Uint8Array());
            }
            let current = name;
            const handle = {
                async createSyncAccessHandle() {
                    return {
                        truncate(size) { files.set(current, files.get(current).slice(0, size)); },
                        write(data, { at = 0 } = {}) {
                            const old = files.get(current);
                            const out = new Uint8Array(Math.max(old.length, at + data.length));
                            out.set(old);
                            if (current === failWrite) {
                                out.set(data.slice(0, Math.floor(data.length / 2)), at);
                                files.set(current, out.slice(0, at + Math.floor(data.length / 2)));
                                throw new Error('cut off');
                            }
                            out.set(data, at);
                            files.set(current, out);
                            return data.length;
                        },
                        flush() {},
                        close() {},
                    };
                },
            };
            if (move) {
                handle.move = async (destination, newName) => {
                    assert.equal(destination, dir);
                    if (move === 'no-replace' && files.has(newName)) throw new Error('InvalidModificationError');
                    files.set(newName, files.get(current));
                    files.delete(current);
                    current = newName;
                };
            }
            return handle;
        },
        async removeEntry(name) {
            if (!files.delete(name)) throw new Error(`NotFoundError: ${name}`);
        },
    };
    return dir;
}

test('a save replaces the game file and leaves no temporary file', async () => {
    const dir = memoryDirectory();
    dir.files.set('game.aslx', bytes('old game'));
    await writeFileSafely(dir, 'game.aslx', bytes('new game, longer'));
    assert.equal(text(dir.files.get('game.aslx')), 'new game, longer');
    assert.deepEqual([...dir.files.keys()], ['game.aslx']);
});

test('a save cut off part-way leaves the game file as it was (#3261)', async () => {
    const dir = memoryDirectory({ failWrite: `game.aslx${OPFS_TEMP_SUFFIX}` });
    dir.files.set('game.aslx', bytes('old game'));
    await assert.rejects(writeFileSafely(dir, 'game.aslx', bytes('new game, longer')), /cut off/);
    assert.equal(text(dir.files.get('game.aslx')), 'old game');
});

test('the next save after one cut off works, and tidies up', async () => {
    const dir = memoryDirectory({ failWrite: `game.aslx${OPFS_TEMP_SUFFIX}` });
    dir.files.set('game.aslx', bytes('old game'));
    await assert.rejects(writeFileSafely(dir, 'game.aslx', bytes('new game')));
    const next = memoryDirectory();
    for (const [name, data] of dir.files) next.files.set(name, data);
    await writeFileSafely(next, 'game.aslx', bytes('newer game'));
    assert.equal(text(next.files.get('game.aslx')), 'newer game');
    assert.deepEqual([...next.files.keys()], ['game.aslx']);
});

test('a new file is written', async () => {
    const dir = memoryDirectory();
    await writeFileSafely(dir, 'meta.json', bytes('{}'));
    assert.deepEqual([...dir.files.entries()].map(([n, d]) => [n, text(d)]), [['meta.json', '{}']]);
});

test('a browser with no move() writes in place', async () => {
    const dir = memoryDirectory({ move: false });
    dir.files.set('game.aslx', bytes('old game, longer'));
    await writeFileSafely(dir, 'game.aslx', bytes('new game'));
    assert.equal(text(dir.files.get('game.aslx')), 'new game');
    assert.deepEqual([...dir.files.keys()], ['game.aslx']);
});

test('a browser whose move() won\'t replace a file writes in place', async () => {
    const dir = memoryDirectory({ move: 'no-replace' });
    dir.files.set('game.aslx', bytes('old game, longer'));
    await writeFileSafely(dir, 'game.aslx', bytes('new game'));
    assert.equal(text(dir.files.get('game.aslx')), 'new game');
    assert.deepEqual([...dir.files.keys()], ['game.aslx']);
});

test('the temporary file isn\'t one of the draft\'s own', () => {
    assert.equal(isOpfsTempFile(`game.aslx${OPFS_TEMP_SUFFIX}`), true);
    assert.equal(isOpfsTempFile('game.aslx'), false);
    assert.equal(isOpfsTempFile('picture.png'), false);
});
