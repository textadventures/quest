// Issue #3349: a <javascript src> download that never finished left the player on "Loading…", as
// a server that takes the request and then stalls fires neither load nor error. Now the game's
// scripts get 30 seconds to load all together (each at least 5), and then the game starts without
// the ones still loading, reporting each as #3346's fix does. A restart doesn't ask for them
// again, so it doesn't wait again. A script that arrives late still runs, once, and the console
// says so.
//
// The fixture names two scripts on https://stalled-script.invalid/, which this spec answers itself
// (page.route), holding the requests open. The page's clock is Playwright's, so the spec moves it
// past the limits instead of waiting them out.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const FIXTURE = '/e2e-fixtures/stalled-script-test.aslx';
const HOST = 'https://stalled-script.invalid/';
const SCRIPTS = ['first.js', 'second.js'];
const message = (name) =>
    `The JavaScript file "${HOST}${name}" is taking too long to load. The game is running without it, and runs it if it arrives later.`;

function expect(condition, message) {
    if (!condition) throw new Error(message);
}

async function waitFor(condition, what, timeoutMs = 10000) {
    const end = Date.now() + timeoutMs;
    while (!condition()) {
        if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
        await new Promise(resolve => setTimeout(resolve, 50));
    }
}

const started = (page) => page.locator('text=The game has started.').count();

async function expectReported(page, consoleMessages, label) {
    const shown = await page.$$eval('.qv-script-load-error', els => els.map(el => el.textContent));
    const expected = SCRIPTS.map(message);
    expect(JSON.stringify(shown) === JSON.stringify(expected),
        `[${label}] Expected each stalled script once in the game's output, got ${JSON.stringify(shown)}`);
    for (const text of expected) {
        expect(consoleMessages.some(m => m.type === 'error' && m.text.includes(text)),
            `[${label}] Expected "${text}" in the console`);
    }
}

async function restart(page) {
    await page.click('#cmdSave');
    await page.waitForSelector('#qv-saves', { state: 'visible', timeout: 10000 });
    await page.click('#qv-saves-restart');
    // The dialog asks first when anything has happened since the last save.
    await page.locator('#qv-saves-confirm-yes, #qv-restarting:not(.hidden)').first().waitFor({ timeout: 5000 });
    if (await page.locator('#qv-saves-confirm-yes').count()) await page.click('#qv-saves-confirm-yes');
    await page.waitForSelector('#qv-restarting', { state: 'visible', timeout: 5000 });
    // No clock moves here: a restart that asked for the scripts again would wait for them.
    await page.waitForSelector('#qv-restarting', { state: 'hidden', timeout: 15000 });
}

test('stalled script: the game starts after the limit, a restart does not wait again, and a late script runs once', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        for (const ui of ['v2', 'legacy']) {
            const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
            const consoleMessages = [];
            page.on('console', msg => consoleMessages.push({ type: msg.type(), text: msg.text() }));
            page.on('pageerror', err => console.log(`[${ui} pageerror]`, err.message));

            const requests = Object.fromEntries(SCRIPTS.map(name => [name, 0]));
            let release;
            const released = new Promise(resolve => { release = resolve; });
            await page.route(`${HOST}*`, async route => {
                const name = new URL(route.request().url()).pathname.slice(1);
                requests[name]++;
                await released;
                await route.fulfill({
                    contentType: 'text/javascript',
                    body: `window.__runs = window.__runs || {}; window.__runs[${JSON.stringify(name)}] = (window.__runs[${JSON.stringify(name)}] || 0) + 1;`,
                });
            });

            // Time runs as normal until the spec moves it on.
            await page.clock.install();
            await page.goto(`${baseURL}/?url=${FIXTURE}&ui=${ui}`);
            await waitFor(() => requests['first.js'] === 1, 'the first script to be requested', 30000);

            // Still loading: the request is open and the limit hasn't passed.
            await page.waitForTimeout(1000);
            expect(await started(page) === 0, `[${ui}] Expected the game to wait for the first script`);

            // The first script uses up the 30 seconds; the second still gets its 5.
            await page.clock.fastForward(31000);
            await waitFor(() => requests['second.js'] === 1, 'the second script to be requested');
            await page.waitForTimeout(500);
            expect(await started(page) === 0, `[${ui}] Expected the game to give the second script its minimum`);
            await page.clock.fastForward(6000);
            await page.locator('text=The game has started.').first().waitFor({ timeout: 30000 });
            await page.locator('qv-command-bar input, #txtCommand').first().waitFor({ state: 'visible', timeout: 10000 });
            await expectReported(page, consoleMessages, ui);

            // A restart reports them again, without asking for them again or waiting.
            await restart(page);
            await page.locator('text=The game has started.').first().waitFor({ timeout: 10000 });
            await expectReported(page, consoleMessages, `${ui} restart`);
            expect(requests['first.js'] === 1 && requests['second.js'] === 1,
                `[${ui}] Expected no second request after the restart, got ${JSON.stringify(requests)}`);

            // They arrive late: each runs once, and the console says so.
            expect(!(await page.evaluate(() => window.__runs)), `[${ui}] Expected no script to have run yet`);
            release();
            await page.waitForFunction(() => window.__runs?.['first.js'] && window.__runs?.['second.js'], null, { timeout: 10000 });
            const lateWarnings = () => consoleMessages.filter(m => m.type === 'warning' && m.text.includes('finished loading late'));
            await waitFor(() => lateWarnings().length === 2, 'two "finished loading late" warnings');
            await page.waitForTimeout(500);
            const runs = await page.evaluate(() => window.__runs);
            expect(runs['first.js'] === 1 && runs['second.js'] === 1, `[${ui}] Expected each script to run once, got ${JSON.stringify(runs)}`);

            await page.close();
        }
    } finally {
        await browser.close();
    }
});
