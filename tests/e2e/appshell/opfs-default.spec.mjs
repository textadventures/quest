// Ad-hoc manual verification for the OPFS-default-storage change: on a
// FSA-capable browser (Chromium), the /open page should now default to OPFS
// local drafts (same as Firefox/Safari) and offer "Open game folder" and, in
// the New game dialog, "In a folder on this device" as secondary FSA options.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('opfs-default', async ({ baseURL }) => {
    const baseUrl = baseURL;

    const browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));
    page.on('console', msg => { if (msg.type() === 'error') console.log('[console.error]', msg.text()); });

    async function run() {
        await page.goto(`${baseUrl}/open`);

        // Opening and importing are offered alongside New game, as start cards.
        await page.getByTestId('import-game').waitFor({ timeout: 30000 });
        await page.getByTestId('open-game-folder').waitFor({ timeout: 5000 });
        console.log('PASS: "Import game file" and "Open game folder" cards both present');

        // On a FSA-capable browser the New game dialog offers both places to keep
        // the game, with this browser chosen by default, and says what each means.
        await page.getByTestId('new-game').click();
        const dialog = page.getByRole('dialog');
        const browserChoice = dialog.locator('input[name="where"][value="browser"]');
        const folderChoice = dialog.locator('input[name="where"][value="folder"]');
        await browserChoice.waitFor({ timeout: 5000 });
        if (!await browserChoice.isChecked()) throw new Error('"In this browser" is not the default place to keep a new game');
        if (await folderChoice.isChecked()) throw new Error('"In a folder on this device" is checked by default');
        await dialog.locator('text=Kept in this browser only').waitFor({ timeout: 5000 });
        await dialog.locator("text=You'll choose the folder next").waitFor({ timeout: 5000 });
        console.log('PASS: New game keeps the game in this browser by default, with a folder offered');

        // Create a local draft via the default path and confirm it opens and
        // then reappears in "Your local drafts" — proves the OPFS path still
        // works end-to-end even though FSA is available in this browser.
        await page.fill('input[placeholder="Game name"]', 'Chromium OPFS Default Test');
        await page.waitForSelector('[data-testid="create-game"]:enabled', { timeout: 10000 });
        await page.getByTestId('create-game').click();
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
        console.log('PASS: local draft created and opened in the editor on Chromium');

        await page.goto(`${baseUrl}/open`);
        await page.waitForSelector('text=Your local drafts', { timeout: 10000 });
        const draftVisible = await page.isVisible('text=Chromium OPFS Default Test.aslx');
        console.log('draft listed after reload:', draftVisible);
        if (!draftVisible) throw new Error('Draft did not survive reload on Chromium');

        console.log('PASS: all checks passed');
    }

    try {
        await run();
    } catch (err) {
        console.error('FAIL:', err.message);
        await page.screenshot({ path: '/tmp/appshell-chromium-opfs-default-failure.png' });
        throw err;
    } finally {
        await browser.close();
    }
});
