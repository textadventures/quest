// Verifies that editing one command in a script re-measures only the multiline textbox whose
// text changed. Every edit replaces all the script's controls, and a textbox is collapsed to
// height:auto for a moment while it's measured, so re-measuring them all made the panel's
// scroll position jump when a tall textbox was among them (found in review of #3518).
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('script-textbox-remeasure', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
        const page = await ctx.newPage();

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Textbox Remeasure ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });

        // Three print commands, pasted in through the script's code view.
        await page.locator('[data-value="game"][data-part="branch-control"]').click();
        await page.getByRole('button', { name: /^Scripts$/ }).click();
        await page.click('button:has-text("Add script")');
        await page.waitForSelector('[role="dialog"]', { timeout: 5000 });
        await page.getByRole('button', { name: 'Print', exact: true }).click();
        await page.click('button:has-text("Code view")');
        await page.locator('.cm-editor .cm-content').first().click();
        const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
        await page.keyboard.press(`${mod}+A`);
        await page.evaluate(() => navigator.clipboard.writeText('msg ("one")\nmsg ("two")\nmsg ("three")'));
        await page.keyboard.press(`${mod}+V`);
        await page.click('button:has-text("Visual editor")');

        const boxes = page.locator('textarea[data-multiline]');
        const waitForValues = values => page.waitForFunction(
            v => JSON.stringify([...document.querySelectorAll('textarea[data-multiline]')].map(b => b.value)) === JSON.stringify(v),
            values, { timeout: 5000 });
        await waitForValues(['one', 'two', 'three']);

        // Measuring writes the textbox's height, so a style change marks each one measured.
        await page.evaluate(() => {
            window.measured = new Set();
            new MutationObserver(records => {
                for (const { target } of records) {
                    if (target.matches('textarea[data-multiline]')) window.measured.add(target.value);
                }
            }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'] });
        });

        // The undo and redo change the text from outside the textbox, so they only show up as
        // measured if the attachment reacts to the new value. Edited twice, as Svelte's old
        // use: actions always updated after the first edit.
        async function expectMeasured(what, action, values, expected) {
            await page.evaluate(() => window.measured.clear());
            await action();
            await waitForValues(values);
            await page.waitForFunction(v => window.measured.has(v), expected, { timeout: 5000 });
            await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
            const measured = await page.evaluate(() => [...window.measured]);
            if (measured.length !== 1) {
                throw new Error(`${what}: expected only "${expected}" to be re-measured, got ${JSON.stringify(measured)}`);
            }
        }
        const edit = text => async () => { await boxes.first().fill(text); await boxes.first().blur(); };
        await expectMeasured('First edit', edit('first'), ['first', 'two', 'three'], 'first');
        await expectMeasured('Second edit', edit('second'), ['second', 'two', 'three'], 'second');
        await expectMeasured('Undo', () => page.click('button[title*="Undo"]'), ['first', 'two', 'three'], 'first');
    } finally {
        await browser.close();
    }
});
