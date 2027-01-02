// A QV7 game's panes, location bar, status and links in the v2 UI (docs/qv7/README.md,
// Semantic output): Core sends what they show as data after every turn, and the host passes it
// to v2 through the same adapter calls the .NET engine makes for a 6.x game.
//
// Plays the two-keys example (src/qv7/examples/two-keys), which shows its panes: the inventory and
// places lists change after TAKE and after moving, an object's verb in a pane runs it, the compass
// moves, an {object ...} link in the text opens its verbs, and the status pane counts turns.
//
// Run against the WasmPlayer dev server:
//   node src/WasmPlayer/dev-server.mjs
//   (cd tests/e2e && npx playwright test --project=wasmplayer qv7-panes)
import { test } from '@playwright/test';
import { chromium } from 'playwright';

test('qv7-panes', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const list = (pane) => page.$$eval(`qv-pane[data-qv-pane="${pane}"] .qv-pane-item`, (items) => items.map((i) => i.textContent.trim()));
    const location = () => page.evaluate(() => document.querySelector('qv-player').location?.textContent.trim());
    // The status lines as QuestUI, the UI's contract, has them.
    const status = () => page.evaluate(() => window.QuestUI.lists().status.map((item) => item.text).join('\n'));
    const lastLine = async () => (await page.locator('qv-output').innerText()).trimEnd().split('\n').pop();
    const idle = () => page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 10000 });
    const expectEqual = (what, actual, expected) => {
        if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    };
    const until = async (what, read, expected) => {
        for (let i = 0; i < 50; i++) {
            if (JSON.stringify(await read()) === JSON.stringify(expected)) return;
            await page.waitForTimeout(100);
        }
        expectEqual(what, await read(), expected);
    };
    // Opens a link's verb menu and clicks a verb.
    async function chooseVerb(link, verb) {
        await link.click();
        await page.locator('qv-verb-menu [role="menuitem"]', { hasText: verb }).first().click({ timeout: 5000 });
        await idle();
    }
    // Expands a pane's item and clicks one of its verbs.
    async function choosePaneVerb(pane, name, verb) {
        const entry = page.locator(`qv-pane[data-qv-pane="${pane}"] li`, { hasText: name });
        await entry.locator('.qv-pane-item').click();
        await entry.locator('.qv-pane-verb', { hasText: verb }).click({ timeout: 5000 });
        await idle();
    }

    try {
        await page.goto(`${baseURL}/?url=/qv7-examples/two-keys.qvg`);
        await page.waitForFunction(() => window.QuestVivaTest?.engine === 'qv' && !document.getElementById('qv-start'), null, { timeout: 30000 });

        // At the start.
        await until('inventory at the start', () => list('inventory'), []);
        expectEqual('places and objects at the start', await list('objects'), ['red key', 'blue key']);
        expectEqual('location at the start', await location(), 'A hall');
        expectEqual('status at the start', await status(), 'Turns: 0');
        const north = page.locator('.qv-compass-button[data-qv-direction="north"]');
        if (await north.isDisabled()) throw new Error('the compass should offer north from the hall');
        if (!(await page.locator('.qv-compass-button[data-qv-direction="south"]').isDisabled())) throw new Error('the compass shouldn\'t offer south from the hall');

        // TAKE moves the key from places and objects to the inventory, and the turn counts.
        const input = page.locator('qv-command-bar input:visible').first();
        await input.fill('take red key');
        await input.press('Enter');
        await idle();
        await until('inventory after TAKE', () => list('inventory'), ['red key']);
        expectEqual('places and objects after TAKE', await list('objects'), ['blue key']);
        expectEqual('status after TAKE', await status(), 'Turns: 1');

        // An object's verb in a pane runs it: Take, from the blue key's buttons.
        await choosePaneVerb('objects', 'blue key', 'Take');
        expectEqual('after choosing Take', await lastLine(), 'You pick it up.');
        await until('inventory after choosing Take', () => list('inventory'), ['red key', 'blue key']);
        // A held object's verbs are its inventory verbs.
        await choosePaneVerb('inventory', 'red key', 'Look at');
        expectEqual('after choosing Look at', await lastLine(), 'A small key, painted red.');

        // The {object door} link in the room description opens the door's verbs.
        await chooseVerb(page.locator('qv-output a.elementmenu', { hasText: 'door' }).first(), 'Look at');
        expectEqual('after the door link\'s Look at', await lastLine(), "A heavy door. It's locked.");

        // The compass moves: once the door's unlocked, north goes to the study.
        await input.fill('unlock door with blue key');
        await input.press('Enter');
        await idle();
        await page.locator('.qv-compass-button[data-qv-direction="north"]').click();
        await idle();
        await until('location after north', location, 'A study');
        expectEqual('places and objects in the study', await list('objects'), []);
        expectEqual('inventory in the study', await list('inventory'), ['red key', 'blue key']);
        if (!(await page.locator('.qv-compass-button[data-qv-direction="north"]').isDisabled())) throw new Error('the compass shouldn\'t offer north from the study');
        if (await page.locator('.qv-compass-button[data-qv-direction="south"]').isDisabled()) throw new Error('the compass should offer south from the study');

        if (errors.length) throw new Error(`page errors: ${errors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
