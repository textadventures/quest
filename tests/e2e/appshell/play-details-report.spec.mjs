// The Play tab's game page (routes/play/[id]) links to textadventures.co.uk's report form
// for that game, /report/game/{publicId}. The game's details are mocked, so this doesn't
// depend on the live catalog.
// Requires the dev server running: ./dev.sh
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('play-details-report', async ({ baseURL }) => {
    const id = 'abc_DEF-123';
    const details = {
        id,
        name: 'Report Test Game',
        author: 'Someone',
        description: 'A game.',
        isGamebook: false,
        language: 'en',
        tags: [],
        url: `https://textadventures.co.uk/games/view/${id}/report-test-game`,
    };

    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await page.route(`https://textadventures.co.uk/api/GameDetails/${id}?*`, route => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(details),
        }));

        await page.goto(`${baseURL}/play/${id}`);
        const link = page.getByRole('link', { name: 'Report this game' });
        await link.waitFor({ timeout: 15000 });

        const href = await link.getAttribute('href');
        const expected = `https://textadventures.co.uk/report/game/${id}`;
        if (href !== expected) throw new Error(`expected report link ${expected}, got ${href}`);

        const target = await link.getAttribute('target');
        if (target !== '_blank') throw new Error(`expected the report link to open in a new tab, got target=${target}`);
    } finally {
        await browser.close();
    }
});
