// Issue #3554: the "Move to…" and "Move to folder…" dialogs had a hardcoded white background, so
// in dark mode their light text was unreadable. This opens each one in both themes and checks the
// heading and the text box have enough contrast with what's behind them.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('move-dialogs-dark-mode', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage({ colorScheme: 'dark' });
    page.on('pageerror', err => console.log('[pageerror]', err.message));

    // WCAG contrast of each element's text against its nearest opaque background. Colours go
    // through a canvas because Chromium reports the theme's own ones as oklch().
    function contrasts() {
        return page.evaluate(() => {
            const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
            const rgba = (color) => {
                ctx.clearRect(0, 0, 1, 1);
                ctx.fillStyle = color;
                ctx.fillRect(0, 0, 1, 1);
                return [...ctx.getImageData(0, 0, 1, 1).data];
            };
            const luminance = (color) => {
                const [r, g, b] = rgba(color).map(v => v / 255)
                    .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
                return 0.2126 * r + 0.7152 * g + 0.0722 * b;
            };
            const background = (el) => {
                for (let e = el; e; e = e.parentElement) {
                    const color = getComputedStyle(e).backgroundColor;
                    if (rgba(color)[3] === 255) return color;
                }
                throw new Error('No opaque background found');
            };
            return ['h2', '[role="combobox"]'].map(selector => {
                const el = document.querySelector(`[role="dialog"] ${selector}`);
                const [a, b] = [luminance(getComputedStyle(el).color), luminance(background(el))];
                return { selector, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
            });
        });
    }

    async function checkDialog(key, menuItem) {
        const row = page.locator(`[data-value="${key}"][data-part="item"], [data-value="${key}"][data-part="branch-control"]`).first();
        await row.locator('[data-node-options]').click();
        await page.locator('.tree-dropdown').getByRole('menuitem', { name: menuItem, exact: true }).click();
        await page.locator('[role="dialog"] h2').waitFor({ timeout: 5000 });
        for (const colorScheme of ['dark', 'light']) {
            await page.emulateMedia({ colorScheme });
            await page.waitForFunction(dark => document.documentElement.classList.contains('dark') === dark, colorScheme === 'dark');
            for (const { selector, ratio } of await contrasts()) {
                if (!(ratio >= 4.5)) {
                    throw new Error(`"${menuItem}" dialog, ${colorScheme} mode: ${selector} has contrast ${ratio.toFixed(2)}, expected at least 4.5`);
                }
            }
        }
        await page.emulateMedia({ colorScheme: 'dark' });
        await page.click('[role="dialog"] button:has-text("Cancel")');
        await page.locator('[role="dialog"]').waitFor({ state: 'detached', timeout: 5000 });
    }

    try {
        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Move Dialogs Dark Mode Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Add element"]', { timeout: 30000 });

        await checkDialog('player', 'Move to…');

        // The Advanced header's own panel has the "+ Add Function" button.
        const advancedRow = page.locator('[data-part="branch-control"]', { hasText: 'Advanced' }).first();
        await advancedRow.click();
        await page.getByRole('button', { name: '+ Add Function', exact: true }).click();
        await page.fill('#element-name', 'darkfunction');
        await page.click('[role="dialog"] button:has-text("Add")');
        await page.locator('[role="dialog"]').waitFor({ state: 'detached', timeout: 5000 });
        await checkDialog('darkfunction', 'Move to folder…');
    } finally {
        await browser.close();
    }
});
