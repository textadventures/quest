// Regression coverage for issue #3265: a game's window.open went straight to
// shell.openExternal, whatever the URL, so game JavaScript could make the OS
// open a file: path (launching an app) or any custom scheme handler. Only
// http, https and mailto links may leave the app now, from the player
// window's and the editor window's window.open handlers and from the
// shell:openExternal IPC handler.
//
// Replaces shell.openExternal in the main process with a recorder, so nothing
// really opens. The player window is a catalog one: the window.open handler
// is attached when the window is created, so the game itself needn't boot.
//
// Uses Playwright's _electron launcher against the already-built
// src/ElectronApp/dist - run electron.sh once first (or the build steps
// inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { _electron as electron } from 'playwright';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

const SAFE = ['https://example.com/safe-https', 'http://example.com/safe-http', 'mailto:someone@example.com'];
const UNSAFE = [
    'file:///System/Applications/Calculator.app',
    'smb://attacker.example/share',
    'vscode://file/etc/passwd',
    'ms-settings:',
];

test('open-external-schemes', async () => {
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');
    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));

    let app;
    try {
        app = await electron.launch({
            executablePath: electronExecutablePath,
            args: [electronAppDir, `--user-data-dir=${userDataDir}`],
        });
        const win = await app.firstWindow();
        await win.waitForSelector('button:has-text("Open a game file…")', { timeout: 30000 });

        await app.evaluate(({ shell }) => {
            globalThis.__openedExternally = [];
            shell.openExternal = async url => { globalThis.__openedExternally.push(url); };
        });
        const takeOpened = () => app.evaluate(() => globalThis.__openedExternally.splice(0));

        const check = async (where, opened) => {
            const unexpected = opened.filter(url => !SAFE.includes(url));
            const missing = SAFE.filter(url => !opened.includes(url));
            if (unexpected.length || missing.length) {
                throw new Error(`${where}: opened ${JSON.stringify(opened)}; ` +
                    `unexpected ${JSON.stringify(unexpected)}, missing ${JSON.stringify(missing)}`);
            }
            console.log(`PASS: ${where} sent only http/https/mailto links to the OS`);
        };

        // The player window, where game JavaScript runs.
        const [playerWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.evaluate(() => window.electronApp.player.openWindow({ id: 'open-external-test' })),
        ]);
        await playerWindow.waitForLoadState('domcontentloaded');
        await playerWindow.evaluate(urls => { for (const url of urls) window.open(url); }, [...UNSAFE, ...SAFE]);
        // setWindowOpenHandler runs in the main process after window.open
        // returns; wait until the safe links have arrived.
        await expectEventually(async () => (await app.evaluate(() => globalThis.__openedExternally.length)) >= SAFE.length);
        await check('player window window.open', await takeOpened());
        await playerWindow.close();

        // The editor window's own window.open handler.
        await win.evaluate(urls => { for (const url of urls) window.open(url); }, [...UNSAFE, ...SAFE]);
        await expectEventually(async () => (await app.evaluate(() => globalThis.__openedExternally.length)) >= SAFE.length);
        await check('editor window window.open', await takeOpened());

        // The shell:openExternal IPC handler behind window.electronApp.shell.
        const results = await win.evaluate(async urls => {
            const out = {};
            for (const url of urls) {
                try {
                    await window.electronApp.shell.openExternal(url);
                    out[url] = 'opened';
                } catch {
                    out[url] = 'rejected';
                }
            }
            return out;
        }, [...UNSAFE, ...SAFE]);
        for (const url of UNSAFE) {
            if (results[url] !== 'rejected') throw new Error(`shell:openExternal did not reject ${url}`);
        }
        for (const url of SAFE) {
            if (results[url] !== 'opened') throw new Error(`shell:openExternal did not open ${url}`);
        }
        await check('shell:openExternal IPC', await takeOpened());
    } finally {
        if (app) await app.close();
        removeTempDirs(userDataDir);
    }
});

async function expectEventually(predicate, timeout = 5000) {
    const start = Date.now();
    while (!(await predicate())) {
        if (Date.now() - start > timeout) throw new Error('Timed out waiting for openExternal calls');
        await new Promise(resolve => setTimeout(resolve, 50));
    }
}
