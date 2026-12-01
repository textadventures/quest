// Verifies how the New game dialog and the editor point new choice-based stories to
// Squiffy (#2918): the Text Adventure / Gamebook choice is hidden behind a
// "Make a Quest gamebook instead" link, with a "Try Squiffy" link beside it;
// following the link shows the choice with Gamebook selected. Opening a
// gamebook shows a one-off note that Squiffy can convert it, which stays gone
// once dismissed, and a text adventure never shows it.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('gamebook-squiffy', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const ctx = await browser.newContext();
        const page = await ctx.newPage();
        page.on('pageerror', err => console.log('[pageerror]', err.message));

        const banner = page.locator('[data-testid="gamebook-squiffy-banner"]');

        async function startCreate(name) {
            await page.goto(`${baseURL}/open`);
            await page.getByTestId('new-game').click({ timeout: 30000 });
            const gameName = `${name} ${Date.now()}`;
            await page.fill('input[placeholder="Game name"]', gameName);
            await page.waitForSelector('[data-testid="show-gamebook-option"]', { timeout: 10000 });
            return gameName;
        }

        // --- New game dialog: no Game type choice until asked for ---
        await startCreate('Squiffy TA');
        if (await page.locator('input[name="gametype"]').count() !== 0) {
            throw new Error('Game type radios should be hidden until "Make a Quest gamebook instead" is followed');
        }
        const squiffyHref = await page.getByRole('dialog').getByRole('link', { name: 'Try Squiffy' }).getAttribute('href');
        if (squiffyHref !== 'https://squiffystory.com/') throw new Error(`"Try Squiffy" href: expected https://squiffystory.com/, got ${squiffyHref}`);
        console.log('PASS: New game dialog hides Game type and links to Squiffy');

        // A text adventure never shows the gamebook note.
        await page.getByTestId('create-game').click();
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });
        await page.waitForTimeout(500);
        if (await banner.count() !== 0) throw new Error('Gamebook Squiffy note should not show for a text adventure');
        console.log('PASS: no Squiffy note for a text adventure');

        // --- Following the link shows the choice with Gamebook selected ---
        const gamebookName = await startCreate('Squiffy GB');
        await page.click('[data-testid="show-gamebook-option"]');
        const gamebookRadio = page.locator('label:has-text("Gamebook") input[type="radio"]');
        await gamebookRadio.waitFor({ timeout: 10000 });
        if (!await gamebookRadio.isChecked()) throw new Error('Following "Make a Quest gamebook instead" should select Gamebook');
        if (await page.locator('[data-testid="show-gamebook-option"]').count() !== 0) {
            throw new Error('"Make a Quest gamebook instead" should go once the choice is showing');
        }
        console.log('PASS: link shows Game type with Gamebook selected');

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
