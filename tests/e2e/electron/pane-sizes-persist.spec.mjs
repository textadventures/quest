// The sizes the editor's panes are dragged to, in the desktop app: the map's height above the
// properties' tabs, the Preview pane's width, and the Debugger panel's height. The page's origin changes every launch
// (static-server.ts's ephemeral port), so localStorage doesn't last; they're kept in userData
// (pane-sizes-store.ts) through window.electronApp.paneSizes. Checks that a size dragged to is
// written there, and that the next launch starts the panes at it. The splitters in the Verbs and
// Attributes tabs are kept the same way, so one of them is checked too.
//
// Uses Playwright's Electron launcher (through ../lib/electron.mjs) against the already-built src/ElectronApp/dist - run
// electron.sh once first (or the build steps inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { electron } from '../lib/electron.mjs';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');

async function launch(userDataDir) {
    const app = await electron.launch({
        executablePath: electronExecutablePath,
        args: [electronAppDir, `--user-data-dir=${userDataDir}`],
    });
    const win = await app.firstWindow();
    // Tall enough that the map, above the properties' tabs, isn't held back by its limit (70% of
    // the column) with the Debugger panel open below
    await win.setViewportSize({ width: 1400, height: 1300 });
    return { app, win };
}

async function newGame(app, win, gamesRoot, name) {
    await app.evaluate(({ dialog }, dir) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
    }, gamesRoot);
    await win.waitForSelector('a:has-text("Create")', { timeout: 30000 });
    await win.click('a:has-text("Create")');
    await win.getByTestId('new-game').click({ timeout: 30000 });
    await win.fill('input[placeholder="Game name"]', name);
    await win.waitForSelector('text=Text adventure', { timeout: 10000 });
    await win.click('button:has-text("Change location…")');
    await win.waitForFunction((dir) => document.body.innerText.includes(dir), gamesRoot, { timeout: 10000 });
    await win.getByTestId('create-game').click();
    await win.waitForSelector('button[title="Preview game"]', { timeout: 30000 });
}

// A new game, which opens with the map beside the properties, then the Preview pane, which moves
// the map above the tabs, and the Debugger panel below them all, once the game has started
async function newGameWithPreview(app, win, gamesRoot, name) {
    await newGame(app, win, gamesRoot, name);
    if (await win.locator('button.toolbar-map-btn').getAttribute('aria-pressed') !== 'true') await win.click('button.toolbar-map-btn');
    await win.click('button[title="Preview game"]');
    await win.waitForSelector('.preview-dock', { timeout: 10000 });
    await win.waitForSelector('.map-dock-top', { timeout: 10000 });
    await win.click('.preview-pane button[title="Debugger"]', { timeout: 60000 });
    await win.waitForSelector('.debugger-dock', { timeout: 10000 });
}

async function box(win, selector) {
    const b = await win.locator(selector).first().boundingBox();
    if (!b) throw new Error(`Expected ${selector} to be on screen`);
    return b;
}

async function drag(win, selector, dx, dy) {
    const s = await box(win, selector);
    const x = s.x + s.width / 2;
    const y = s.y + s.height / 2;
    await win.mouse.move(x, y);
    await win.mouse.down();
    await win.mouse.move(x + dx, y + dy, { steps: 5 });
    await win.mouse.up();
}

