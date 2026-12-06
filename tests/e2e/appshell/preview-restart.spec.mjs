// The Preview's Restart button plays the game as it is in the editor now, not as it was when the
// Preview opened (docs/preview-pane-and-replay.md, step 2): the player asks the editor for the game
// ('game-request') and the editor sends it again. The Preview tab doesn't reload.
//
// Requires both dev servers running (./dev.sh): AppShell on 5174, proxying /player to WasmPlayer,
// so BroadcastChannel (same-origin only) reaches the Preview tab.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openPreview } from '../lib/open-preview.mjs';

test('preview-restart', async ({ baseURL }) => {
    const browser = await chromium.launch();

    try {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
        const page = await ctx.newPage();
        page.on('pageerror', err => console.log('[editor pageerror]', err.message));

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Preview Restart Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Preview game"]', { timeout: 30000 });

        const setDescription = async (text) => {
            await page.click('text=room');
            await page.getByRole('button', { name: /^Room$/ }).click();
            await page.locator('#richtext-description').fill(text);
            await page.keyboard.press('Tab'); // blur, which commits the edit
        };
        await setDescription('The first description.');

        // In a tab of its own, which has its own Restart button and outlives the editor tab
        const preview = await openPreview(page, { mode: 'tab' });
        const previewErrors = [];
        preview.on('pageerror', err => previewErrors.push(err.message));
        preview.on('console', msg => { if (msg.type() === 'error' || msg.type() === 'warning') previewErrors.push(msg.text()); });
        const output = () => preview.evaluate(() => document.querySelector('[data-qv-part="output"]')?.textContent ?? '');
        await preview.waitForFunction(() => document.querySelector('[data-qv-part="output"]')?.textContent.includes('The first description.'),
            null, { timeout: 60000 });
        await preview.evaluate(() => { window.__previewRestartMarker = true; });
        console.log('PASS: the Preview shows the first description');

        // Clicks Restart and waits until the restarted game shows the second description, and
        // says how long that took. A restart clears the output, which takes the marker with it,
        // so the old game's output can't pass for the new one's.
        const restart = async () => {
            const marked = await preview.evaluate(() => {
                const outputEl = document.querySelector('[data-qv-part="output"]');
                outputEl?.insertAdjacentHTML('beforeend', '<span id="e2e-before-restart"></span>');
                return !!outputEl;
            });
            if (!marked) throw new Error('The Preview has no output to mark before Restart');
            const started = Date.now();
            await preview.locator('#cmdRestart').click();
            await preview.waitForFunction(() => !document.getElementById('e2e-before-restart')
                && document.getElementById('qv-restarting')?.classList.contains('hidden')
                && document.querySelector('[data-qv-part="output"]')?.textContent.includes('The second description.'),
            null, { timeout: 20000 });
            return Date.now() - started;
        };

        await setDescription('The second description.');
        let answered;
        try {
            answered = await restart();
        } catch {
            throw new Error(`Restart didn't pick up the edit. Output: ${JSON.stringify(await output())}`);
        }
        if ((await output()).includes('The first description.')) throw new Error(`The old description is still shown after Restart: ${JSON.stringify(await output())}`);
        if (!(await preview.evaluate(() => window.__previewRestartMarker === true))) throw new Error('The Preview tab reloaded instead of restarting in place');
        if (previewErrors.length) throw new Error(`Preview errors or warnings: ${JSON.stringify(previewErrors)}`);
        console.log('PASS: Restart in the Preview plays the edited game, without reloading the tab');

        // The editor tab goes away (here, it navigates): it tells the Preview, whose Restart then
        // plays the game it has straight away, without waiting for an answer. Had it waited, it
        // would give up after wasm-player.js's GAME_REQUEST_TIMEOUT_MS and warn, which
        // previewErrors catches. The time is compared with the restart the editor answered, in the
        // same tab, rather than a fixed limit: restarting re-runs the game's startup, which on a
        // busy CI runner alone takes over 4s. A wait adds the whole timeout; the limit allows
        // all but a second of it, for a slower second restart.
        const GAME_REQUEST_TIMEOUT_MS = 5000;
        await page.goto(`${baseURL}/open`);
        let took;
        try {
            took = await restart();
        } catch {
            throw new Error(`Restart after the editor tab went away didn't play the game. Output: ${JSON.stringify(await output())}`);
        }
        if (took > answered + GAME_REQUEST_TIMEOUT_MS - 1000) {
            throw new Error(`Restart took ${took}ms after the editor tab went away, against ${answered}ms while the editor answered, as if it waited for an answer`);
        }
        if (previewErrors.length) throw new Error(`Preview errors or warnings: ${JSON.stringify(previewErrors)}`);
        console.log('PASS: after the editor tab goes away, Restart plays the game the Preview has, straight away');
    } finally {
        await browser.close();
    }
});
