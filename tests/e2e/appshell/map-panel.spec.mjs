// The editor's room map (MapPanel.svelte, issue #2917): the toolbar's Map button shows the game's
// rooms laid out from their exits, beside the properties. Clicking a room selects it in the tree,
// selecting a room (or something in one) in the tree shows it on the map, switching level when it
// has to, the map redraws after an edit, an exit and its return exit that disagree are reported and
// can be put right, changing one exit's length changes its return exit's, deleting an exit from the
// tree offers to delete its return exit too, and on a narrow window the map is a view of its own.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openMap } from '../lib/open-map.mjs';

// Added to a new game's XML: rooms east, north and down from its first room ("room"), and an
// exit back from the larder that's too long, so the map shows it disagreeing.
const ROOM_EXITS = `
    <exit alias="east" to="Kitchen"><inherit name="eastdirection" /></exit>
    <exit alias="down" to="Cellar"><inherit name="downdirection" /></exit>`;
const MORE_ROOMS = `
  <object name="Kitchen">
    <inherit name="editor_room" />
    <exit alias="west" to="room"><inherit name="westdirection" /></exit>
    <exit alias="north" to="Larder"><inherit name="northdirection" /></exit>
    <object name="spoon"><inherit name="editor_object" /></object>
  </object>
  <object name="Larder">
    <inherit name="editor_room" />
    <exit alias="south" to="Kitchen"><inherit name="southdirection" /><attr name="grid_length" type="int">2</attr></exit>
  </object>
  <object name="Cellar">
    <inherit name="editor_room" />
    <attr name="grid_width" type="int">2</attr>
  </object>
`;

// A tree row's clickable part: a leaf's item, or a branch's control (see exits-editor.spec.mjs)
const treeRow = (page, name) => page.locator(`[data-value="${name}"][data-part="item"], [data-value="${name}"][data-part="branch-control"]`).first();

