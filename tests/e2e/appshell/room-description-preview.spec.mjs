// Checks the Room Descriptions tab's preview (RoomDescriptionPreview.svelte) and the blank line
// buttons on its list of lines (OrderedList.svelte's blankLineAfter): a new game's preview shows
// the earlier turn, the command, a blank line on entering the room and the four lines in order;
// a line's blank line button puts a blank line after it, in the preview and in the list, and is
// one undo step; moving a line moves it in the preview; the "You are in" prefix, clearing the
// screen and turning off automatic descriptions all show.
//
// Requires the AppShell dev server (5174).
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('room-description-preview', async ({ baseURL }) => {
    const browser = await chromium.launch();

    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Room Description Preview Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });
        await page.locator('[data-value="game"][data-part="branch-control"]').click();
        await page.getByRole('button', { name: 'Room Descriptions', exact: true }).click();

        const preview = page.locator('[data-room-description-preview]');
        await preview.waitFor({ timeout: 5000 }).catch(() => { throw new Error('the Room Descriptions tab has no preview'); });
        const list = page.locator('[data-ordered-list="roomdescription"]');
        const settle = () => page.waitForTimeout(300);

        // The tab is taller than the window, and scrolls inside the editor pane: nothing in it may
        // make the page itself scrollable, leaving a blank space below the app
        const overflow = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
        if (overflow > 0) throw new Error(`the page scrolls by ${overflow}px on the Room Descriptions tab`);
        console.log('PASS: the page itself doesn\'t scroll');
        // The preview's rows: "_" for a blank line, ">" for the command, "~" for the earlier turn,
        // and each line of the description by its ID
        const rows = () => preview.locator('.rd-page > div').evaluateAll(divs => divs.map(d =>
            d.dataset.rdBlank !== undefined ? '_'
                : d.dataset.rdLine ?? (d.dataset.rdCommand !== undefined ? '>' : '~')).join(' '));
        const expectRows = async (what, expected) => {
            const actual = await rows();
            if (actual !== expected) throw new Error(`${what}: the preview is "${actual}", not "${expected}"`);
        };

        await expectRows('a new game', '_ ~ ~ _ > _ youarein youcansee youcango description');
        const name = await preview.locator('[data-rd-line="youarein"]').innerText();
        if (!name.startsWith('You are in')) throw new Error(`the room name line is "${name}", not "You are in ..."`);
        console.log('PASS: a new game\'s preview shows the turn, the blank line on entering, and the four lines');

        // The blank line button after the objects list
        const gap = list.locator('li[data-item="youcansee"] [data-part="gap"]');
        if (await gap.getAttribute('aria-pressed') !== 'false') throw new Error('the objects list starts with a blank line after it');
        await gap.click();
        await settle();
        if (await gap.getAttribute('aria-pressed') !== 'true') throw new Error('the blank line button didn\'t turn on');
        if (!await list.locator('li[data-item="youcansee"]').evaluate(li => li.classList.contains('ordered-list-gap'))) {
            throw new Error('the list shows no gap after the objects list');
        }
        await expectRows('after a blank line after the objects list', '_ ~ ~ _ > _ youarein youcansee _ youcango description');
        console.log('PASS: the blank line button puts a blank line after its line');

        // It goes with the line when it moves
        await page.getByRole('button', { name: 'Move Objects list down', exact: true }).click();
        await settle();
        await expectRows('after moving the objects list down', '_ ~ ~ _ > _ youarein youcango youcansee _ description');
        console.log('PASS: moving a line moves it, and its blank line, in the preview');

        // Undo: the move, then the blank line
        await page.getByRole('button', { name: 'Undo', exact: true }).click();
        await settle();
        await page.getByRole('button', { name: 'Undo', exact: true }).click();
        await settle();
        await expectRows('after undoing both', '_ ~ ~ _ > _ youarein youcansee youcango description');
        if (await gap.getAttribute('aria-pressed') !== 'false') throw new Error('undo didn\'t turn the blank line button off');
        console.log('PASS: the blank line is one undo step');

        // The "You are in" prefix
        await page.getByLabel('Use "You are in" prefix', { exact: false }).uncheck();
        await settle();
        if (await preview.locator('[data-rd-line="youarein"] b').count() !== 1) throw new Error('without the prefix, the room name isn\'t bold');
        console.log('PASS: without the prefix, the room name is bold');

        // Clearing the screen leaves only the room
        await page.getByLabel('Clear screen when entering a room').check();
        await settle();
        await expectRows('with the screen cleared', '_ youarein youcansee youcango description');
        console.log('PASS: clearing the screen takes away the turn before');

        // Without automatic descriptions, there's only the description
        await page.getByLabel('Automatically generate room descriptions').uncheck();
        await settle();
        await expectRows('without automatic descriptions', '_ plain');
        if (await list.count() !== 0) throw new Error('the list of lines is still there without automatic descriptions');
        console.log('PASS: without automatic descriptions, the preview shows only the description');

        if (errors.length) throw new Error(`page errors: ${errors.join(' | ')}`);
    } finally {
        await browser.close();
    }
});
