// The timer script commands' picker lists the game's timers. The commands say
// <source>timer</source> in the editor definitions, which ScriptEditor.svelte ignored, so the
// picker listed rooms and objects, and cleared a timer name typed into it because it wasn't in
// that list.
import { test, expect } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

const COMMANDS = ['Enable timer', 'Disable timer', 'Set timer interval', 'Set timer script'];

test('timer-picker', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        page.setDefaultTimeout(15000);
        const tree = page.locator('[data-part="tree"]').first();
        const treeNode = name => page.locator(
            `[data-value="${name}"][data-part="item"], [data-value="${name}"][data-part="branch-control"]`).first();

        async function addTimer(name) {
            await tree.getByText('Advanced', { exact: true }).click();
            await page.getByRole('button', { name: '+ Add Timer', exact: true }).click();
            await page.fill('#element-name', name);
            await page.locator('[role="dialog"] button:has-text("Add")').click();
            await expect(treeNode(name)).toBeVisible();
        }

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Timer Picker Test ${Date.now()}`);
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });

        await addTimer('zebra clock');
        await addTimer('alarm');

        await treeNode('room').click();
        await page.getByRole('button', { name: 'Scripts', exact: true }).click();

        const picker = page.locator('input[role="combobox"]');
        const addScript = page.locator('button:has-text("Add script")').first();
        const dialog = page.locator('[role="dialog"]').filter({ hasText: 'Add Script Command' });

        for (const [index, command] of COMMANDS.entries()) {
            // The room's "Before entering" script comes first on the tab.
            await addScript.click();
            await dialog.getByRole('option', { name: 'Timers', exact: true }).click();
            await dialog.getByRole('option', { name: command }).click();
            await dialog.getByRole('button', { name: 'OK', exact: true }).click();
            await expect(picker).toHaveCount(index + 1);

            await picker.nth(index).click();
            const options = page.locator('[role="listbox"]').last().locator('[role="option"]');
            await expect(options, `options for "${command}"`).toHaveText(['(none)', 'alarm', 'zebra clock']);
            await options.filter({ hasText: 'alarm' }).click();
            await expect(picker.nth(index)).toHaveValue('alarm');
        }

        // A typed name is kept when the field loses the focus.
        await picker.first().click();
        await picker.first().fill('zebra clock');
        await picker.first().press('Tab');
        await expect(picker.first()).toHaveValue('zebra clock');

        // The names are read back as timers, not as expressions, when the script is shown again.
        await treeNode('player').click();
        await expect(picker).toHaveCount(0);
        await treeNode('room').click();
        await page.getByRole('button', { name: 'Scripts', exact: true }).click();
        await expect(picker).toHaveCount(COMMANDS.length);
        await expect(picker.first()).toHaveValue('zebra clock');
        await expect(picker.last()).toHaveValue('alarm');

        // A timer added while another one's script is on screen is listed in its own script. The
        // script editor stays mounted when the selection goes from one timer to the other.
        await treeNode('alarm').click();
        await expect(addScript).toBeVisible();
        await treeNode('_timers').click({ button: 'right' });
        await page.getByRole('menuitem', { name: 'Add Timer' }).click();
        await page.fill('#element-name', 'bell');
        await page.locator('[role="dialog"] button:has-text("Add")').click();
        await expect(treeNode('bell')).toBeVisible();
        await addScript.click();
        await dialog.getByRole('option', { name: 'Timers', exact: true }).click();
        await dialog.getByRole('option', { name: 'Disable timer' }).click();
        await dialog.getByRole('button', { name: 'OK', exact: true }).click();
        await picker.click();
        await expect(page.locator('[role="listbox"]').last().locator('[role="option"]'))
            .toHaveText(['(none)', 'alarm', 'bell', 'zebra clock']);
        await picker.fill('bell');
        await picker.press('Tab');
        await expect(picker).toHaveValue('bell');
    } finally {
        await browser.close();
    }
});
