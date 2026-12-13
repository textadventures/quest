// A Quest 4 game can `!include <name.lib>` a library from its own folder. Loaded by URL (as
// textadventures.co.uk's ?id= games are, from their resource folder), the player fetches the
// library from beside the game (wasm-player.js's fetchAslLibraries), so the game starts and runs
// the library's procedure. When the library isn't there, the load error names it, rather than
// the generic "Unable to initialise game". Picked from disk with the game, the library is found
// though the game's !include spells it in a different case, as on the Windows disk Quest 4 ran on.
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
// Run: npx playwright test --project=wasmplayer legacy-own-library

import { test } from '@playwright/test';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const fixtures = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');

test('legacy-own-library', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        page.on('pageerror', err => console.log('[pageerror]', err.message));
        await page.goto(`${baseURL}/?url=${encodeURIComponent('/e2e-fixtures/legacy-own-library.asl')}`);
        await page.locator('#divOutput').getByText("Hello from the game's own library.").first()
            .waitFor({ timeout: 60000 });
        console.log('PASS: the game\'s own library is fetched from beside it and runs');

        const page2 = await browser.newPage();
        await page2.goto(`${baseURL}/?url=${encodeURIComponent('/e2e-fixtures/legacy-missing-library.asl')}`);
        await page2.waitForSelector('#qv-error', { state: 'visible', timeout: 60000 });
        const errorText = await page2.$eval('#qv-error', el => el.textContent);
        if (!errorText.includes("Library 'legacy-missing-library.lib' not found.")) {
            throw new Error(`expected the error to name the missing library, got: ${errorText}`);
        }
        console.log('PASS: a missing library is named in the load error');

        const page3 = await browser.newPage();
        await page3.goto(`${baseURL}/`);
        await page3.setInputFiles('#qv-file-input',
            [join(fixtures, 'legacy-own-library.lib'), join(fixtures, 'legacy-own-library.asl')]);
        await page3.locator('#divOutput').getByText("Hello from the game's own library.").first()
            .waitFor({ timeout: 60000 });
        console.log('PASS: a picked library is found whatever case the game includes it in');
    } finally {
        await browser.close();
    }
});
