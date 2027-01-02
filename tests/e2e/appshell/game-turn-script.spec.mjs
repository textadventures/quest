// A turn script that runs everywhere belongs to the game. The only way to add one was the list
// at the bottom of the game's Scripts tab, which people missed. This checks that the toolbar's
// "+ Add" menu and the game node's "..." menu both add a turn script under the game.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('game-turn-script', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));
    page.on('console', msg => { if (msg.type() === 'error') console.log('[console.error]', msg.text()); });

    function treeRow(key) {
        return page.locator(`[data-value="${key}"][data-part="item"], [data-value="${key}"][data-part="branch-control"]`).first();
    }

    // Keys of the turn scripts that are children of the game node in the tree.
    async function gameTurnScripts() {
        const gameBranch = page.locator('[data-part="branch"]', { has: page.locator('[data-value="game"][data-part="branch-control"]') }).first();
        const rows = gameBranch.locator('[data-part="item"]', { hasText: 'Turn script' });
        return await rows.evaluateAll(els => els.map(e => e.getAttribute('data-value')));
    }

    async function waitForCount(n) {
        const deadline = Date.now() + 10000;
        let keys = [];
        while (Date.now() < deadline) {
            keys = await gameTurnScripts();
            if (keys.length === n) return keys;
            await page.waitForTimeout(100);
        }
        throw new Error(`Expected ${n} turn script(s) under the game, got [${keys.join(', ')}]`);
    }

    try {
        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Game Turn Script Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Add element"]', { timeout: 30000 });

        await waitForCount(0);

        // The toolbar's "+ Add" menu, with the game selected.
        await treeRow('game').click();
        await page.click('button[title="Add element"]');
        await page.click('button:has-text("Add Turn Script to")', { timeout: 5000 });
        await waitForCount(1);

        // The game node's "..." menu.
        await treeRow('game').locator('[data-node-options]').click();
        const dropdown = page.locator('.tree-dropdown');
        await dropdown.waitFor({ state: 'visible', timeout: 5000 });
        const item = dropdown.getByRole('menuitem', { name: 'Add Turn Script' });
        if (await item.count() !== 1) {
            throw new Error('The game node\'s "..." menu has no "Add Turn Script" item');
        }
        await item.click();
        await waitForCount(2);
    } finally {
        await browser.close();
    }
});
