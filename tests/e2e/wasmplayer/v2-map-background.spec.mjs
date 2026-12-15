// Checks the game's background picture for player UI v2's map (#3205) by playing
// fixtures/v2-map-background-test.aslx (610). The game is loaded as if from textadventures.co.uk
// (?id=, with the API mocked), so game.mapbackgroundimage comes over the network from a
// resourceRoot:
//
// - 610 CoreGrid passes the picture's URL, rectangle and level to QuestUI.map.setBackground, and
//   v2 draws it stretched over those squares, measured from the start room's top-left corner,
//   under everything else on its level. The hall has no fill, so it shows through the hall.
// - It stays on its level, faded, when the player goes to another level.
// - Changing game.mapbackgroundlevel moves it to that level, clearing the map (Grid_ClearAllLayers)
//   keeps it, even on a level with no rooms, and game.mapbackgroundimage "" takes it away.
// - Legacy ignores it: the same game plays on ?ui=legacy without errors.
// - axe-core finds no WCAG A/AA violations with the picture.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { createRequire } from 'node:module';
import { deflateSync, crc32 } from 'node:zlib';
import { chromium } from 'playwright';

test('v2-map-background', async ({ baseURL }) => {
    const require = createRequire(import.meta.url);
    const axePath = require.resolve('axe-core/axe.min.js');
    const resourceRoot = 'https://images.example.test/res/';
    const input = 'qv-command-bar input';

    function check(condition, what) {
        if (!condition) throw new Error(what);
        console.log(`PASS: ${what}`);
    }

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

    // Square, though the picture is drawn 8 by 6: it's stretched to the squares it's given
    const png = makePng(32, 32, [0x22, 0x88, 0x44]);

    let browser;
    try {
        browser = await chromium.launch();

        async function open(ui) {
            const page = await browser.newPage({ viewport: { width: 1200, height: 700 } });
            const errors = [];
            page.on('pageerror', (err) => errors.push(String(err)));
            page.on('console', (msg) => {
                if (msg.type() === 'error') errors.push(msg.text());
            });
            const requested = [];
            await page.route('**/api/gameprogress/**', (route) => route.fulfill({ status: 204 }));
            await page.route('**/api/game/**', (route) => route.fulfill({
                contentType: 'application/json',
                body: JSON.stringify({ sourceGameUrl: `${baseURL}/e2e-fixtures/v2-map-background-test.aslx`, resourceRoot }),
            }));
            await page.route(`${resourceRoot}**`, (route) => {
                requested.push(route.request().url());
                return route.fulfill({ contentType: 'image/png', body: png });
            });
            await page.goto(`${baseURL}/?id=v2-map-background-test&ui=${ui}`);
            await page.waitForFunction(() => !document.getElementById('qv-start') && window.canSendCommand
                && (document.querySelector('qv-output, #divOutput')?.textContent ?? '').includes('A hall.'), null, { timeout: 30000 })
                .catch(() => { throw new Error(`the game never started on ${ui}`); });
            return { page, errors, requested };
        }

        async function send(page, command, expect, ui = 'v2') {
            const [box, out] = ui === 'v2' ? [input, 'qv-output'] : ['#txtCommand', '#divOutput'];
            await page.waitForFunction(() => window.canSendCommand, null, { timeout: 15000 });
            await page.fill(box, command);
            await page.press(box, 'Enter');
            await page.waitForFunction(([out, t]) => window.canSendCommand && document.querySelector(out).textContent.includes(t),
                [out, expect], { timeout: 15000 })
                .catch(() => { throw new Error(`"${command}" never printed "${expect}"`); });
        }

        // The background picture: its level, where it is in its level, and its box in squares
        // from the hall's top-left corner, measured from the hall's box (3 by 2 squares).
        const background = (page) => page.evaluate(() => {
            const svg = document.querySelector('[data-qv-part="map"] svg');
            const images = svg.querySelectorAll('.qv-map-background-image');
            if (images.length === 0) return null;
            const image = images[0];
            const level = image.closest('g[data-z]');
            const hallLevel = svg.querySelector('g[data-z="0"]');
            const hall = hallLevel.querySelector('rect').getBoundingClientRect();
            const square = hall.width / 3;
            const at = image.getBoundingClientRect();
            const round = (n) => Math.round(n * 100) / 100;
            const firstDrawn = [...level.querySelectorAll('*')].find((e) => !(e instanceof SVGGElement));
            return {
                count: images.length,
                href: image.getAttribute('href'),
                aspect: image.getAttribute('preserveAspectRatio'),
                z: level.dataset.z,
                opacity: level.getAttribute('opacity'),
                under: firstDrawn === image,
                x: round((at.x - hall.x) / square),
                y: round((at.y - hall.y) / square),
                width: round(at.width / square),
                height: round(at.height / square),
            };
        });

        // ── v2 ──────────────────────────────────────────────────────────────────

        {
            const { page, errors, requested } = await open('v2');
            await page.waitForFunction(() => document.querySelector('[data-qv-part="map"] .qv-map-player'), null, { timeout: 10000 })
                .catch(() => { throw new Error('the v2 map never drew the player'); });
            let b = await background(page);
            check(b !== null && b.href === `${resourceRoot}island.png`, `the map has the game's background picture (${b?.href})`);
            check(b.z === '0' && b.opacity === '1', `it's on level 0, the hall's (${b.z})`);
            check(b.under, "it's drawn before anything else on its level, under the hall");
            check(b.x === -2.5 && b.y === -3 && b.width === 8 && b.height === 6 && b.aspect === 'none',
                `it's stretched over 8 by 6 squares from 2.5 left of and 3 above the hall (${b.x}, ${b.y}, ${b.width}×${b.height})`);
            await page.waitForTimeout(300);
            check(requested.some((u) => u.endsWith('island.png')), 'the picture was fetched');
            const hallFill = await page.evaluate(() =>
                document.querySelector('[data-qv-part="map"] g[data-z="0"] rect').getAttribute('fill'));
            check(hallFill === 'transparent', `the hall has no fill, so the picture shows through it (${hallFill})`);

            await page.addScriptTag({ path: axePath });
            const violations = await page.evaluate(async () => {
                const result = await window.axe.run(document, {
                    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
                });
                return result.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')})`);
            });
            if (violations.length) throw new Error(`axe found WCAG violations:\n    ${violations.join('\n    ')}`);
            console.log('PASS: no WCAG A/AA violations with the background picture');

            await send(page, 'down', 'A cellar.');
            b = await background(page);
            check(b.z === '0' && b.opacity === '0.2', `in the cellar, it stays on the hall's level, faded (${b.z}, ${b.opacity})`);

            await send(page, 'lower', 'The ground sinks.');
            b = await background(page);
            check(b.count === 1 && b.z === '-1' && b.opacity === '1' && b.under,
                `changing game.mapbackgroundlevel moves it under the cellar (${b.z}, ${b.count} pictures)`);
            check(b.x === -2.5 && b.width === 8, 'in the same squares');

            await send(page, 'clearmap', 'The map flickers.');
            b = await background(page);
            check(b !== null && b.count === 1 && b.z === '-1' && b.under,
                `clearing the map and drawing the rooms again keeps it (${b?.z}, ${b?.count} pictures)`);

            // On a level with nothing else on it, which clearing the map doesn't draw again by itself
            await send(page, 'raise', 'The ground rises.');
            await send(page, 'clearmap', 'The map flickers.');
            b = await background(page);
            check(b !== null && b.count === 1 && b.z === '3' && b.opacity === '0.2',
                `on a level with no rooms, clearing the map keeps it there, faded (${b?.z}, ${b?.opacity})`);

            await send(page, 'nobackground', 'The ground fades.');
            b = await background(page);
            check(b === null, 'game.mapbackgroundimage "" takes it away');

            if (errors.length) throw new Error(`v2: page errors:\n  ${errors.join('\n  ')}`);
            await page.close();
        }

        // ── Legacy ──────────────────────────────────────────────────────────────

        {
            const { page, errors } = await open('legacy');
            await page.waitForFunction(() => {
                const panel = document.getElementById('gridPanel');
                return panel && getComputedStyle(panel).display !== 'none';
            }, null, { timeout: 10000 }).catch(() => { throw new Error("legacy's map never showed"); });
            await send(page, 'lower', 'The ground sinks.', 'legacy');
            check(errors.length === 0, `legacy plays the same game and ignores the background picture (${errors.length} errors)`);
            await page.close();
        }

        console.log('\nAll checks passed.');
    } catch (err) {
        console.error(`FAIL: ${err.message}`);
        throw err;
    } finally {
        await browser?.close();
    }
});
