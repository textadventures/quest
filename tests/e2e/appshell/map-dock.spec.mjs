// Where the editor's map docks (issue #3146): beside the properties, or above their tabs,
// chosen from a menu in the map's header. Above the tabs it spans the properties column, the tree
// stays where it is, it has a splitter below it, and the choice is remembered, so another editor
// opens it there too. On a narrow window the map is still a view of its own, with no menu.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openMap } from '../lib/open-map.mjs';

async function newGame(page, baseURL) {
    await page.goto(`${baseURL}/open`);
    await page.click('button:has-text("New game")', { timeout: 30000 });
    await page.fill('input[placeholder="Game name"]', `Map Dock Test ${Date.now()}`);
    await page.waitForSelector('text=Text adventure', { timeout: 10000 });
    await page.click('[role="dialog"] button:has-text("Create")');
    await page.waitForSelector('button[title="Map"]', { timeout: 60000 });
}

async function box(locator, what) {
    const b = await locator.boundingBox();
    if (!b) throw new Error(`Expected ${what} to be on screen`);
    return b;
}

test('map-dock', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const ctx = await browser.newContext({ viewport: { width: 1400, height: 850 } });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));

        await newGame(page, baseURL);
        await openMap(page);
        const panel = page.locator('.map-panel');
        await panel.waitFor({ timeout: 10000 });
        await panel.locator('.qv-editor-map-room[data-room="room"]').waitFor({ timeout: 10000 });

        // --- Beside the properties to start with ---
        if (await page.locator('.map-dock-side .map-panel').count() !== 1) throw new Error('Expected the map beside the properties to start with');
        const dockButton = panel.locator('.map-panel-dock');
        if (await dockButton.getAttribute('aria-label') !== 'Where the map goes') throw new Error('Expected a "Where the map goes" button in the map\'s header');
        await dockButton.click();
        const side = page.locator('[role="menuitemradio"]', { hasText: 'Beside the properties' });
        const top = page.locator('[role="menuitemradio"]', { hasText: 'Above the tabs' });
        if (await side.getAttribute('aria-checked') !== 'true' || await top.getAttribute('aria-checked') !== 'false') {
            throw new Error('Expected "Beside the properties" to be the ticked choice');
        }
        console.log('PASS: the map starts beside the properties, with a menu to move it');

        // --- Above the tabs: spans the properties column, above the tabs, tree unmoved ---
        const tree = page.locator('[data-scope="tree-view"]').first();
        const treeBefore = await box(tree, 'the tree');
        await top.click();
        const dockTop = page.locator('.map-dock-top');
        await dockTop.waitFor({ timeout: 5000 });
        if (await page.locator('.map-dock-side').count() !== 0) throw new Error('Expected the map not to be beside the properties any more');
        await page.locator('.map-dock-top .qv-editor-map-room[data-room="room"]').waitFor({ timeout: 10000 });
        const properties = page.locator('.map-dock-top + [role="separator"] + div');
        const mapBox = await box(dockTop, 'the map');
        const propsBox = await box(properties, 'the properties');
        const treeAfter = await box(tree, 'the tree');
        if (Math.abs(treeAfter.x - treeBefore.x) > 1 || Math.abs(treeAfter.width - treeBefore.width) > 1) throw new Error('Expected the tree to stay where it was');
        if (mapBox.x < treeAfter.x + treeAfter.width) throw new Error('Expected the map to the right of the tree');
        if (Math.abs(mapBox.x - propsBox.x) > 1 || Math.abs(mapBox.width - propsBox.width) > 1) {
            throw new Error(`Expected the map to span the properties column: map ${JSON.stringify(mapBox)}, properties ${JSON.stringify(propsBox)}`);
        }
        if (propsBox.y < mapBox.y + mapBox.height) throw new Error('Expected the properties below the map');
        if (Math.round(mapBox.height) !== 320) throw new Error(`Expected the map to start 320px high, got ${mapBox.height}`);
        console.log('PASS: above the tabs, the map spans the properties column, and the tree stays put');

        // --- Clicking a room still selects it ---
        const roomBox = await box(page.locator('.map-dock-top .qv-editor-map-room[data-room="room"]'), 'the room');
        await page.mouse.click(roomBox.x + roomBox.width / 2, roomBox.y + roomBox.height / 2);
        await page.waitForSelector('[data-value="room"][data-selected]', { state: 'attached', timeout: 10000 });
        console.log('PASS: clicking a room on the map above the tabs selects it');

        // --- The splitter below it makes it taller, but never more than 70% of the column ---
        const splitter = await box(page.locator('.map-dock-top + [role="separator"]'), 'the splitter');
        await page.mouse.move(splitter.x + splitter.width / 2, splitter.y + 2);
        await page.mouse.down();
        await page.mouse.move(splitter.x + splitter.width / 2, splitter.y + 102, { steps: 5 });
        await page.mouse.up();
        const taller = await box(dockTop, 'the map');
        if (Math.abs(taller.height - 420) > 2) throw new Error(`Expected dragging the splitter down 100px to make the map 420px high, got ${taller.height}`);
        const storedTaller = Number(await page.evaluate(() => localStorage.getItem('questviva-map-height')));
        if (Math.abs(storedTaller - 420) > 2) throw new Error(`Expected the height it was dragged to to be remembered, got ${storedTaller}`);
        await page.mouse.move(splitter.x + splitter.width / 2, splitter.y + 102);
        await page.mouse.down();
        await page.mouse.move(splitter.x + splitter.width / 2, 2000, { steps: 5 });
        await page.mouse.up();
        const tallest = await box(dockTop, 'the map');
        const column = await box(page.locator('.map-dock-top').locator('..'), 'the properties column');
        if (tallest.height > column.height * 0.7 + 1) throw new Error(`Expected the map to take at most 70% of the column, got ${tallest.height} of ${column.height}`);
        console.log('PASS: the splitter below the map changes its height, within limits, and the height is remembered');

        // --- Remembered: another editor opens the map above the tabs too ---
        const stored = await page.evaluate(() => localStorage.getItem('questviva-map-dock'));
        if (stored !== 'top') throw new Error(`Expected the choice to be stored, got ${stored}`);
        const page2 = await ctx.newPage();
        page2.on('pageerror', err => errors.push(err.message));
        await newGame(page2, baseURL);
        await openMap(page2);
        await page2.locator('.map-dock-top .map-panel').waitFor({ timeout: 10000 });
        await page2.locator('.map-panel-dock').click();
        const top2 = page2.locator('[role="menuitemradio"]', { hasText: 'Above the tabs' });
        if (await top2.getAttribute('aria-checked') !== 'true') throw new Error('Expected "Above the tabs" to be the ticked choice in another editor');
        await page2.locator('[role="menuitemradio"]', { hasText: 'Beside the properties' }).click();
        await page2.locator('.map-dock-side .map-panel').waitFor({ timeout: 5000 });
        if (await page2.locator('.map-dock-top').count() !== 0) throw new Error('Expected the map to move back beside the properties');
        await page2.close();
        console.log('PASS: the choice is remembered, and the map moves back beside the properties');

        // --- On a narrow window the map is a view of its own, with no menu, wherever it docks ---
        // (This editor still has it above the tabs: the other one only changed what's stored.)
        await page.locator('.map-dock-top').waitFor({ timeout: 5000 });
        await panel.locator('.map-panel-close').click();
        await page.setViewportSize({ width: 390, height: 800 });
        await page.click('button[title="More"]', { timeout: 10000 });
        await page.getByRole('menuitem', { name: 'Map', exact: true }).click({ timeout: 10000 });
        await panel.waitFor({ timeout: 10000 });
        if (await page.locator('.map-dock-top, .map-dock-side').count() !== 0) throw new Error('Expected the map not to be docked on a narrow window');
        if (await panel.locator('.map-panel-dock').count() !== 0) throw new Error('Expected no "Where the map goes" menu on a narrow window');
        if (!(await panel.locator('.map-panel-back').isVisible())) throw new Error('Expected the narrow map view to have a Back button');
        const narrowBox = await box(panel, 'the map');
        if (narrowBox.width < 380) throw new Error(`Expected the map to fill the narrow window, got ${narrowBox.width}px wide`);
        console.log('PASS: on a narrow window the map is still a view of its own');

        if (errors.length > 0) throw new Error(`Page errors: ${errors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
