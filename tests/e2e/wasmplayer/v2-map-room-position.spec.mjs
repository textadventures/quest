// Drawing on the map by room (#3128), playing fixtures/v2-map-room-position-test.aslx under ?ui=v2:
//
// - Grid_DrawArrowBetweenRooms draws an arrow from the middle of the start room to the middle of a
//   room the player hasn't reached yet, where the map will put it, and Grid_GetRoomX/Y give that
//   room's position.
// - Asking for a room no exit leads to is an error the player sees, and draws nothing.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

test('v2-map-room-position', async ({ baseURL }) => {
    const input = 'qv-command-bar input';

    function check(condition, what) {
        if (!condition) throw new Error(what);
        console.log(`PASS: ${what}`);
    }

    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
        const errors = [];
        page.on('pageerror', (err) => errors.push(String(err)));

        await page.goto(`${baseURL}/?url=/e2e-fixtures/v2-map-room-position-test.aslx&ui=v2`);
        await page.waitForFunction(() => !document.getElementById('qv-start') && window.canSendCommand
            && document.querySelector('qv-output')?.textContent.includes('A hall.'), null, { timeout: 30000 })
            .catch(() => { throw new Error('the game never started on v2'); });

        async function send(command, expect) {
            await page.fill(input, command);
            await page.press(input, 'Enter');
            await page.waitForFunction((t) => window.canSendCommand && document.querySelector('qv-output')?.textContent.includes(t),
                expect, { timeout: 15000 })
                .catch(async () => {
                    const text = await page.locator('qv-output').textContent();
                    throw new Error(`expected "${expect}" after "${command}", got: ${text.slice(-400)}`);
                });
        }

        // The attic is 3 rooms north of the 1x1 hall, each exit 1 long: its corner is at (0, -6)
        await send('route', 'Attic at 0,-6.');
        check(true, 'Grid_GetRoomX/Y give where the map will put a room the player hasn\'t reached');

        const arrow = await page.evaluate(() => {
            const line = document.querySelector('.qv-map-custom line');
            if (!line) return null;
            const at = (name) => Number(line.getAttribute(name));
            return { x1: at('x1'), y1: at('y1'), x2: at('x2'), y2: at('y2'), stroke: line.closest('g[stroke]')?.getAttribute('stroke') };
        });
        check(arrow !== null, 'the arrow is drawn on the custom layer');
        // From the hall's middle (0.5, 0.5) to the attic's (0.5, -5.5), at the default 30px a square
        check(arrow.x1 === 15 && arrow.y1 === 15 && arrow.x2 === 15 && arrow.y2 === -165 && arrow.stroke === 'red',
            `the arrow goes from the hall's middle to the attic's (${JSON.stringify(arrow)})`);

        await send('island', 'Can\'t find where island is on the map');
        const lines = await page.locator('.qv-map-custom line').count();
        check(lines === 1, `asking for a room no exit leads to is an error, and draws no second arrow (${lines} lines)`);

        check(errors.length === 0, `no page errors (${errors.join('; ')})`);
    } finally {
        await browser.close();
    }
});
