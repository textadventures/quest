// Checks the "orderedlist" control (OrderedList.svelte), on the lines of the room description: a
// new game has its four lines in their usual order; a line can be moved with its arrow buttons,
// with Alt+↑/↓, and by dragging its handle; unticking one hides it and moves it below the shown
// ones, and ticking it again puts it back at the end of them; each change is one undo step; and
// the order is still there after going to another tab and back. The panes on the Interface tab
// use the same control, which interface-preview.spec.mjs and live-preview.spec.mjs check.
//
// Requires the AppShell dev server (5174).
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('ordered-list', async ({ baseURL }) => {
    const browser = await chromium.launch();

    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Ordered List Test ${Date.now()}`);
        await page.waitForSelector('[data-testid="create-game"]:enabled', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });
        await page.locator('[data-value="game"][data-part="branch-control"]').click();
        const openTab = (name) => page.getByRole('button', { name, exact: true }).click();
        await openTab('Room Descriptions');

        const list = page.locator('[data-ordered-list="roomdescription"]');
        await list.waitFor({ timeout: 5000 }).catch(() => { throw new Error('the Room Descriptions tab has no list of lines'); });
        const row = (item) => list.locator(`li[data-item="${item}"]`);
        const settle = () => page.waitForTimeout(300);
        // "a b -c": a and b shown, in that order, then c hidden
        const order = () => list.locator('li').evaluateAll(rows =>
            rows.map(li => (li.dataset.shown === 'true' ? '' : '-') + li.dataset.item).join(' '));
        const expectOrder = async (what, expected) => {
            const actual = await order();
            if (actual !== expected) throw new Error(`${what}: the lines are "${actual}", not "${expected}"`);
        };

        await expectOrder('a new game', 'youarein youcansee youcango description');
        console.log('PASS: a new game has the four lines in their usual order');

        // The arrow buttons
        await page.getByRole('button', { name: 'Move Description up', exact: true }).click();
        await settle();
        await expectOrder('after moving the description up', 'youarein youcansee description youcango');
        // The button keeps focus as its row moves, so it can be pressed again
        await page.keyboard.press('Enter');
        await settle();
        await expectOrder('after pressing it again', 'youarein description youcansee youcango');
        await page.keyboard.press('Enter');
        await settle();
        await expectOrder('after pressing it a third time', 'description youarein youcansee youcango');
        await page.getByRole('button', { name: 'Move Description down', exact: true }).click();
        await settle();
        await expectOrder('after moving it back down', 'youarein description youcansee youcango');
        console.log('PASS: the arrow buttons move a line, and keep focus');

        // Alt+↑/↓ on a line's checkbox, which keeps focus as its row moves
        await row('youcango').locator('input[type="checkbox"]').focus();
        await page.keyboard.press('Alt+ArrowUp');
        await settle();
        await expectOrder('after Alt+Up on the exits list', 'youarein description youcango youcansee');
        await page.keyboard.press('Alt+ArrowUp');
        await settle();
        await page.keyboard.press('Alt+ArrowUp');
        await settle();
        await expectOrder('after Alt+Up twice more', 'youcango youarein description youcansee');
        await page.keyboard.press('Alt+ArrowDown');
        await settle();
        await expectOrder('after Alt+Down', 'youarein youcango description youcansee');
        await page.keyboard.press('Alt+ArrowDown');
        await settle();
        await expectOrder('after Alt+Down again', 'youarein description youcango youcansee');
        console.log('PASS: Alt+Up and Alt+Down move the focused line, which keeps focus');

        // Unticking hides a line below the shown ones; ticking puts it at the end of them
        await row('youarein').locator('input[type="checkbox"]').uncheck();
        await settle();
        await expectOrder('after unticking the room name', 'description youcango youcansee -youarein');
        if (await row('youarein').getByRole('button').count() !== 0) throw new Error('a hidden line still has arrow buttons');
        await row('youarein').locator('input[type="checkbox"]').check();
        await settle();
        await expectOrder('after ticking it again', 'description youcango youcansee youarein');
        console.log('PASS: unticking hides a line below the others, and ticking puts it back at the end');

        // Dragging a line's handle: the room name to the top
        const handle = await row('youarein').locator('.ordered-list-handle').boundingBox();
        const top = await row('description').boundingBox();
        await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
        await page.mouse.down();
        for (let y = handle.y; y > top.y; y -= 8) await page.mouse.move(handle.x + handle.width / 2, y);
        await page.mouse.move(handle.x + handle.width / 2, top.y + 2);
        await page.mouse.up();
        await settle();
        await expectOrder('after dragging the room name to the top', 'youarein description youcango youcansee');
        console.log('PASS: dragging a line\'s handle moves it');

        // One undo step per change
        await page.getByRole('button', { name: 'Undo', exact: true }).click();
        await settle();
        await expectOrder('after undoing the drag', 'description youcango youcansee youarein');
        await page.getByRole('button', { name: 'Redo', exact: true }).click();
        await settle();
        await expectOrder('after redoing it', 'youarein description youcango youcansee');
        console.log('PASS: each change is one undo step');

        // Kept: another tab and back
        await openTab('Setup');
        await openTab('Room Descriptions');
        await list.waitFor();
        await expectOrder('after going to another tab and back', 'youarein description youcango youcansee');
        console.log('PASS: the order is kept');

        if (errors.length) throw new Error(`page errors: ${errors.join(' | ')}`);
    } finally {
        await browser.close();
    }
});
