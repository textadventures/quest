// Verifies that a multiline script field (Print's message) still wraps and grows to fit its text
// when it's set to an expression (#3598). It used to become a single-line box. A line break
// outside a string would end the script command, so Enter and pasted text mustn't add one.
import { test, expect } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('expression-multiline', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
        const page = await ctx.newPage();
        const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
        const paste = async text => {
            await page.evaluate(t => navigator.clipboard.writeText(t), text);
            await page.keyboard.press(`${mod}+V`);
        };

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Expression Multiline ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });

        await page.locator('[data-value="game"][data-part="branch-control"]').click();
        await page.getByRole('button', { name: /^Scripts$/ }).click();
        await page.click('button:has-text("Add script")');
        await page.waitForSelector('[role="dialog"]', { timeout: 5000 });
        await page.getByRole('button', { name: 'Print', exact: true }).click();

        async function readCode() {
            await page.click('button:has-text("Code view")');
            const text = await page.locator('.cm-content').first().innerText();
            await page.click('button:has-text("Visual editor")');
            await page.waitForSelector('button:has-text("Code view")', { timeout: 5000 });
            return text.trim();
        }

        const root = page.locator('[data-expression-input]');
        const box = root.locator('textarea');
        const height = async () => (await box.boundingBox()).height;

        await page.getByRole('button', { name: /^fx: Use an expression/ }).click();
        await expect(box).toBeVisible();

        // A short expression stays on one line, beside the field's name.
        await box.fill('"a" + "b"');
        await expect(root).toHaveAttribute('data-multiline', 'false');
        const oneLine = await height();
        await box.press('Enter');

        // A long one wraps, and all of it shows.
        const long = Array.from({ length: 12 }, (_, i) => `"some quite long text ${i} "`).join(' + ');
        await box.fill(long);
        await expect(root).toHaveAttribute('data-multiline', 'true');
        expect(await height()).toBeGreaterThan(oneLine * 1.5);
        expect(await box.evaluate(b => b.scrollHeight - b.clientHeight)).toBeLessThanOrEqual(2);

        // Enter saves without leaving the field or adding a line break.
        await box.press('Enter');
        await expect(box).toHaveValue(long);
        await expect(box).toBeFocused();
        await box.blur();
        expect(await readCode()).toBe(`msg (${long})`);

        // Enter and the blur after it made one change between them, not two: one undo goes back
        // to the short expression.
        await page.click('button[title*="Undo"]');
        await expect(box).toHaveValue('"a" + "b"');
        await expect(root).toHaveAttribute('data-multiline', 'false');
        await page.click('button[title*="Redo"]');
        await expect(box).toHaveValue(long);
        await expect(root).toHaveAttribute('data-multiline', 'true');

        // Pasted lines are joined, and the browser's own undo takes the paste back. The cursor
        // moves first, as the browser undoes a paste together with any typing just before it.
        await box.fill('"a" + ');
        await box.press('ArrowLeft');
        await box.press('ArrowRight');
        await paste('"b" +\n    "c"\r\n');
        await expect(box).toHaveValue('"a" + "b" + "c"');
        await page.keyboard.press(`${mod}+Z`);
        await expect(box).toHaveValue('"a" + ');
        await box.fill('');
        await paste('"a" +\n    "b"\n');
        await box.blur();
        expect(await readCode()).toBe('msg ("a" + "b")');

        // The insert button puts an object in at the cursor.
        await box.focus();
        await box.evaluate(b => b.setSelectionRange(6, 6));
        await root.getByTitle('Insert object or function').click();
        await page.getByRole('button', { name: 'player', exact: true }).click();
        await expect(box).toHaveValue('"a" + player"b"');
        await expect(box).toBeFocused();
        expect(await box.evaluate(b => b.selectionStart)).toBe(12);

        // A broken expression is refused, with the reason shown.
        await box.fill('("a"');
        await box.press('Enter');
        await expect(root.getByRole('alert')).toBeVisible();
        expect(await readCode()).not.toContain('(("a"');
    } finally {
        await browser.close();
    }
});
