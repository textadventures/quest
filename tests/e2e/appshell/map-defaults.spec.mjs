// When the editor's map shows by itself (map-open-store.ts), and the eye in its header that says
// whether players see a map. A new game opens with the map showing, and a game whose exits don't
// agree with a grid opens without it the first time. Each game remembers whether the map was last
// open or closed. On a narrow window the map is a view of its own, so it never opens by itself. The eye's
// menu turns the player's map (game.gridmap) on and off, and goes to its settings.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

// Two rooms that both say they're east of the first room: a conflict on the map
const CONFLICTING_ROOMS = `
  <object name="Kitchen">
    <inherit name="editor_room" />
    <exit alias="west" to="room"><inherit name="westdirection" /></exit>
  </object>
  <object name="Hall">
    <inherit name="editor_room" />
    <exit alias="west" to="room"><inherit name="westdirection" /></exit>
  </object>`;
const ROOM_EXITS = `
    <exit alias="east" to="Kitchen"><inherit name="eastdirection" /></exit>
    <exit alias="north" to="Hall"><inherit name="northdirection" /></exit>`;

async function newGame(page, baseURL, name) {
    await page.goto(`${baseURL}/open`);
    await page.click('button:has-text("New game")', { timeout: 30000 });
    await page.fill('input[placeholder="Game name"]', name);
    await page.waitForSelector('text=Text adventure', { timeout: 10000 });
    await page.click('[role="dialog"] button:has-text("Create")');
    await page.waitForSelector('button[title="More"]', { timeout: 60000 });
}

async function reopen(page, baseURL, name) {
    await page.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 10000 });
    await page.goto(`${baseURL}/open`);
    await page.waitForSelector('text=Your local drafts', { timeout: 10000 });
    await page.click(`button:has-text("${name}.aslx")`);
    await page.waitForSelector('button[title="More"]', { timeout: 60000 });
}

async function mapShowing(page) {
    return await page.locator('button.toolbar-map-btn').getAttribute('aria-pressed') === 'true'
        && await page.locator('.map-panel').count() === 1;
}

