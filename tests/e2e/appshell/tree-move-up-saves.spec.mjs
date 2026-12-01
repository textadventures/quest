// Issue #3022: "Move up" in the tree's "..." menu reordered the rooms on screen but never marked
// the game unsaved, so nothing autosaved it and the new order was lost on closing the editor.
// This moves a room up, checks the "Unsaved" pill appears and then autosaves, and reopens the
// draft to confirm the new order was written to storage, not just held in the WASM model.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('tree-move-up-saves', async ({ baseURL }) => {
    const baseUrl = baseURL;

    const browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));
    page.on('console', msg => { if (msg.type() === 'error') console.log('[console.error]', msg.text()); });

    const gameName = `Tree Move Up Test ${Date.now()}`;

    async function addRoom(name) {
        await page.click('button[title="Add element"]');
        await page.click('button:has-text("Add Room")', { timeout: 5000 });
        await page.waitForSelector('#element-name');
        await page.fill('#element-name', name);
        await page.click('[role="dialog"] button:has-text("Add")');
        await page.locator(`[data-value="${name}"]`).first().waitFor({ timeout: 10000 });
    }

    // The tree rows' data-value attributes, in display order, keeping only the given keys.
    async function treeOrder(keys) {
        const values = await page.locator('[data-part="item"][data-value], [data-part="branch-control"][data-value]')
            .evaluateAll(els => els.map(el => el.getAttribute('data-value')));
        return values.filter(v => keys.includes(v));
    }

    async function waitForSaved() {
        await page.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 10000 });
    }

    try {
        await page.goto(`${baseUrl}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', gameName);
        await page.waitForSelector('[data-testid="create-game"]:enabled', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Add element"]', { timeout: 30000 });

        await addRoom('cellar');
        await addRoom('attic');
        await waitForSaved();

        const before = await treeOrder(['cellar', 'attic']);
        if (before.join(',') !== 'cellar,attic') {
            throw new Error(`Expected tree order cellar,attic before the move, got ${before.join(',')}`);
        }

        const atticRow = page.locator('[data-value="attic"][data-part="item"], [data-value="attic"][data-part="branch-control"]').first();
        await atticRow.locator('[data-node-options]').click();
        const dropdown = page.locator('.tree-dropdown');
        await dropdown.waitFor({ state: 'visible', timeout: 5000 });
        await dropdown.getByRole('menuitem', { name: 'Move up' }).click();

        const after = await treeOrder(['cellar', 'attic']);
        if (after.join(',') !== 'attic,cellar') {
            throw new Error(`Expected tree order attic,cellar after Move up, got ${after.join(',')}`);
        }

        // The fix: the swap now marks the game dirty, which shows the pill and starts an autosave.
        await page.locator('.save-chip-unsaved').waitFor({ state: 'visible', timeout: 5000 });
        await page.locator('.save-chip-unsaved').waitFor({ state: 'hidden', timeout: 10000 });
        await waitForSaved();

        await page.goto(`${baseUrl}/open`);
        await page.waitForSelector('text=Your local drafts', { timeout: 10000 });
        await page.click(`button:has-text("${gameName}.aslx")`);
        await page.waitForSelector('button[title="Add element"]', { timeout: 30000 });
        await page.locator('[data-value="cellar"]').first().waitFor({ timeout: 10000 });

        const reopened = await treeOrder(['cellar', 'attic']);
        if (reopened.join(',') !== 'attic,cellar') {
            throw new Error(`Expected tree order attic,cellar after reopening, got ${reopened.join(',')}`);
        }
    } catch (err) {
        await page.screenshot({ path: '/tmp/appshell-tree-move-up-saves-failure.png' });
        throw err;
    } finally {
        await browser.close();
    }
});
