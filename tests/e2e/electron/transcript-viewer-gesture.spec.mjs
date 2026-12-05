// Main opens the TranscriptViewer for a player window's window.open, and an
// open viewer is reloaded and brought forward. A game's script could do that
// on a timer, so the viewer kept taking focus from the player, who couldn't
// type a command (#3366). Now main does it only for a real click, key or tap
// in the window, once each, as a browser's popup blocker would.
//
// Uses Playwright's Electron launcher (through ../lib/electron.mjs) against the already-built
// src/ElectronApp/dist — run electron.sh once first (or the build steps
// inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { electron } from '../lib/electron.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

test('transcript-viewer-gesture', async () => {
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
        await win.waitForFunction(() => !!window.electronApp?.player, null, { timeout: 30000 });
        const [playerWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.evaluate(() => window.electronApp.player.openWindow({ id: 'transcript-viewer-gesture-id' })),
        ]);
        await playerWindow.waitForLoadState('domcontentloaded');

        const viewers = () => app.evaluate(({ BrowserWindow }) =>
            BrowserWindow.getAllWindows().filter(w => w.webContents.getURL().includes('/player/TranscriptViewer/')).length);
        // The game opens the viewer on a timer, with nothing the player did behind it.
        const spam = () => playerWindow.evaluate(() => {
            window.__spam = setInterval(() => window.open('TranscriptViewer/index.html'), 100);
        });
        const stopSpam = () => playerWindow.evaluate(() => clearInterval(window.__spam));

        await spam();
        await new Promise(resolve => setTimeout(resolve, 2500));
        if (await viewers() !== 0) throw new Error('a game\'s timer opened the TranscriptViewer');
        console.log('PASS: a game\'s timer can\'t open the TranscriptViewer');
        await stopSpam();

        // The player's click opens it.
        await playerWindow.evaluate(() => {
            const link = document.createElement('a');
            link.id = 'view-transcript';
            link.href = 'TranscriptViewer/index.html';
            link.target = '_blank';
            link.textContent = 'view transcript';
            link.style.cssText = 'position:fixed;top:0;left:0;z-index:2147483647;background:white';
            document.body.appendChild(link);
        });
        const [viewer] = await Promise.all([
            app.waitForEvent('window'),
            playerWindow.click('#view-transcript'),
        ]);
        await viewer.waitForLoadState('domcontentloaded');
        console.log('PASS: the player\'s click opens the TranscriptViewer');

        // Once it's open, the timer can't reload it or bring it forward either. A marker on the
        // viewer's page goes if the page reloads.
        await new Promise(resolve => setTimeout(resolve, 2500));
        await viewer.evaluate(() => { window.__notReloaded = true; });
        await spam();
        await new Promise(resolve => setTimeout(resolve, 2500));
        await stopSpam();
        if (!(await viewer.evaluate(() => window.__notReloaded === true))) throw new Error('a game\'s timer reloaded the open TranscriptViewer');
        if (await viewers() !== 1) throw new Error(`${await viewers()} TranscriptViewer windows are open`);
        console.log('PASS: a game\'s timer can\'t reload the open TranscriptViewer or bring it forward');

        // Another click of the player's does.
        await playerWindow.click('#view-transcript');
        await viewer.waitForFunction(() => window.__notReloaded !== true, null, { timeout: 10000 });
        console.log('PASS: the player\'s next click reloads it');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir);
    }
});
