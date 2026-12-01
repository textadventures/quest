// A character's conversation start page (issue #2336): the Setup tab of a character
// (any type inheriting npc_type) offers a picker of dialogue pages only, with a "(none)"
// choice that removes the attribute, and the two flag checkboxes appear only while a
// start page is set. Non-characters don't get the section at all.
// Requires the AppShell dev server running locally:
//   cd src/AppShell && npm run dev
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('conversation-start-page', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));

    const tabBar = page.locator('.flex.border-b.border-surface-200-800.overflow-x-auto.flex-shrink-0');

    async function selectTreeNode(name) {
        await page.locator(`[data-value="${name}"][data-part="item"], [data-value="${name}"][data-part="branch-control"]`).first().click();
    }

    async function addViaMenu(buttonText, name) {
        await page.click('button[title="Add element"]');
        await page.click(`button:has-text("${buttonText}")`, { timeout: 5000 });
        await page.waitForSelector('#element-name');
        await page.fill('#element-name', name);
        await page.click('[role="dialog"] button:has-text("Add")');
        await page.waitForSelector(`text=${name}`, { timeout: 10000 });
    }

    // Hidden copies of a caption can sit in the DOM (e.g. another tab's controls), so only
    // visible matches count.
    const startPageCaption = page.getByText('Start page:', { exact: true }).filter({ visible: true });
    const mustChoose = page.getByText('Player must choose an option', { exact: false }).filter({ visible: true });
    const turnScripts = page.getByText('Run turn scripts after each choice', { exact: false }).filter({ visible: true });

    // The start page picker is the combobox in the same row as its caption.
    function startPagePicker() {
        return page.locator('label', { has: startPageCaption }).locator('[role="combobox"]');
    }

    async function pickerOptions() {
        const picker = startPagePicker();
        await picker.click();
        const options = page.locator('[role="option"]');
        await options.first().waitFor({ timeout: 5000 });
        const texts = (await options.allTextContents()).map(t => t.trim());
        await page.keyboard.press('Escape');
        return texts;
    }

    async function choose(label) {
        const picker = startPagePicker();
        await picker.click();
        await page.locator('[role="option"]', { hasText: label }).first().click();
    }

    async function expectCount(locator, n, what) {
        const deadline = Date.now() + 5000;
        let count = await locator.count();
        while (count !== n && Date.now() < deadline) {
            await page.waitForTimeout(100);
            count = await locator.count();
        }
        if (count !== n) throw new Error(`${what}: expected ${n}, got ${count}`);
    }

    try {
        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Speak Page Test ${Date.now()}`);
        await page.waitForSelector('[data-testid="create-game"]:enabled', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Add element"]', { timeout: 30000 });

        await selectTreeNode('room');
        await addViaMenu('Add Object in', 'Bob');
        await selectTreeNode('room');
        await addViaMenu('Add Object in', 'Lamp');
        await selectTreeNode('room');
        await addViaMenu('Add Page in', 'bob_chat');

        // An inanimate object has no Conversation section.
        await selectTreeNode('Lamp');
        await tabBar.getByRole('button', { name: 'Setup', exact: true }).click();
        await page.waitForSelector('text=Look at object', { timeout: 10000 }).catch(() => {});
        await expectCount(startPageCaption, 0, 'Start page picker on an inanimate object');

        // Make Bob a male character: the section appears.
        await selectTreeNode('Bob');
        await tabBar.getByRole('button', { name: 'Setup', exact: true }).click();
        await page.locator('select', { has: page.locator('option', { hasText: 'Male character' }) }).first()
            .selectOption({ label: 'Male character' });
        await startPageCaption.first().waitFor({ timeout: 10000 });
        await expectCount(mustChoose, 0, 'Flag checkboxes before a start page is set');

        // The picker sits beside its caption, not on a line of its own below it.
        const captionBox = await startPageCaption.first().boundingBox();
        const pickerBox = await startPagePicker().boundingBox();
        if (!captionBox || !pickerBox) throw new Error('Start page caption or picker has no bounding box');
        if (pickerBox.x <= captionBox.x + captionBox.width - 1 || pickerBox.y > captionBox.y + captionBox.height) {
            throw new Error(`Expected the picker to the right of its caption: caption ${JSON.stringify(captionBox)}, picker ${JSON.stringify(pickerBox)}`);
        }

        // Pages only, plus "(none)".
        const options = await pickerOptions();
        if (!options.includes('bob_chat')) throw new Error(`Expected bob_chat in [${options.join(', ')}]`);
        for (const notAPage of ['Lamp', 'Bob', 'room', 'player']) {
            if (options.includes(notAPage)) throw new Error(`Expected ${notAPage} to be excluded, got [${options.join(', ')}]`);
        }
        if (!options.includes('(none)')) throw new Error(`Expected a (none) choice, got [${options.join(', ')}]`);

        // Choosing a page shows the two checkboxes.
        await choose('bob_chat');
        await mustChoose.first().waitFor({ timeout: 10000 });
        await turnScripts.first().waitFor({ timeout: 10000 });
        const pickerValue = await startPagePicker().inputValue();
        if (pickerValue !== 'bob_chat') throw new Error(`Expected picker to show bob_chat, got "${pickerValue}"`);

        // "(none)" removes it again, and the checkboxes go.
        await choose('(none)');
        await expectCount(mustChoose, 0, 'Flag checkboxes after clearing the start page');
        await expectCount(turnScripts, 0, 'Flag checkboxes after clearing the start page');
    } catch (err) {
        await page.screenshot({ path: '/tmp/appshell-conversation-start-page-failure.png' });
        throw err;
    } finally {
        await browser.close();
    }
});