test('pane-sizes-persist', async () => {
    test.setTimeout(240000);
    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    const gamesRoot = mkdtempSync(join(tmpdir(), 'quest-electron-games-'));
    let app;
    try {
        // --- First launch: drag the three splitters ---
        ({ app } = await launch(userDataDir));
        let win = await app.firstWindow();
        await newGameWithPreview(app, win, gamesRoot, 'Sizes');
        const mapBefore = (await box(win, '.map-dock-top')).height;
        const previewBefore = (await box(win, '.preview-dock')).width;
        const debuggerBefore = (await box(win, '.debugger-dock')).height;
        await drag(win, '.map-dock-top + [role="separator"]', 0, 60);
        await drag(win, '[role="separator"]:has(+ .preview-dock)', -100, 0);
        await drag(win, '[role="separator"]:has(+ .debugger-dock)', 0, -50);
        const mapAfter = (await box(win, '.map-dock-top')).height;
        const previewAfter = (await box(win, '.preview-dock')).width;
        const debuggerAfter = (await box(win, '.debugger-dock')).height;
        if (Math.abs(mapAfter - (mapBefore + 60)) > 2) throw new Error(`Expected the map 60px taller: ${mapBefore} → ${mapAfter}`);
        if (Math.abs(previewAfter - (previewBefore + 100)) > 2) throw new Error(`Expected the Preview pane 100px wider: ${previewBefore} → ${previewAfter}`);
        if (Math.abs(debuggerAfter - (debuggerBefore + 50)) > 2) throw new Error(`Expected the Debugger 50px taller: ${debuggerBefore} → ${debuggerAfter}`);
        console.log(`PASS: dragged the map to ${mapAfter}px high, the Preview pane to ${previewAfter}px wide and the Debugger to ${debuggerAfter}px high`);

        // The write goes through IPC after the drag ends
        await app.evaluate(() => new Promise(r => setTimeout(r, 500)));
        const stored = JSON.parse(readFileSync(join(userDataDir, 'pane-sizes.json'), 'utf-8'));
        if (Math.abs(stored.mapHeight - mapAfter) > 2 || Math.abs(stored.previewWidth - previewAfter) > 2 || Math.abs(stored.debuggerHeight - debuggerAfter) > 2) {
            throw new Error(`Expected pane-sizes.json to hold the sizes, got ${JSON.stringify(stored)}`);
        }
        console.log('PASS: the sizes are written to pane-sizes.json in userData');
        await app.close();
        app = undefined;

        // --- Second launch, on a new origin: the panes start at those sizes ---
        ({ app } = await launch(userDataDir));
        win = await app.firstWindow();
        await newGameWithPreview(app, win, gamesRoot, 'Sizes again');
        await win.waitForFunction(([h, w, d]) => {
            const map = document.querySelector('.map-dock-top')?.getBoundingClientRect().height ?? 0;
            const preview = document.querySelector('.preview-dock')?.getBoundingClientRect().width ?? 0;
            const debuggerPanel = document.querySelector('.debugger-dock')?.getBoundingClientRect().height ?? 0;
            return Math.abs(map - h) <= 2 && Math.abs(preview - w) <= 2 && Math.abs(debuggerPanel - d) <= 2;
        }, [mapAfter, previewAfter, debuggerAfter], { timeout: 10000 }).catch(async () => {
            throw new Error(`Expected the panes to start at ${mapAfter}px, ${previewAfter}px and ${debuggerAfter}px, got ${(await box(win, '.map-dock-top')).height}px, ${(await box(win, '.preview-dock')).width}px and ${(await box(win, '.debugger-dock')).height}px`);
        });
        console.log('PASS: the next launch starts the map, the Preview pane and the Debugger at the sizes they were left at');
    } catch (err) {
        console.error('FAIL:', err.message);
        throw err;
    } finally {
        await app?.close();
        removeTempDirs(userDataDir, gamesRoot);
    }
});

// The Attributes tab of the new game's room, with the map closed to leave it room
async function openAttributes(win) {
    const mapButton = win.locator('button.toolbar-map-btn');
    if (await mapButton.getAttribute('aria-pressed') === 'true') await mapButton.click();
    await win.locator('[data-value="room"][data-part="branch-control"], [data-value="room"][data-part="item"]').first().click();
    await win.getByRole('button', { name: 'Attributes', exact: true }).click();
}

test('panel-splitter-persist', async () => {
    test.setTimeout(120000);
    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    const gamesRoot = mkdtempSync(join(tmpdir(), 'quest-electron-games-'));
    // The tab's own splitter, not the page's (those have role="separator")
    const splitter = '.cursor-col-resize:not([role="separator"])';
    let app;
    try {
        let win;
        ({ app, win } = await launch(userDataDir));
        await newGame(app, win, gamesRoot, 'Splitter');
        await openAttributes(win);
        const before = (await box(win, `${splitter} + div`)).width;
        await drag(win, splitter, -80, 0);
        const after = (await box(win, `${splitter} + div`)).width;
        if (Math.abs(after - (before + 80)) > 2) throw new Error(`Expected the panel 80px wider: ${before} → ${after}`);
        await app.evaluate(() => new Promise(r => setTimeout(r, 500)));
        const stored = JSON.parse(readFileSync(join(userDataDir, 'pane-sizes.json'), 'utf-8'));
        if (Math.abs(stored.attributesPanelWidth - after) > 2) throw new Error(`Expected pane-sizes.json to hold ${after}, got ${JSON.stringify(stored)}`);
        await app.close();
        app = undefined;

        ({ app, win } = await launch(userDataDir));
        await newGame(app, win, gamesRoot, 'Splitter again');
        await openAttributes(win);
        await win.waitForFunction(([selector, width]) => {
            const panel = document.querySelector(selector)?.nextElementSibling;
            return !!panel && Math.abs(panel.getBoundingClientRect().width - width) <= 2;
        }, [splitter, after], { timeout: 10000 }).catch(async () => {
            throw new Error(`Expected the panel to start at ${after}px, got ${(await box(win, `${splitter} + div`)).width}px`);
        });
        console.log('PASS: the next launch starts the Attributes splitter where it was left');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir, gamesRoot);
    }
});
