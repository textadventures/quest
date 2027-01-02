// Core's Ask and ShowMenu functions draw their options as numbered links in the game's own text,
// and take a typed answer as the next command. Only the option's number used to count: typing
// "yes" to RESTART's "Are you sure?" was silently swallowed, as was anything else, while the menu
// was up. Now an option's text answers it too, and anything else gets a hint.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

test('menu-text-answer', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        page.on('pageerror', err => console.log('[pageerror]', err.message));

        async function sendCommand(command) {
            await page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 20000 });
            await page.fill('#txtCommand', command);
            await page.press('#txtCommand', 'Enter');
            await page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 20000 });
        }

        const outputText = () => page.$eval('#divOutput', el => el.innerText);

        await page.goto(`${baseURL}/?url=/examples/simple.aslx`);
        await page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 30000 });

        await sendCommand('restart');
        let before = (await outputText()).length;
        if (!(await outputText()).includes('Are you sure you want to restart the game?')) {
            throw new Error('RESTART did not ask for confirmation');
        }

        // Neither option: the menu stays up and says so.
        await sendCommand('look');
        let added = (await outputText()).slice(before);
        if (!added.includes('Please choose one of the options above.')) {
            throw new Error(`Expected a hint after "look", got:\n${added}`);
        }
        if (added.includes('You are in')) {
            throw new Error(`"look" ran as a command while the menu was up:\n${added}`);
        }

        // An option's text answers it. "No" leaves the game running, so commands work again.
        await sendCommand('no');
        before = (await outputText()).length;
        await sendCommand('look');
        added = (await outputText()).slice(before);
        if (!added.includes('You are in')) {
            throw new Error(`Expected "no" to close the menu and "look" to run, got:\n${added}`);
        }
    } finally {
        await browser.close();
    }
});
