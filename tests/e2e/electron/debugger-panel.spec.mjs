// The editor's Debugger panel in the desktop app (docs/debugger-in-editor.md, step 3). The panel
// is in the editor window, which has window.electronApp (it can read and write files), and reads
// the game in the Preview pane, which is another site, over the pane's MessagePort. The game's own
// script can post on that port too, so the panel must treat what comes over it as text. Checks:
//   1. The pane's Debugger button opens the panel, which shows the game's objects.
//   2. A game that answers the panel's requests with markup everywhere (tab names, object names,
//      attribute names and values, and values of the wrong type) gets it shown as text: nothing
//      it sends runs in the editor window, which keeps its electronApp.
//
// Uses Playwright's Electron launcher (through ../lib/electron.mjs) against the already-built src/ElectronApp/dist - run
// electron.sh once first (or the build steps inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { electron } from '../lib/electron.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

const HOSTILE = '<img src=x onerror="window.__pwned = 1"><b>bold</b>';

test('debugger-panel', async () => {
    test.setTimeout(180000);
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');

    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    const gamesRoot = mkdtempSync(join(tmpdir(), 'quest-electron-games-'));

    let app;
    try {
        app = await electron.launch({
            executablePath: electronExecutablePath,
            args: [electronAppDir, `--user-data-dir=${userDataDir}`],
        });
        const win = await app.firstWindow();
        const errors = [];
        win.on('pageerror', err => errors.push(`[editor] ${err.message}`));

        // A new game
        await app.evaluate(({ dialog }, dir) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
        }, gamesRoot);
        await win.waitForSelector('a:has-text("Create")', { timeout: 30000 });
        await win.click('a:has-text("Create")');
        await win.getByTestId('new-game').click({ timeout: 30000 });
        await win.fill('input[placeholder="Game name"]', 'Debugger');
        await win.waitForSelector('text=Text adventure', { timeout: 10000 });
        await win.click('button:has-text("Change location…")');
        await win.waitForFunction((dir) => document.body.innerText.includes(dir), gamesRoot, { timeout: 10000 });
        await win.getByTestId('create-game').click();
        await win.waitForSelector('button[title="Preview game"]', { timeout: 30000 });

        // 1: the panel
        await win.click('button[title="Preview game"]');
        const frame = await (await win.waitForSelector('.preview-pane iframe', { timeout: 10000 })).contentFrame();
        await frame.waitForSelector('qv-command-bar input', { state: 'visible', timeout: 60000 });
        await win.click('.preview-pane button[title="Debugger"]');
        const panel = win.locator('.debugger-panel');
        await panel.locator('#qv-debugger-tabs [data-tab="Objects"]').click({ timeout: 10000 });
        await panel.locator('#qv-debugger-list [data-item="player"]').click({ timeout: 10000 });
        await panel.locator('[data-attr-row="name"]').waitFor({ timeout: 10000 });
        console.log('PASS: the pane\'s Debugger button opens the panel, with the game\'s objects');

        // 2: the game answers with markup. Its script runs in the frame's page, where the player's
        // functions are globals it can replace.
        await frame.evaluate((hostile) => {
            window.queryDebugView = () => ({
                types: [hostile, 'Objects'],
                errorCount: hostile,
                items: [hostile, 'player'],
                item: hostile,
                data: {
                    [hostile]: { Value: hostile, EditValue: hostile, CanOverride: true, IsInherited: false, Source: hostile },
                    // Not a string: dropped. (A function couldn't cross the port at all.)
                    alias: { Value: 42, CanOverride: true },
                },
                errors: { total: hostile, errors: [{ Message: hostile, Element: hostile, Attribute: hostile, Statement: hostile }] },
                running: null,
            });
        }, HOSTILE);
        // Ask again: the tab and object the panel shows, then the Errors tab
        await panel.locator(`#qv-debugger-tabs [data-tab="Objects"]`).click();
        await panel.locator('#qv-debugger-list [data-item]').first().waitFor({ timeout: 10000 });
        await panel.locator('#qv-debugger-list [data-item]').filter({ hasText: '<img' }).click({ timeout: 10000 });
        await panel.locator('[data-attr-row]').first().click({ timeout: 10000 });
        await panel.locator('#qv-debugger-tabs [data-tab="Errors"]').click();
        await panel.locator('.qv-debugger-error').waitFor({ timeout: 10000 });
        await win.waitForTimeout(500);

        const result = await win.evaluate((hostile) => {
            const root = document.querySelector('.debugger-panel');
            return {
                pwned: window.__pwned ?? null,
                electronApp: typeof window.electronApp,
                img: root.querySelectorAll('img').length,
                bold: root.querySelectorAll('b').length,
                // The error's "In ..." is bold on purpose: only that one <b>, with the text in it
                boldText: [...root.querySelectorAll('b')].map(b => b.textContent),
                tabShown: [...root.querySelectorAll('#qv-debugger-tabs [data-tab]')].some(b => b.textContent === hostile),
                messageShown: root.querySelector('.qv-debugger-error-message')?.textContent === hostile,
            };
        }, HOSTILE);
        if (result.pwned !== null || result.img) throw new Error(`Markup from the game ran in the editor window: ${JSON.stringify(result)}`);
        if (result.bold !== 1 || !result.boldText[0]?.includes('<b>bold</b>')) throw new Error(`Markup from the game was put in the editor's page: ${JSON.stringify(result)}`);
        if (result.electronApp !== 'object') throw new Error(`The editor window lost window.electronApp: ${result.electronApp}`);
        if (!result.tabShown || !result.messageShown) throw new Error(`Expected the game's markup shown as text: ${JSON.stringify(result)}`);
        await panel.locator('#qv-debugger-tabs [data-tab="Objects"]').click();
        await panel.locator('#qv-debugger-list [data-item]').filter({ hasText: '<img' }).click({ timeout: 10000 });
        await panel.locator('[data-attr-row]').first().waitFor({ timeout: 10000 });
        const rows = await panel.locator('[data-attr-row]').evaluateAll(trs => trs.map(tr => tr.dataset.attrRow));
        if (rows.length !== 1 || rows[0] !== HOSTILE) throw new Error(`Expected only the attribute with a string value, got ${JSON.stringify(rows)}`);
        console.log('PASS: markup the game sends the panel is shown as text, and nothing runs in the editor window');

        if (errors.length) throw new Error(`Errors: ${JSON.stringify(errors)}`);
    } catch (err) {
        console.error('FAIL:', err.message);
        throw err;
    } finally {
        await app?.close();
        removeTempDirs(userDataDir, gamesRoot);
    }
});
