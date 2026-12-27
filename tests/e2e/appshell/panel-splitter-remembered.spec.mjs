// The splitters in the Verbs and Attributes tabs stay where they were dragged to: when another
// element is selected (which makes the tab afresh), and the next time the editor is opened. Each
// tab has its own width.
import { test, expect } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { closeMap } from '../lib/open-map.mjs';

test('panel-splitter-remembered', async ({ baseURL }) => {
    test.setTimeout(120000);
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1800, height: 1000 } });

        async function newGame() {
            await page.goto(`${baseURL}/open`);
            await page.click('button:has-text("New game")', { timeout: 30000 });
            await page.fill('input[placeholder="Game name"]', `Splitter Remembered ${Date.now()}`);
            await page.waitForSelector('text=Text adventure', { timeout: 10000 });
            await page.click('[role="dialog"] button:has-text("Create")');
            await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
            await closeMap(page);
            await addObject('Statue');
        }
        async function addObject(name) {
            await page.locator('[data-value="room"][data-part="branch-control"], [data-value="room"][data-part="item"]').first().click();
            await page.click('button[title="Add element"]');
            await page.click('button:has-text("Add Object in")');
            await page.fill('#element-name', name);
            await page.click('[role="dialog"] button:has-text("Add")');
            await page.locator(`[data-value="${name}"][data-part="item"]`).click();
        }

        // The tab's own splitter, not the page's (those have role="separator")
        const splitter = page.locator('.cursor-col-resize:not([role="separator"])');
        const openTab = async (tab) => {
            await page.getByRole('button', { name: tab, exact: true }).click();
            await expect(splitter).toHaveCount(1);
        };
        const width = () => splitter.evaluate(el => el.nextElementSibling.getBoundingClientRect().width);
        const dragBy = async (dx) => {
            const box = await splitter.boundingBox();
            const x = box.x + box.width / 2;
            await page.mouse.move(x, box.y + 10);
            await page.mouse.down();
            await page.mouse.move(x + dx, box.y + 10, { steps: 5 });
            await page.mouse.up();
        };
        const expectWidth = async (expected, what) => {
            await expect.poll(async () => Math.abs(await width() - expected), { message: `${what}: expected ${expected}px, got ${await width()}px` }).toBeLessThan(2);
        };

        await newGame();
        await openTab('Verbs');
        await expectWidth(480, 'Verbs starts at its default');
        await dragBy(-150);
        await expectWidth(630, 'Verbs, dragged');
        await openTab('Attributes');
        await expectWidth(360, 'Attributes has a width of its own');
        await dragBy(-60);
        await expectWidth(420, 'Attributes, dragged');

        // A drag ends however the pointer goes: nothing after that moves the splitter, or is saved.
        // Synthetic events, as a real context menu or a browser's touch pan can't be driven here.
        const pointer = (target, type, init) => page.evaluate(([sel, eventType, options]) => {
            const el = sel ? document.querySelector(sel) : document;
            el.dispatchEvent(new PointerEvent(eventType, { bubbles: true, cancelable: true, ...options }));
        }, [target, type, init]);
        const dragging = () => page.evaluate(() => document.body.classList.contains('dragging-splitter'));
        const splitterSelector = '.cursor-col-resize:not([role="separator"])';
        const x = (await splitter.boundingBox()).x;

        await pointer(splitterSelector, 'pointerdown', { button: 2, buttons: 2, clientX: x });
        await pointer(null, 'pointermove', { buttons: 2, clientX: x - 100 });
        await expectWidth(420, 'Attributes, after a right-click');

        await pointer(splitterSelector, 'pointerdown', { button: 0, buttons: 1, clientX: x });
        expect(await dragging(), 'frames are kept from taking the pointer during a drag').toBe(true);
        await pointer(null, 'pointercancel', {});
        expect(await dragging(), 'a cancelled drag is over').toBe(false);
        await pointer(null, 'pointermove', { buttons: 1, clientX: x - 100 });
        await expectWidth(420, 'Attributes, after a cancelled drag');

        await pointer(splitterSelector, 'pointerdown', { button: 0, buttons: 1, clientX: x });
        await pointer(null, 'pointermove', { buttons: 0, clientX: x - 100 });
        expect(await dragging(), 'a drag whose release was missed is over').toBe(false);
        await expectWidth(420, 'Attributes, after a release that was missed');

        await addObject('Lamp');
        await openTab('Verbs');
        await expectWidth(630, 'Verbs, on another object');
        await openTab('Attributes');
        await expectWidth(420, 'Attributes, on another object');

        await newGame();
        await openTab('Verbs');
        await expectWidth(630, 'Verbs, after opening the editor again');
        await openTab('Attributes');
        await expectWidth(420, 'Attributes, after opening the editor again');
    } finally {
        await browser.close();
    }
});
