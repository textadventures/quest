// A game's language badge on the Play tab is in the app's own language: a German game says
// "German" in English and "Deutsch" in German (#3528). Checks the search results' cards and
// the game's page, with the API mocked so this doesn't depend on the live catalog.
// Requires the dev server running: ./dev.sh
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

const game = {
    id: 'abc_DEF-123',
    name: 'Badge Test Game',
    author: 'Someone',
    cover: null,
    thumbnail: null,
    rating: 0,
    isGamebook: false,
    language: 'de',
};

test('play-language-badge', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        for (const [locale, badge] of [['en', 'German'], ['de', 'Deutsch'], ['es', 'alemán']]) {
            const context = await browser.newContext();
            await context.addInitScript(loc => localStorage.setItem('questviva-ui-language', loc), locale);
            const page = await context.newPage();
            const json = body => route => route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify(body),
            });
            await page.route('https://textadventures.co.uk/api/Search?*', json({ games: [game], totalCount: 1, page: 1, pageCount: 1 }));
            await page.route(`https://textadventures.co.uk/api/GameDetails/${game.id}?*`, json({
                ...game,
                description: 'A game.',
                tags: [],
                reviewCount: 0,
                publishedDate: '2026-01-01',
                url: `https://textadventures.co.uk/games/view/${game.id}/badge-test-game`,
            }));

            await page.goto(`${baseURL}/play/search?q=badge`);
            const card = page.getByRole('link', { name: 'Badge Test Game' });
            await card.getByText(badge, { exact: true }).waitFor({ timeout: 15000 });

            await card.click();
            await page.getByRole('heading', { name: 'Badge Test Game' }).waitFor({ timeout: 15000 });
            await page.getByText(badge, { exact: true }).waitFor({ timeout: 15000 });
            await context.close();
        }
    } finally {
        await browser.close();
    }
});
