// The toolbar's Preview remembers whether it was last used as the pane or a new tab (#3402):
//   1. In a browser that hasn't chosen, Preview opens the pane, and its menu offers a new tab.
//   2. Choosing Open in new tab from the menu opens a tab, and makes a tab Preview's choice: the
//      button says so, opens a tab, and the menu offers the pane instead. The choice is kept in
//      the browser's storage.
//   3. Choosing Open in the Preview pane from the menu switches it back.
//   4. The pane's own Open in new tab makes a tab the choice too.
//   5. When the browser refuses the tab (a popup blocker), the game opens in the pane instead, and
//      Preview goes back to the pane, so it doesn't fail the same way on every click.
//
// Requires both dev servers running (./dev.sh): AppShell on 5174, proxying /player to WasmPlayer.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('preview-target', async ({ baseURL }) => {
    test.setTimeout(180000);
    const browser = await chromium.launch();

    try {
        const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(`[editor] ${err.message}`));

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Preview Target Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Preview game"]', { timeout: 30000 });

        const paneButton = 'button[title="Preview game"]';
        const tabButton = 'button[title="Preview game in a new tab"]';
        const stored = () => page.evaluate(() => localStorage.getItem('questviva-preview-target'));
        const menuItems = async () => {
            await page.click('button[title="More ways to preview"]');
            const items = await page.getByRole('menuitem').allInnerTexts();
            return items.map(s => s.trim());
        };
        const waitForGame = async (target, what) => {
            await target.waitForSelector('qv-command-bar input', { timeout: 60000 })
                .catch(() => { throw new Error(`${what}: the game didn't start`); });
        };
        // Clicks something that should open a tab, and fails if it opens the pane instead
        const expectTab = async (click, what) => {
            const [tab] = await Promise.all([ctx.waitForEvent('page', { timeout: 30000 }), click()])
                .catch(() => { throw new Error(`${what} didn't open a tab`); });
            tab.on('pageerror', err => errors.push(`[tab] ${err.message}`));
            await waitForGame(tab, what);
            if (await page.locator('.preview-pane').count()) throw new Error(`${what} opened the pane as well as a tab`);
            await tab.close();
        };

        // 1: no choice yet
        const firstMenu = await menuItems();
        if (JSON.stringify(firstMenu) !== JSON.stringify(['Open in new tab'])) throw new Error(`Expected the menu to offer a new tab: ${JSON.stringify(firstMenu)}`);
        await page.keyboard.press('Escape');
        await page.click(paneButton);
        const frame = await (await page.waitForSelector('.preview-pane iframe', { timeout: 30000 })).contentFrame();
        await waitForGame(frame, 'Preview');
        console.log('PASS: with no choice made, Preview opens the pane and its menu offers a new tab');

        // 2: the menu's Open in new tab
        await expectTab(async () => {
            await page.click('button[title="More ways to preview"]');
            await page.getByRole('menuitem', { name: 'Open in new tab' }).click();
        }, 'The menu\'s Open in new tab');
        await page.waitForSelector(tabButton, { timeout: 5000 })
            .catch(() => { throw new Error('After Open in new tab, the Preview button doesn\'t say it opens a tab'); });
        if (await stored() !== 'tab') throw new Error(`Expected the choice "tab" in storage: ${await stored()}`);
        const tabMenu = await menuItems();
        if (JSON.stringify(tabMenu) !== JSON.stringify(['Open in the Preview pane'])) throw new Error(`Expected the menu to offer the pane: ${JSON.stringify(tabMenu)}`);
        await page.keyboard.press('Escape');
        await expectTab(() => page.click(tabButton), 'Preview, after Open in new tab,');
        console.log('PASS: after the menu\'s Open in new tab, Preview opens a tab, and the menu offers the pane');

        // 3: the menu's Open in the Preview pane
        await page.click('button[title="More ways to preview"]');
        await page.getByRole('menuitem', { name: 'Open in the Preview pane' }).click();
        const frame2 = await (await page.waitForSelector('.preview-pane iframe', { timeout: 30000 })).contentFrame();
        await waitForGame(frame2, 'Open in the Preview pane');
        await page.waitForSelector(paneButton, { timeout: 5000 })
            .catch(() => { throw new Error('After Open in the Preview pane, the Preview button still says it opens a tab'); });
        if (await stored() !== 'pane') throw new Error(`Expected the choice "pane" in storage: ${await stored()}`);
        console.log('PASS: the menu\'s Open in the Preview pane makes Preview open the pane again');

        // 4: the pane's own Open in new tab
        await expectTab(() => page.click('.preview-pane button[title="Open in new tab"]'), 'The pane\'s Open in new tab');
        await page.waitForSelector(tabButton, { timeout: 5000 })
            .catch(() => { throw new Error('After the pane\'s Open in new tab, the Preview button doesn\'t say it opens a tab'); });
        if (await stored() !== 'tab') throw new Error(`Expected the choice "tab" in storage: ${await stored()}`);
        console.log('PASS: the pane\'s Open in new tab makes a tab Preview\'s choice too');

        // 5: a refused tab, with a tab as the choice from step 4
        await page.evaluate(() => { window.__realOpen = window.open; window.open = () => null; });
        await page.click(tabButton);
        const frame3 = await (await page.waitForSelector('.preview-pane iframe', { timeout: 30000 })
            .catch(() => { throw new Error('A refused tab didn\'t open the pane instead'); })).contentFrame();
        await waitForGame(frame3, 'The pane, after a refused tab,');
        await page.waitForSelector(paneButton, { timeout: 5000 })
            .catch(() => { throw new Error('After a refused tab, the Preview button still says it opens a tab'); });
        if (await stored() !== 'pane') throw new Error(`Expected the choice "pane" after a refused tab: ${await stored()}`);
        await page.evaluate(() => { window.open = window.__realOpen; });
        console.log('PASS: a refused tab opens the pane instead, and Preview goes back to the pane');

        if (errors.length) throw new Error(`Errors: ${JSON.stringify(errors)}`);
    } finally {
        await browser.close();
    }
});
