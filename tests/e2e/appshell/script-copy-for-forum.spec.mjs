// Copy for forum (#3486): the script editor copies a script, or the ticked rows of one, to the
// system clipboard as a Markdown code block for a forum post, with a line saying where it's from.
// The whole script is in the ⋯ menu at the foot of the script, the ticked rows in the
// "N selected" menu.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('script-copy-for-forum', async ({ baseURL }) => {
    const browser = await chromium.launch();

    const selectAllKey = process.platform === 'darwin' ? 'Meta+A' : 'Control+A';
    const pasteKey = process.platform === 'darwin' ? 'Meta+V' : 'Control+V';

    try {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
        const page = await ctx.newPage();
        const readClipboard = () => page.evaluate(() => navigator.clipboard.readText());

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Copy For Forum Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });

        await page.locator('[data-value="game"][data-part="branch-control"]').click();
        await page.getByRole('button', { name: /^Scripts$/ }).click();
        await page.waitForSelector('text=Start script', { timeout: 5000 });

        // An empty script has nothing to copy, so no ⋯ menu (every script of a new game is empty)
        const emptyMenus = await page.getByRole('button', { name: 'Script actions' }).count();
        if (emptyMenus !== 0) throw new Error(`Expected no ⋯ menu on an empty script, found ${emptyMenus}`);

        // Code view shows ⋯ even for an empty script, as it only knows the text once applied,
        // but Copy for forum is greyed out while the applied text is empty
        await page.click('button:has-text("Code view")');
        await page.waitForSelector('.cm-editor', { timeout: 5000 });
        await page.getByRole('button', { name: 'Script actions' }).first().click();
        if (!await page.getByRole('menuitem', { name: 'Copy for forum' }).isDisabled()) {
            throw new Error('Expected Copy for forum to be disabled for an empty script in Code view');
        }
        await page.keyboard.press('Escape');

        // Three lines, written in Code view
        await page.locator('.cm-editor .cm-content').first().click();
        await page.keyboard.press(selectAllKey);
        await page.evaluate(t => navigator.clipboard.writeText(t), 'msg ("one")\nmsg ("two")\nmsg ("three")');
        await page.keyboard.press(pasteKey);
        await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
        await page.click('button:has-text("Visual editor")');
        const checkboxes = page.locator('.script-block input[type="checkbox"]');
        await page.waitForFunction(() => document.querySelectorAll('.script-block input[type="checkbox"]').length >= 3, null, { timeout: 5000 });

        // The ⋯ button is as tall as the text buttons beside it
        const heights = await page.locator('.add-row').first().evaluate(row =>
            [...row.querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().height)));
        if (new Set(heights).size !== 1) throw new Error(`Expected the add row's buttons to be the same height, got ${heights.join(', ')}`);

        // The whole script
        await page.evaluate(() => navigator.clipboard.writeText(''));
        await page.getByRole('button', { name: 'Script actions' }).first().click();

        // With the menu open, the block isn't highlighted as if a script were being added to it
        await page.getByRole('menuitem', { name: 'Copy for forum' }).hover();
        await page.getByRole('menuitem', { name: 'Copy for forum' }).focus();
        const addScriptBg = await page.locator('.add-script').first().evaluate(el => getComputedStyle(el).backgroundColor);
        const transparent = /^(transparent|rgba\(0, 0, 0, 0\))$/.test(addScriptBg);
        if (!transparent) throw new Error(`Expected Add script to stay unhighlighted while the ⋯ menu is open, got ${addScriptBg}`);
        await page.getByRole('menuitem', { name: 'Copy for forum' }).click();
        await page.waitForSelector('text=Copied as a code block', { timeout: 5000 });
        const whole = await readClipboard();
        const wholePattern = /^```\nmsg \("one"\)\nmsg \("two"\)\nmsg \("three"\)\n```\nFrom `game\.start` in Quest Viva( \S+)?\n$/;
        if (!wholePattern.test(whole)) throw new Error(`Unexpected snippet for the whole script:\n${whole}`);

        // Just the ticked rows
        await checkboxes.nth(1).click();
        await checkboxes.nth(2).click();
        await page.getByRole('button', { name: /2 selected/ }).click();
        await page.getByRole('menuitem', { name: 'Copy for forum' }).click();
        await page.waitForFunction(() => navigator.clipboard.readText().then(t => t.includes('"two"') && !t.includes('"one"')), null, { timeout: 5000 });
        const part = await readClipboard();
        const partPattern = /^```\nmsg \("two"\)\nmsg \("three"\)\n```\nFrom `game\.start` in Quest Viva( \S+)?\n$/;
        if (!partPattern.test(part)) throw new Error(`Unexpected snippet for the selection:\n${part}`);

        // In Code view, code that doesn't parse is copied as it is on screen, not the last code
        // that applied: it's what someone would ask the forum about
        await page.click('button:has-text("Code view")');
        await page.waitForSelector('.cm-editor', { timeout: 5000 });
        await page.locator('.cm-editor .cm-content').first().click();
        await page.keyboard.press(selectAllKey);
        await page.evaluate(t => navigator.clipboard.writeText(t), 'if (x {');
        await page.keyboard.press(pasteKey);
        await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
        await page.waitForSelector('.bg-error-100-900', { timeout: 5000 });
        await page.getByRole('button', { name: 'Script actions' }).first().click();
        await page.getByRole('menuitem', { name: 'Copy for forum' }).click();
        await page.waitForFunction(() => navigator.clipboard.readText().then(t => t.includes('if (x {')), null, { timeout: 5000 })
            .catch(async () => { throw new Error(`Expected the code on screen in Code view, got:\n${await readClipboard()}`); });
    } finally {
        await browser.close();
    }
});
