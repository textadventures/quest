// Checks how player UI v2 scrolls to a timer's output, on fixtures/v2-timer-scroll-test.aslx:
//
// - A player who has read to the end follows a timer's output as it arrives, however much of it
//   piles up (it used to stop scrolling once the first tick since the last command had filled the
//   window, and only "More below" said there was more).
// - A player still reading a long turn is left where they are when a timer prints, with "More
//   below" showing, and follows the timer again once they've scrolled to the end. That's so even
//   when the timer prints while the page is still scrolling to the start of that turn.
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

test('a timer that prints while a long turn is scrolling into view doesn\'t move the player past it', async ({ page, baseURL }) => {
    // Makes each smooth scroll last 1.4s, so that the first tick, a second after the command, always
    // comes in the middle of it, as it sometimes did on a slow machine. The real scroll is replaced
    // by small instant ones, whose own scrollend events are hidden from the player until the last.
    await page.addInitScript(() => {
        const scrollTo = window.scrollTo.bind(window);
        let run = 0;
        let scrolling = false;
        window.addEventListener('scrollend', e => { if (scrolling) e.stopImmediatePropagation(); }, true);
        window.smoothScrolls = [];
        window.ticksDuringScroll = 0;
        window.scrollTo = (options) => {
            const mine = ++run;
            if (options.behavior !== 'smooth') { scrolling = false; scrollTo(options); return; }
            window.smoothScrolls.push(options.top);
            const from = window.scrollY;
            const start = performance.now();
            const before = document.querySelectorAll('[id^="tick"]').length;
            scrolling = true;
            const step = () => {
                if (mine !== run) return;
                const done = Math.min(1, (performance.now() - start) / 1400);
                if (done === 1) scrolling = false;
                scrollTo({ top: from + (options.top - from) * done, behavior: 'instant' });
                window.ticksDuringScroll += document.querySelectorAll('[id^="tick"]').length > before ? 1 : 0;
                if (done < 1) requestAnimationFrame(step);
            };
            step();
        };
    });
    await open(page, baseURL);
    await send(page, 'longticker');
    await page.waitForSelector('#tick2', { state: 'attached', timeout: 10000 });
    await settle(page);

    const { scrolls, during } = await page.evaluate(() => ({ scrolls: window.smoothScrolls, during: window.ticksDuringScroll }));
    if (scrolls.length === 0) throw new Error('The long turn never scrolled into view');
    if (scrolls.length === 1 && during === 0) throw new Error('No tick came while the page was scrolling, so this checked nothing');
    if (scrolls.length > 1) throw new Error(`A tick scrolled the page on while the long turn was scrolling into view (to ${scrolls.join(', then ')})`);
    const startTop = await page.$eval('#longstart', el => el.getBoundingClientRect().top);
    if (startTop < 0 || startTop > 500) throw new Error(`The long turn's start isn't in view (top ${startTop})`);
});

test('a timer that prints while the page is scrolling to within a few pixels of the end is followed', async ({ page, baseURL }) => {
    await open(page, baseURL);
    // Calls the output directly, to make a turn whose start lands exactly 2px short of the end of
    // the page. "More below" counts that as the end, so the player is following.
    const { gap, distance } = await page.evaluate(() => {
        const output = document.querySelector('qv-output');
        const root = document.scrollingElement;
        const add = (id, height) => output.addText(`<div id="${id}" style="height:${height}px">${id}</div>`);
        const end = () => root.scrollHeight - window.innerHeight;
        add('before', 1500);
        window.scrollTo({ top: end(), behavior: 'instant' });
        output.markScrollPosition();
        add('turn', 300);
        const turn = document.getElementById('turn');
        // As #scrollToTurn works it out, with TURN_START_GAP.
        const target = () => turn.getBoundingClientRect().top + window.scrollY
            - (document.querySelector('.qv-header')?.offsetHeight ?? 0) - 8;
        turn.style.height = `${300 + 2 - (end() - target())}px`;
        const result = { gap: end() - target(), distance: target() - window.scrollY };
        output.scrollToEnd();
        // The tick comes before the smooth scroll has moved at all.
        output.beginTick();
        add('tick1', 60);
        output.endTick();
        return result;
    });
    if (Math.abs(gap - 2) > 1) throw new Error(`The turn's start should be 2px short of the end, but it's ${gap}px`);
    if (distance <= 0) throw new Error('The turn was already in view, so nothing was scrolling');
    await waitForNewestTickInView(page, 'After a tick during the scroll');
});