test('map-panel', async ({ baseURL }) => {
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
        await page.fill('input[placeholder="Game name"]', `Map Panel Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Map"]', { timeout: 60000 });

        // Build the game's rooms in the raw XML view
        await page.click('button[title="Raw XML code view"]');
        await page.waitForSelector('.cm-editor', { timeout: 10000 });
        const xml = await page.locator('.cm-content').first().innerText();
        if (!xml.includes('<object name="room">')) throw new Error('Expected a new game to have a room called "room"');
        const edited = xml
            .replace('</game>', '<gridmap /></game>')
            .replace('<object name="room">', `<object name="room">${ROOM_EXITS}`)
            .replace('</asl>', `${MORE_ROOMS}</asl>`);
        await page.locator('.cm-content').first().click();
        await page.keyboard.press(selectAllKey);
        await page.evaluate(text => navigator.clipboard.writeText(text), edited);
        await page.keyboard.press(pasteKey);
        await page.click('button:has-text("Apply")');
        // Applying reloads the whole game from the text, once confirmed
        await page.click('[role="dialog"] button:has-text("Apply")', { timeout: 5000 });
        await treeRow(page, 'Larder').waitFor({ timeout: 20000 });

        // --- The map shows beside the properties ---
        await openMap(page);
        const panel = page.locator('.map-panel');
        await panel.waitFor({ timeout: 10000 });
        // Each room has something to hover over for its name, whether or not the name fits
        const rooms = () => panel.locator('.qv-editor-map-room').evaluateAll(els => els.map(el => el.dataset.room));
        await page.waitForFunction(() => document.querySelectorAll('.map-panel .qv-editor-map-room').length >= 4, null, { timeout: 10000 });
        const shown = await rooms();
        for (const room of ['room', 'Kitchen', 'Larder', 'Cellar']) {
            if (!shown.includes(room)) throw new Error(`Expected the map to name ${room}, got ${JSON.stringify(shown)}`);
        }
        if (!(await page.locator('#workspace-content [data-scope="tree-view"][data-part="root"]').isVisible())) throw new Error('Expected the tree to stay beside the map');
        console.log('PASS: the map shows every room, beside the tree and properties');

        // --- Names fit their rooms, and hovering shows the whole name ---
        const kitchenName = await panel.locator('.qv-editor-map-name[data-room="Kitchen"]').textContent();
        if (kitchenName !== 'Kitchen') throw new Error(`Expected "Kitchen" to fit its room at the fitted zoom, got "${kitchenName}"`);
        const nameBox = await panel.locator('.qv-editor-map-name[data-room="Kitchen"]').boundingBox();
        const roomBox = await panel.locator('.qv-editor-map-room[data-room="Kitchen"]').boundingBox();
        if (nameBox.width > roomBox.width) throw new Error(`Expected the kitchen's name (${nameBox.width}px) to fit inside it (${roomBox.width}px)`);
        await page.click('.map-panel .qv-map-zoom button:nth-child(2)');
        await page.click('.map-panel .qv-map-zoom button:nth-child(2)');
        await page.click('.map-panel .qv-map-zoom button:nth-child(2)');
        await page.waitForFunction(() => document.querySelector('.map-panel .qv-editor-map-name[data-room="Kitchen"]')?.textContent !== 'Kitchen', null, { timeout: 5000 });
        const shortened = await panel.locator('.qv-editor-map-name[data-room="Kitchen"]').textContent();
        if (shortened !== '' && !shortened.endsWith('…')) throw new Error(`Expected the kitchen's name to be cut short when zoomed out, got "${shortened}"`);
        const hover = await panel.locator('.qv-editor-map-room[data-room="Kitchen"] title').textContent();
        // ...and where it is, for the Drawing commands (#3128): east of the 1x1 start room, past a 1-long exit
        const kitchenHover = 'Kitchen\nTop-left corner: 2, 0\nMiddle: 2.5, 0.5';
        if (hover !== kitchenHover) throw new Error(`Expected hovering over the kitchen to show ${JSON.stringify(kitchenHover)}, got ${JSON.stringify(hover)}`);
        await panel.locator('.map-panel-fit').click();
        await page.waitForFunction(() => document.querySelector('.map-panel .qv-editor-map-name[data-room="Kitchen"]')?.textContent === 'Kitchen', null, { timeout: 5000 });
        console.log('PASS: names fit their rooms, are cut short when zoomed out, and show in full on hover, with where the room is');

        // --- What the map is, behind the info button ---
        if (await panel.locator('.map-panel-note').count() !== 0) throw new Error('Expected the note about the map to be hidden at first');
        await panel.locator('.map-panel-info').click();
        await panel.locator('.map-panel-note').waitFor({ timeout: 5000 });
        await panel.locator('.map-panel-info').click();
        await panel.locator('.map-panel-note').waitFor({ state: 'detached', timeout: 5000 });
        console.log('PASS: the note about the map shows only when asked for');

        // --- An exit and its return exit that disagree are reported as a pair ---
        const status = await panel.locator('.map-panel-status').textContent();
        if (!status.includes('1 exit disagrees with the map')) throw new Error(`Expected the map to report one exit disagreeing, got "${status}"`);
        if (await panel.locator('.qv-editor-map-conflict').count() !== 0) throw new Error('Expected no ghost room for a pair that disagrees');
        const pairTitles = await panel.locator('.qv-editor-map-pair title').allTextContents();
        const pairTitle = 'The exit north from Kitchen and the exit south back from Larder don\'t match';
        if (pairTitles.length !== 2 || pairTitles.some(t => t !== pairTitle)) throw new Error(`Expected both exits' lines marked "${pairTitle}", got ${JSON.stringify(pairTitles)}`);
        console.log('PASS: an exit and its return exit that disagree are both marked, with no ghost room');

        // --- Two levels, the start room's shown first ---
        const level = panel.locator('select.map-panel-level');
        const options = await level.locator('option').allTextContents();
        if (JSON.stringify(options) !== JSON.stringify(['Level 0', 'Level -1'])) throw new Error(`Unexpected levels ${JSON.stringify(options)}`);
        if (await level.inputValue() !== '0') throw new Error('Expected the start room\'s level to be shown first');
        console.log('PASS: the level switcher lists both floors, starting on the start room\'s');

        // --- Clicking a room on the map selects it in the tree ---
        const kitchen = panel.locator('.qv-editor-map-room[data-room="Kitchen"]');
        const box = await kitchen.boundingBox();
        // In its corner: the spoon in it may be listed in its middle, and clicking that selects the spoon
        await page.mouse.click(box.x + 4, box.y + 4);
        await page.waitForSelector('[data-value="Kitchen"][data-selected]', { timeout: 10000 });
        if (await panel.locator('.qv-editor-map-selection').count() !== 1) throw new Error('Expected the clicked room to be outlined');
        console.log('PASS: clicking a room on the map selects it in the tree and outlines it');

        // --- Selecting something in a room in the tree shows its room, on its level ---
        await treeRow(page, 'Cellar').click({ timeout: 10000 });
        await page.waitForFunction(() => document.querySelector('.map-panel select.map-panel-level')?.value === '-1', null, { timeout: 10000 });
        const selectedLevel = await panel.locator('.qv-editor-map-selection').evaluate(el => el.closest('g[data-z]').dataset.z);
        if (selectedLevel !== '-1') throw new Error(`Expected the cellar to be outlined on level -1, got ${selectedLevel}`);
        const spoon = page.locator('[data-value="spoon"][data-part="item"]').first();
        if (!(await spoon.isVisible())) {
            await page.locator('[data-value="Kitchen"][data-part="branch-control"] [data-tree-toggle="expand"]').first().click({ timeout: 10000 });
        }
        await spoon.click({ timeout: 10000 });
        await page.waitForFunction(() => document.querySelector('.map-panel select.map-panel-level')?.value === '0', null, { timeout: 10000 });
        console.log('PASS: selecting a room in the tree switches to its level, and an object shows the room it\'s in');

        // --- The map redraws after an edit ---
        await page.click('button[title="Add element"]');
        await page.click('button:has-text("Add Room")', { timeout: 5000 });
        await page.fill('#element-name', 'Attic');
        await page.click('[role="dialog"] button:has-text("Add")');
        await page.waitForFunction(() => !!document.querySelector('.map-panel .qv-editor-map-room[data-room="Attic"]'), null, { timeout: 10000 });
        console.log('PASS: a room added in the editor appears on the map');

        // --- The problems list goes to the exit, and puts the pair right ---
        await panel.locator('.map-panel-status').click();
        const problem = panel.locator('.map-panel-problem').first();
        await problem.waitFor({ timeout: 5000 });
        const problemText = (await problem.locator('.map-panel-problem-go').textContent()).trim();
        const expectedProblem = 'Kitchen → north and the way back, Larder → south, are different lengths (1 and 2)';
        if (problemText !== expectedProblem) throw new Error(`Expected the problem "${expectedProblem}", got "${problemText}"`);
        await problem.locator('.map-panel-problem-go').click();
        await page.waitForFunction(() => document.querySelector('[data-selected]')?.textContent?.includes('Exit: Kitchen'), null, { timeout: 10000 });
        await problem.getByRole('button', { name: 'Make both 1' }).click();
        await page.waitForFunction(() => document.querySelector('.map-panel .qv-editor-map-pair') === null, null, { timeout: 10000 });
        if (await panel.locator('.map-panel-problems').count() !== 0) throw new Error('Expected the problems list to close once there are none');
        console.log('PASS: a problem goes to its exit, and "Make both" puts the pair right');

        // --- Changing one exit's length changes its return exit's too ---
        await treeRow(page, 'room').click({ timeout: 10000 });
        const roomExit = page.locator('[data-scope="tree-view"] [data-part="item"]').filter({ hasText: 'Exit: Kitchen' }).first();
        await roomExit.click({ timeout: 10000 });
        await page.getByRole('tab', { name: 'Map' }).or(page.locator('button:has-text("Map")').filter({ hasNotText: 'Map Panel' })).first().click({ timeout: 10000 });
        // The Map tab's first box is Length (its label isn't tied to it)
        const lengthBox = page.locator('#workspace-content input[type="number"]').first();
        if (await lengthBox.inputValue({ timeout: 10000 }) !== '1') throw new Error('Expected the exit to Kitchen to be 1 long');
        await lengthBox.fill('3', { timeout: 10000 });
        await lengthBox.press('Tab');
        await page.waitForSelector('text=Changed the exit back from Kitchen to match.', { timeout: 10000 });
        await page.waitForTimeout(400);
        if (await panel.locator('.qv-editor-map-pair, .qv-editor-map-conflict').count() !== 0) throw new Error('Expected the pair to still agree after changing one of them');
        console.log('PASS: changing an exit\'s length changes its return exit\'s to match, and says so');

        // --- Deleting an exit from the tree offers to delete the way back too ---
        const kitchenExits = () => page.locator('[data-scope="tree-view"] [data-part="item"]').filter({ hasText: 'Exit: Kitchen' }).count();
        const before = await kitchenExits();
        await roomExit.click({ timeout: 10000 });
        await page.click('button[title^="Delete"]', { timeout: 10000 });
        const dialog = page.locator('[role="dialog"]').filter({ hasText: 'matching exit back' });
        await dialog.waitFor({ timeout: 5000 });
        await dialog.getByRole('button', { name: 'Delete both' }).click();
        await page.waitForFunction(() => !document.querySelector('[role="dialog"]'), null, { timeout: 5000 });
        if (await kitchenExits() !== before - 1) throw new Error('Expected deleting the exit to Kitchen to remove one "Exit: Kitchen" row');
        if (await page.locator('[data-scope="tree-view"] [data-part="item"]').filter({ hasText: 'Exit: room' }).count() !== 0) throw new Error('Expected the exit back to room to be deleted too');
        console.log('PASS: deleting an exit from the tree offers to delete its return exit, and Delete both does');

        // --- Closing it ---
        await panel.locator('.map-panel-close').click();
        await panel.waitFor({ state: 'detached', timeout: 5000 });
        console.log('PASS: the map closes');

        // --- On a narrow window it's a view of its own, with a way back ---
        await page.setViewportSize({ width: 390, height: 800 });
        await page.click('button[title="More"]', { timeout: 10000 });
        await page.getByRole('menuitem', { name: 'Map', exact: true }).click({ timeout: 10000 });
        await panel.waitFor({ timeout: 10000 });
        if (await page.locator('#workspace-content [data-scope="tree-view"][data-part="root"]').isVisible()) throw new Error('Expected the map to take the place of the tree on a narrow window');
        await panel.locator('.map-panel-back').click({ timeout: 10000 });
        await page.locator('#workspace-content [data-scope="tree-view"][data-part="root"]').waitFor({ timeout: 5000 });
        if (await panel.count() !== 0) throw new Error('Expected Back to close the map');
        console.log('PASS: on a narrow window the map is a view of its own, and Back returns to the tree');

        if (errors.length > 0) throw new Error(`Page errors: ${errors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
