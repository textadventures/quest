// Drawing on the map by room (#3128) in the editor: "Draw arrow between rooms" is in Add script's
// Drawing category once the map is on, and choosing its rooms writes
// Grid_DrawArrowBetweenRooms. (The map panel's room tooltips with each room's position are
// checked in map-panel.spec.mjs.)
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('map-room-position', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const selectAllKey = process.platform === 'darwin' ? 'Meta+A' : 'Control+A';
    const pasteKey = process.platform === 'darwin' ? 'Meta+V' : 'Control+V';

    try {
        const ctx = await browser.newContext({ viewport: { width: 1400, height: 850 } });
        await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Map Room Position Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Map"]', { timeout: 60000 });

        // Turn the map on, and add an attic north of the first room ("room")
        await page.click('button[title="Raw XML code view"]');
        await page.waitForSelector('.cm-editor', { timeout: 10000 });
        const xml = await page.locator('.cm-content').first().innerText();
        const edited = xml
            .replace('</game>', '<gridmap /></game>')
            .replace('<object name="room">', '<object name="room"><exit alias="north" to="attic"><inherit name="northdirection" /></exit>')
            .replace('</asl>', '<object name="attic"><inherit name="editor_room" /></object></asl>');
        await page.locator('.cm-content').first().click();
        await page.keyboard.press(selectAllKey);
        await page.evaluate(text => navigator.clipboard.writeText(text), edited);
        await page.keyboard.press(pasteKey);
        await page.click('button:has-text("Apply")');
        await page.click('[role="dialog"] button:has-text("Apply")', { timeout: 5000 });
        await page.locator('[data-value="attic"]').first().waitFor({ timeout: 20000 });

        // The game's start script gets the arrow
        await page.locator('[data-value="game"][data-part="branch-control"]').click();
        await page.getByRole('button', { name: /^Scripts$/ }).click();
        await page.locator('button:has-text("Add script")').first().click();
        await page.waitForSelector('[role="dialog"]', { timeout: 5000 });
        await page.fill('[role="dialog"] input[type="text"]', 'arrow between rooms');
        const option = page.getByRole('option', { name: /Draw arrow between rooms/ }).first();
        await option.waitFor({ timeout: 5000 });
        console.log('PASS: Add script offers "Draw arrow between rooms"');
        await option.click();
        await page.getByRole('button', { name: 'OK', exact: true }).click();
        await page.waitForSelector('text=from the middle of room', { timeout: 5000 });
        console.log('PASS: the command shows its room boxes');

        // Pick the two rooms from each box's list
        async function pickRoom(label, room) {
            const box = page.getByRole('combobox', { name: label, exact: true });
            await box.click();
            await box.fill(room);
            // The id is random and may start with a digit, which `#id` can't select
            const listbox = page.locator(`[id="${await box.getAttribute('aria-controls')}"]`);
            await listbox.getByRole('option', { name: room, exact: true }).click();
        }
        await pickRoom('from the middle of room', 'room');
        await pickRoom('to the middle of room', 'attic');

        await page.click('button[title="Raw XML code view"]');
        await page.waitForSelector('.cm-editor', { timeout: 10000 });
        await page.waitForFunction(() => document.querySelector('.cm-content')?.innerText.includes('Grid_DrawArrowBetweenRooms'), null, { timeout: 10000 });
        const saved = await page.locator('.cm-content').first().innerText();
        const line = saved.split('\n').find(l => l.includes('Grid_DrawArrowBetweenRooms'))?.trim();
        if (line !== 'Grid_DrawArrowBetweenRooms ("", room, attic, "black", 1)') {
            throw new Error(`Expected the script to draw an arrow from room to attic, got ${JSON.stringify(line)}`);
        }
        console.log('PASS: choosing the rooms writes Grid_DrawArrowBetweenRooms ("", room, attic, "black", 1)');

        if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