test('map-defaults', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const ctx = await browser.newContext({ viewport: { width: 1400, height: 850 } });
        await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));
        const selectAllKey = process.platform === 'darwin' ? 'Meta+A' : 'Control+A';
        const pasteKey = process.platform === 'darwin' ? 'Meta+V' : 'Control+V';

        // --- A new game opens with the map beside the properties ---
        const name = `Map Defaults Test ${Date.now()}`;
        await newGame(page, baseURL, name);
        if (!(await mapShowing(page))) throw new Error('Expected a new game to open with the map showing');
        const panel = page.locator('.map-dock-side .map-panel');
        await panel.locator('.qv-editor-map-room[data-room="room"]').waitFor({ timeout: 10000 });
        console.log('PASS: a new game opens with the map beside the properties');

        // --- The eye in the header says players don't see it, and its menu turns it on ---
        const eye = panel.locator('.map-panel-players');
        if (await eye.getAttribute('aria-label') !== "Players don't see a map.") throw new Error(`Expected the eye to say players don't see a map, got "${await eye.getAttribute('aria-label')}"`);
        await eye.click();
        await page.getByRole('menuitem', { name: 'Show it to players' }).click();
        await page.waitForFunction(() => document.querySelector('.map-dock-side .map-panel-players')?.getAttribute('data-shown') === 'true', null, { timeout: 10000 });
        const onLabel = await eye.getAttribute('aria-label');
        if (!onLabel?.startsWith('Players see a map')) throw new Error(`Expected the eye to say players see a map, got "${onLabel}"`);
        console.log('PASS: the eye in the map\'s header turns on the player\'s map');

        // --- Map settings goes to the game's map checkbox, now ticked ---
        await eye.click();
        if (await page.getByRole('menuitem', { name: 'Hide it from players' }).count() !== 1) throw new Error('Expected the eye\'s menu to offer to hide the map once it\'s on');
        await page.getByRole('menuitem', { name: 'Map settings' }).click();
        const gridmap = page.locator('[data-control-attribute="gridmap"] input[type="checkbox"]');
        await gridmap.waitFor({ state: 'visible', timeout: 10000 });
        if (!(await gridmap.isChecked())) throw new Error('Expected the game\'s map checkbox to be ticked');
        await page.waitForFunction(() => document.activeElement?.closest('[data-control-attribute="gridmap"]'), null, { timeout: 5000 });
        console.log('PASS: Map settings shows the game\'s map checkbox');

        // --- Hide it from players turns it off again ---
        await eye.click();
        await page.getByRole('menuitem', { name: 'Hide it from players' }).click();
        await page.waitForFunction(() => document.querySelector('.map-dock-side .map-panel-players')?.getAttribute('data-shown') === 'false', null, { timeout: 10000 });
        if (await gridmap.isChecked()) throw new Error('Expected the game\'s map checkbox to be unticked after hiding the map');
        console.log('PASS: Hide it from players turns off the player\'s map');

        // --- Closing the map is remembered for this game ---
        await panel.locator('.map-panel-close').click();
        await page.locator('.map-panel').waitFor({ state: 'detached', timeout: 5000 });
        await reopen(page, baseURL, name);
        if (await mapShowing(page)) throw new Error('Expected the game to open without the map, as it was left');
        await page.click('button.toolbar-map-btn');
        await page.locator('.map-panel').waitFor({ timeout: 10000 });
        await reopen(page, baseURL, name);
        if (!(await mapShowing(page))) throw new Error('Expected the game to open with the map, as it was left');
        console.log('PASS: each game opens with the map as it was last left');

        // --- A game whose exits disagree with the map opens without it ---
        const messy = `Map Defaults Messy ${Date.now()}`;
        await newGame(page, baseURL, messy);
        await page.click('button[title="Raw XML code view"]');
        await page.waitForSelector('.cm-editor', { timeout: 10000 });
        const xml = await page.locator('.cm-content').first().innerText();
        const edited = xml
            .replace('<object name="room">', `<object name="room">${ROOM_EXITS}`)
            .replace('</asl>', `${CONFLICTING_ROOMS}</asl>`);
        await page.locator('.cm-content').first().click();
        await page.keyboard.press(selectAllKey);
        await page.evaluate(text => navigator.clipboard.writeText(text), edited);
        await page.keyboard.press(pasteKey);
        await page.click('button:has-text("Apply")');
        await page.click('[role="dialog"] button:has-text("Apply")', { timeout: 5000 });
        await page.locator('#workspace-content [data-scope="tree-view"] [data-part="item"]', { hasText: 'Hall' }).first().waitFor({ timeout: 20000 });
        // It was new when it was created, so it was remembered with the map open: forget that, to
        // open it as a game opened for the first time
        await page.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 10000 });
        await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('questviva-map-open-')).forEach(k => localStorage.removeItem(k)));
        await reopen(page, baseURL, messy);
        if (await mapShowing(page)) throw new Error('Expected a game whose exits disagree with the map to open without it');
        console.log('PASS: a game whose exits disagree with the map opens without it');

        // --- On a narrow window a new game opens on the tree, not the map ---
        await page.setViewportSize({ width: 390, height: 800 });
        await newGame(page, baseURL, `Map Defaults Narrow ${Date.now()}`);
        if (await page.locator('.map-panel').count() !== 0) throw new Error('Expected a new game on a narrow window to open without the map');
        if (!(await page.locator('#workspace-content [data-scope="tree-view"][data-part="root"]').isVisible())) throw new Error('Expected the tree on a narrow window');
        console.log('PASS: on a narrow window a new game opens on the tree');

        if (errors.length) throw new Error('Page errors: ' + errors.join('; '));
    } finally {
        await browser.close();
    }
});
