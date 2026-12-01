// The code editor's Find and Replace panel and Go to line bar (#2907) come from
// @textadventures/editor-search, in place of CodeMirror's own: checks Find counts and highlights
// matches, the Replace row opens from its shortcut, Go to line moves the cursor, and CodeMirror's
// own panels never appear.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('code-editor-search', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const isMac = process.platform === 'darwin';

    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        page.on('pageerror', err => console.log('[pageerror]', err.message));

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Search Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });

        // The whole game's XML: long enough to have several matches and lines to go to
        await page.click('button[title="Raw XML code view"]');
        await page.waitForSelector('.cm-editor', { timeout: 10000 });
        await page.locator('.cm-editor .cm-content').first().click();

        // --- Find ---
        await page.keyboard.press('ControlOrMeta+f');
        const find = page.getByRole('textbox', { name: 'Find', exact: true });
        await find.waitFor({ timeout: 5000 });
        if (await page.locator('.cm-search').count() > 0) {
            throw new Error("CodeMirror's own search panel (.cm-search) is showing");
        }
        await find.fill('object');
        const count = page.locator('.ed-search .ed-search-count');
        await page.waitForFunction(
            () => /^\d+ of \d+$/.test(document.querySelector('.ed-search .ed-search-count')?.textContent?.trim() ?? ''),
            null, { timeout: 5000 });
        const countText = (await count.textContent()).trim();
        const total = Number(countText.split(' of ')[1]);
        if (total < 2) throw new Error(`Expected several matches for "object", got "${countText}"`);
        console.log(`PASS: Find counts matches (${countText})`);

        const highlighted = await page.locator('.cm-searchMatch').count();
        if (highlighted === 0) throw new Error('No .cm-searchMatch highlights for "object"');
        if (await page.locator('.cm-searchMatch-selected').count() !== 1) {
            throw new Error('Expected exactly one selected match highlight');
        }
        // The highlight is the theme's (a color-mix of --color-warning-500), not CodeMirror's fixed
        // yellow, #ffff0054
        const matchBg = await page.locator('.cm-searchMatch').first().evaluate(e => getComputedStyle(e).backgroundColor);
        if (/255,\s*255,\s*0/.test(matchBg)) throw new Error(`Match highlight is still CodeMirror's yellow: ${matchBg}`);
        console.log(`PASS: matches highlighted in the theme's colour (${matchBg})`);

        await find.press('Enter');
        await page.waitForFunction(
            t => document.querySelector('.ed-search .ed-search-count')?.textContent?.trim() !== t,
            countText, { timeout: 5000 });
        console.log(`PASS: Enter goes to the next match (${(await count.textContent()).trim()})`);

        await find.press('Escape');
        await page.waitForFunction(() => !document.querySelector('.ed-search'), null, { timeout: 5000 });
        console.log('PASS: Escape closes the panel');

        // --- Replace, from its own shortcut ---
        await page.locator('.cm-editor .cm-content').first().click();
        await page.keyboard.press(isMac ? 'Meta+Alt+f' : 'Control+h');
        const replace = page.getByRole('textbox', { name: 'Replace', exact: true });
        await replace.waitFor({ state: 'visible', timeout: 5000 });
        console.log('PASS: the Replace shortcut opens Find with the Replace row');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('.ed-search'), null, { timeout: 5000 });

        // --- Go to line ---
        await page.locator('.cm-editor .cm-content').first().click();
        await page.keyboard.press('ControlOrMeta+Alt+g');
        const goto = page.getByRole('textbox', { name: 'Go to line' });
        await goto.waitFor({ timeout: 5000 });
        if (await page.locator('.cm-gotoLine').count() > 0) {
            throw new Error("CodeMirror's own Go to line dialog (.cm-gotoLine) is showing");
        }
        await goto.fill('3');
        await goto.press('Enter');
        // The line with the cursor is .cm-activeLine (highlightActiveLine). The document's start is
        // still drawn, so the third .cm-line is line 3.
        await page.waitForFunction(
            () => document.querySelectorAll('.cm-editor .cm-content .cm-line')[2]?.classList.contains('cm-activeLine')
                && !document.querySelector('[aria-label="Go to line"]'),
            null, { timeout: 5000 });
        console.log('PASS: Go to line 3 moves the cursor to line 3');

        console.log('PASS: all checks passed');
    } finally {
        await browser.close();
    }
});
