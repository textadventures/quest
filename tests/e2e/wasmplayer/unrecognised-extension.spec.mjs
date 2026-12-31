// Issue #3387: a game file whose name doesn't end in a Quest extension (Discord saves an .aslx
// attachment as "game.aslx.xml") failed with "Unknown error". Now anything that isn't a Quest 1–4
// file (.asl/.cas/.qsg) is played as ASLX, as qv does. A .zip is covered by
// zipped-game-url.spec.mjs.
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
