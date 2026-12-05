// Issue #3346: a <javascript src> naming a file that isn't there used to stop the game starting,
// leaving the player on "Loading…" with no error shown. Now the game starts without the file, the
// scripts after it still load, and the failure is logged to the console. (On main the failure is
// also listed in the Debugger's Errors view and shown to the author; release/6.1 has neither.)
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const FIXTURE = '/e2e-fixtures/missing-script-test.aslx';
const MESSAGE = 'Could not load the JavaScript file "no-such-script.js". The game is running without it.';

function expect(condition, message) {
    if (!condition) throw new Error(message);
}

test('missing script: an .aslx from a URL starts and reports it, in both UIs', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        for (const ui of ['v2', 'legacy']) {
            const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
            const consoleErrors = [];
            page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
            page.on('pageerror', err => console.log(`[${ui} pageerror]`, err.message));
            await page.goto(`${baseURL}/?url=${FIXTURE}&ui=${ui}`);

            await page.locator('text=The game has started.').first().waitFor({ timeout: 30000 });
            await page.locator('qv-command-bar input, #txtCommand').first().waitFor({ state: 'visible', timeout: 10000 });
            expect(await page.evaluate(() => window.__missingScriptTestLoaded === true),
                `[${ui}] Expected the script after the missing one to load`);
            expect(consoleErrors.some(text => text.includes(MESSAGE)),
                `[${ui}] Expected the failure in the console, got ${JSON.stringify(consoleErrors)}`);
            await page.close();
        }
    } finally {
        await browser.close();
    }
});
