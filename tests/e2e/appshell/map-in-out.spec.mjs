// Rooms the editor's map adds through in and out exits, and pinching to zoom the map. CoreGrid
// puts the room an in or out exit leads to centred on the room it's from, so a new room "in" is
// made smaller, inside it (the room growing to fit it if it's too small), and a new room "out" is
// made bigger, around it. A touchpad pinch comes as wheel events with ctrlKey set and small
// deltas, which should zoom by much more than a wheel's scroll of the same size does.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openMap } from '../lib/open-map.mjs';

test('map-in-out', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const ctx = await browser.newContext({ viewport: { width: 1400, height: 850 } });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Map In Out Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Map"]', { timeout: 60000 });

        await openMap(page);
        const panel = page.locator('.map-panel');
        await panel.waitFor({ timeout: 10000 });
        const mapRoom = name => panel.locator(`.qv-editor-map-room[data-room="${name}"]`);
        const clickRoom = async name => {
            const box = await mapRoom(name).boundingBox();
            await page.mouse.click(box.x + 4, box.y + 4);
        };
        const handle = direction => panel.locator(`.qv-editor-map-handle[data-direction="${direction}"]`);
        const waitSelected = name => page.waitForSelector(`[data-value="${name}"][data-selected]`, { state: 'attached', timeout: 10000 });
        const popup = panel.locator('.map-add-exit');
        const addRoom = async (direction, name) => {
            await handle(direction).click();
            await popup.waitFor({ timeout: 5000 });
            await popup.locator('.map-add-exit-name').fill(name);
            await popup.locator('.map-add-exit-create').click();
            await mapRoom(name).waitFor({ timeout: 10000 });
            await waitSelected(name);
        };
        const near = (a, b) => Math.abs(a - b) < 1.5;

        await mapRoom('room').waitFor({ timeout: 10000 });
        await clickRoom('room');
        await waitSelected('room');
        const small = await mapRoom('room').boundingBox();

        // --- "in" from a 1x1 room: it grows to 3x3, with the new 1x1 room in the middle ---
        await addRoom('in', 'Bar');
        const room = await mapRoom('room').boundingBox();
        const bar = await mapRoom('Bar').boundingBox();
        if (!near(room.width, 3 * small.width) || !near(room.height, 3 * small.height)) {
            throw new Error(`Expected room to grow to 3x3 squares, got ${room.width}x${room.height} from ${small.width}x${small.height}`);
        }
        if (!near(bar.width, small.width) || !near(bar.x, room.x + small.width) || !near(bar.y, room.y + small.height)) {
            throw new Error(`Expected the bar to be one square, in the middle of room: room ${JSON.stringify(room)}, bar ${JSON.stringify(bar)}`);
        }
        if (await panel.locator('.qv-editor-map-overlap').count() !== 0) throw new Error('Expected no overlap warning for a room inside another');
        console.log('PASS: "in" makes a smaller room inside, growing the room to fit it');

        await page.click('button[title="Undo"]');
        await mapRoom('Bar').waitFor({ state: 'detached', timeout: 10000 });
        const undone = await mapRoom('room').boundingBox();
        if (!near(undone.width, small.width)) throw new Error(`Expected one Undo to put room back to 1x1, got width ${undone.width}`);
        console.log('PASS: one Undo takes the new room away and puts the room back to its size');

        // --- "out": a bigger room around it ---
        await clickRoom('room');
        await waitSelected('room');
        await addRoom('out', 'Yard');
        const yard = await mapRoom('Yard').boundingBox();
        const inner = await mapRoom('room').boundingBox();
        if (!near(yard.width, 3 * inner.width) || !near(yard.x, inner.x - inner.width) || !near(yard.y, inner.y - inner.height)) {
            throw new Error(`Expected the yard to be 3x3 around room: yard ${JSON.stringify(yard)}, room ${JSON.stringify(inner)}`);
        }
        console.log('PASS: "out" makes a bigger room around');

        // --- A pinch (ctrl+wheel, small deltas) zooms a good deal ---
        const svg = panel.locator('.qv-map-view svg').first();
        const svgBox = await svg.boundingBox();
        await page.mouse.move(svgBox.x + svgBox.width / 2, svgBox.y + svgBox.height / 2);
        const beforePinch = (await mapRoom('room').boundingBox()).width;
        await page.keyboard.down('Control');
        for (let i = 0; i < 10; i++) {
            await page.mouse.wheel(0, -5);
        }
        await page.keyboard.up('Control');
        await page.waitForTimeout(300);
        const afterPinch = (await mapRoom('room').boundingBox()).width;
        // 50 pixels of pinch doubles the zoom; a wheel's 50 pixels zoomed by only 1.1 ** 0.5
        if (afterPinch / beforePinch < 1.8) throw new Error(`Expected a 50-pixel pinch to about double the zoom, got ${afterPinch / beforePinch}`);
        console.log(`PASS: a pinch zooms by ${(afterPinch / beforePinch).toFixed(2)}x`);

        if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
