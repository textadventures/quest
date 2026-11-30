// Verifies the editor side of beforecommand scripts (#2838): ticking "Before command" on the
// game's Features tab shows a "Before command" tab on the game, on rooms and on objects, each
// with a help line that fits it. The "Stop the command" script command is offered, and unticking
// the feature offers to remove the scripts left behind before hiding the tabs again.
//
// Requires the AppShell dev server running locally (WasmEditor Debug build first):
//   cd src/AppShell && npm run dev
// Run: npx playwright test --project=appshell before-command-tab
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('before-command-tab', async ({ baseURL }) => {
    const browser = await chromium.launch();

    function check(label, actual, expected) {
        if (actual !== expected) throw new Error(`[${label}] got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
        console.log(`PASS: ${label}`);
    }

    // A leaf's row is [data-part="item"], a branch's own row is [data-part="branch-control"].
    async function selectTreeNode(page, name) {
        await page.locator(`[data-value="${name}"][data-part="item"], [data-value="${name}"][data-part="branch-control"]`).first().click();
        await page.waitForTimeout(300);
    }

    async function addViaMenu(page, buttonText, name) {
        await page.click('button[title="Add element"]');
        await page.click(`button:has-text("${buttonText}")`, { timeout: 5000 });
        await page.waitForSelector('#element-name');
        await page.fill('#element-name', name);
        await page.click('[role="dialog"] button:has-text("Add")');
        await page.waitForSelector(`text=${name}`, { timeout: 10000 });
    }

    // Scoped to the tab strip, since some tab names also appear as control captions.
    function tabButton(page, name) {
        return page.locator('.flex.border-b.border-surface-200-800.overflow-x-auto.flex-shrink-0')
            .getByRole('button', { name, exact: true });
    }

    async function selectTab(page, name) {
        await tabButton(page, name).click();
        await page.waitForTimeout(200);
    }

    async function setGameFeature(page, checked) {
        await selectTreeNode(page, 'game');
        await selectTab(page, 'Features');
        const box = page.locator('label', { hasText: 'Before command: objects, rooms and the player' })
            .locator('input[type="checkbox"]');
        if ((await box.isChecked()) !== checked) await box.click();
        await page.waitForTimeout(300);
    }

    async function tabCount(page, element) {
        await selectTreeNode(page, element);
        return tabButton(page, 'Before command').count();
    }

    async function helpShown(page, element, text) {
        await selectTreeNode(page, element);
        await selectTab(page, 'Before command');
        return (await page.getByText(text).count()) > 0;
    }

    try {
        const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
        const page = await ctx.newPage();
        page.on('pageerror', err => console.log('[pageerror]', err.message));

        await page.goto(`${baseURL}/open`);
        await page.waitForSelector('button:has-text("Create local draft")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Before Command ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('button:has-text("Create local draft")');
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });

        await selectTreeNode(page, 'room');
        await addViaMenu(page, 'Add Object in', 'troll');

        check('object has no Before command tab by default', await tabCount(page, 'troll'), 0);
        check('room has no Before command tab by default', await tabCount(page, 'room'), 0);
        check('game has no Before command tab by default', await tabCount(page, 'game'), 0);

        await setGameFeature(page, true);

        check('game has a Before command tab', await tabCount(page, 'game'), 1);
        check('game help', await helpShown(page, 'game', 'before the player, room or objects are asked'), true);
        check('room has a Before command tab', await tabCount(page, 'room'), 1);
        check('room help', await helpShown(page, 'room', 'while the player is in this room'), true);
        check('object has a Before command tab', await tabCount(page, 'troll'), 1);
        check('object help', await helpShown(page, 'troll', 'any command that involves this object'), true);
        check('object shows no room help', await page.getByText('while the player is in this room').count(), 0);
        check('player has a Before command tab', await tabCount(page, 'player'), 1);
        check('player help', await helpShown(page, 'player', 'while this object is the player'), true);
        check('player shows no object help', await page.getByText('any command that involves this object').count(), 0);

        // The "Stop the command" script command is offered while the feature is on
        await selectTreeNode(page, 'troll');
        await selectTab(page, 'Before command');
        await page.locator('button:has-text("+ Add script")').first().click();
        const addDialog = page.locator('[role="dialog"]').filter({ hasText: 'Add Script Command' });
        await addDialog.waitFor({ timeout: 10000 });
        await addDialog.locator('input[type="text"]').fill('Stop the command');
        await page.waitForTimeout(300);
        const option = page.getByRole('option', { name: /Stop the command/ });
        check('Stop the command is offered', await option.count() > 0, true);
        await option.first().click();
        await addDialog.getByRole('button', { name: 'OK', exact: true }).click();
        await addDialog.waitFor({ state: 'hidden', timeout: 5000 });
        check('Stop the command is added to the script', await page.getByText('Stop the command').count() > 0, true);

        // The troll's script would still run with the feature off, so unticking it offers to
        // remove the script too
        await selectTreeNode(page, 'game');
        await selectTab(page, 'Features');
        await page.locator('label', { hasText: 'Before command: objects, rooms and the player' })
            .locator('input[type="checkbox"]').click();
        const prompt = page.locator('[role="dialog"]').filter({ hasText: 'Remove them too?' });
        await prompt.waitFor({ timeout: 5000 });
        check('the prompt names the troll', (await prompt.innerText()).includes('troll'), true);
        await prompt.getByRole('button', { name: 'Remove them', exact: true }).click();
        await prompt.waitFor({ state: 'hidden', timeout: 5000 });
        await page.waitForTimeout(300);

        check('object tab hidden again', await tabCount(page, 'troll'), 0);
        check('game tab hidden again', await tabCount(page, 'game'), 0);
    } finally {
        await browser.close();
    }
});
