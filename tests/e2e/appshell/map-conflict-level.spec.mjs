// A conflict on the editor's map that puts a room on a level no room is on (#3250). room's up
// exit puts Attic on level +1, and Kitchen's up exit, 2 long, would put it on level +2, where
// nothing else is. That level is offered in the level switcher, its ghost room shows only while
// it's chosen, and clicking the conflict in the problems list switches to it.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openMap } from '../lib/open-map.mjs';

const ROOM_EXITS = `
    <exit alias="east" to="Kitchen"><inherit name="eastdirection" /></exit>
    <exit alias="up" to="Attic"><inherit name="updirection" /></exit>`;
const MORE_ROOMS = `
  <object name="Kitchen">
    <inherit name="editor_room" />
    <exit alias="up" to="Attic"><inherit name="updirection" /><attr name="grid_length" type="int">2</attr></exit>
  </object>
  <object name="Attic">
    <inherit name="editor_room" />
  </object>
`;

const treeRow = (page, name) => page.locator(`[data-value="${name}"][data-part="item"], [data-value="${name}"][data-part="branch-control"]`).first();

test('map-conflict-level', async ({ baseURL }) => {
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
        await page.fill('input[placeholder="Game name"]', `Map Conflict Level Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Map"]', { timeout: 60000 });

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
        await page.click('[role="dialog"] button:has-text("Apply")', { timeout: 5000 });
        await treeRow(page, 'Attic').waitFor({ timeout: 20000 });

        await openMap(page);
        const panel = page.locator('.map-panel');
        await panel.locator('.qv-editor-map-conflict').waitFor({ state: 'attached', timeout: 10000 });

        const level = panel.locator('select.map-panel-level');
        const options = await level.locator('option').allTextContents();
        if (JSON.stringify(options) !== JSON.stringify(['Level +2', 'Level +1', 'Level 0'])) {
            throw new Error(`Expected the conflict's level to be offered, got ${JSON.stringify(options)}`);
        }
        if (await level.inputValue() !== '0') throw new Error('Expected the start room\'s level to be shown first');
        const conflictShown = () => panel.locator('.qv-editor-map-conflict').evaluate(el => !el.closest('[display="none"]'));
        if (await conflictShown()) throw new Error('Expected the ghost room on level +2 to be hidden while level 0 is shown');
        console.log('PASS: a conflict alone on its level gets a level of its own, hidden while another is shown');

        await panel.locator('.map-panel-status').click();
        const problem = panel.locator('.map-panel-problem-go', { hasText: 'Kitchen' });
        await problem.click();
        await page.waitForFunction(() => document.querySelector('.map-panel select.map-panel-level')?.value === '2', null, { timeout: 5000 })
            .catch(async () => { throw new Error(`Expected clicking the conflict to show level +2, got ${await level.inputValue()}`); });
        if (!(await conflictShown())) throw new Error('Expected the ghost room to show once its level is chosen');
        if (await panel.locator('.map-panel-problems').count() !== 0) throw new Error('Expected the problems list to close so it doesn\'t cover the ghost room');
        // The selection's own reveal mustn't take the map back to the exit's room afterwards
        await page.waitForTimeout(300);
        if (await level.inputValue() !== '2') throw new Error(`Expected the map to stay on level +2, got ${await level.inputValue()}`);
        console.log('PASS: clicking the conflict in the problems list switches to its level');

        if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
