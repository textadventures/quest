// Verifies how the New game dialog and the editor point new choice-based stories
// to Squiffy (#2918): choosing Gamebook in New game shows a note recommending
// Squiffy, which goes again for Text adventure. Opening a gamebook shows a
// one-off note that Squiffy can convert it, which stays gone once dismissed, and
// a text adventure never shows it.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('gamebook-squiffy', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        page.on('pageerror', err => console.log('[pageerror]', err.message));

        const note = page.getByTestId('gamebook-squiffy-note');
        const banner = page.getByTestId('gamebook-squiffy-banner');

        async function startNewGame(name) {
            await page.goto(`${baseURL}/open`);
            await page.getByTestId('new-game').click({ timeout: 30000 });
            const gameName = `${name} ${Date.now()}`;
            await page.fill('input[placeholder="Game name"]', gameName);
            await page.waitForSelector('text=Text adventure', { timeout: 10000 });
            return gameName;
        }

        // --- New game: the Squiffy note only shows for Gamebook ---
        await startNewGame('Squiffy TA');
        if (await note.count() !== 0) throw new Error('Squiffy note should not show for Text adventure');
        await page.locator('label:has-text("Gamebook") input[type="radio"]').check();
        await note.waitFor({ timeout: 5000 });
        const squiffyHref = await note.getByRole('link').getAttribute('href');
        if (squiffyHref !== 'https://squiffystory.com/') throw new Error(`"Try Squiffy" href: expected https://squiffystory.com/, got ${squiffyHref}`);
        await page.locator('label:has-text("Text adventure") input[type="radio"]').check();
        await note.waitFor({ state: 'detached', timeout: 5000 });
        console.log('PASS: New game shows the Squiffy note only while Gamebook is chosen');

        // A text adventure never shows the editor's gamebook note.
        await page.getByTestId('create-game').click();
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });
        await page.waitForTimeout(500);
        if (await banner.count() !== 0) throw new Error('Gamebook Squiffy banner should not show for a text adventure');
        console.log('PASS: no Squiffy banner for a text adventure');

        // --- Opening a gamebook shows the editor note, once ---
        const gamebookName = await startNewGame('Squiffy GB');
        await page.locator('label:has-text("Gamebook") input[type="radio"]').check();
        await page.getByTestId('create-game').click();
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });
        await banner.waitFor({ timeout: 10000 });
        const convertHref = await banner.locator('a').getAttribute('href');
        if (convertHref !== 'https://squiffystory.com/converting-from-quest/') {
            throw new Error(`Squiffy banner link: expected the converting-from-Quest page, got ${convertHref}`);
        }
        console.log('PASS: gamebook shows the Squiffy banner, linking to converting-from-quest');

        await banner.getByRole('button', { name: 'Dismiss' }).click();
        await banner.waitFor({ state: 'detached', timeout: 5000 });
        // A bare reload of /edit goes back to /open, so reopen the draft from there.
        await page.goto(`${baseURL}/open`);
        await page.click(`button:has-text("${gamebookName}.aslx")`);
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });
        await page.waitForTimeout(500);
        if (await banner.count() !== 0) throw new Error('Squiffy banner should stay dismissed after reopening the gamebook');
        console.log('PASS: dismissed Squiffy banner stays gone after reopening the gamebook');
    } finally {
        await browser.close();
    }
});
