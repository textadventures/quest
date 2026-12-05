// A game opened from the Play tab used to get its pictures, sounds and scripts
// from the editor page that opened it, which answered the game window's
// requests. Leaving the Play tab, reloading the editor, or closing its window
// (on macOS the app and the game window stay open) cut the game off: each file
// waited 5 s and failed (#3368). Main now hands the window its game and files
// itself, so the game keeps them whatever happens to the editor page.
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

test('local-play-editor-gone', async () => {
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
        const [playerWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.click('button:has-text("Open a game file…")'),
        ]);
        await playerWindow.waitForFunction(() => document.title === 'Simple', null, { timeout: 30000 });
        await playerWindow.waitForSelector('.newwindow-test-pane', { timeout: 10000 });

        // Asks for one of the game's files the way the player does (getResourceUrl): a data: URL
        // when it's handed over, the bare name when nothing answers in time.
        const loads = async () => (await playerWindow.evaluate(() => getResourceUrl('restart-test.js'))).startsWith('data:');
        if (!(await loads())) throw new Error('the game\'s file didn\'t load with the editor open');

        // Leaving the Play tab (a client-side navigation).
        await win.click('nav a:has-text("Create")');
        await win.waitForURL(url => url.pathname.endsWith('/open'), { timeout: 10000 });
        if (!(await loads())) throw new Error('the game\'s files stopped loading when the editor left the Play tab');
        console.log('PASS: the game\'s files still load after leaving the Play tab');

        // Reloading the editor page.
        await win.reload();
        await win.waitForLoadState('domcontentloaded');
        if (!(await loads())) throw new Error('the game\'s files stopped loading when the editor page reloaded');
        console.log('PASS: the game\'s files still load after the editor reloads');

        // Closing the editor window: the game window keeps the app open.
        await win.close();
        if (!(await loads())) throw new Error('the game\'s files stopped loading when the editor window closed');
        console.log('PASS: the game\'s files still load after the editor window closes');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir, gameDir);
    }
});
