// Main opens the TranscriptViewer for a player window's window.open, and an
// open viewer used to be reloaded, raised and focused each time. A game's
// script could do that on a timer, so the viewer kept taking focus from the
// player, who couldn't type a command (#3366). Now no request takes focus:
// a new viewer is shown without focus, an open one is only reloaded (at most
// every 2 s), and without a click of the player's a new viewer opens at most
// every 30 s, so one the player closes doesn't come straight back.
//
// The windows in these tests are shown without being activated
// (lib/electron-background.cjs), so focus itself can't be checked: main's
// focus(), show() and moveTop() calls are counted instead.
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

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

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

        // Counts what main does to the viewer: windows, loads, and anything that would raise or
        // focus one.
        await app.evaluate(({ BrowserWindow, app: electronApp }) => {
            globalThis.__viewer = { loads: 0, raised: [] };
            const isViewer = w => w.webContents.getURL().includes('/player/TranscriptViewer/');
            for (const method of ['focus', 'show', 'moveTop']) {
                const original = BrowserWindow.prototype[method];
                BrowserWindow.prototype[method] = function (...args) {
                    if (isViewer(this)) globalThis.__viewer.raised.push(method);
                    return original.apply(this, args);
                };
            }
            electronApp.on('browser-window-created', (_event, w) => {
                w.webContents.on('did-finish-load', () => { if (isViewer(w)) globalThis.__viewer.loads++; });
            });
        });
        const state = () => app.evaluate(({ BrowserWindow }) => ({
            ...globalThis.__viewer,
            open: BrowserWindow.getAllWindows().filter(w => w.webContents.getURL().includes('/player/TranscriptViewer/')).length,
        }));

        // The game asks for the viewer on a timer, with nothing the player did behind it.
        await playerWindow.evaluate(() => {
            window.__spam = setInterval(() => window.open('TranscriptViewer/index.html'), 100);
        });
        await wait(1500);
        let now = await state();
        if (now.open !== 1) throw new Error(`a game's timer opened ${now.open} TranscriptViewer windows`);
        console.log('PASS: a game\'s timer opens one TranscriptViewer');

        // While it's open, the timer only reloads it, at most every 2 s.
        const loadsBefore = now.loads;
        await wait(3000);
        now = await state();
        if (now.loads - loadsBefore > 2) throw new Error(`a game's timer reloaded the TranscriptViewer ${now.loads - loadsBefore} times in 3 s`);
        console.log(`PASS: the timer reloads the open viewer at most every 2 s (${now.loads - loadsBefore} in 3 s)`);

        // Typing in the game doesn't let it open or raise the viewer either.
        // A real click into the window first (the player's start screen covers its body).
        await playerWindow.mouse.click(5, 300);
        await playerWindow.keyboard.type('look at the room');
        await wait(500);

        // Closed by the player, it doesn't come straight back, whatever the player types.
        await app.evaluate(({ BrowserWindow }) => {
            for (const w of BrowserWindow.getAllWindows()) if (w.webContents.getURL().includes('/player/TranscriptViewer/')) w.close();
        });
        await wait(2500);
        await playerWindow.keyboard.type('inventory');
        await wait(1000);
        now = await state();
        if (now.open !== 0) throw new Error('a game\'s timer opened the TranscriptViewer again straight after the player closed it');
        console.log('PASS: closed by the player, the viewer doesn\'t come straight back');
        await playerWindow.evaluate(() => clearInterval(window.__spam));

        // The player's click opens it again at once.
        await playerWindow.evaluate(() => {
            const link = document.createElement('a');
            link.id = 'view-transcript';
            link.href = 'TranscriptViewer/index.html';
            link.target = '_blank';
            link.textContent = 'view transcript';
            link.style.cssText = 'position:fixed;top:0;left:0;z-index:2147483647;background:white';
            document.body.appendChild(link);
        });
        await Promise.all([
            app.waitForEvent('window'),
            playerWindow.click('#view-transcript'),
        ]);
        await wait(500);
        now = await state();
        if (now.open !== 1) throw new Error(`the player's click left ${now.open} TranscriptViewer windows open`);
        console.log('PASS: the player\'s click opens the viewer again');

        if (now.raised.length) throw new Error(`main raised or focused the TranscriptViewer: ${now.raised.join(', ')}`);
        console.log('PASS: the TranscriptViewer was never raised or focused over the player');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir);
    }
});
