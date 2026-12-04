// What's in each room on the editor's map (issue #3147): zoomed in, a room lists its objects under
// its name, with scenery and hidden objects muted and characters in bold; zoomed out, it has a
// count in its corner instead, which lists them on hover, and smaller still, nothing. In the start room, the list starts below
// the player's dot. Clicking an object selects it in the
// tree, and selecting one in the tree picks it out on the map. The player isn't listed.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openMap } from '../lib/open-map.mjs';

// Added to a new game's first room ("room"), with the player already in it
const ROOM_CONTENTS = `
    <exit alias="east" to="Store"><inherit name="eastdirection" /></exit>
    <object name="lamp"><inherit name="editor_object" /><alias>brass lamp</alias></object>
    <object name="rug"><inherit name="editor_object" /><scenery /></object>
    <object name="bob"><inherit name="editor_object" /><inherit name="namedmale" /></object>`;
const MORE_ROOMS = `
  <object name="Store">
    <inherit name="editor_room" />
    <exit alias="west" to="room"><inherit name="westdirection" /></exit>
    ${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<object name="crate${n}"><inherit name="editor_object" /></object>`).join('\n    ')}
  </object>
`;

const treeRow = (page, name) => page.locator(`[data-value="${name}"][data-part="item"], [data-value="${name}"][data-part="branch-control"]`).first();

test('map-objects', async ({ baseURL }) => {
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
        await page.fill('input[placeholder="Game name"]', `Map Objects Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Map"]', { timeout: 60000 });

        await page.click('button[title="Raw XML code view"]');
        await page.waitForSelector('.cm-editor', { timeout: 10000 });
        const xml = await page.locator('.cm-content').first().innerText();
        const edited = xml
            .replace('<object name="room">', `<object name="room">${ROOM_CONTENTS}`)
            .replace('</asl>', `${MORE_ROOMS}</asl>`);
        await page.locator('.cm-content').first().click();
        await page.keyboard.press(selectAllKey);
        await page.evaluate(text => navigator.clipboard.writeText(text), edited);
        await page.keyboard.press(pasteKey);
        await page.click('button:has-text("Apply")');
        await page.click('[role="dialog"] button:has-text("Apply")', { timeout: 5000 });
        await treeRow(page, 'Store').waitFor({ timeout: 20000 });

        await openMap(page);
        const panel = page.locator('.map-panel');
        await panel.locator('.qv-editor-map-room[data-room="Store"]').waitFor({ timeout: 10000 });

        const listed = room => panel.locator(`.qv-editor-map-objects[data-room="${room}"] text`);
        const count = room => panel.locator(`.qv-editor-map-count[data-room="${room}"]`);
        // Each line's own text, not its tooltip
        const listedText = room => listed(room).evaluateAll(els => els.map(el => el.firstChild?.textContent ?? ''));
        const zoomIn = () => page.click('.map-panel .qv-map-zoom button:nth-child(1)');
        const zoomOut = () => page.click('.map-panel .qv-map-zoom button:nth-child(2)');

        // --- Zoomed out: a count in the corner, listing them on hover ---
        // Out until the room can't list them, but has space for a count
        for (let i = 0; i < 8 && await count('room').getAttribute('display') !== 'inline'; i++) {
            await zoomOut();
            await page.waitForTimeout(100);
        }
        if (await count('room').getAttribute('display') !== 'inline') throw new Error('Expected the room to count what\'s in it once zoomed out');
        if (await listed('room').count() !== 0) throw new Error('Expected nothing listed in the room zoomed out');
        const countText = await count('room').locator('text').textContent();
        if (countText !== '3') throw new Error(`Expected the room's count to be 3 (not counting the player), got "${countText}"`);
        const countTitle = await count('room').locator('title').textContent();
        const expectedTitle = 'room:\nlamp (brass lamp)\nrug - scenery\nbob - character';
        if (countTitle !== expectedTitle) throw new Error(`Expected the count's tooltip ${JSON.stringify(expectedTitle)}, got ${JSON.stringify(countTitle)}`);
        console.log('PASS: zoomed out, a room counts what\'s in it, and lists it on hover');
        await panel.screenshot({ path: test.info().outputPath('map-objects-counted.png') });

        // Smaller still, not even a count
        for (let i = 0; i < 4; i++) await zoomOut();
        await page.waitForFunction(() => document.querySelector('.map-panel .qv-editor-map-count[data-room="room"]')?.getAttribute('display') === 'none', null, { timeout: 5000 });
        console.log('PASS: a room too small for a count has none');

        // --- Zoomed in: listed under the name ---
        await panel.locator('.map-panel-fit').click();
        for (let i = 0; i < 8 && await listed('room').count() < 3; i++) {
            await zoomIn();
            await page.waitForTimeout(100);
        }
        const names = await listedText('room');
        if (JSON.stringify(names) !== JSON.stringify(['lamp', 'rug', 'bob'])) throw new Error(`Expected the room to list lamp, rug and bob, got ${JSON.stringify(names)}`);
        if (await count('room').getAttribute('display') !== 'none') throw new Error('Expected no count once the room lists what\'s in it');
        if (!(await listed('room').nth(1).getAttribute('class')).includes('qv-editor-map-object-muted')) throw new Error('Expected the scenery rug to be muted');
        if (!(await listed('room').nth(2).getAttribute('class')).includes('qv-editor-map-object-character')) throw new Error('Expected bob to be marked as a character');
        if ((await listed('room').nth(0).getAttribute('class')).includes('muted')) throw new Error('Expected the lamp not to be muted');
        // The start room's list is below the player's dot
        const dot = await panel.locator('.qv-map-player').boundingBox();
        const first = await listed('room').nth(0).boundingBox();
        if (first.y < dot.y + dot.height) throw new Error(`Expected the start room's list below the player's dot (dot ends at ${dot.y + dot.height}, list starts at ${first.y})`);
        console.log('PASS: zoomed in, a room lists what\'s in it, scenery muted and characters marked');

        // A room with more than fit says how many more, or else is still counted
        const storeLines = await listedText('Store');
        const storeCounted = await count('Store').getAttribute('display') === 'inline';
        if (storeLines.length > 0 && storeLines.length < 8 && !/^and \d+ more$/.test(storeLines.at(-1))) {
            throw new Error(`Expected the store's list to end by saying how many more, got ${JSON.stringify(storeLines)}`);
        }
        if (storeLines.length === 0 && !storeCounted) throw new Error('Expected the store to list or count its crates');
        console.log(`PASS: the store, with 8 crates, shows ${storeLines.length ? JSON.stringify(storeLines) : 'a count'}`);

        await panel.screenshot({ path: test.info().outputPath('map-objects.png') });

        // --- Clicking an object selects it in the tree, and it's picked out ---
        // At the label's middle: the map works out what's there from where the click is
        const lamp = await listed('room').nth(0).boundingBox();
        await page.mouse.click(lamp.x + lamp.width / 2, lamp.y + lamp.height / 2);
        await page.waitForSelector('[data-value="lamp"][data-selected]', { timeout: 10000 });
        await page.waitForFunction(() => document.querySelector('.map-panel .qv-editor-map-objects[data-room="room"] text[data-object="lamp"]')?.classList.contains('qv-editor-map-object-selected'), null, { timeout: 5000 });
        if (await panel.locator('.qv-editor-map-selection').count() !== 1) throw new Error('Expected the lamp\'s room to be outlined');
        console.log('PASS: clicking an object on the map selects it in the tree and picks it out');

        // --- Selecting one in the tree picks it out on the map ---
        await treeRow(page, 'rug').click({ timeout: 10000 });
        await page.waitForFunction(() => document.querySelector('.map-panel text[data-object="rug"]')?.classList.contains('qv-editor-map-object-selected'), null, { timeout: 5000 });
        if (await panel.locator('.qv-editor-map-object-selected').count() !== 1) throw new Error('Expected only the rug to be picked out');
        console.log('PASS: selecting an object in the tree picks it out on the map');

        // --- Clicking the room, not on its list, still selects the room ---
        const box = await panel.locator('.qv-editor-map-room[data-room="room"]').boundingBox();
        await page.mouse.click(box.x + 4, box.y + 4);
        await page.waitForSelector('[data-value="room"][data-selected]', { timeout: 10000 });
        if (await panel.locator('.qv-editor-map-object-selected').count() !== 0) throw new Error('Expected no object picked out once the room is selected');
        console.log('PASS: clicking the room, not its list, selects the room');

        if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
