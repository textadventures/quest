// Issue #3387: a game file whose name doesn't end in a Quest extension (Discord saves an .aslx
// attachment as "game.aslx.xml") failed with "Unknown error". Now anything that isn't a Quest 1–4
// file (.asl/.cas/.qsg) is played as ASLX, as qv does, and a .zip says why it can't be played.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';

test('an .aslx game under another extension starts', async ({ page, baseURL }) => {
    page.on('pageerror', err => console.log('[pageerror]', err.message));
    await page.goto(`${baseURL}/?url=/e2e-fixtures/unrecognised-extension-test.aslx.xml`);
    await page.locator('text=The game under another extension has started.').first().waitFor({ timeout: 30000 });
    const errorShown = await page.locator('#qv-error').isVisible();
    if (errorShown) {
        throw new Error(`Expected no load error, got: ${await page.locator('#qv-error').textContent()}`);
    }
    // An .aslx is the author's source file whatever its name, so Debug is on for it, as for a
    // plain .aslx opened with ?url= (#2377).
    await page.waitForTimeout(300);
    const debugDisplay = await page.$eval('#cmdDebug', el => getComputedStyle(el).display);
    if (debugDisplay === 'none') {
        throw new Error('Expected the Debug button for an .aslx game under another extension');
    }
});

test('a .zip says why it can\'t be played', async ({ page, baseURL }) => {
    page.on('pageerror', err => console.log('[pageerror]', err.message));
    // Any bytes do: the player turns a .zip down by its name.
    await page.route(url => url.pathname === '/e2e-fixtures/game.zip', route =>
        route.fulfill({ status: 200, contentType: 'application/zip', body: 'PK' }));
    await page.goto(`${baseURL}/?url=/e2e-fixtures/game.zip`);
    await page.waitForSelector('#qv-error', { state: 'visible', timeout: 30000 });
    const errorText = await page.locator('#qv-error').textContent();
    if (!errorText.includes('Zipped games can\'t be played')) {
        throw new Error(`Expected the .zip message, got: ${JSON.stringify(errorText)}`);
    }
    if (errorText.includes('Unknown error')) {
        throw new Error(`Expected no "Unknown error", got: ${JSON.stringify(errorText)}`);
    }
});
