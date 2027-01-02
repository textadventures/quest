// Keeping track of a local draft's backups (local-adapter.ts's lastBackupAt):
// - a draft with changes no backup has gets a "Not backed up" chip beside "Saved", which
//   downloads a backup, named with the date and time, and then goes;
// - Backup… writes edits not yet autosaved to the draft too, not only to the backup;
// - the Create tab's drafts list says whether each draft is backed up, and its download
//   button counts as a backup;
// - importing a file counts as a backup, since the file has just what the draft has;
// - with the Settings switch on, closing the tab asks first while there are changes no
//   backup has. It's off by default here, as in every browser but Firefox.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const GAME_NAME = 'Backup Tracking Test';
const ZIP_NAME = new RegExp(`^${GAME_NAME} \\d{4}-\\d\\d-\\d\\d \\d\\d-\\d\\d\\.zip$`);

test('backup-tracking', async ({ baseURL }) => {
    const browser = await chromium.launch();
    // One context for both pages below, so they share the same OPFS drafts and localStorage.
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    const page = await context.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-tracking-'));

    // The chip shows its "Not backed up" text, and so has that name, from xl (1280px): keep the
    // viewport above at least that wide.
    const notBackedUp = page.getByRole('button', { name: 'Not backed up', exact: true });
    const descBox = () => page.locator('textarea, input[type="text"]:not([placeholder="Filter..."])').first();
    const draftRow = page.locator('li', { has: page.locator(`button:has-text("${GAME_NAME}.aslx")`) });

    // Changes the game's description and waits for the autosave to finish.
    async function edit(text) {
        await descBox().fill(text);
        await descBox().dispatchEvent('input');
        await descBox().dispatchEvent('change');
        await page.click('.toolbar-divider');
        await page.locator('.save-chip-unsaved').waitFor({ state: 'visible', timeout: 5000 });
        await page.locator('.save-chip-unsaved').waitFor({ state: 'hidden', timeout: 10000 });
        await page.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 10000 });
    }

    // The draft's game file as kept in OPFS.
    async function draftText() {
        return page.evaluate(async (filename) => {
            const games = await (await navigator.storage.getDirectory()).getDirectoryHandle('games');
            for await (const [, dir] of games.entries()) {
                if (dir.kind !== 'directory') continue;
                const meta = JSON.parse(await (await (await dir.getFileHandle('meta.json')).getFile()).text());
                if (meta.filename === filename) return (await (await dir.getFileHandle(filename)).getFile()).text();
            }
            throw new Error(`No draft for ${filename}`);
        }, `${GAME_NAME}.aslx`);
    }

    function checkZipName(download) {
        const name = download.suggestedFilename();
        if (!ZIP_NAME.test(name)) throw new Error(`Backup downloaded as "${name}", expected "${GAME_NAME} <date> <time>.zip"`);
    }

    async function gotoOpen() {
        await page.goto(`${baseURL}/open`);
        await page.waitForSelector('text=Your local drafts', { timeout: 30000 });
    }

    async function rowText() {
        return (await draftRow.textContent()).replace(/\s+/g, ' ');
    }

    // close({ runBeforeUnload }) returns at once: waits until the page has closed, or long enough
    // for it to have asked instead.
    async function settleAfterClose(p) {
        await Promise.race([p.waitForEvent('close').catch(() => {}), new Promise(r => setTimeout(r, 2000))]);
    }

    // Closes the tab with beforeunload, and says whether it asked first. When it asks, the
    // question is dismissed, so the page stays open.
    async function closeAsks() {
        let asked = false;
        const onDialog = async dialog => {
            if (dialog.type() === 'beforeunload') asked = true;
            await dialog.dismiss();
        };
        page.on('dialog', onDialog);
        await page.close({ runBeforeUnload: true });
        await settleAfterClose(page);
        page.off('dialog', onDialog);
        return asked;
    }

    try {
        await page.goto(`${baseURL}/open`);
        await page.evaluate(async () => {
            const root = await navigator.storage.getDirectory();
            await root.removeEntry('games', { recursive: true }).catch(() => {});
            localStorage.removeItem('questviva-warn-close-without-backup');
        });
        await page.reload();
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', GAME_NAME);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });

        // A new game has never been backed up.
        await edit('First edit');
        await notBackedUp.waitFor({ state: 'visible', timeout: 5000 });

        // The chip downloads a dated backup, and goes.
        const [first] = await Promise.all([page.waitForEvent('download'), notBackedUp.click()]);
        checkZipName(first);
        await notBackedUp.waitFor({ state: 'hidden', timeout: 5000 });
        console.log('PASS: the chip downloads a dated backup and goes');

        // An edit brings it back.
        await edit('Second edit');
        await notBackedUp.waitFor({ state: 'visible', timeout: 5000 });

        // Backup… straight after an edit, before autosave: the draft gets the edit too.
        await descBox().fill('Edit not yet autosaved');
        await descBox().dispatchEvent('input');
        await descBox().dispatchEvent('change');
        await page.click('button:has-text("File")');
        const [second] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Backup…")')]);
        checkZipName(second);
        await notBackedUp.waitFor({ state: 'hidden', timeout: 5000 });
        if (!(await draftText()).includes('Edit not yet autosaved')) {
            throw new Error('Backup… put the latest edit in the backup but not in the draft');
        }
        await page.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 5000 });
        console.log('PASS: Backup… saves the latest edit to the draft as well');

        // The drafts list: backed up now; after an edit, not.
        await gotoOpen();
        if (!(await rowText()).includes('backed up just now')) throw new Error(`Expected "backed up just now", got "${await rowText()}"`);
        await page.click(`button:has-text("${GAME_NAME}.aslx")`);
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
        await edit('Third edit');
        await gotoOpen();
        if (!(await rowText()).includes('not backed up')) throw new Error(`Expected "not backed up", got "${await rowText()}"`);

        // The list's own download button counts as a backup.
        const [third] = await Promise.all([
            page.waitForEvent('download'),
            draftRow.getByRole('button', { name: 'Download this draft as a .zip' }).click(),
        ]);
        checkZipName(third);
        await page.waitForFunction(name => [...document.querySelectorAll('li')].some(li => li.textContent.includes(name) && li.textContent.includes('backed up just now') && !li.textContent.includes('not backed up')), `${GAME_NAME}.aslx`, { timeout: 5000 });
        console.log('PASS: the drafts list says whether each draft is backed up');

        // Importing over the draft counts as a backup too.
        const zipPath = path.join(tmp, third.suggestedFilename());
        await third.saveAs(zipPath);
        await page.click(`button:has-text("${GAME_NAME}.aslx")`);
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
        await edit('Fourth edit');
        await gotoOpen();
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByTestId('import-game').click()]);
        await chooser.setFiles(zipPath);
        const clash = page.getByRole('dialog').filter({ hasText: 'You already have a local draft of this game' });
        await clash.waitFor({ timeout: 10000 });
        await clash.getByRole('button', { name: 'Replace draft' }).click();
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
        await page.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 10000 });
        await page.waitForTimeout(500);
        if (await notBackedUp.count() !== 0) throw new Error('A draft just imported from a file shows as not backed up');
        console.log('PASS: importing a file counts as a backup');

        // Closing: the setting is off by default outside Firefox, so no question...
        await edit('Fifth edit');
        await notBackedUp.waitFor({ state: 'visible', timeout: 5000 });
        if (await closeAsks()) throw new Error('Closing asked first with the setting off');
        console.log('PASS: no question on closing with the setting off');
    } catch (err) {
        if (!page.isClosed()) await page.screenshot({ path: '/tmp/appshell-backup-tracking-failure.png' });
        throw err;
    }

    // ...and with it on, closing asks while there are changes no backup has, and not after a backup.
    const page2 = await context.newPage();
    try {
        await page2.goto(`${baseURL}/open`);
        await page2.waitForSelector('text=Your local drafts', { timeout: 30000 });
        await page2.getByRole('button', { name: 'Settings' }).first().click();
        await page2.getByText('Warn before closing a game that isn\'t backed up').click();
        await page2.keyboard.press('Escape');
        // The switch reports the change a moment after the click.
        await page2.waitForFunction(() => localStorage.getItem('questviva-warn-close-without-backup') === 'true', null, { timeout: 5000 })
            .catch(() => { throw new Error('The setting was not stored as "true" after turning it on'); });
        await page2.click(`button:has-text("${GAME_NAME}.aslx")`);
        await page2.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
        const chip = page2.getByRole('button', { name: 'Not backed up', exact: true });
        await chip.waitFor({ state: 'visible', timeout: 10000 });

        let asked = false;
        page2.on('dialog', async dialog => {
            if (dialog.type() === 'beforeunload') asked = true;
            await dialog.dismiss();
        });
        // Chromium only asks once the page has had a user gesture, which the clicks above are.
        await page2.close({ runBeforeUnload: true });
        await settleAfterClose(page2);
        if (!asked) throw new Error('Closing did not ask first with the setting on and no backup');
        if (page2.isClosed()) throw new Error('The page closed although the question was dismissed');

        asked = false;
        await Promise.all([page2.waitForEvent('download'), chip.click()]);
        await chip.waitFor({ state: 'hidden', timeout: 5000 });
        await page2.close({ runBeforeUnload: true });
        await settleAfterClose(page2);
        if (asked) throw new Error('Closing asked first just after a backup');
        if (!page2.isClosed()) throw new Error('The page did not close just after a backup');
        console.log('PASS: with the setting on, closing asks only while not backed up');
    } catch (err) {
        if (!page2.isClosed()) await page2.screenshot({ path: '/tmp/appshell-backup-tracking-failure.png' });
        throw err;
    } finally {
        await browser.close();
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});
