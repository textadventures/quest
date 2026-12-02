// Playing with a game controller (#3044, wwwroot/gamepad.js), on both the legacy and the v2 UI.
// Playwright can't plug in a real controller, so navigator.getGamepads returns a fake one whose
// buttons the test presses, and the test fires gamepadconnected itself.
//
// Checks that the d-pad moves (with a trigger held for up and down), that a direction the room
// has no exit for is ignored, that X and Y send look and inventory, that Back reads the last
// output again, that any button continues a wait, that the shoulder buttons move between a menu's
// links and A picks one, and that Start opens the saved games dialog and B closes it.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
//
// Run: npx playwright test --project=wasmplayer gamepad

import { test } from '@playwright/test';
import { chromium } from 'playwright';

const GAME = '/e2e-fixtures/gamepad-test.aslx';
const BUTTON = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };

for (const ui of ['legacy', 'v2']) {
    test(`gamepad (${ui})`, async ({ baseURL }) => {
        const browser = await chromium.launch();
        const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
        try {
            await page.addInitScript(() => {
                const pad = {
                    id: 'Fake controller', index: 0, connected: true, mapping: 'standard', timestamp: 0,
                    axes: [0, 0, 0, 0],
                    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
                };
                window.__pad = pad;
                // As in a browser, the page sees no controller until one has been used on it.
                navigator.getGamepads = () => [window.__padConnected ? pad : null, null, null, null];
            });

            await page.goto(`${baseURL}/?url=${encodeURIComponent(GAME)}&ui=${ui}`);
            await page.getByText('You are in the hall.').first().waitFor({ timeout: 60000 });
            const input = page.locator(ui === 'legacy' ? '#txtCommand' : 'qv-command-bar input');

            // Two animation frames, so gamepad.js's poll has seen the change.
            const frames = () => page.evaluate(() => new Promise(resolve =>
                requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const hold = async (name, down) => {
                await page.evaluate(([i, value]) => {
                    window.__pad.buttons[i] = { pressed: value, touched: value, value: value ? 1 : 0 };
                }, [BUTTON[name], down]);
                await frames();
            };
            const press = async (name) => {
                await hold(name, true);
                await hold(name, false);
            };
            const canSend = () => page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 15000 });
            // Waits for one more copy of the text than there was before.
            const expectMore = async (text, action) => {
                const matches = page.getByText(text);
                const before = await matches.count();
                await action();
                await matches.nth(before).waitFor({ timeout: 15000 });
                await canSend();
            };
            const announcement = () => page.locator('#qv-gamepad-announce').textContent();
            const expectAnnouncement = async (expected) => {
                await page.waitForFunction(
                    (text) => document.getElementById('qv-gamepad-announce')?.textContent.includes(text),
                    expected, { timeout: 5000 }).catch(async () => {
                    throw new Error(`Expected the announcement to include "${expected}", got "${await announcement()}"`);
                });
            };
            const focusedText = () => page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');

            await page.evaluate(() => {
                window.__padConnected = true;
                const e = new Event('gamepadconnected');
                Object.defineProperty(e, 'gamepad', { value: window.__pad });
                window.dispatchEvent(e);
            });
            await expectAnnouncement('Controller connected.');

            // D-pad up is north.
            await expectMore('You are in the kitchen.', () => press('up'));
            // There's no way east from the kitchen, so d-pad right sends nothing. Had it sent "east",
            // its reply would come before the next move's.
            await press('right');
            await expectMore('You are in the hall.', () => press('down'));
            if (await page.getByText("You can't go there.").count() > 0) {
                throw new Error('D-pad right sent "east" though the kitchen has no exit that way');
            }

            // A trigger held with the d-pad: up and down.
            await hold('rt', true);
            await expectMore('You are in the attic.', () => press('up'));
            await expectMore('You are in the hall.', () => press('down'));
            await hold('rt', false);

            // X looks, Y shows the inventory, Back reads that again.
            await expectMore('You are in the hall.', () => press('x'));
            await expectMore('You are not carrying anything.', () => press('y'));
            await press('back');
            await expectAnnouncement('You are not carrying anything.');

            // Any button continues a wait.
            await expectMore('Before the wait.', async () => {
                await input.fill('pausehere');
                await input.press('Enter');
            });
            await expectMore('After the wait.', () => press('b'));

            // The shoulder buttons move between the menu's links: back from the command box is
            // the newest one, and A picks the focused one.
            await expectMore('Pick a colour.', async () => {
                await input.fill('choose');
                await input.press('Enter');
            });
            await page.getByText('blue').first().waitFor({ timeout: 15000 });
            let focused = '';
            for (let i = 0; i < 6 && !focused.includes('green'); i++) {
                await press('lb');
                focused = await focusedText();
            }
            if (!focused.includes('green')) throw new Error(`LB never reached the "green" link; focus is on "${focused}"`);
            await press('rb');
            focused = await focusedText();
            if (!focused.includes('blue')) throw new Error(`RB moved to "${focused}", not "blue"`);
            await press('lb');
            await expectMore('You picked green.', () => press('a'));

            // Start opens the saved games dialog; B closes it.
            await press('start');
            await page.waitForFunction(() => document.getElementById('qv-saves')?.open === true, null, { timeout: 5000 });
            // In the dialog, X sends nothing.
            await press('x');
            await press('b');
            await page.waitForFunction(() => document.getElementById('qv-saves')?.open === false, null, { timeout: 5000 });

            await page.evaluate(() => {
                window.__padConnected = false;
                const e = new Event('gamepaddisconnected');
                Object.defineProperty(e, 'gamepad', { value: window.__pad });
                window.dispatchEvent(e);
            });
            await expectAnnouncement('Controller disconnected.');
        } finally {
            await browser.close();
        }
    });
}
