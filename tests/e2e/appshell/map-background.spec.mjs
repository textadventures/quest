// The game's background picture for the map (#3205) in the editor: choosing a picture in the
// game's map settings (game.mapbackgroundimage) shows it under the rooms on the editor's map,
// stretched over the squares the settings give, measured from the start room's top-left corner
// as the player's map measures them. The settings for where it goes appear once there's a
// picture, and changing them moves it, to another level too. Removing the picture with the picture
// control's × button (#3447) takes it off the map again. Replacing the picture's file, in the
// editor (#3449) or outside it (#3470), shows the new picture.
import { test } from '@playwright/test';
import { deflateSync, crc32 } from 'node:zlib';
import { chromium } from '../lib/tracked-chromium.mjs';

function pngChunk(type, data) {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(typeAndData));
    return Buffer.concat([length, typeAndData, crc]);
}

// A solid RGB PNG of the given size and colour.
function makePng(width, height, [r, g, b]) {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 2; // colour type: RGB
    const row = Buffer.alloc(1 + width * 3);
    for (let x = 0; x < width; x++) row.set([r, g, b], 1 + x * 3);
    const raw = Buffer.concat(Array(height).fill(row));
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        pngChunk('IHDR', ihdr),
        pngChunk('IDAT', deflateSync(raw)),
        pngChunk('IEND', Buffer.alloc(0)),
    ]);
}

