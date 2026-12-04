// Issue #3207: commands in the tree had no "Move to…" option, so moving one to another room
// meant editing the code. This adds a command to the starting room, moves it to a second room
// from the tree's "..." menu, and checks the tree and the move dialog both see the new parent.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('tree-move-command', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));
    page.on('console', msg => { if (msg.type() === 'error') console.log('[console.error]', msg.text()); });

    function treeRow(key) {
        return page.locator(`[data-value="${key}"][data-part="item"], [data-value="${key}"][data-part="branch-control"]`).first();
    }

    async function openNodeMenu(row) {
        await row.locator('[data-node-options]').click();
        const dropdown = page.locator('.tree-dropdown');
        await dropdown.waitFor({ state: 'visible', timeout: 5000 });
        return dropdown;
    }

    async function moveDialogOptions() {
        await page.locator('[role="dialog"] [role="combobox"]').click();
        const options = page.locator('[role="option"]');
        await options.first().waitFor({ timeout: 5000 });
        return (await options.allTextContents()).map(s => s.trim());
    }

    try {
        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Tree Move Command Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Add element"]', { timeout: 30000 });

        // A second room to move the command to.
        await page.click('button[title="Add element"]');
        await page.click('button:has-text("Add Room")', { timeout: 5000 });
        await page.waitForSelector('#element-name');
        await page.fill('#element-name', 'graveyard');
        await page.click('[role="dialog"] button:has-text("Add")');
        await treeRow('graveyard').waitFor({ timeout: 10000 });

        // A command in the starting room. Creating it selects it.
        await treeRow('room').click();
        await page.click('button[title="Add element"]');
        await page.click('button:has-text("Add Command to \\"room\\"")', { timeout: 5000 });
        const selected = page.locator('[data-part="item"][data-selected]', { hasText: 'Command:' }).first();
        await selected.waitFor({ timeout: 10000 });
        const commandKey = await selected.getAttribute('data-value');
        if (!commandKey) throw new Error('The new command has no tree key');

        const commandRow = treeRow(commandKey);
        const commandText = (await commandRow.textContent()).trim();
        let dropdown = await openNodeMenu(commandRow);
        const moveItem = dropdown.getByRole('menuitem', { name: 'Move to…' });
        if (await moveItem.count() !== 1) {
            throw new Error('The command\'s "..." menu has no "Move to…" item');
        }
        await moveItem.click();

        // The heading names the command the way the tree does, not by its generated key.
        const heading = (await page.locator('[role="dialog"] h2').textContent()).trim();
        if (!heading.includes('Command:') || heading.includes(commandKey)) {
            throw new Error(`Expected the move dialog to name the command by its tree label, got "${heading}" (key ${commandKey}, row "${commandText}")`);
        }

        let options = await moveDialogOptions();
        if (!options.includes('graveyard') || options.includes('room')) {
            throw new Error(`Expected "graveyard" but not the current parent "room" as a target, got [${options.join(', ')}]`);
        }
        await page.locator('[role="option"]', { hasText: 'graveyard' }).first().click();
        await page.click('[role="dialog"] button:has-text("Move")');
        await page.locator('[role="dialog"]').waitFor({ state: 'detached', timeout: 5000 });

        // The command is now a child of graveyard in the tree...
        const parentBranch = page.locator('[data-part="branch"]', { has: page.locator('[data-value="graveyard"][data-part="branch-control"]') }).first();
        await parentBranch.locator(`[data-value="${commandKey}"]`).first().waitFor({ state: 'attached', timeout: 10000 });

        // ...and in the model: the dialog now offers the old room, not the new one.
        dropdown = await openNodeMenu(treeRow(commandKey));
        await dropdown.getByRole('menuitem', { name: 'Move to…' }).click();
        options = await moveDialogOptions();
        if (!options.includes('room') || options.includes('graveyard')) {
            throw new Error(`After the move, expected "room" but not "graveyard" as a target, got [${options.join(', ')}]`);
        }
        await page.keyboard.press('Escape');

        // Verbs and turn scripts offer "Move to…" too.
        for (const [button, label] of [['Add Verb to', 'Verb:'], ['Add Turn Script to', 'Turn script']]) {
            await treeRow('room').click();
            await page.click('button[title="Add element"]');
            await page.click(`button:has-text("${button} \\"room\\"")`, { timeout: 5000 });
            const row = page.locator('[data-part="item"][data-selected]', { hasText: label }).first();
            await row.waitFor({ timeout: 10000 });
            dropdown = await openNodeMenu(row);
            if (await dropdown.getByRole('menuitem', { name: 'Move to…' }).count() !== 1) {
                throw new Error(`The "${label}" element's "..." menu has no "Move to…" item`);
            }
            await page.locator('input[placeholder="Filter..."]').click();
        }

        // A top-level command isn't offered "(top level)", and no command is offered a
        // dialogue page as its new parent.
        await page.click('button[title="Add element"]');
        await page.click('button:has-text("Add Page")', { timeout: 5000 });
        await page.waitForSelector('#element-name');
        await page.fill('#element-name', 'chat');
        await page.click('[role="dialog"] button:has-text("Add")');
        await treeRow('chat').waitFor({ timeout: 10000 });
        dropdown = await openNodeMenu(treeRow(commandKey));
        await dropdown.getByRole('menuitem', { name: 'Move to…' }).click();
        options = await moveDialogOptions();
        if (!options.includes('(top level)') || options.includes('chat')) {
            throw new Error(`Expected "(top level)" but not the page "chat" as a target, got [${options.join(', ')}]`);
        }
        await page.locator('[role="option"]', { hasText: '(top level)' }).first().click();
        await page.click('[role="dialog"] button:has-text("Move")');
        await page.locator('[role="dialog"]').waitFor({ state: 'detached', timeout: 5000 });
        dropdown = await openNodeMenu(treeRow(commandKey));
        await dropdown.getByRole('menuitem', { name: 'Move to…' }).click();
        options = await moveDialogOptions();
        if (options.includes('(top level)')) {
            throw new Error(`A top-level command was offered "(top level)": [${options.join(', ')}]`);
        }
        await page.keyboard.press('Escape');
    } finally {
        await browser.close();
    }
});
