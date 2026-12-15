// The map's starting zoom, game.mapzoom (#3203), played on fixtures/v2-map-zoom-test.aslx (610),
// where it is 2:
//
// - On v2 the map starts at zoom 2, keeps it as the player moves, and the zoom buttons work from
//   there. Grid_SetZoom changes it from a script.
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
            await page.waitForFunction(() => document.querySelector('[data-qv-part="map"] svg .qv-map-player'), null, { timeout: 15000 })
                .catch(() => { throw new Error('the v2 map never drew the player'); });
            let z = await zoom();
            check(z === 2, `v2: the map starts at game.mapzoom (zoom ${z}, expected 2)`);

            await send(page, 'v2', 'north', 'A library.');
            z = await zoom();
            check(z === 2, `v2: moving keeps the zoom (zoom ${z}, expected 2)`);

            await page.click('.qv-map-zoom button[aria-label="Zoom in"]');
            z = await zoom();
            check(Math.abs(z - 2.5) < 1e-9, `v2: the zoom in button zooms in from there (zoom ${z}, expected 2.5)`);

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
