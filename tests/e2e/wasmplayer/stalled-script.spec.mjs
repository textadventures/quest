// Issue #3349: a <javascript src> download that never finished left the player on "Loading…", as
// a server that takes the request and then stalls fires neither load nor error. Now the player
// gives up after a time limit, reports the file as #3346's fix does, and starts the game. If the
// script arrives after that, it still runs, and the console says it was late.
//
// The fixture names a script on https://stalled-script.invalid/, which this spec answers itself
// (page.route), holding the request open. The page's clock is Playwright's, so the spec moves it
// past the limit instead of waiting it out.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const FIXTURE = '/e2e-fixtures/stalled-script-test.aslx';
const SCRIPT_URL = 'https://stalled-script.invalid/stalled.js';
const MESSAGE = `Could not load the JavaScript file "${SCRIPT_URL}". The game is running without it.`;
// Past wasm-player.js's EXTERNAL_SCRIPT_TIMEOUT_MS.
const PAST_LIMIT_MS = 31000;

function expect(condition, message) {
    if (!condition) throw new Error(message);
}

test('stalled script: the game starts after the limit, and a late script still runs', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        for (const ui of ['v2', 'legacy']) {
            const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
            const consoleMessages = [];
            page.on('console', msg => consoleMessages.push({ type: msg.type(), text: msg.text() }));
            page.on('pageerror', err => console.log(`[${ui} pageerror]`, err.message));

            let requested;
            const scriptRequested = new Promise(resolve => { requested = resolve; });
            let release;
            const released = new Promise(resolve => { release = resolve; });
            await page.route(`${SCRIPT_URL}*`, async route => {
                requested();
                await released;
                await route.fulfill({ contentType: 'text/javascript', body: 'window.__stalledScriptRan = true;' });
            });

            // Time runs as normal until the spec moves it on.
            await page.clock.install();
            await page.goto(`${baseURL}/?url=${FIXTURE}&ui=${ui}`);
            await scriptRequested;

            // Still loading: the request is open and the limit hasn't passed.
            await page.waitForTimeout(1000);
            const startedEarly = await page.locator('text=The game has started.').count();
            expect(startedEarly === 0, `[${ui}] Expected the game to wait for the script before the limit`);

            await page.clock.fastForward(PAST_LIMIT_MS);
            await page.locator('text=The game has started.').first().waitFor({ timeout: 30000 });
            await page.locator('qv-command-bar input, #txtCommand').first().waitFor({ state: 'visible', timeout: 10000 });

            const shown = await page.$$eval('.qv-script-load-error', els => els.map(el => el.textContent));
            expect(shown.length === 1 && shown[0] === MESSAGE,
                `[${ui}] Expected the timed-out script once in the game's output, got ${JSON.stringify(shown)}`);
            expect(consoleMessages.some(m => m.type === 'error' && m.text.includes(MESSAGE)),
                `[${ui}] Expected the timed-out script in the console`);
            expect(!(await page.evaluate(() => window.__stalledScriptRan)),
                `[${ui}] Expected the script not to have run yet`);

            // It arrives late: it runs, and the console says so.
            release();
            await page.waitForFunction(() => window.__stalledScriptRan === true, null, { timeout: 10000 });
            const lateWarnings = () => consoleMessages.filter(m => m.type === 'warning' && m.text.includes('finished loading late'));
            for (let i = 0; i < 50 && lateWarnings().length === 0; i++) await page.waitForTimeout(100);
            const late = lateWarnings();
            expect(late.length === 1 && late[0].text.includes(SCRIPT_URL),
                `[${ui}] Expected one "finished loading late" warning, got ${JSON.stringify(late)}`);

            await page.close();
        }
    } finally {
        await browser.close();
    }
});
