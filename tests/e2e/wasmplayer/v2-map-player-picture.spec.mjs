// Checks the game's picture for the player on player UI v2's map (#3204) by playing
// fixtures/v2-map-player-picture-test.aslx (610). The game is loaded as if from
// textadventures.co.uk (?id=, with the API mocked), so game.mapplayerimage comes over the network
// from a resourceRoot:
//
// - 610 CoreGrid passes the picture's URL to QuestUI.map.drawPlayer, and v2 draws it 24 pixels
//   across in place of the dot, centred in the player's room, on top of the room.
// - It moves to the next room with the player, and the map recentres on it.
// - Changing game.mapplayerimage swaps the picture where it is, and leaves the map where the
//   player dragged it. A picture that doesn't load falls back to the dot, and "" brings it back.
// - Legacy ignores the new arguments: the same game plays on ?ui=legacy without errors.
// - axe-core finds no WCAG A/AA violations with the picture.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { createRequire } from 'node:module';
import { deflateSync, crc32 } from 'node:zlib';
import { chromium } from 'playwright';

test('v2-map-player-picture', async ({ baseURL }) => {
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

    const png = makePng(32, 32, [0xcc, 0x22, 0x22]);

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
                body: JSON.stringify({ sourceGameUrl: `${baseURL}/e2e-fixtures/v2-map-player-picture-test.aslx`, resourceRoot }),
            }));
            await page.route(`${resourceRoot}**`, (route) => {
                const url = route.request().url();
                requested.push(url);
                if (url.endsWith('missing.png')) return route.fulfill({ status: 404, body: '' });
                return route.fulfill({ contentType: 'image/png', body: png });
            });
            await page.goto(`${baseURL}/?id=v2-map-player-picture-test&ui=${ui}`);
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

        // The player's mark, the room under it and whether both are in the middle of the map. The
        // room is the level's first rect: each level here has one room.
        const player = (page) => page.evaluate(() => {
            const svg = document.querySelector('[data-qv-part="map"] svg');
            const mark = svg.querySelector('.qv-map-player');
            if (!mark) return null;
            const level = mark.closest('g[data-z]');
            const room = level.querySelector('rect').getBoundingClientRect();
            const box = svg.getBoundingClientRect();
            const at = mark.getBoundingClientRect();
            const centre = (r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
            const near = (a, b) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;
            const order = [...level.querySelectorAll('*')];
            return {
                tag: mark.tagName,
                href: mark.getAttribute('href'),
                width: mark.getAttribute('width'),
                height: mark.getAttribute('height'),
                z: level.dataset.z,
                inRoom: near(centre(at), centre(room)),
                centred: near(centre(at), centre(box)),
                onTop: order.indexOf(mark) === order.length - 1,
            };
        });

        // Waits for the mark to settle in the middle of the map on level z, after any move.
        const settled = (page, z, what) => page.waitForFunction((z) => {
            const svg = document.querySelector('[data-qv-part="map"] svg');
            const mark = svg?.querySelector('.qv-map-player');
            if (!mark || mark.closest('g[data-z]')?.dataset.z !== z) return false;
            const box = svg.getBoundingClientRect();
            const at = mark.getBoundingClientRect();
            const key = `${at.x},${at.y}`;
            if (window.markWatch?.key !== key) {
                window.markWatch = { key, since: performance.now() };
                return false;
            }
            return performance.now() - window.markWatch.since > 500
                && Math.abs(at.x + at.width / 2 - (box.x + box.width / 2)) < 2
                && Math.abs(at.y + at.height / 2 - (box.y + box.height / 2)) < 2;
        }, z, { timeout: 10000 }).catch(() => { throw new Error(what); });

        // ── v2 ──────────────────────────────────────────────────────────────────

        {
            const { page, errors, requested } = await open('v2');
            await settled(page, '0', 'the v2 map never drew the player in the middle of the hall');
            let p = await player(page);
            check(p.tag === 'image' && p.href === `${resourceRoot}hero.png`,
                `the player is drawn with the game's picture (${p.tag}, ${p.href})`);
            check(p.width === '24' && p.height === '24', `it's 24 pixels across (${p.width}×${p.height})`);
            check(p.inRoom && p.centred, "it's centred in the player's room, in the middle of the map");
            check(p.onTop, "it's on top of the room");
            await page.waitForTimeout(300);
            check(requested.some((u) => u.endsWith('hero.png')), 'the picture was fetched');

            await page.addScriptTag({ path: axePath });
            const violations = await page.evaluate(async () => {
                const result = await window.axe.run(document, {
                    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
                });
                return result.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')})`);
            });
            if (violations.length) throw new Error(`axe found WCAG violations:\n    ${violations.join('\n    ')}`);
            console.log('PASS: no WCAG A/AA violations with the player picture');

            await send(page, 'down', 'A cellar.');
            await settled(page, '-1', 'the picture never settled in the middle of the cellar');
            p = await player(page);
            check(p.tag === 'image' && p.inRoom && p.onTop, 'the picture moves to the cellar with the player, and the map follows');
            check(await page.evaluate(() => document.querySelectorAll('[data-qv-part="map"] .qv-map-player').length) === 1,
                "there's only ever one mark for the player");

            // Dragged away from the player first: the new picture leaves the map where it is.
            const view = () => page.evaluate(() => document.querySelector('[data-qv-part="map"] svg > g')?.getAttribute('transform'));
            const map = await page.locator('[data-qv-part="map"] svg').boundingBox();
            const centre = { x: map.x + map.width / 2, y: map.y + map.height / 2 };
            await page.mouse.move(centre.x, centre.y);
            await page.mouse.down();
            await page.mouse.move(centre.x - 100, centre.y - 50, { steps: 5 });
            await page.mouse.up();
            const dragged = await view();
            await send(page, 'ghost', 'You feel lighter.');
            p = await player(page);
            check(p.tag === 'image' && p.href === `${resourceRoot}ghost.png` && p.inRoom,
                `changing game.mapplayerimage swaps the picture where it is (${p.href})`);
            await page.waitForTimeout(800);
            const after = await view();
            check(!p.centred && after === dragged, `and the map stays where the player dragged it (${after})`);

            await send(page, 'missing', 'You feel vague.');
            await page.waitForFunction(() => document.querySelector('[data-qv-part="map"] .qv-map-player')?.tagName === 'circle',
                null, { timeout: 5000 }).catch(() => { throw new Error("a picture that doesn't load never fell back to the dot"); });
            p = await player(page);
            check(p.tag === 'circle' && p.inRoom, "a picture that doesn't load falls back to the dot, in the player's room");
            // The browser logs the 404s itself, which isn't the page's fault
            for (let i = errors.length - 1; i >= 0; i--) {
                if (errors[i].includes('status of 404')) errors.splice(i, 1);
            }

            const asked = requested.filter((u) => u.endsWith('missing.png')).length;
            await send(page, 'up', 'A hall.');
            await settled(page, '0', 'the dot never settled in the hall');
            p = await player(page);
            check(p.tag === 'circle' && p.inRoom, 'it stays a dot as the player moves, without fetching the picture again');
            const askedAfter = requested.filter((u) => u.endsWith('missing.png')).length;
            check(askedAfter === asked, `the missing picture isn't asked for again (${asked} times before moving, ${askedAfter} after)`);

            await send(page, 'ghost', 'You feel lighter.');
            p = await player(page);
            check(p.tag === 'image' && p.href === `${resourceRoot}ghost.png`, 'another picture takes the dot\'s place');

            await send(page, 'dot', 'You feel smaller.');
            p = await player(page);
            check(p.tag === 'circle' && p.inRoom, `game.mapplayerimage "" brings the dot back (${p.tag})`);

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
            // A command, so the start's drawPlayer has run, and a move draws the player again
            await send(page, 'down', 'A cellar.', 'legacy');
            check(errors.length === 0, `legacy plays the same game and ignores the picture arguments (${errors.length} errors)`);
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
