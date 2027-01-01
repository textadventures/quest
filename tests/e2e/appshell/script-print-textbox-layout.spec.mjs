// A Print row's layout in the script editor. The row keeps room on the right for
// its hover buttons (↑ ↓ × ⋯), and that room has to fit all four, or ↑ sits on top
// of the expression box's own button. The message textbox sits beside "Print"
// while it's one line, and takes a full-width line of its own below once it has a
// line break or its text wraps: that line is clear of the buttons, so it doesn't keep room for them.
// The script's ⋯ menu, beside Add script and Code view, opens from its left edge.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('script-print-textbox-layout', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
        page.on('pageerror', err => console.log('[pageerror]', err.message));

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Print Layout Test ${Date.now()}`);
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });
        await page.click('text=room');
        await page.getByRole('button', { name: /^Scripts$/ }).click();
        await page.click('button:has-text("Add script")');
        await page.getByRole('button', { name: 'Print', exact: true }).click();

        const row = page.locator('.script-row').first();
        const textarea = row.locator('textarea');
        await textarea.waitFor({ timeout: 5000 });

        const layout = () => row.evaluate(rowEl => {
            const box = el => el ? el.getBoundingClientRect().toJSON() : null;
            return {
                row: box(rowEl),
                cluster: box(rowEl.querySelector('div.absolute.top-1')),
                fx: box(rowEl.querySelector('[data-mode-toggle]')),
                textarea: box(rowEl.querySelector('textarea')),
                exprButton: box(rowEl.querySelector('[data-expression-input] textarea ~ button')),
            };
        });

        // One line: beside Print and its fx button, clear of the row's buttons.
        await textarea.fill('ok');
        await textarea.blur();
        let l = await layout();
        if (Math.abs(l.textarea.top - l.fx.top) > 4) throw new Error(`A one-line message should sit on the same line as Print (textarea top ${l.textarea.top}, fx top ${l.fx.top})`);
        if (l.textarea.right > l.cluster.left) throw new Error(`A one-line message should stop before the row's buttons (textarea right ${l.textarea.right}, buttons left ${l.cluster.left})`);
        console.log('PASS: a one-line message sits beside Print');

        // A line break moves it below, as soon as it's typed, and it spans the row
        // with the same inset on the right as the row's text has on the left.
        await textarea.click();
        await page.keyboard.press('End');
        await page.keyboard.press('Enter');
        await page.keyboard.type('yes');
        l = await layout();
        if (l.textarea.top < l.fx.bottom) throw new Error(`A message with a line break should go below Print (textarea top ${l.textarea.top}, fx bottom ${l.fx.bottom})`);
        const rightGap = l.row.right - l.textarea.right;
        if (rightGap > 12) throw new Error(`A multi-line message should reach the row's right edge, not keep room for the buttons above it (gap ${rightGap}px)`);
        await textarea.blur();
        console.log('PASS: a multi-line message takes a full-width line below Print');

        // Undo back to one line moves it beside Print again: a change from outside the
        // textbox re-measures from the new text, not the one it replaced.
        await page.click('button[title="Undo"]');
        await page.waitForFunction(() => document.querySelector('.script-row textarea')?.value === 'ok', null, { timeout: 5000 });
        await page.waitForTimeout(100);
        l = await layout();
        if (Math.abs(l.textarea.top - l.fx.top) > 4) throw new Error(`After undo, the one-line message should be back beside Print (textarea top ${l.textarea.top}, fx top ${l.fx.top})`);
        if (l.textarea.height > 30) throw new Error(`After undo, the textbox should be one line tall again (height ${l.textarea.height})`);
        console.log('PASS: undo back to one line puts the message beside Print again');

        // Text that wraps moves it below too, as it's typed, without losing the cursor.
        const isBelow = l => l.textarea.top >= l.fx.bottom;
        const expectBelow = async (what, expected) => {
            await page.waitForFunction(want => {
                const rowEl = document.querySelector('.script-row');
                const below = rowEl.querySelector('textarea').getBoundingClientRect().top
                    >= rowEl.querySelector('[data-mode-toggle]').getBoundingClientRect().bottom;
                return below === want;
            }, expected, { timeout: 5000 }).catch(() => { throw new Error(`${what}: expected the message ${expected ? 'below' : 'beside'} Print`); });
        };
        const oneLineHeight = l.textarea.height;
        await textarea.click();
        await page.keyboard.press('End');
        let typed = 'ok';
        while (!isBelow(await layout())) {
            if (typed.length > 600) throw new Error('A message that wraps should go below Print');
            await page.keyboard.type(' blah');
            typed += ' blah';
            l = await layout();
            if (!isBelow(l) && l.textarea.height > oneLineHeight + 1) throw new Error('A wrapped message should not stay beside Print');
        }
        await page.keyboard.type(' end');
        typed += ' end';
        if (await textarea.inputValue() !== typed) throw new Error(`Typing should carry on where it was after the textbox moves (got ${JSON.stringify(await textarea.inputValue())})`);
        l = await layout();
        if (!isBelow(l)) throw new Error('A wrapped message should stay below Print as more is typed');
        if (l.row.right - l.textarea.right > 12) throw new Error('A wrapped message should reach the row\'s right edge');
        console.log('PASS: a message goes below Print as soon as it wraps');

        // Deleting back to one line puts it beside Print again.
        await textarea.fill('A short message');
        await expectBelow('Shortened message', false);

        // So does the row's width: this fits on one line only in the wide window.
        await textarea.fill('A message that fits on one line in a wide window');
        await textarea.blur();
        await expectBelow('Narrow window', true);
        await page.setViewportSize({ width: 1800, height: 800 });
        await expectBelow('Wide window', false);
        await page.setViewportSize({ width: 1100, height: 800 });
        await expectBelow('Narrow window again', true);
        const fits = await textarea.evaluate(t => t.scrollHeight <= t.clientHeight + 1);
        if (!fits) throw new Error('A message should be tall enough for its text after the window narrows');
        console.log('PASS: the message moves as the window\'s width changes');

        // Back to a message with a line break, for the expression-mode check below.
        await textarea.fill('ok\nyes');
        await textarea.blur();
        await page.waitForFunction(() => document.querySelector('.script-row textarea')?.value.includes('\n'), null, { timeout: 5000 });

        // Expression mode: the expression box's button stays clear of ↑ ↓ × ⋯.
        await row.locator('[data-mode-toggle]').click();
        await row.locator('[data-expression-input] textarea').waitFor({ timeout: 5000 });
        await row.hover();
        l = await layout();
        if (l.exprButton.right > l.cluster.left) throw new Error(`The expression box's button should stop before the row's buttons (its right ${l.exprButton.right}, buttons left ${l.cluster.left})`);
        console.log('PASS: in expression mode the row buttons overlap nothing');

        // The script's ⋯ menu opens from the button's left edge.
        const menuButton = page.locator('button.script-menu').first();
        await menuButton.click();
        const menu = page.getByRole('menu');
        await menu.waitFor({ timeout: 5000 });
        const [b, m] = [await menuButton.boundingBox(), await menu.boundingBox()];
        if (Math.abs(m.x - b.x) > 1) throw new Error(`The script's ⋯ menu should open from its button's left edge (menu x ${m.x}, button x ${b.x})`);
        console.log('PASS: the script menu lines up with its button\'s left edge');
    } finally {
        await browser.close();
    }
});
