// Playing with a game controller (#3044, wwwroot/gamepad.js), on both the legacy and the v2 UI.
// Playwright can't plug in a real controller, so navigator.getGamepads returns a fake one whose
// buttons the test presses, and the test fires gamepadconnected itself.
//
// Checks that the d-pad moves (with a trigger held for up and down), that two arrows together or
// rolled onto a corner go diagonally, as does the stick pushed to a corner, that a quick tap of
// one arrow beside a diagonal exit still goes straight, that a direction the room has no exit for
// is said and not sent, that X and Y send look and inventory, that Back reads the last
// output again, that any button continues a wait, that the shoulder buttons move between a menu's
// links and A picks one, and that Start opens the controller menu, whose guide names the buttons
// as the controller does (a PlayStation controller on legacy, an Xbox one on v2) and whose Saved
// games button opens the saved games dialog.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
//
// Run: npx playwright test --project=wasmplayer gamepad

import { test } from '@playwright/test';
import { chromium } from 'playwright';

const GAME = '/e2e-fixtures/gamepad-test.aslx';
const BUTTON = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };

// Ids as Chrome gives them, and the names the guide should use for A and Start.
const CONTROLLERS = {
    legacy: { id: 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', a: '✕ Cross', start: 'Options' },
    v2: { id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', a: 'A', start: 'Menu' },
};

for (const ui of ['legacy', 'v2']) {
    test(`gamepad (${ui})`, async ({ baseURL }) => {
        const controller = CONTROLLERS[ui];
        const browser = await chromium.launch();
        const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
        try {
            await page.addInitScript((id) => {
                const pad = {
                    id, index: 0, connected: true, mapping: 'standard', timestamp: 0,
                    axes: [0, 0, 0, 0],
                    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
                };
                window.__pad = pad;
                // As in a browser, the page sees no controller until one has been used on it.
                navigator.getGamepads = () => [window.__padConnected ? pad : null, null, null, null];
            }, controller.id);
            // The legacy UI puts focus back in #txtCommand a little after a turn's output appears,
            // from setPanelHeight()'s 100ms timer among others (see legacy-panes-keyboard.spec.mjs),
            // which would take it from a link the controller had just moved to. This counts the
            // setPanelHeight() calls whose timer hasn't fired yet.
            await page.addInitScript(() => {
                let setPanelHeight;
                window.__pendingPanelHeights = 0;
                Object.defineProperty(window, 'setPanelHeight', {
                    configurable: true,
                    get: () => setPanelHeight,
                    set: fn => {
                        setPanelHeight = function (...args) {
                            window.__pendingPanelHeights++;
                            const result = fn.apply(this, args);
                            setTimeout(() => window.__pendingPanelHeights--, 100);
                            return result;
                        };
                    },
                });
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
            await expectAnnouncement(`Controller connected. Press ${controller.start} for the controller menu.`);

            // D-pad up is north.
            await expectMore('You are in the kitchen.', () => press('up'));
            // There's no way east from the kitchen, so d-pad right says so, and sends nothing. Had
            // it sent "east", the game's reply would come before the next move's.
            await press('right');
            await expectAnnouncement("You can't go east.");
            if (!(await page.locator('#qv-controller-toast').isVisible())) throw new Error('No note on screen for "east"');
            await expectMore('You are in the hall.', () => press('down'));
            if (await page.getByText("You can't go there.").count() > 0) {
                throw new Error('D-pad right sent "east" though the kitchen has no exit that way');
            }
            const output = page.locator(ui === 'legacy' ? '#divOutput' : 'qv-output');
            if (await output.getByText("You can't go east.").count() > 0) {
                throw new Error('The no-exit note went into the transcript');
            }

            // Diagonals: up and right together go northeast, and back with down and left.
            const pressTogether = async (...names) => {
                await page.evaluate((indexes) => {
                    for (const i of indexes) window.__pad.buttons[i] = { pressed: true, touched: true, value: 1 };
                }, names.map(n => BUTTON[n]));
                await frames();
                await page.evaluate((indexes) => {
                    for (const i of indexes) window.__pad.buttons[i] = { pressed: false, touched: false, value: 0 };
                }, names.map(n => BUTTON[n]));
                await frames();
            };
            await expectMore('You are in the garden.', () => pressTogether('up', 'right'));
            await expectMore('You are in the hall.', () => pressTogether('down', 'left'));
            // Rolling a thumb onto the corner: up a moment before right still goes northeast.
            // One frame apart: gamepad.js's poll runs before this frame callback, so it has seen up
            // alone, and sees right join it on the next frame.
            await expectMore('You are in the garden.', async () => {
                await page.evaluate(([up, right]) => new Promise(resolve => {
                    window.__pad.buttons[up] = { pressed: true, touched: true, value: 1 };
                    requestAnimationFrame(() => {
                        window.__pad.buttons[right] = { pressed: true, touched: true, value: 1 };
                        resolve();
                    });
                }), [BUTTON.up, BUTTON.right]);
                await frames();
                await hold('up', false);
                await hold('right', false);
            });
            await expectMore('You are in the hall.', () => pressTogether('down', 'left'));
            // In the hall, up is beside the northeast exit, so it waits for a second arrow, but a
            // quick tap still goes north.
            await expectMore('You are in the kitchen.', () => press('up'));
            await expectMore('You are in the hall.', () => press('down'));
            // The stick pushed to a corner goes diagonally, once it has settled there.
            const stick = (x, y) => page.evaluate(([x, y]) => { window.__pad.axes = [x, y, 0, 0]; }, [x, y]);
            await expectMore('You are in the garden.', async () => {
                await stick(0.75, -0.75);
                await page.waitForTimeout(150);
                await stick(0, 0);
                await frames();
            });
            await expectMore('You are in the hall.', async () => {
                await stick(-0.75, 0.75);
                await page.waitForTimeout(150);
                await stick(0, 0);
                await frames();
            });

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
            if (ui === 'legacy') {
                await page.waitForFunction(() => window.__pendingPanelHeights === 0
                    && !!window.$('#txtCommand').data('inview')
                    && !window.$('html,body').is(':animated'), null, { timeout: 15000 });
            }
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
            const hallsBefore = await page.getByText('You are in the hall.').count();

            const dialogOpen = (id, open) => page.waitForFunction(
                ([id, open]) => document.getElementById(id)?.open === open, [id, open], { timeout: 5000 });

            // Start opens the controller menu, on its first button, Saved games. RB moves on to
            // Controller buttons, and A opens the guide on its first row.
            await press('start');
            await dialogOpen('qv-controller-menu', true);
            focused = await focusedText();
            if (focused !== 'Saved games') throw new Error(`The menu opened on "${focused}", not "Saved games"`);
            await press('rb');
            await press('a');
            await dialogOpen('qv-controller-help', true);
            const rows = await page.locator('#qv-controller-help-list li').allTextContents();
            if (rows.length !== 11) throw new Error(`Expected 11 rows in the guide, got ${rows.length}`);
            focused = await focusedText();
            if (!focused.includes('Go north, south, west or east')) throw new Error(`The guide opened on "${focused}"`);
            // The shoulder buttons step through the rows, named as this controller names its buttons.
            await press('rb');
            await press('rb');
            await press('rb');
            await press('rb');
            focused = await focusedText();
            if (!focused.startsWith(controller.a) || !focused.includes("Use the link or button you're on")) {
                throw new Error(`Expected the row for ${controller.a}, got "${focused}"`);
            }
            if (!rows.some(r => r.startsWith(controller.start) && r.includes('Open the controller menu'))) {
                throw new Error(`No row for ${controller.start}: ${JSON.stringify(rows)}`);
            }
            // B closes the guide, back to the menu.
            await press('b');
            await dialogOpen('qv-controller-help', false);
            await dialogOpen('qv-controller-menu', true);
            // LB goes back to Saved games, and A opens the saved games dialog in place of the menu.
            await press('lb');
            await press('a');
            await dialogOpen('qv-saves', true);
            await dialogOpen('qv-controller-menu', false);
            // In the dialog, X sends nothing, and Start doesn't open the menu over it.
            await press('x');
            await press('start');
            if (await page.evaluate(() => document.getElementById('qv-controller-menu').open)) {
                throw new Error('Start opened the controller menu over the saved games dialog');
            }
            await press('b');
            await dialogOpen('qv-saves', false);
            // Start opens the menu and closes it again.
            await press('start');
            await dialogOpen('qv-controller-menu', true);
            await press('start');
            await dialogOpen('qv-controller-menu', false);
            if (await page.getByText('You are in the hall.').count() !== hallsBefore) {
                throw new Error('A button in a dialog sent a command to the game');
            }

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
