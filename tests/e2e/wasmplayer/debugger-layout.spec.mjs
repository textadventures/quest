// The Debugger's Layout tab: the window and viewport sizes, scroll position, where the command bar
// and the end of the transcript are, and whether "More below" is showing, for a player on a device
// we can't reproduce to send us. Plays fixtures/v2-more-below-test.aslx:
//
// - In v2 the tab has no object list, shows the version, the layout and the window size, and says
//   "More below" is hidden while everything fits.
// - After a turn too long for the screen it says "More below" is showing, and scrolling the page
//   updates the scroll position while the tab is open. Refreshes change only the values, so the
//   Copy button stays the same element.
// - Copy puts the same rows on the clipboard as text.
// - In the legacy UI it says so, and doesn't fail on the v2-only parts.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const FIXTURE = '/e2e-fixtures/v2-more-below-test.aslx';

function expect(condition, message) {
    if (!condition) throw new Error(message);
    console.log(`PASS: ${message.replace(/^Expected /, '')}`);
}

// The Layout tab's rows, as { label: value }.
const rows = (page) => page.$$eval('#qv-debugger-detail .qv-debugger-layout tr', (trs) =>
    Object.fromEntries(trs.map((tr) => [tr.querySelector('th').textContent, tr.querySelector('td').textContent])));

async function openLayoutTab(page) {
    await page.click('#cmdDebug');
    await page.waitForSelector('#questVivaDebugger[open]', { timeout: 5000 });
    await page.click('#qv-debugger-tabs [data-tab="Layout"]');
    await page.waitForSelector('#qv-debugger-detail .qv-debugger-layout', { timeout: 5000 });
}

test('debugger layout tab', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        // ── v2 ───────────────────────────────────────────────────────────────
        const context = await browser.newContext({ viewport: { width: 1200, height: 700 }, permissions: ['clipboard-read', 'clipboard-write'] });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (err) => errors.push(String(err)));
        await page.goto(`${baseURL}/?url=${FIXTURE}&ui=v2`);
        await page.waitForFunction(() => window.canSendCommand && document.querySelector('qv-output')?.textContent.includes('A hall.'), null, { timeout: 30000 })
            .catch(() => { throw new Error('the game never started on v2'); });

        await openLayoutTab(page);
        const listDisplay = await page.$eval('#qv-debugger-list', (el) => getComputedStyle(el).display);
        expect(listDisplay === 'none', `Expected no object list on the Layout tab (display ${listDisplay})`);
        let r = await rows(page);
        const version = await page.evaluate(() => window.QuestVivaVersion || 'dev');
        expect(r['Quest Viva'] === version, `Expected the version ${version} (got "${r['Quest Viva']}")`);
        expect(r['Player UI'] === 'v2, side layout', `Expected "v2, side layout" (got "${r['Player UI']}")`);
        expect(r['Window (inner)'] === '1200 × 700', `Expected the window size 1200 × 700 (got "${r['Window (inner)']}")`);
        expect(/^top [\d.]+, bottom [\d.]+, height [\d.]+$/.test(r['Command bar']), `Expected the command bar's position (got "${r['Command bar']}")`);
        expect(r['More below'] === 'hidden', `Expected "More below" hidden while everything fits (got "${r['More below']}")`);

        // A long turn, with the dialog left open: the turn refreshes the tab.
        await page.fill('qv-command-bar input', 'long');
        await page.press('qv-command-bar input', 'Enter');
        await page.waitForFunction(() => {
            const cells = [...document.querySelectorAll('#qv-debugger-detail .qv-debugger-layout tr')];
            return cells.some((tr) => tr.querySelector('th').textContent === 'More below' && tr.querySelector('td').textContent === 'showing');
        }, null, { timeout: 15000 }).catch(() => { throw new Error('the Layout tab never said "More below" is showing after a long turn'); });
        expect(true, 'Expected "More below" showing after a long turn');

        // Scrolling updates it.
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await page.waitForFunction(() => {
            const tr = [...document.querySelectorAll('#qv-debugger-detail .qv-debugger-layout tr')].find((row) => row.querySelector('th').textContent === 'Scroll Y');
            return tr?.querySelector('td').textContent === '0';
        }, null, { timeout: 5000 }).catch(() => { throw new Error('the Layout tab\'s scroll position didn\'t follow the page to the top'); });
        expect(true, 'Expected the scroll position to follow the page');

        // Refreshes change only the values: the Copy button is the same element after a scroll and
        // a few timer ticks, so focus, a selection or a tap on it survives.
        await page.evaluate(() => { document.querySelector('[data-copy-layout]').__marked = true; });
        await page.evaluate(() => window.scrollTo({ top: 200, behavior: 'instant' }));
        await page.waitForTimeout(1200);
        const kept = await page.evaluate(() => document.querySelector('[data-copy-layout]')?.__marked === true);
        expect(kept, 'Expected the Copy button kept across refreshes, not rebuilt');

        // Copy.
        await page.click('#qv-debugger-detail [data-copy-layout]');
        await page.waitForFunction(() => document.getElementById('qv-debugger-layout-status')?.textContent === 'Copied.', null, { timeout: 5000 })
            .catch(() => { throw new Error('Copy never said "Copied."'); });
        const copied = await page.evaluate(() => navigator.clipboard.readText());
        expect(copied.startsWith('Quest Viva layout\n') && copied.includes('Window (inner): 1200 × 700') && copied.includes('More below: '),
            `Expected the rows copied as text (got ${JSON.stringify(copied.slice(0, 120))}...)`);
        expect(errors.length === 0, `Expected no page errors on v2 (${errors.join('; ')})`);
        await context.close();

        // ── legacy ───────────────────────────────────────────────────────────
        const legacy = await browser.newPage({ viewport: { width: 1200, height: 700 } });
        const legacyErrors = [];
        legacy.on('pageerror', (err) => legacyErrors.push(String(err)));
        await legacy.goto(`${baseURL}/?url=${FIXTURE}&ui=legacy`);
        await legacy.locator('#txtCommand').waitFor({ state: 'visible', timeout: 30000 });
        await openLayoutTab(legacy);
        r = await rows(legacy);
        expect(r['Player UI'] === 'legacy', `Expected "legacy" in the legacy UI (got "${r['Player UI']}")`);
        expect(r['More below'] === '–', `Expected no "More below" in the legacy UI (got "${r['More below']}")`);
        expect(legacyErrors.length === 0, `Expected no page errors in the legacy UI (${legacyErrors.join('; ')})`);
    } finally {
        await browser.close();
    }
});
