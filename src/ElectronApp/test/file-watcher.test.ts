// Runs the TypeScript directly, so needs Node 22.18 or later (or 23.6+).
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtempSync, renameSync, rmSync, unlinkSync, utimesSync, writeFileSync, type FSWatcher } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { FileWatcher } from "../src/file-watcher.ts";

// Stands in for fs.watch's result, so a test can make it fail as Windows does on some shares.
class FakeWatch extends EventEmitter {
    closed = false;
    listener: () => void;
    constructor(listener: () => void) {
        super();
        this.listener = listener;
    }
    close(): void { this.closed = true; }
    fail(): void { this.emit("error", new Error("UNKNOWN: unknown error, watch")); }
}

function setUp(t: TestContext, startError?: Error, debounceMs = 5) {
    const dir = mkdtempSync(path.join(tmpdir(), "quest-file-watcher-"));
    const file = path.join(dir, "game.aslx");
    writeFileSync(file, "one");
    let mtime = 1_700_000_000;
    // Sets the time itself: two quick writes can get the same one on a coarse file system.
    const touch = () => { writeFileSync(file, "changed"); utimesSync(file, ++mtime, mtime); };
    touch();
    const watches: FakeWatch[] = [];
    const reports: string[][] = [];
    const watcher = new FileWatcher((names) => reports.push(names), {
        debounceMs,
        pollMs: 10,
        watchFolder: (_dir, listener) => {
            if (startError) throw startError;
            const watch = new FakeWatch(listener);
            watches.push(watch);
            return watch as unknown as FSWatcher;
        },
    });
    t.after(() => { watcher.stop(); rmSync(dir, { recursive: true, force: true }); });
    return { dir, file, touch, watches, reports, watcher };
}

async function waitForReports(reports: string[][], count: number): Promise<void> {
    for (let i = 0; i < 500 && reports.length < count; i++) await delay(10);
    assert.equal(reports.length, count);
}

test("reports a change when the folder's watch does, and doesn't poll", async (t) => {
    const { dir, touch, watches, reports, watcher } = setUp(t);
    await watcher.watch(dir, ["game.aslx"]);
    touch();
    await delay(100);
    assert.deepEqual(reports, []);
    watches[0].listener();
    await waitForReports(reports, 1);
    assert.deepEqual(reports, [["game.aslx"]]);
});

test("polls once a watch that had started fails (#3535)", async (t) => {
    const { dir, file, touch, watches, reports, watcher } = setUp(t);
    await watcher.watch(dir, ["game.aslx"]);
    watches[0].fail(); // throws if nothing listens for it
    assert.equal(watches[0].closed, true);
    await delay(50);
    assert.deepEqual(reports, [], "nothing has changed yet");
    touch();
    await waitForReports(reports, 1);
    touch();
    await waitForReports(reports, 2);
    unlinkSync(file);
    await waitForReports(reports, 3);
    touch();
    await waitForReports(reports, 4);
});

test("polls when the watch can't start", async (t) => {
    const { dir, touch, reports, watcher } = setUp(t, new Error("ENOSYS"));
    await watcher.watch(dir, ["game.aslx"]);
    touch();
    await waitForReports(reports, 1);
});

test("polling waits until a file has stopped changing", async (t) => {
    const { dir, touch, watches, reports, watcher } = setUp(t, undefined, 200);
    await watcher.watch(dir, ["game.aslx"]);
    watches[0].fail();
    for (let i = 0; i < 12; i++) {
        touch();
        await delay(50);
        assert.deepEqual(reports, [], "still being written");
    }
    await waitForReports(reports, 1);
    await delay(300);
    assert.equal(reports.length, 1);
});

test("polling doesn't report a share that drops out as deleted, but does report it coming back", async (t) => {
    const { dir, watches, reports, watcher } = setUp(t);
    const away = `${dir}-away`;
    t.after(() => rmSync(away, { recursive: true, force: true }));
    await watcher.watch(dir, ["game.aslx"]);
    watches[0].fail();
    renameSync(dir, away);
    await delay(100);
    assert.deepEqual(reports, []);
    renameSync(away, dir);
    await waitForReports(reports, 1);
});

test("stops polling when told to stop, and when a newer watch works", async (t) => {
    const { dir, touch, watches, reports, watcher } = setUp(t);
    await watcher.watch(dir, ["game.aslx"]);
    watches[0].fail();
    await watcher.watch(dir, ["game.aslx"]);
    touch();
    await delay(100);
    assert.deepEqual(reports, []);
    watches[0].fail(); // a late error from the old watch leaves the new one alone
    assert.equal(watches[1].closed, false);
    watches[1].fail();
    watcher.stop();
    await delay(100);
    assert.deepEqual(reports, []);
});

test("overlapping calls leave only the newest watch open", async (t) => {
    const { dir, watches, watcher } = setUp(t);
    await Promise.all([watcher.watch(dir, ["game.aslx"]), watcher.watch(dir, ["game.aslx"])]);
    assert.equal(watches.filter((w) => !w.closed).length, 1);
    watcher.stop();
    assert.equal(watches.filter((w) => !w.closed).length, 0);
});
