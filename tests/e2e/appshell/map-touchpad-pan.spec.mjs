// A touchpad's two-finger scroll pans the editor's map, and a mouse wheel still zooms it. Both
// come as wheel events, told apart by what they look like (ui-v2/src/map/wheel.ts, which has the
// unit tests): here a scroll with a sideways part, which no plain mouse wheel sends, against
// Playwright's mouse wheel.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openMap } from '../lib/open-map.mjs';

test('map-touchpad-pan', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const ctx = await browser.newContext({ viewport: { width: 1400, height: 850 } });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Map Touchpad Pan Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Map"]', { timeout: 60000 });

        await openMap(page);
        const panel = page.locator('.map-panel');
        await panel.waitFor({ timeout: 10000 });
        const room = panel.locator('.qv-editor-map-room[data-room="room"]');
        await room.waitFor({ timeout: 10000 });
        const svg = panel.locator('.qv-map-view svg').first();
        const svgBox = await svg.boundingBox();
        const cx = svgBox.x + svgBox.width / 2;
        const cy = svgBox.y + svgBox.height / 2;
        const near = (a, b) => Math.abs(a - b) < 1.5;

        // --- A two-finger scroll: small pixel deltas with a sideways part ---
        const before = await room.boundingBox();
        await svg.evaluate((el, { cx, cy }) => {
            for (let i = 0; i < 10; i++) {
                el.dispatchEvent(new WheelEvent('wheel', {
                    deltaX: 3, deltaY: 4, deltaMode: 0, clientX: cx, clientY: cy, bubbles: true, cancelable: true,
                }));
            }
        }, { cx, cy });
        const panned = await room.boundingBox();
        if (!near(panned.width, before.width)) {
            throw new Error(`Expected a two-finger scroll not to zoom, width went ${before.width} -> ${panned.width}`);
        }
        if (!near(panned.x, before.x - 30) || !near(panned.y, before.y - 40)) {
            throw new Error(`Expected a two-finger scroll to move the map by (-30, -40), it moved by (${panned.x - before.x}, ${panned.y - before.y})`);
        }
        console.log('PASS: a two-finger scroll pans the map');

        // --- A mouse wheel, after a pause, still zooms ---
        await page.waitForTimeout(500);
        await page.mouse.move(cx, cy);
        await page.mouse.wheel(0, -100);
        await page.waitForTimeout(300);
        const zoomed = await room.boundingBox();
        if (zoomed.width / panned.width < 1.05) {
            throw new Error(`Expected a mouse wheel notch to zoom in, width went ${panned.width} -> ${zoomed.width}`);
        }
        console.log(`PASS: a mouse wheel notch zooms by ${(zoomed.width / panned.width).toFixed(2)}x`);

        if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
