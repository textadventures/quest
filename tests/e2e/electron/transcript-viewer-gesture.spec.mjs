// Main opens the TranscriptViewer for a player window's window.open, and an
// open viewer used to be reloaded, raised and focused each time. A game's
// script could do that on a timer, so the viewer kept taking focus from the
// player, who couldn't type a command (#3366). Now a request without the
// player's click never takes focus: a new viewer is shown without focus, an
// open one is only reloaded (at most every 2 s), and a new viewer opens at
// most every 30 s, so one the player closes doesn't come straight back. The
// player's own click in the game (on "view transcript") brings the viewer
// forward (#3382), and a game's timer can use such a click only once.
//
// The windows in these tests are shown without being activated
// (lib/electron-background.cjs), so focus itself can't be checked: main's
// focus(), show() and moveTop() calls are counted instead. And as no window
// ever has focus here, the player window is made to say it has, as it would
// while the player plays (a click in a window without focus, the one that
// brings it forward, never raises the viewer: see
// transcript-viewer-requests.test.ts).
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
            globalThis.__viewer = { loads: 0, raised: [], keys: 0 };
            const isViewer = w => w.webContents.getURL().includes('/player/TranscriptViewer/');
            const originalIsFocused = BrowserWindow.prototype.isFocused;
            BrowserWindow.prototype.isFocused = function () {
                return this.webContents.getURL().includes('/player/?id=') ? true : originalIsFocused.call(this);
            };
            // The player window's key presses, as main sees them.
            for (const w of BrowserWindow.getAllWindows()) {
                if (!w.webContents.getURL().includes('/player/?id=')) continue;
                w.webContents.on('input-event', (_event, input) => { if (input.type === 'rawKeyDown' || input.type === 'keyDown') globalThis.__viewer.keys++; });
            }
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

        // Typing in the game doesn't let it raise the viewer: keys aren't the player's click.
        await playerWindow.keyboard.type('look at the room');
        await wait(1000);
        now = await state();
        if (now.keys === 0) throw new Error('the typed keys never reached main, so this checks nothing');
        if (now.raised.length) throw new Error(`main raised or focused the TranscriptViewer for the game's timer while the player typed: ${now.raised.join(', ')}`);
        console.log('PASS: typing doesn\'t let a game\'s timer raise the viewer');

        // A click inside the game is the player's, as far as main can tell, so the timer may
        // use it to raise the viewer (#3382), but once only: each click is used up. (A click
        // that brings the player window back to the front doesn't count at all; the test's
        // windows are never focused, so that's left to transcript-viewer-requests.test.ts.)
        await playerWindow.mouse.click(5, 300);
        await wait(2500);
        now = await state();
        const raisedByClick = now.raised.filter(method => method === 'focus').length;
        if (raisedByClick !== 1) throw new Error(`one click let a game's timer raise the TranscriptViewer ${raisedByClick} times, not once`);
        console.log('PASS: one click inside the game lets the timer raise the viewer once, and only once');
        await app.evaluate(() => { globalThis.__viewer.raised = []; });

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
        now = await state();
        if (now.raised.length) throw new Error(`main raised or focused the TranscriptViewer for the game's timer: ${now.raised.join(', ')}`);
        console.log('PASS: with no click of the player\'s, the timer never raised or focused the TranscriptViewer');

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

        // With the viewer open (perhaps behind the player), the player's click on "view
        // transcript" brings it forward, not only reloads it out of sight (#3382).
        await app.evaluate(() => { globalThis.__viewer.raised = []; });
        await playerWindow.click('#view-transcript');
        await wait(500);
        now = await state();
        if (!now.raised.includes('focus')) throw new Error(`the player's click didn't bring the open TranscriptViewer forward: ${JSON.stringify(now.raised)}`);
        if (now.open !== 1) throw new Error(`${now.open} TranscriptViewer windows are open`);
        console.log('PASS: the player\'s click brings the open TranscriptViewer forward');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir);
    }
});
