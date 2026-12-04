// #3256: an Undo (or Redo) made after an autosave must itself be saved. Undo and
// Redo change the model without committing a transaction, so before the fix the
// editor never raised Dirty for them: the pill stayed "Saved", no autosave was
// scheduled, and reopening the game brought back the change the author undid.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('undo after an autosave is saved', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));

    const descLocator = () => page.locator('textarea, input[type="text"]:not([placeholder="Filter..."])').first();

    // The edit (or undo) reaches the bridge: "Unsaved" shows, then the autosave
    // runs and the pill goes back to "Saved".
    async function waitForAutosave(what) {
        await page.locator('.save-chip-unsaved').waitFor({ state: 'visible', timeout: 5000 })
            .catch(() => { throw new Error(`${what} did not mark the game as unsaved`); });
        await page.locator('.save-chip-unsaved').waitFor({ state: 'hidden', timeout: 10000 });
        await page.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 10000 });
    }

    try {
        await page.goto(`${baseURL}/open`);
        await page.waitForSelector('button:has-text("Create local draft")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', 'Undo Autosave Test');
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('button:has-text("Create local draft")');
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
        await page.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 10000 });

        const descBox = descLocator();
        await descBox.waitFor({ timeout: 10000 });
        const original = await descBox.inputValue();
        const marker = `Undo marker ${Date.now()}`;
        await descBox.fill(marker);
        // See autosave.spec.mjs: change doesn't always fire on blur in headless Chromium.
        await descBox.dispatchEvent('input');
        await descBox.dispatchEvent('change');
        await page.click('.toolbar-divider');
        await waitForAutosave('The edit');

        await page.click('button[aria-label="Undo"]');
        await page.waitForFunction(
            ([orig]) => {
                const el = document.querySelector('textarea, input[type="text"]:not([placeholder="Filter..."])');
                return el && el.value === orig;
            },
            [original],
            { timeout: 10000 },
        );
        await waitForAutosave('Undo');

        await page.goto(`${baseURL}/open`);
        await page.waitForSelector('text=Your local drafts', { timeout: 10000 });
        await page.click('button:has-text("Undo Autosave Test.aslx")');
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
        await page.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 10000 });
        const persisted = await descLocator().inputValue();
        if (persisted !== original) {
            throw new Error(`Undo was not saved: expected "${original}" after reopening, got "${persisted}"`);
        }
    } catch (err) {
        await page.screenshot({ path: '/tmp/appshell-undo-autosave-failure.png' });
        throw err;
    } finally {
        await browser.close();
    }
});
