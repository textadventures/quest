// Verifies how the Create tab and the editor point new choice-based stories to
// Squiffy (#2918): the Create tab has a Squiffy section with a "Try Squiffy" link
// and a "Make a Quest gamebook instead" button; New game makes a text adventure
// with no Game type choice, and the gamebook button opens the dialog with
// Gamebook selected. Opening a gamebook shows a one-off note that Squiffy can
// convert it, which stays gone once dismissed, and a text adventure never shows it.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('gamebook-squiffy', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        page.on('pageerror', err => console.log('[pageerror]', err.message));

        const banner = page.locator('[data-testid="gamebook-squiffy-banner"]');

        // --- Create tab: the Squiffy section ---
        await page.goto(`${baseURL}/open`);
        const squiffy = page.getByTestId('squiffy-section');
        await squiffy.waitFor({ timeout: 30000 });
        const squiffyHref = await squiffy.getByRole('link', { name: 'Try Squiffy' }).getAttribute('href');
        if (squiffyHref !== 'https://squiffystory.com/') throw new Error(`"Try Squiffy" href: expected https://squiffystory.com/, got ${squiffyHref}`);
        console.log('PASS: Create tab has a Squiffy section linking to Squiffy');

        // --- New game: a text adventure, with no Game type choice ---
        await page.getByTestId('new-game').click();
        await page.fill('input[placeholder="Game name"]', `Squiffy TA ${Date.now()}`);
        await page.waitForSelector('[data-testid="create-game"]:enabled', { timeout: 10000 });
        if (await page.locator('input[name="gametype"]').count() !== 0) {
            throw new Error('New game should not offer a Game type choice');
        }
        console.log('PASS: New game has no Game type choice');

        // A text adventure never shows the gamebook note.
        await page.getByTestId('create-game').click();
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });
        await page.waitForTimeout(500);
        if (await banner.count() !== 0) throw new Error('Gamebook Squiffy note should not show for a text adventure');
        console.log('PASS: no Squiffy note for a text adventure');

        // --- "Make a Quest gamebook instead": the choice, with Gamebook selected ---
        await page.goto(`${baseURL}/open`);
        await page.getByTestId('new-gamebook').click({ timeout: 30000 });
        const gamebookName = `Squiffy GB ${Date.now()}`;
        await page.fill('input[placeholder="Game name"]', gamebookName);
        await page.waitForSelector('[data-testid="create-game"]:enabled', { timeout: 10000 });
        const gamebookRadio = page.locator('label:has-text("Gamebook") input[type="radio"]');
        if (!await gamebookRadio.isChecked()) throw new Error('"Make a Quest gamebook instead" should open New game with Gamebook selected');
        console.log('PASS: the gamebook button opens New game with Gamebook selected');

        // --- Opening a gamebook shows the note, once ---
        await page.getByTestId('create-game').click();
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });
        await banner.waitFor({ timeout: 10000 });
        const convertHref = await banner.locator('a').getAttribute('href');
        if (convertHref !== 'https://squiffystory.com/converting-from-quest/') {
            throw new Error(`Squiffy note link: expected the converting-from-Quest page, got ${convertHref}`);
        }
        console.log('PASS: gamebook shows the Squiffy note, linking to converting-from-quest');

        await banner.getByRole('button', { name: 'Dismiss' }).click();
        await banner.waitFor({ state: 'detached', timeout: 5000 });
        // A bare reload of /edit goes back to /open, so reopen the draft from there.
        await page.goto(`${baseURL}/open`);
        await page.click(`button:has-text("${gamebookName}.aslx")`);
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });
        await page.waitForTimeout(500);
        if (await banner.count() !== 0) throw new Error('Squiffy note should stay dismissed after reopening the gamebook');
        console.log('PASS: dismissed Squiffy note stays gone after reopening the gamebook');
    } finally {
        await browser.close();
    }
});
