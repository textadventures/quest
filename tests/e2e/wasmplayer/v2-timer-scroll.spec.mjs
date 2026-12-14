// Checks how player UI v2 scrolls to a timer's output, on fixtures/v2-timer-scroll-test.aslx:
//
// - A player who has read to the end follows a timer's output as it arrives, however much of it
//   piles up (it used to stop scrolling once the first tick since the last command had filled the
//   window, and only "More below" said there was more).
// - A player still reading a long turn is left where they are when a timer prints, with "More
//   below" showing, and follows the timer again once they've scrolled to the end.
//
// The timer runs on the real clock (one tick a second): QuestVivaTest.tick goes around the host's
// uiTick, which is where the player decides whether to follow a tick.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';

const input = 'qv-command-bar input';
const more = 'qv-more .qv-more';

test.use({ viewport: { width: 800, height: 500 } });

async function open(page, baseURL) {
    page.on('pageerror', err => console.log('[pageerror]', err.message));
    await page.goto(`${baseURL}/?url=/e2e-fixtures/v2-timer-scroll-test.aslx`);
    await page.waitForSelector(input, { state: 'visible', timeout: 30000 });
}

async function send(page, command) {
    await page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 15000 });
    await page.fill(input, command);
    await page.press(input, 'Enter');
    await page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 15000 });
}

// Waits until the page has stopped scrolling: scrollY the same for 300ms.
async function settle(page) {
    await page.waitForFunction(() => new Promise((resolve) => {
        const y = window.scrollY;
        setTimeout(() => resolve(window.scrollY === y), 300);
    }), null, { timeout: 5000 });
}

const ticks = page => page.evaluate(() => document.querySelectorAll('qv-output [id^="tick"]').length);

// Waits until the newest tick's output is in view, all of it, above the command bar.
async function waitForNewestTickInView(page, what) {
    try {
        await page.waitForFunction(() => {
            const all = document.querySelectorAll('qv-output [id^="tick"]');
            const newest = all[all.length - 1];
            if (!newest) return false;
            const output = document.querySelector('qv-output');
            const last = output.lastElementChild.getBoundingClientRect();
            const bar = document.querySelector('qv-command-bar').getBoundingClientRect();
            const start = newest.getBoundingClientRect();
            return start.top >= 0 && last.bottom <= bar.top + 4;
        }, null, { timeout: 4000 });
    } catch {
        const state = await page.evaluate(() => ({
            scrollY: window.scrollY,
            ticks: document.querySelectorAll('qv-output [id^="tick"]').length,
        }));
        throw new Error(`${what}: the newest tick's output isn't in view (${JSON.stringify(state)})`);
    }
}

test('a player at the end follows a timer\'s output', async ({ page, baseURL }) => {
    await open(page, baseURL);
    await send(page, 'ticker');
    // Twelve ticks of three lines is several screenfuls at this height.
    await page.waitForSelector('#tick12', { state: 'attached', timeout: 20000 });
    await waitForNewestTickInView(page, 'After 12 ticks');
    if (await page.evaluate(() => window.scrollY) <= 0) throw new Error('The page never scrolled');
    if (await page.isVisible(more)) throw new Error('"More below" shows while following the timer');
});

test('a player still reading isn\'t moved by a timer, and follows it from the end', async ({ page, baseURL }) => {
    await open(page, baseURL);
    await send(page, 'longticker');
    await settle(page);
    const startTop = await page.$eval('#longstart', el => el.getBoundingClientRect().top);
    if (startTop < 0 || startTop > 500) throw new Error(`The long turn's start isn't in view (top ${startTop})`);
    const y = await page.evaluate(() => window.scrollY);

    await page.waitForSelector('#tick3', { state: 'attached', timeout: 10000 });
    // Long enough for a scroll the tick shouldn't have started to show.
    await settle(page);
    const after = await page.evaluate(() => window.scrollY);
    if (Math.abs(after - y) > 2) throw new Error(`A tick moved the page from ${y} to ${after} while the player was reading`);
    await page.waitForSelector(more, { state: 'visible', timeout: 2000 });

    // Read to the end: the next tick is followed.
    await page.evaluate(() => window.scrollTo({ top: document.scrollingElement.scrollHeight, behavior: 'instant' }));
    const seen = await ticks(page);
    await page.waitForSelector(`#tick${seen + 2}`, { state: 'attached', timeout: 10000 });
    await waitForNewestTickInView(page, 'After scrolling to the end');
});
