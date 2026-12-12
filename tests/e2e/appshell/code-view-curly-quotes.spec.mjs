// Script pasted into Code view from a text editor or a forum post can have curly quotes (“ ”)
// where ASL needs straight ones. A comma between them split the command's arguments, so the
// visual editor showed the line as unparsed text. Code view now reads a pair of curly quotes
// outside a string as straight quotes, shows the code with straight quotes once applied, and
// leaves curly quotes inside a straight-quoted string as text.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('code-view-curly-quotes', async ({ baseURL }) => {
    const browser = await chromium.launch();

    // CodeMirror doesn't reliably take locator.fill() or long typed text (see
    // code-view.spec.mjs), so replace its content with a single paste.
    const selectAllKey = process.platform === 'darwin' ? 'Meta+A' : 'Control+A';
    const pasteKey = process.platform === 'darwin' ? 'Meta+V' : 'Control+V';

    async function setCmContent(page, text) {
        const cm = page.locator('.cm-editor .cm-content').first();
        await cm.click();
        await page.keyboard.press(selectAllKey);
        await page.evaluate(t => navigator.clipboard.writeText(t), text);
        await page.keyboard.press(pasteKey);
    }

    try {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
        const page = await ctx.newPage();

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Curly Quotes Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });

        await page.locator('[data-value="game"][data-part="branch-control"]').click();
        await page.getByRole('button', { name: /^Scripts$/ }).click();
        await page.waitForSelector('text=Start script', { timeout: 5000 });
        await page.click('button:has-text("Code view")');
        await page.waitForSelector('.cm-editor', { timeout: 5000 });

        await setCmContent(page, 'msg (“Hello, world”)\nmsg ("He said “hi”")');
        await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });

        const expected = 'msg ("Hello, world")\nmsg ("He said “hi”")';
        await page.waitForFunction(
            want => document.querySelector('.cm-content')?.innerText === want,
            expected,
            { timeout: 5000 },
        ).catch(async () => {
            const got = await page.locator('.cm-content').first().innerText();
            throw new Error(`Expected Code view to show straight quotes once applied, got:\n${got}`);
        });

        await page.click('button:has-text("Visual editor")');
        // Each line is a Print command with its text in a field, not an unparsed line.
        await page.waitForSelector('text=Print', { timeout: 5000 });
        const values = await page.locator('input, textarea').evaluateAll(els => els.map(e => e.value));
        if (!values.includes('Hello, world')) {
            throw new Error(`Expected a Print of "Hello, world" in the visual editor, got fields: ${JSON.stringify(values)}`);
        }
        if (!values.includes('He said “hi”')) {
            throw new Error(`Expected curly quotes inside a string to stay as text, got fields: ${JSON.stringify(values)}`);
        }
        if (values.some(v => v.includes('msg ('))) {
            throw new Error(`Expected no unparsed line in the visual editor, got fields: ${JSON.stringify(values)}`);
        }
    } finally {
        await browser.close();
    }
});
