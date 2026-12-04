// Adding rooms and exits on the editor's map (MapPanel.svelte, issue #3142): the selected room
// has a "+" handle each way it has no exit yet, and a bar for up, down, in and out. A handle
// makes a new room there with the exit back, as one Undo, and the new room is selected; a handle
// whose square has a room already offers to connect to it; dragging a handle onto a room connects
// the two; the handles can be used from the keyboard; clicking an exit's line selects it, and
// Delete offers to delete its exit back too; and on a narrow window, tapping a room selects it
// and tapping it again goes on to its properties.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openMap } from '../lib/open-map.mjs';

const treeRow = (page, name) => page.locator(`[data-value="${name}"][data-part="item"], [data-value="${name}"][data-part="branch-control"]`).first();

test('map-edit', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const ctx = await browser.newContext({ viewport: { width: 1400, height: 850 } });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Map Edit Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Map"]', { timeout: 60000 });

        await openMap(page);
        const panel = page.locator('.map-panel');
        await panel.waitFor({ timeout: 10000 });
        const mapRoom = name => panel.locator(`.qv-editor-map-room[data-room="${name}"]`);
        const clickRoom = async name => {
            const box = await mapRoom(name).boundingBox();
            await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        };
        const handle = direction => panel.locator(`.qv-editor-map-handle[data-direction="${direction}"]`);
        const selectedRoom = () => panel.locator('.qv-editor-map-selection').count();
        const waitSelected = name => page.waitForSelector(`[data-value="${name}"][data-selected]`, { state: 'attached', timeout: 10000 });
        const exitRows = text => page.locator('[data-scope="tree-view"] [data-part="item"]').filter({ hasText: `Exit: ${text}` }).count();

        // --- A selected room has a handle each way ---
        await mapRoom('room').waitFor({ timeout: 10000 });
        await clickRoom('room');
        await waitSelected('room');
        const directions = await panel.locator('.qv-editor-map-handle').evaluateAll(els => els.map(el => el.dataset.direction));
        const expected = ['northwest', 'north', 'northeast', 'west', 'east', 'southwest', 'south', 'southeast', 'up', 'down', 'in', 'out'];
        if (JSON.stringify(directions) !== JSON.stringify(expected)) throw new Error(`Expected a handle each way, got ${JSON.stringify(directions)}`);
        const label = await handle('east').getAttribute('aria-label');
        if (label !== 'Add an exit east from room') throw new Error(`Unexpected handle label "${label}"`);
        console.log('PASS: the selected room has a handle each way, and a bar for up, down, in and out');

        // --- A handle makes a new room there, with the exit back, as one Undo ---
        await handle('east').click();
        const popup = panel.locator('.map-add-exit');
        await popup.waitFor({ timeout: 5000 });
        await popup.locator('.map-add-exit-name').fill('Kitchen');
        await popup.locator('.map-add-exit-create').click();
        await mapRoom('Kitchen').waitFor({ timeout: 10000 });
        await waitSelected('Kitchen');
        if (await popup.count() !== 0) throw new Error('Expected the popup to close once the room was made');
        await handle('west').waitFor({ state: 'detached', timeout: 5000 })
            .catch(() => { throw new Error('Expected the kitchen to have no west handle, having the exit back'); });
        if (await exitRows('room') !== 1) throw new Error('Expected the exit back from the kitchen to room');
        console.log('PASS: a handle makes a room there with the exit back, and selects it');

        await page.click('button[title="Undo"]');
        await mapRoom('Kitchen').waitFor({ state: 'detached', timeout: 10000 });
        if (await exitRows('Kitchen') !== 0) throw new Error('Expected one Undo to take away the room and both exits');
        await page.click('button[title="Redo"]');
        await mapRoom('Kitchen').waitFor({ timeout: 10000 });
        console.log('PASS: one Undo takes away the new room and both exits, and Redo brings them back');

        // --- From the keyboard: Tab to a handle, Enter, type the name, Enter ---
        await clickRoom('Kitchen');
        await waitSelected('Kitchen');
        await handle('north').focus();
        await page.keyboard.press('Enter');
        await popup.waitFor({ timeout: 5000 });
        if (!(await popup.locator('.map-add-exit-name').evaluate(el => el === document.activeElement))) throw new Error('Expected the new room\'s name to have focus');
        await page.keyboard.type('Larder');
        await page.keyboard.press('Enter');
        await mapRoom('Larder').waitFor({ timeout: 10000 });
        await waitSelected('Larder');
        console.log('PASS: a handle can be used from the keyboard');

        // --- A handle whose square has a room offers to connect to it ---
        // room is at the larder's southwest corner, the way a new room would go
        const southwest = handle('southwest');
        if (await southwest.getAttribute('data-occupant') !== 'room') throw new Error(`Expected the larder's southwest handle to know room is there, got ${await southwest.getAttribute('data-occupant')}`);
        await southwest.click();
        await popup.waitFor({ timeout: 5000 });
        if (!(await popup.locator('.map-add-exit-existing').isChecked())) throw new Error('Expected the room that\'s there to be offered first');
        await popup.locator('.map-add-exit-create').click();
        await waitSelected('room');
        // The map redraws once edits settle
        await handle('northeast').waitFor({ state: 'detached', timeout: 5000 })
            .catch(() => { throw new Error('Expected room to have an exit northeast back to the larder'); });
        if (await panel.locator('.qv-editor-map-overlap').count() !== 0) throw new Error('Expected no rooms on top of each other');
        console.log('PASS: a handle where a room is already connects to it, with the exit back');

        // --- Dragging a handle onto a room connects them ---
        await handle('south').click();
        await popup.locator('.map-add-exit-name').fill('Hall');
        await popup.locator('.map-add-exit-create').click();
        await mapRoom('Hall').waitFor({ timeout: 10000 });
        await waitSelected('Hall');
        const before = await exitRows('Kitchen');
        const from = await handle('east').boundingBox();
        const to = await mapRoom('Kitchen').boundingBox();
        await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
        await page.mouse.down();
        await page.mouse.move(from.x + 40, from.y + 10, { steps: 4 });
        await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 });
        if (await panel.locator('.qv-editor-map-drop[data-room="Kitchen"]').count() !== 1) throw new Error('Expected the kitchen to be outlined while dragging over it');
        await page.mouse.up();
        await waitSelected('Kitchen');
        if (await exitRows('Kitchen') !== before + 1) throw new Error('Expected dragging the hall\'s east handle onto the kitchen to make an exit to it');
        if (await panel.locator('.map-add-exit').count() !== 0) throw new Error('Expected a drag not to open the popup');
        console.log('PASS: dragging a handle onto a room connects them');

        // --- Up makes a room on the level above, and shows that level ---
        await clickRoom('room');
        await waitSelected('room');
        await handle('up').click();
        await popup.locator('.map-add-exit-name').fill('Attic');
        await popup.locator('.map-add-exit-create').click();
        await waitSelected('Attic');
        await page.waitForFunction(() => document.querySelector('.map-panel select.map-panel-level')?.value === '1', null, { timeout: 10000 });
        if (!(await handle('up').isEnabled()) || await handle('down').isEnabled()) throw new Error('Expected the attic\'s down to be taken, by the exit back, and up free');
        console.log('PASS: up makes a room on the level above and shows it');

        // --- Clicking an exit's line selects it, and Delete offers to delete both ---
        await panel.locator('select.map-panel-level').selectOption('0');
        const roomBox = await mapRoom('room').boundingBox();
        const kitchenBox = await mapRoom('Kitchen').boundingBox();
        await page.mouse.click((roomBox.x + roomBox.width + kitchenBox.x) / 2, roomBox.y + roomBox.height / 2);
        await panel.locator('.qv-editor-map-exit-selection').waitFor({ state: 'attached', timeout: 5000 });
        await page.waitForFunction(() => document.querySelector('[data-selected]')?.textContent?.includes('Exit: Kitchen'), null, { timeout: 10000 });
        const deleteLabel = await panel.locator('.qv-editor-map-delete-exit').getAttribute('aria-label');
        if (deleteLabel !== 'Delete the exit east from room') throw new Error(`Unexpected delete button "${deleteLabel}"`);
        await panel.locator('.qv-map-svg').focus();
        await page.keyboard.press('Delete');
        const dialog = page.locator('[role="dialog"]').filter({ hasText: 'matching exit back' });
        await dialog.waitFor({ timeout: 5000 });
        const kitchenExits = await exitRows('Kitchen');
        await dialog.getByRole('button', { name: 'Delete both' }).click();
        await page.waitForFunction(() => !document.querySelector('.map-panel .qv-editor-map-exit-selection'), null, { timeout: 10000 });
        if (await exitRows('Kitchen') !== kitchenExits - 1) throw new Error('Expected the exit east from room to be deleted');
        await clickRoom('room');
        await handle('east').waitFor({ timeout: 5000 });
        await clickRoom('Kitchen');
        await handle('west').waitFor({ timeout: 5000 });
        console.log('PASS: clicking an exit selects it, and Delete with "Delete both" deletes it and its exit back');

        // --- On a narrow window, tapping a room selects it; tapping again goes to its properties ---
        await panel.locator('.map-panel-close').click();
        await page.setViewportSize({ width: 390, height: 800 });
        await page.click('button[title="More"]', { timeout: 10000 });
        await page.getByRole('menuitem', { name: 'Map', exact: true }).click({ timeout: 10000 });
        await panel.waitFor({ timeout: 10000 });
        await panel.locator('.map-panel-fit').click();
        await clickRoom('Hall');
        await waitSelected('Hall');
        if (!(await panel.isVisible()) || !(await handle('south').isVisible())) throw new Error('Expected the map, with the hall\'s handles, to stay after the first tap');
        if (await selectedRoom() !== 1) throw new Error('Expected the hall to be outlined');
        await clickRoom('Hall');
        await panel.waitFor({ state: 'detached', timeout: 10000 });
        console.log('PASS: on a narrow window, the first tap selects a room and the second goes on to its properties');

        // The ⋯ menu's Map brings it back, showing the room
        await page.click('button[title="More"]', { timeout: 10000 });
        await page.getByRole('menuitem', { name: 'Map', exact: true }).click({ timeout: 10000 });
        await panel.waitFor({ timeout: 10000 });
        await panel.locator('.qv-editor-map-selection').waitFor({ state: 'attached', timeout: 5000 });
        console.log('PASS: the ⋯ menu\'s Map shows the map again after going on to a room\'s properties');

        if (errors.length > 0) throw new Error(`Page errors: ${errors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
