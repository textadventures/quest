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
// each to the app's stderr. Playwright keeps the app's output to itself, so those lines
// are passed on to the test's own stderr here: a spec that hits a dialog or opens a link
// it didn't stub says so in its output.
import { _electron } from 'playwright';
import { join } from 'node:path';

const backgroundHook = join(import.meta.dirname, 'electron-background.cjs');
const hookLinePrefix = '[e2e] ';

function forwardHookLines(stream) {
    let pending = '';
    stream.on('data', (chunk) => {
        const lines = (pending + chunk).split('\n');
        pending = lines.pop();
        for (const line of lines) {
            if (line.startsWith(hookLinePrefix)) process.stderr.write(line + '\n');
        }
    });
}

export const electron = {
    async launch(options = {}) {
        if (process.env.QV_E2E_FOREGROUND === '1') return _electron.launch(options);
        const app = await _electron.launch({ ...options, args: ['-r', backgroundHook, ...(options.args ?? [])] });
        const stderr = app.process().stderr;
        if (stderr) forwardHookLines(stderr);
        return app;
    },
};
