// The map's starting zoom, game.mapzoom (#3203), played on fixtures/v2-map-zoom-test.aslx (610),
// where it is 2:
//
// - On v2 the map starts at zoom 2, keeps it as the player moves, and the zoom buttons work from
//   there. Grid_SetZoom changes it from a script, and a zoom while the dot is moving still lets
//   the map recentre on it once it gets there.
// - On the legacy UI (?ui=legacy) paper.js's view starts at zoom 2, and Grid_SetZoom changes it.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

test('v2-map-zoom', async ({ baseURL }) => {
    const input = (ui) => (ui === 'v2' ? 'qv-command-bar input' : '#txtCommand');
    const output = (ui) => (ui === 'v2' ? 'qv-output' : '#divOutput');

    function check(condition, what) {
        if (!condition) throw new Error(what);
        console.log(`PASS: ${what}`);
    }

    const browser = await chromium.launch();
    try {
        async function open(ui) {
            const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
            const errors = [];
            page.on('pageerror', (err) => errors.push(String(err)));
            page.on('console', (msg) => {
                if (msg.type() === 'error') errors.push(msg.text());
            });
            await page.goto(`${baseURL}/?url=/e2e-fixtures/v2-map-zoom-test.aslx&ui=${ui}`);
            await page.waitForFunction((out) => !document.getElementById('qv-start') && window.canSendCommand
                && document.querySelector(out)?.textContent.includes('A hall.'), output(ui), { timeout: 30000 })
                .catch(() => { throw new Error(`the game never started on ${ui}`); });
            return { page, errors };
        }

        async function send(page, ui, command, expect) {
            await page.waitForFunction(() => window.canSendCommand, null, { timeout: 15000 });
            await page.fill(input(ui), command);
            await page.press(input(ui), 'Enter');
            await page.waitForFunction(([out, t]) => window.canSendCommand && document.querySelector(out).textContent.includes(t),
                [output(ui), expect], { timeout: 15000 })
                .catch(() => { throw new Error(`"${command}" never printed "${expect}" on ${ui}`); });
        }

        // v2: the zoom is the scale() in the map's viewport transform.
        {
            const { page, errors } = await open('v2');
            const zoom = () => page.evaluate(() => {
                const transform = document.querySelector('[data-qv-part="map"] svg > g')?.getAttribute('transform') ?? '';
                return parseFloat(/scale\(([^)]+)\)/.exec(transform)?.[1] ?? 'NaN');
            });
            // Where the dot is, in the map's own units, and whether it's in the middle of the map
            const dot = () => page.evaluate(() => {
                const svg = document.querySelector('[data-qv-part="map"] svg');
                const player = svg.querySelector('.qv-map-player');
                const box = svg.getBoundingClientRect();
                const at = player.getBoundingClientRect();
                return {
                    cx: player.getAttribute('cx'),
                    cy: player.getAttribute('cy'),
                    centred: Math.abs(at.x + at.width / 2 - (box.x + box.width / 2)) < 2
                        && Math.abs(at.y + at.height / 2 - (box.y + box.height / 2)) < 2,
                };
            });
            // Waits for the dot to have left `from` and stopped there for longer than a move takes,
            // in the middle of the map. While it moves it can pass through the middle.
            const settledAwayFrom = async (from, what) => {
                await page.evaluate(() => { window.dotWatch = { at: '', since: 0 }; });
                await page.waitForFunction((from) => {
                    const svg = document.querySelector('[data-qv-part="map"] svg');
                    const player = svg.querySelector('.qv-map-player');
                    const cx = player.getAttribute('cx');
                    const cy = player.getAttribute('cy');
                    if (cx === from.cx && cy === from.cy) return false;
                    if (window.dotWatch.at !== `${cx},${cy}`) {
                        window.dotWatch = { at: `${cx},${cy}`, since: performance.now() };
                        return false;
                    }
                    const box = svg.getBoundingClientRect();
                    const at = player.getBoundingClientRect();
                    return performance.now() - window.dotWatch.since > 500
                        && Math.abs(at.x + at.width / 2 - (box.x + box.width / 2)) < 2
                        && Math.abs(at.y + at.height / 2 - (box.y + box.height / 2)) < 2;
                }, from, { timeout: 5000 }).catch(() => { throw new Error(`v2: ${what}`); });
            };

            await page.waitForFunction(() => document.querySelector('[data-qv-part="map"] svg .qv-map-player'), null, { timeout: 15000 })
                .catch(() => { throw new Error('the v2 map never drew the player'); });
            const hall = await dot();
            let z = await zoom();
            check(z === 2 && hall.centred, `v2: the map starts at game.mapzoom, on the player (zoom ${z}, expected 2)`);

            // A zoom from the game that comes while the dot is moving still lets the map recentre
            // on the dot once it gets there. A move draws the player more than once, and a later
            // draw starts the move again, so the renderer is driven directly: the dot starts
            // moving 4 squares south, and the zoom comes on the move's first frame.
            await page.evaluate(() => new Promise((resolve) => {
                QuestUI.map.drawPlayer(1, 5, 0, 5, 'black', 2, 'yellow');
                requestAnimationFrame(() => {
                    QuestUI.map.setZoom(1.5);
                    resolve();
                });
            }));
            await settledAwayFrom(hall, 'after zooming while the dot moved, the map never recentred on it');
            const moved = await dot();
            z = await zoom();
            check(z === 1.5 && moved.cy === '150', `v2: a zoom while the dot is moving recentres on it afterwards, at zoom ${z} (expected 1.5)`);

            await send(page, 'v2', 'north', 'A library.');
            await settledAwayFrom(moved, 'going to the library, the map never recentred on the dot');
            z = await zoom();
            check(z === 1.5, `v2: moving keeps the zoom (zoom ${z}, expected 1.5)`);

            await page.click('.qv-map-zoom button[aria-label="Zoom in"]');
            z = await zoom();
            check(Math.abs(z - 1.875) < 1e-9, `v2: the zoom in button zooms in from there (zoom ${z}, expected 1.875)`);

            await send(page, 'v2', 'zoom', 'Zoomed.');
            z = await zoom();
            check(z === 3, `v2: Grid_SetZoom changes the zoom (zoom ${z}, expected 3)`);

            check(errors.length === 0, `v2: no errors (${errors.join('; ')})`);
            await page.close();
        }

        // Legacy: paper.js's view zoom.
        {
            const { page, errors } = await open('legacy');
            const zoom = () => page.evaluate(() => window.paper?.view?.zoom);
            await page.waitForFunction(() => window.paper?.view?.zoom === 2, null, { timeout: 15000 })
                .catch(async () => { throw new Error(`legacy: the map never reached game.mapzoom (zoom ${await zoom()}, expected 2)`); });
            check(true, 'legacy: the map starts at game.mapzoom (zoom 2)');

            await send(page, 'legacy', 'zoom', 'Zoomed.');
            const z = await zoom();
            check(z === 3, `legacy: Grid_SetZoom changes the zoom (zoom ${z}, expected 3)`);

            check(errors.length === 0, `legacy: no errors (${errors.join('; ')})`);
            await page.close();
        }
    } finally {
        await browser.close();
    }
});
