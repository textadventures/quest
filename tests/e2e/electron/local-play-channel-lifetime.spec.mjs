// A game opened from the Play tab gets its images, sounds and scripts over
// its own handoff channel (local-play.ts), which also holds the game's bytes.
// That channel should live exactly as long as the game's window:
//  - closing the window closes it, so the bytes go too (they used to stay
//    until the editor left the Play tab);
//  - leaving the Play tab leaves it open, so a window still playing keeps
//    loading its files (leaving the Play tab used to close every channel).
//
// A probe window on the same origin asks each channel for a file, as the
// game's window would, to see whether it is still answered.
//
// Uses Playwright's Electron launcher (through ../lib/electron.mjs) against the already-built
// src/ElectronApp/dist — run electron.sh once first (or the build steps
// inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { electron } from '../lib/electron.mjs';
import { mkdtempSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

test('local-play-channel-lifetime', async () => {
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');

    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    const gameDir = mkdtempSync(join(tmpdir(), 'quest-electron-play-'));
    const fixturesDir = join(import.meta.dirname, '..', 'fixtures');
    copyFileSync(join(fixturesDir, 'restart-test.aslx'), join(gameDir, 'restart-test.aslx'));
    copyFileSync(join(fixturesDir, 'restart-test.js'), join(gameDir, 'restart-test.js'));

    let app;
    try {
        app = await electron.launch({
            executablePath: electronExecutablePath,
            args: [electronAppDir, `--user-data-dir=${userDataDir}`],
        });
        const win = await app.firstWindow();
        await app.evaluate(({ dialog }, fp) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fp] });
        }, join(gameDir, 'restart-test.aslx'));
        await win.waitForSelector('button:has-text("Open a game file…")', { timeout: 30000 });

        const launch = async () => {
            const [playerWindow] = await Promise.all([
                app.waitForEvent('window'),
                win.click('button:has-text("Open a game file…")'),
            ]);
            await playerWindow.waitForFunction(() => document.title === 'Simple', null, { timeout: 30000 });
            return { playerWindow, handoff: new URL(playerWindow.url()).searchParams.get('handoff') };
        };
        const first = await launch();
        const second = await launch();

        const [probe] = await Promise.all([
            app.waitForEvent('window'),
            win.evaluate(() => window.electronApp.player.openWindow({ id: 'local-play-channel-lifetime-probe' })),
        ]);
        await probe.waitForLoadState('domcontentloaded');
        // Whether a window's channel still answers a resource request.
        const answers = handoff => probe.evaluate(token => new Promise((resolve) => {
            const bc = new BroadcastChannel(`quest-play-local:${token}`);
            const id = `probe-${Math.random()}`;
            const timer = setTimeout(() => { bc.close(); resolve(false); }, 3000);
            bc.onmessage = ({ data }) => {
                if (data.type === 'resource-response' && data.id === id) {
                    clearTimeout(timer);
                    bc.close();
                    resolve(!!data.dataUrl);
                }
            };
            bc.postMessage({ type: 'resource-request', id, name: 'restart-test.js' });
        }), handoff);

        if (!(await answers(first.handoff)) || !(await answers(second.handoff))) {
            throw new Error('a game window\'s channel didn\'t answer while the window was open');
        }
        console.log('PASS: each open game window\'s channel answers');

        // Closing a game's window closes its channel, and only that one.
        await first.playerWindow.close();
        const deadline = Date.now() + 10000;
        while (await answers(first.handoff)) {
            if (Date.now() > deadline) throw new Error('a closed game window\'s channel still answers, holding the game');
        }
        if (!(await answers(second.handoff))) throw new Error('closing one game\'s window closed another game\'s channel');
        console.log('PASS: closing a game\'s window closes its channel, and leaves the others');

        // Leaving the Play tab (a client-side navigation, so this page and its
        // channels stay) leaves an open window's channel answering.
        await win.click('nav a:has-text("Create")');
        await win.waitForURL(url => url.pathname.endsWith('/open'), { timeout: 10000 });
        if (!(await answers(second.handoff))) throw new Error('leaving the Play tab closed an open game window\'s channel');
        console.log('PASS: leaving the Play tab leaves an open game window\'s channel answering');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir, gameDir);
    }
});