test('map-background', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const ctx = await browser.newContext({ viewport: { width: 1400, height: 850 } });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));

        function check(condition, what) {
            if (!condition) throw new Error(what);
            console.log(`PASS: ${what}`);
        }

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Map Background Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="More"]', { timeout: 60000 });
        const panel = page.locator('.map-dock-side .map-panel');
        await panel.locator('.qv-editor-map-room[data-room="room"]').waitFor({ timeout: 10000 });

        // The map's settings, with the map on for players
        const eye = panel.locator('.map-panel-players');
        await eye.click();
        await page.getByRole('menuitem', { name: 'Show it to players' }).click();
        await page.waitForFunction(() => document.querySelector('.map-dock-side .map-panel-players')?.getAttribute('data-shown') === 'true', null, { timeout: 10000 });
        await eye.click();
        await page.getByRole('menuitem', { name: 'Map settings' }).click();
        const picture = page.locator('[data-control-attribute="mapbackgroundimage"]');
        await picture.waitFor({ state: 'visible', timeout: 10000 });
        const x = page.locator('[data-control-attribute="mapbackgroundx"] input');
        check(await x.count() === 0, 'with no picture, there are no settings for where it goes');
        check(await panel.locator('.qv-map-background-image').count() === 0, 'and the map has no background');

        // The background, in squares from the start room's top-left corner (the room is 1 square)
        const background = () => page.evaluate(() => {
            const map = document.querySelector('.map-dock-side .map-panel');
            const image = map.querySelector('.qv-map-background-image');
            if (!image) return null;
            const room = map.querySelector('.qv-editor-map-room[data-room="room"]').getBoundingClientRect();
            const at = image.getBoundingClientRect();
            const level = image.closest('g[data-z]');
            const round = (n) => Math.round(n * 100) / 100;
            return {
                href: image.getAttribute('href'),
                z: level.dataset.z,
                under: [...level.querySelectorAll('*')].find((e) => !(e instanceof SVGGElement)) === image,
                x: round((at.x - room.x) / room.width),
                y: round((at.y - room.y) / room.width),
                width: round(at.width / room.width),
                height: round(at.height / room.width),
            };
        });
        const waitFor = (test, what) => page.waitForFunction(test, null, { timeout: 10000 })
            .catch(() => { throw new Error(what); });

        await picture.locator('input[type="file"]').setInputFiles({ name: 'island.png', mimeType: 'image/png', buffer: makePng(16, 16, [0x22, 0x88, 0x44]) });
        await waitFor(() => document.querySelector('.map-dock-side .map-panel .qv-map-background-image'),
            "choosing a background picture never put it on the editor's map");
        let b = await background();
        check(!!b.href && b.z === '0' && b.under, `choosing a picture puts it on the editor's map, on level 0 under the room (${b.href})`);
        check(b.x === -5 && b.y === -5 && b.width === 10 && b.height === 10,
            `at first it covers 10 by 10 squares, from 5 left of and 5 above the start room (${b.x}, ${b.y}, ${b.width}×${b.height})`);

        // Uploading another file under the same name revokes the old picture's URL (#3449): the
        // map and the picture control's thumbnail both look the new one up
        const thumbnail = picture.locator('img');
        const loads = (selector) => page.evaluate(async (selector) => {
            const el = document.querySelector(selector);
            const url = el?.getAttribute('href') ?? el?.getAttribute('src');
            if (!url) return null;
            try { await (await fetch(url)).arrayBuffer(); return url; } catch { return null; }
        }, selector);
        const before = { map: b.href, thumbnail: await thumbnail.getAttribute('src') };
        check(!!before.thumbnail, 'the picture control shows a thumbnail of the picture');
        await picture.locator('input[type="file"]').setInputFiles({ name: 'island.png', mimeType: 'image/png', buffer: makePng(16, 16, [0x88, 0x22, 0x44]) });
        await page.waitForFunction((old) => {
            const href = document.querySelector('.map-dock-side .map-panel .qv-map-background-image')?.getAttribute('href');
            const src = document.querySelector('[data-control-attribute="mapbackgroundimage"] img')?.getAttribute('src');
            return href && href !== old.map && src && src !== old.thumbnail;
        }, before, { timeout: 10000 }).catch(() => { throw new Error("uploading the picture again never changed the map's background and the thumbnail"); });
        const after = {
            map: await loads('.map-dock-side .map-panel .qv-map-background-image'),
            thumbnail: await loads('[data-control-attribute="mapbackgroundimage"] img'),
        };
        check(!!after.map && after.map !== before.map, `after the picture is uploaded again, the map's background is a URL that loads (${after.map})`);
        check(!!after.thumbnail && after.thumbnail !== before.thumbnail, `and so is the control's thumbnail (${after.thumbnail})`);

        // A picture changed outside the app (#3470), here written straight into the draft's
        // folder, is looked up again when the editor gets the focus back
        const replaced = await page.evaluate(async (bytes) => {
            const games = await (await navigator.storage.getDirectory()).getDirectoryHandle('games');
            for await (const [, dir] of games) {
                if (dir.kind !== 'directory') continue;
                const file = await dir.getFileHandle('island.png').catch(() => null);
                if (!file) continue;
                const writable = await file.createWritable();
                await writable.write(new Uint8Array(bytes));
                await writable.close();
                return true;
            }
            return false;
        }, [...makePng(16, 16, [0x22, 0x44, 0x88])]);
        check(replaced, "the picture is replaced in the draft's folder");
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        await page.waitForFunction((old) => {
            const href = document.querySelector('.map-dock-side .map-panel .qv-map-background-image')?.getAttribute('href');
            const src = document.querySelector('[data-control-attribute="mapbackgroundimage"] img')?.getAttribute('src');
            return href && href !== old.map && src && src !== old.thumbnail;
        }, after, { timeout: 10000 }).catch(() => { throw new Error("the picture changed outside the app never showed on the map and the thumbnail"); });
        const outside = await loads('.map-dock-side .map-panel .qv-map-background-image');
        check(!!outside && outside !== after.map, `after the editor gets the focus back, the map's background is a new URL that loads (${outside})`);

        await x.waitFor({ state: 'visible', timeout: 5000 });
        check(await page.locator('[data-control-attribute="mapbackgroundlevel"] input').count() === 1,
            'once there is a picture, the settings for where it goes appear');
        await x.fill('-2');
        await x.press('Tab');
        const width = page.locator('[data-control-attribute="mapbackgroundwidth"] input');
        await width.fill('6');
        await width.press('Tab');
        await waitFor(() => {
            const map = document.querySelector('.map-dock-side .map-panel');
            const image = map.querySelector('.qv-map-background-image');
            const room = map.querySelector('.qv-editor-map-room[data-room="room"]').getBoundingClientRect();
            return image && Math.abs(image.getBoundingClientRect().width / room.width - 6) < 0.01;
        }, 'changing the width never resized the background');
        b = await background();
        check(b.x === -2 && b.y === -5 && b.width === 6 && b.height === 10,
            `changing where it goes moves it (${b.x}, ${b.y}, ${b.width}×${b.height})`);

        const level = page.locator('[data-control-attribute="mapbackgroundlevel"] input');
        await level.fill('1');
        await level.press('Tab');
        await waitFor(() => document.querySelector('.map-dock-side .map-panel .qv-map-background-image')
            ?.closest('g[data-z]')?.dataset.z === '1', 'changing the level never moved the background');
        b = await background();
        check(b.z === '1' && b.under && b.x === -2 && b.width === 6,
            `changing the level moves it to that level, in the same squares (${b.z})`);

        const remove = picture.getByRole('button', { name: 'Remove file' });
        check(await remove.count() === 1, 'once there is a picture, its control has a button to remove it');
        await remove.click();
        await waitFor(() => !document.querySelector('.map-dock-side .map-panel .qv-map-background-image'),
            "removing the picture never took it off the editor's map");
        await x.waitFor({ state: 'detached', timeout: 5000 });
        check(await picture.locator('input:not([type="file"])').inputValue() === '' && await remove.count() === 0,
            'removing the picture empties its control, hides the button and the settings for where it goes, and takes it off the map');

        if (errors.length) throw new Error('Page errors: ' + errors.join('; '));
    } finally {
        await browser.close();
    }
});
