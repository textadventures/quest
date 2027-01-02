// A room's Exits tab can make an exit to a new room there and then: choose a direction, choose
// "A new room", name it, and the room is made beside this one with the exit to it and the exit
// back, all undone by one Undo. A name that's taken says so and makes nothing.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

const treeRow = (page, name) => page.locator(`[data-value="${name}"][data-part="item"], [data-value="${name}"][data-part="branch-control"]`).first();

test('exits-new-room', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Exits New Room Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 60000 });

        await treeRow(page, 'room').click({ timeout: 10000 });
        await page.click('button:has-text("Exits")', { timeout: 10000 });

        // --- With no other room, a new one is already chosen ---
        await page.getByRole('button', { name: 'east', exact: true }).click({ timeout: 10000 });
        const newChoice = page.locator('.exits-new-room-choice');
        if (!(await newChoice.isChecked())) throw new Error('Expected "A new room" to be chosen when there\'s no other room');
        console.log('PASS: with no other room to go to, "A new room" is already chosen');

        // --- A name that's taken says so, and makes nothing ---
        const nameBox = page.locator('.exits-new-room-name');
        await nameBox.fill('room');
        await page.click('button:has-text("Create exit")');
        await page.waitForSelector('text=already', { timeout: 5000 });
        if (await page.getByRole('button', { name: '→ room', exact: true }).count() !== 0) throw new Error('Expected no exit to be made to a name that\'s taken');
        console.log('PASS: a name that\'s already taken says so and makes nothing');

        // --- A new name makes the room, the exit to it and the exit back ---
        await nameBox.fill('Pantry');
        await nameBox.press('Enter');
        await page.getByRole('button', { name: '→ Pantry', exact: true }).waitFor({ timeout: 10000 });
        await treeRow(page, 'Pantry').waitFor({ timeout: 10000 });
        await treeRow(page, 'Pantry').click();
        await page.click('button:has-text("Exits")', { timeout: 10000 });
        await page.getByRole('button', { name: '→ room', exact: true }).waitFor({ timeout: 10000 });
        console.log('PASS: the new room is made, with the exit to it and the exit back');

        // --- One Undo takes back all three ---
        await treeRow(page, 'room').click();
        await page.click('button[title="Undo"]');
        await treeRow(page, 'Pantry').waitFor({ state: 'detached', timeout: 10000 });
        if (!(await page.locator('button[title="Undo"]').isDisabled())) throw new Error('Expected that one Undo to have taken back everything');
        // Selecting another element opened its Setup tab
        await page.click('button:has-text("Exits")', { timeout: 10000 });
        await page.getByRole('button', { name: 'east', exact: true }).waitFor({ timeout: 10000 });
        console.log('PASS: one Undo takes back the room and both exits');

        // --- With another room, an existing room is chosen first ---
        await page.click('button[title="Redo"]');
        await treeRow(page, 'Pantry').waitFor({ timeout: 10000 });
        await page.getByRole('button', { name: 'north', exact: true }).click({ timeout: 10000 });
        if (await newChoice.isChecked()) throw new Error('Expected an existing room to be chosen first when there is one');
        console.log('PASS: when there are other rooms, an existing room is chosen first');

        if (errors.length > 0) throw new Error(`Page errors: ${errors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
