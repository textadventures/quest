// A Print message moves below its label once its text wraps, so every message is measured
// again when the script's width changes. Each one is collapsed to a line for a moment to do
// that, which mustn't move the properties panel's scroll position, and nor should hiding the
// panel on a phone, where it has no width to measure (both found in review of #3520).
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

const message = 'word '.repeat(150).trim();

// Opens a new game's start script with some long messages in it, and returns its textboxes.
async function openLongScript(page, baseURL) {
    await page.goto(`${baseURL}/open`);
    await page.click('button:has-text("New game")', { timeout: 30000 });
    await page.fill('input[placeholder="Game name"]', `Textbox Scroll ${Date.now()}`);
    await page.waitForSelector('text=Text adventure', { timeout: 10000 });
    await page.click('[role="dialog"] button:has-text("Create")');
    await page.waitForSelector('button[title="More"]', { timeout: 30000 });
    await page.locator('[data-value="game"][data-part="branch-control"]').click();
    await page.getByRole('button', { name: /^Scripts$/ }).click();
    const boxes = page.locator('textarea[data-multiline]');
    for (let i = 0; i < 6; i++) {
        await page.locator('button:has-text("Add script")').first().click();
        await page.waitForSelector('[role="dialog"]', { timeout: 5000 });
        await page.getByRole('button', { name: 'Print', exact: true }).click();
        await boxes.nth(i).fill(message);
        await boxes.nth(i).blur();
    }
    return boxes;
}

const settle = page => page.evaluate(() => new Promise(r =>
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));

const scrollInfo = page => page.evaluate(() => {
    const panel = document.querySelector('.script-row').closest('.overflow-y-auto');
    return { top: panel.scrollTop, max: panel.scrollHeight - panel.clientHeight };
});

const scrollTo = (page, fraction) => page.evaluate(f => {
    const panel = document.querySelector('.script-row').closest('.overflow-y-auto');
    panel.scrollTop = (panel.scrollHeight - panel.clientHeight) * f;
}, fraction);

test('script-textbox-scroll-resize', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1100, height: 600 } });
        await openLongScript(page, baseURL);
        await scrollTo(page, 1);
        await settle(page);
        const before = await scrollInfo(page);
        if (before.max < 300) throw new Error(`The script should be long enough to scroll (only ${before.max}px)`);

        // Narrower, so the messages can only get taller: nothing should move the scroll.
        await page.evaluate(() => {
            window.measured = 0;
            new MutationObserver(records => { window.measured += records.length; })
                .observe(document.querySelector('textarea[data-multiline]'), { attributes: true, attributeFilter: ['style'] });
        });
        await page.setViewportSize({ width: 1090, height: 600 });
        await page.waitForFunction(() => window.measured > 0, null, { timeout: 5000 });
        await settle(page);
        const after = await scrollInfo(page);
        if (after.top < before.top - 1) throw new Error(`Resizing the window moved the scroll position from ${before.top} to ${after.top}`);
        console.log(`PASS: resizing keeps the scroll position (${before.top} to ${after.top})`);
    } finally {
        await browser.close();
    }
});

test('script-textbox-scroll-hidden', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
        const page = await ctx.newPage();
        const boxes = await openLongScript(page, baseURL);
        await scrollTo(page, 0.8);
        await settle(page);
        const before = await scrollInfo(page);
        if (before.max < 300) throw new Error(`The script should be long enough to scroll (only ${before.max}px)`);
        const heights = () => boxes.evaluateAll(all => all.map(b => b.style.height));
        const heightsBefore = JSON.stringify(await heights());

        // The properties panel's back button is named after what's selected.
        await page.locator('button').filter({ hasText: /^\s*game\s*$/ }).click();
        await boxes.first().waitFor({ state: 'hidden', timeout: 5000 });
        await settle(page);
        const heightsHidden = JSON.stringify(await heights());
        if (heightsHidden !== heightsBefore) throw new Error(`Hiding the panel should leave the messages' heights alone (${heightsBefore} became ${heightsHidden})`);

        await page.locator('[data-value="game"][data-part="branch-control"]').click();
        await boxes.first().waitFor({ state: 'visible', timeout: 5000 });
        await settle(page);
        const after = await scrollInfo(page);
        if (Math.abs(after.top - before.top) > 1) throw new Error(`Going to the tree and back moved the scroll position from ${before.top} to ${after.top}`);
        console.log(`PASS: hiding the panel keeps the heights and the scroll position (${after.top})`);
    } finally {
        await browser.close();
    }
});
