// Issue #3442: clicking a column header in the Attributes editor sorts the attributes by that
// column. One click sorts ascending, a second click sorts descending, and a third click goes back
// to the engine's own order. Arrow keys move through the rows in the order they are shown.
// Editing a value doesn't move its row under the pointer, and the sort stays on when you select
// another element (which unmounts the editor, since PropertyEditor goes back to its first tab).
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('attributes-sort', async ({ baseURL }) => {
    const browser = await chromium.launch();

    function check(label, actual, expected) {
        const a = JSON.stringify(actual);
        const e = JSON.stringify(expected);
        if (a !== e) throw new Error(`[${label}] got ${a}, expected ${e}`);
        console.log(`PASS: ${label}`);
    }

    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

    try {
        const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await context.newPage();
        page.on('pageerror', err => console.log('[pageerror]', err.message));

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Attributes Sort Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });

        await page.click('text=room');
        await page.getByRole('button', { name: /^Attributes$/ }).click();

        const table = page.locator('table:has(tr[data-attr])');
        await table.waitFor({ timeout: 5000 });
        const rowNames = () => table.locator('tbody tr[data-attr]').evaluateAll(rows => rows.map(r => r.dataset.attr));
        const header = name => table.getByRole('columnheader', { name, exact: true });

        const original = await rowNames();
        if (original.length < 3) throw new Error(`expected several attributes, got ${JSON.stringify(original)}`);
        const ascending = [...original].sort(collator.compare);
        if (JSON.stringify(original) === JSON.stringify(ascending)) {
            throw new Error('the engine order is already sorted by name, so this test proves nothing');
        }

        check('Name starts unsorted', await header('Name').getAttribute('aria-sort'), 'none');

        await header('Name').getByRole('button').click();
        check('first click sorts by name ascending', await rowNames(), ascending);
        check('aria-sort ascending', await header('Name').getAttribute('aria-sort'), 'ascending');

        await header('Name').getByRole('button').click();
        check('second click sorts by name descending', await rowNames(), [...ascending].reverse());
        check('aria-sort descending', await header('Name').getAttribute('aria-sort'), 'descending');

        await header('Name').getByRole('button').click();
        check('third click goes back to the engine order', await rowNames(), original);
        check('aria-sort none again', await header('Name').getAttribute('aria-sort'), 'none');

        // Sorting by Value: the shown values are in order
        await header('Value').getByRole('button').click();
        // textContent, not innerText: the cells are truncated and innerText folds whitespace,
        // while the app sorts the text exactly as displayValue gives it
        const values = await table.locator('tbody tr[data-attr] td:nth-child(2)')
            .evaluateAll(cells => cells.map(c => c.textContent ?? ''));
        check('sorting by value orders the values', values, [...values].sort(collator.compare));
        check('Name header no longer sorted', await header('Name').getAttribute('aria-sort'), 'none');

        // Arrow keys follow the shown order
        const shown = await rowNames();
        await table.locator(`tr[data-attr="${shown[0]}"]`).click();
        await page.keyboard.press('ArrowDown');
        const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-attr'));
        check('ArrowDown moves to the next shown row', focused, shown[1]);

        // Editing a value while sorted by Value leaves the rows where they are
        await page.fill('input[placeholder="Add attribute..."]', 'aaa_sort_test');
        await page.keyboard.press('Enter');
        await table.locator('tr[data-attr="aaa_sort_test"]').waitFor({ timeout: 5000 });
        await table.locator('tr[data-attr="aaa_sort_test"]').click();
        const beforeEdit = await rowNames();
        const valueField = page.locator('textarea').last();
        await valueField.fill('zzzz last');
        await valueField.press('Enter');
        await table.locator('tr[data-attr="aaa_sort_test"] td:nth-child(2)', { hasText: 'zzzz last' }).waitFor({ timeout: 5000 });
        check('editing a value keeps the row order', await rowNames(), beforeEdit);

        // Choosing the sort again puts the edited row in its new place
        await header('Name').getByRole('button').click();
        await header('Value').getByRole('button').click();
        const resorted = await rowNames();
        check('re-sorting by value moves the edited row', resorted.indexOf('aaa_sort_test') > beforeEdit.indexOf('aaa_sort_test'), true);

        // The sort survives selecting another element and coming back
        await page.locator('[data-value="player"][data-part="item"]').click();
        await page.getByRole('button', { name: /^Attributes$/ }).click();
        await table.waitFor({ timeout: 5000 });
        check('sort kept on another element', await header('Value').getAttribute('aria-sort'), 'ascending');

        await context.close();
    } finally {
        await browser.close();
    }
});
