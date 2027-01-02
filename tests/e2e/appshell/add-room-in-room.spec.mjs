// Verifies issue #3493: the toolbar's 'Add Room in "x"' puts the new room in x. The dialog used to
// default its Parent to "(top level)" there too, which is only right for a plain "Add Room".
// Requires the AppShell dev server running locally:
//   cd src/AppShell && npm run dev
import { test, expect } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('add-room-in-room', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();

    const treeNode = name => page.locator(
        `[data-value="${name}"][data-part="item"], [data-value="${name}"][data-part="branch-control"]`).first();
    const dialog = page.getByRole('dialog');
    const parentPicker = dialog.getByRole('combobox');

    async function confirmAdd(name) {
        await page.fill('#element-name', name);
        await dialog.getByRole('button', { name: 'Add Room', exact: true }).click();
        await treeNode(name).waitFor({ state: 'attached' });
    }

    // The tree nests a branch's children inside the branch's own element
    const inRoom = name => page.locator(`[data-part="branch"][data-value="room"] [data-value="${name}"]`);

    try {
        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Add Room In Room Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Add element"]', { timeout: 30000 });

        // The toolbar item names the room, so the new room goes in it
        await treeNode('room').click();
        await page.click('button[title="Add element"]');
        await page.getByRole('menuitem', { name: 'Add Room in "room"', exact: true }).click();
        await expect(parentPicker).toHaveValue('room');
        await expect(dialog.getByRole('heading')).toHaveText('Add Room in "room"');
        await confirmAdd('alcove');
        await expect(inRoom('alcove').first()).toBeAttached();

        // The tree menu's plain "Add Room" still defaults to the top level
        await treeNode('room').hover();
        await treeNode('room').locator('[data-node-options]').click();
        await page.locator('.tree-dropdown').getByRole('menuitem', { name: 'Add Room', exact: true }).click();
        await expect(parentPicker).toHaveValue('(top level)');
        await confirmAdd('cellar');
        await expect(inRoom('cellar')).toHaveCount(0);
    } finally {
        await browser.close();
    }
});
