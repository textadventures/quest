// Playwright's Electron launcher for the electron specs, with one change: the app starts
// invisible and in the background, so a local run doesn't put windows in front of
// whatever else is open on the machine or take focus from it. Import `electron` from here, not `_electron` from 'playwright'
// (check-workflow-manifest.mjs fails a spec that does the latter).
//
// It puts `-r electron-background.cjs` before the spec's own arguments, so Electron's
// main process loads that file before the app (see there for what it changes). Playwright
// drops NODE_OPTIONS from the environment it launches Electron with, so the file can't
// be preloaded that way. `-r` is read by the electron npm package's binary (what every
// spec passes as executablePath); a packaged app's binary would ignore the hook. QV_E2E_FOREGROUND=1 shows the windows as before, to watch a run.
//
// The hook answers native dialogs and shell.openExternal itself and writes a line about
// each to the file QV_E2E_HOOK_LOG names, which this passes on to the test's own
// stderr: a spec that hits a dialog or opens a link it didn't stub says so in its
// output. Not the app's stderr: Playwright starts reading that as soon as it spawns the
// app, and anything written before launch() returns (a dialog shown while the app
// starts) would be gone before a listener here could see it. The file is read from the
// start, while the app runs, and once more when launch() fails, the app closes or the
// test worker exits.
import { _electron } from 'playwright';
import { closeSync, mkdtempSync, openSync, readSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { StringDecoder } from 'node:string_decoder';

const backgroundHook = join(import.meta.dirname, 'electron-background.cjs');
const followInterval = 100;

// Follows the hook's file from the start, and passes its lines on as they come. stop()
// reads it one last time and removes it. It runs when the app closes, when launch()
// fails, and when the test worker exits, for a spec that never closes its app.
function followHookLog() {
    const dir = mkdtempSync(join(tmpdir(), 'qv-e2e-hook-'));
    const file = join(dir, 'hook.log');
    const fd = openSync(file, 'a+');
    const buffer = Buffer.alloc(64 * 1024);
    // A character split across two reads would otherwise come out as U+FFFD twice.
    const decoder = new StringDecoder('utf8');
    let position = 0;
    let pending = '';
    let closed = false;
    const forward = () => {
        for (let read; (read = readSync(fd, buffer, 0, buffer.length, position)) > 0; position += read) {
            pending += decoder.write(buffer.subarray(0, read));
        }
        const lines = pending.split('\n');
        pending = lines.pop();
        for (const line of lines) process.stderr.write(line + '\n');
    };
    const stop = () => {
        if (closed) return;
        closed = true;
        clearInterval(timer);
        process.off('exit', stop);
        // Nothing here may throw out of the app's close listener, or over the error a
        // failed launch() is about to throw. A folder left in the temp dir is harmless.
        try {
            forward();
            pending += decoder.end();
            if (pending) process.stderr.write(pending + '\n');
        } catch {
            // the lines already passed on are all there is
        }
        try {
            closeSync(fd);
            rmSync(dir, { recursive: true, force: true });
        } catch {
            // left for the OS to clear
        }
    };
    const timer = setInterval(forward, followInterval);
    timer.unref();
    process.once('exit', stop);
    return { file, stop };
}

export const electron = {
    async launch(options = {}) {
        if (process.env.QV_E2E_FOREGROUND === '1') return _electron.launch(options);
        const hookLog = followHookLog();
        let app;
        try {
            app = await _electron.launch({
                ...options,
                args: ['-r', backgroundHook, ...(options.args ?? [])],
                env: { ...(options.env ?? process.env), QV_E2E_HOOK_LOG: hookLog.file },
            });
        } catch (err) {
            hookLog.stop();
            throw err;
        }
        app.on('close', () => hookLog.stop());
        return app;
    },
};
