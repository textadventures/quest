// Issue #3018: the desktop app should reopen its window at the size and
// position it was left at, maximized if it was maximized, and should be able
// to open on the Create tab instead of Play.
//
// Launches Electron three times against the same --user-data-dir:
//   1. resize/move the window, pick "Create" in Settings' "Open on start";
//   2. check the bounds came back and the app opened on /open, then maximize;
//   3. check it reopened maximized, still remembering its normal size.
import { test, expect } from '@playwright/test';
import { _electron as electron } from 'playwright';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

const SETTINGS_BUTTON = 'header button.home-header-link';

// Away from the centre, so a position that wasn't restored (Electron centres
// by default) shows up. Placed inside the primary display's work area (in
// launch 1), shrunk to fit it if the display is small: macOS moves a new
// window that starts partly outside it, e.g. under a Dock on the left, or
// hanging below the work area's bottom edge on a small CI display, so a
// window that doesn't fit wouldn't reopen exactly where it was left.
const OFFSET = { x: 40, y: 40, width: 900, height: 640 };
let BOUNDS;

// window-state-store.ts debounces saves by 500 ms; close also saves, but
// waiting past the debounce checks the resize/move path on its own.
const SAVE_WAIT_MS = 1000;

test('window-state-persist', async () => {
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');
    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));

    async function launch() {
        const app = await electron.launch({
            executablePath: electronExecutablePath,
            args: [electronAppDir, `--user-data-dir=${userDataDir}`],
        });
        const win = await app.firstWindow();
        win.on('pageerror', err => console.log('[editor] [pageerror]', err.message));
        return { app, win };
    }

    const windowInfo = app => app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows()[0];
        return { normal: w.getNormalBounds(), maximized: w.isMaximized() };
    });

    const sameBounds = (a, b) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

    try {
        // --- Launch 1: set bounds and the start tab ---
        {
            const { app, win } = await launch();
            await win.waitForSelector(SETTINGS_BUTTON, { timeout: 30000 });
            if (new URL(win.url()).pathname !== '/') {
                throw new Error(`Expected first launch to open on the Play tab (/), got ${win.url()}`);
            }

            BOUNDS = await app.evaluate(({ BrowserWindow, screen }, offset) => {
                const { workArea } = screen.getPrimaryDisplay();
                const bounds = {
                    x: workArea.x + offset.x,
                    y: workArea.y + offset.y,
                    width: Math.min(offset.width, workArea.width - 2 * offset.x),
                    height: Math.min(offset.height, workArea.height - 2 * offset.y),
                };
                BrowserWindow.getAllWindows()[0].setBounds(bounds);
                return bounds;
            }, OFFSET);

            await win.click(SETTINGS_BUTTON);
            await win.waitForSelector('#settings-start-tab', { timeout: 10000 });
            await win.selectOption('#settings-start-tab', 'create');
            await expect.poll(() => win.evaluate(() => window.electronApp.startTab.get()), { timeout: 5000 }).toBe('create');

            await win.waitForTimeout(SAVE_WAIT_MS);
            const info = await windowInfo(app);
            console.log('[launch 1] window:', JSON.stringify(info));
            await app.close();
        }

        // --- Launch 2: bounds and start tab restored; now maximize ---
        {
            const { app, win } = await launch();
            await win.waitForLoadState('domcontentloaded');
            const path = new URL(win.url()).pathname;
            if (path !== '/open') {
                throw new Error(`Expected the app to open on the Create tab (/open), got ${win.url()}`);
            }

            const info = await windowInfo(app);
            console.log('[launch 2] window:', JSON.stringify(info));
            if (info.maximized) throw new Error('Expected the window not to be maximized on launch 2');
            if (!sameBounds(info.normal, BOUNDS)) {
                throw new Error(`Expected bounds ${JSON.stringify(BOUNDS)} after relaunch, got ${JSON.stringify(info.normal)}`);
            }

            await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].maximize());
            await win.waitForTimeout(SAVE_WAIT_MS);
            await app.close();
        }

        // --- Launch 3: reopens maximized, normal bounds kept for unmaximize ---
        {
            const { app } = await launch();
            const info = await windowInfo(app);
            console.log('[launch 3] window:', JSON.stringify(info));
            if (!info.maximized) throw new Error('Expected the window to reopen maximized');
            if (!sameBounds(info.normal, BOUNDS)) {
                throw new Error(`Expected normal bounds ${JSON.stringify(BOUNDS)} to survive maximizing, got ${JSON.stringify(info.normal)}`);
            }
            await app.close();
        }
    } finally {
        removeTempDirs(userDataDir);
    }
});
