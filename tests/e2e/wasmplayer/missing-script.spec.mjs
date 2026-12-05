// Issue #3346: a <javascript src> naming a file that isn't there used to stop the game starting,
// leaving the player on "Loading…" with no error shown. Now the game starts without the file, the
// scripts after it still load, and the failure is logged to the console and listed in the
// Debugger's Errors view. The author (an .aslx with Debug on, or the Editor's play-test) also sees
// it in the game's output. In the play-test the Editor answers the player's request for the file
// with "not found", so the player goes on at once rather than waiting for its request to time out.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';
import { handOffPreviewGame } from '../lib/preview-handoff.mjs';

const FIXTURE = '/e2e-fixtures/missing-script-test.aslx';
const MESSAGE = 'Could not load the JavaScript file "no-such-script.js". The game is running without it.';

function expect(condition, message) {
    if (!condition) throw new Error(message);
}

// Collects the page's console errors.
function watchConsole(page, label) {
    const errors = [];
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('pageerror', err => console.log(`[${label} pageerror]`, err.message));
    return errors;
}

// The game started, the script after the missing one ran, and the failure is reported.
async function expectStartedAndReported(page, consoleErrors, label) {
    await page.locator('text=The game has started.').first().waitFor({ timeout: 30000 });
    await page.locator('qv-command-bar input, #txtCommand').first().waitFor({ state: 'visible', timeout: 10000 });

    expect(await page.evaluate(() => window.__missingScriptTestLoaded === true),
        `[${label}] Expected the script after the missing one to load`);

    const shown = await page.$$eval('.qv-script-load-error', els => els.map(el => el.textContent));
    expect(shown.length === 1 && shown[0] === MESSAGE,
        `[${label}] Expected the failure once in the game's output, got ${JSON.stringify(shown)}`);

    expect(consoleErrors.some(text => text.includes(MESSAGE)),
        `[${label}] Expected the failure in the console, got ${JSON.stringify(consoleErrors)}`);

    await page.click('#cmdDebug');
    await page.waitForSelector('#questVivaDebugger[open]', { timeout: 5000 });
    await page.click('#qv-debugger-tabs [data-tab="Errors"]');
    const errors = await page.$$eval('#qv-debugger-detail .qv-debugger-error-message', els => els.map(el => el.textContent));
    expect(errors.length === 1 && errors[0].includes(MESSAGE),
        `[${label}] Expected the failure in the Debugger's Errors view, got ${JSON.stringify(errors)}`);
}

test('missing script: an .aslx from a URL starts and reports it, in both UIs', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        for (const ui of ['v2', 'legacy']) {
            const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
            const consoleErrors = watchConsole(page, ui);
            await page.goto(`${baseURL}/?url=${FIXTURE}&ui=${ui}`);
            await expectStartedAndReported(page, consoleErrors, ui);
            await page.close();
        }
    } finally {
        await browser.close();
    }
});

test('missing script: the Editor play-test starts and reports it without waiting', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        // One context, so the BroadcastChannel reaches between the two pages.
        const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
        const previewPage = await context.newPage();
        const consoleErrors = watchConsole(previewPage, 'preview');
        const senderPage = await context.newPage();
        await senderPage.goto(baseURL);

        await handOffPreviewGame(senderPage, previewPage, {
            previewUrl: `${baseURL}/?source=editor`,
            fixtureUrl: `${baseURL}${FIXTURE}`,
            filename: 'missing-script-test.aslx',
            resourceBaseUrl: `${baseURL}/e2e-fixtures/`,
        });
        await expectStartedAndReported(previewPage, consoleErrors, 'preview');

        // The "not found" answer was used: the player didn't sit out its wait for one.
        const timedOut = consoleErrors.filter(text => text.includes('Timed out waiting for resource'));
        expect(timedOut.length === 0, `Expected no resource request to time out, got ${JSON.stringify(timedOut)}`);
    } finally {
        await browser.close();
    }
});
