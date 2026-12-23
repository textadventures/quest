// The splitters in the Verbs and Attributes tabs can be dragged nearly all the way left on a
// wide screen (the panel used to stop at 900px), always leaving the list some room, including
// after the window gets narrower.
import { test, expect } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { closeMap } from '../lib/open-map.mjs';

const MIN_LIST_WIDTH = 184;

test('panel-splitter-wide', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 2200, height: 1000 } });
        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Panel Splitter Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
        await closeMap(page);

        await page.locator('[data-value="room"][data-part="branch-control"], [data-value="room"][data-part="item"]').first().click();
        await page.click('button[title="Add element"]');
        await page.click('button:has-text("Add Object in")');
        await page.fill('#element-name', 'Statue');
        await page.click('[role="dialog"] button:has-text("Add")');
        await page.locator('[data-value="Statue"][data-part="item"]').click();

        // The tab's own splitter, not the page's (those have role="separator")
        const splitter = page.locator('.cursor-col-resize:not([role="separator"])');
        const measure = () => splitter.evaluate(el => ({
            row: el.parentElement.clientWidth,
            panel: el.nextElementSibling.getBoundingClientRect().width,
        }));
        const dragTo = async (x) => {
            const box = await splitter.boundingBox();
            await page.mouse.move(box.x + box.width / 2, box.y + 10);
            await page.mouse.down();
            await page.mouse.move(x, box.y + 10, { steps: 10 });
            await page.mouse.up();
        };

        for (const tab of ['Verbs', 'Attributes']) {
            await page.setViewportSize({ width: 2200, height: 1000 });
            await page.getByRole('button', { name: tab, exact: true }).click();
            await expect(splitter).toHaveCount(1);

            await dragTo(0);
            let { row, panel } = await measure();
            expect(row, `${tab}: wide enough to go past the old limit`).toBeGreaterThan(1500);
            expect(Math.abs(panel - (row - MIN_LIST_WIDTH)), `${tab}: panel ${panel} of ${row}`).toBeLessThan(2);

            await page.setViewportSize({ width: 1300, height: 1000 });
            ({ row, panel } = await measure());
            expect(Math.abs(panel - (row - MIN_LIST_WIDTH)), `${tab}: narrowed, panel ${panel} of ${row}`).toBeLessThan(2);

            // A drag starts from the width that's drawn, so it moves the splitter straight away
            const before = await splitter.boundingBox();
            await dragTo(before.x + before.width / 2 + 100);
            expect(Math.abs((await measure()).panel - (panel - 100)), `${tab}: drag after narrowing`).toBeLessThan(2);

            await dragTo(1300);
            expect(Math.abs((await measure()).panel - 180), `${tab}: narrowest panel`).toBeLessThan(2);
        }
    } finally {
        await browser.close();
    }
});
