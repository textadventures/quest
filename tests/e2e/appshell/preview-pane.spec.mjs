// The editor's Preview pane (#2937, docs/preview-pane-and-replay.md, step 4):
//   1. Preview opens the game in a pane beside the properties, in the player's embedded mode,
//      with the editor's light or dark setting.
//   2. The pane's Restart, and Preview clicked again, play the game as it is now, in the same frame.
//   3. Its Debugger button opens the Debugger panel, and its Replay to here replays what was
//      played on the edited game.
//   4. With the map beside the properties, it moves above them while the pane is open.
//   5. Open in new tab, from the pane's header, closes the pane and plays the game in a tab of its
//      own, as Preview does from then on (preview-target.spec.mjs tests that choice).
//   6. Close closes it, and the map goes back beside the properties.
//   7. On a narrow window the pane is a view of its own, and Back closes it. Going to another view
//      and back with Preview plays the game again.
//
// Requires both dev servers running (./dev.sh): AppShell on 5174, proxying /player to WasmPlayer.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openMap } from '../lib/open-map.mjs';
import { openPreview } from '../lib/open-preview.mjs';

test('preview-pane', async ({ baseURL }) => {
    test.setTimeout(240000);
    const browser = await chromium.launch();

    try {
        const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(`[editor] ${err.message}`));
        // The frame's errors are the page's console's too
        page.on('console', msg => { if (msg.type() === 'error') errors.push(`[console] ${msg.text()}`); });

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Preview Pane Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Preview game"]', { timeout: 30000 });

        const setDescription = async (text) => {
            await page.click('text=room');
            await page.getByRole('button', { name: /^Room$/ }).click();
            await page.locator('#richtext-description').fill(text);
            await page.keyboard.press('Tab'); // blur, which commits the edit
        };
        const waitForText = async (target, text, what) => {
            try {
                await target.waitForFunction((t) => document.querySelector('[data-qv-part="output"]')?.textContent.includes(t)
                    && document.getElementById('qv-restarting')?.classList.contains('hidden') !== false, text, { timeout: 60000 });
            } catch {
                throw new Error(`${what}: no "${text}" in ${JSON.stringify(await target.evaluate(() => document.querySelector('[data-qv-part="output"]')?.textContent ?? document.body.innerText.slice(0, 300)))}`);
            }
        };

        // The map, beside the properties
        await openMap(page);
        await page.waitForSelector('.map-dock-side', { timeout: 10000 });

        // 1: the pane
        await setDescription('The first description.');
        let frame = await openPreview(page);
        await waitForText(frame, 'The first description.', 'The pane didn\'t play the game');
        if (await page.locator('.preview-pane').count() !== 1) throw new Error('Expected one Preview pane');
        const frameUrl = new URL(frame.url());
        if (frameUrl.searchParams.get('embed') !== '1' || frameUrl.searchParams.get('source') !== 'editor') throw new Error(`The pane's frame isn't an embedded editor Preview: ${frame.url()}`);
        const editorDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
        const hostScheme = await frame.evaluate(() => document.documentElement.getAttribute('data-qv-host-scheme'));
        if (hostScheme !== (editorDark ? 'dark' : 'light')) throw new Error(`The pane's player was told ${hostScheme}, but the editor is ${editorDark ? 'dark' : 'light'}`);
        if (await frame.locator('#cmdRestart').count()) throw new Error('The pane\'s player shows its own Restart button');
        await frame.evaluate(() => { window.__paneMarker = true; });
        console.log('PASS: Preview plays the game in the pane, in embedded mode, with the editor\'s scheme');

        // 4: the map moved above the properties
        if (await page.locator('.map-dock-side').count()) throw new Error('The map is still beside the properties with the Preview pane open');
        await page.waitForSelector('.map-dock-top', { timeout: 5000 });
        if (await page.locator('.map-dock-top .map-panel-dock').count() !== 0) throw new Error('Expected no "Where the map goes" menu while the Preview pane is open');
        if (await page.locator('.map-dock-top .map-panel-close').count() !== 1) throw new Error('Expected the map to keep its close button while the Preview pane is open');
        console.log('PASS: the map moves above the properties while the pane is open, with no menu to move it');

        // 2: Restart, and Preview again, play the edited game in the same frame
        await setDescription('The second description.');
        await page.click('.preview-pane button[title="Restart"]');
        await waitForText(frame, 'The second description.', 'The pane\'s Restart didn\'t play the edited game');
        await setDescription('The third description.');
        await page.click('button[title="Preview game"]');
        await waitForText(frame, 'The third description.', 'Preview, with the pane open, didn\'t play the edited game');
        if (!(await frame.evaluate(() => window.__paneMarker === true))) throw new Error('The pane\'s frame reloaded instead of restarting in place');
        console.log('PASS: Restart, and Preview again, play the edited game in the same frame');

        // Replay to here, from the pane's header: off until something has been played, then it
        // replays it on the edited game, and marks the first turn whose output changed
        const replayButton = page.locator('.preview-pane .preview-pane-replay');
        if (!(await replayButton.isDisabled())) throw new Error('Replay to here was on before anything was played');
        const command = frame.locator('qv-command-bar input');
        for (const [n, word] of [[1, 'look'], [2, 'look']]) {
            await command.fill(word);
            await command.press('Enter');
            await frame.waitForFunction((n) => window.QuestVivaTest.replayState().steps.filter(s => !s.startsWith('tick:')).length >= n, n, { timeout: 10000 })
                .catch(async () => { throw new Error(`"${word}" wasn't recorded: ${JSON.stringify(await frame.evaluate(() => window.QuestVivaTest.replayState()))}`); });
            await frame.evaluate(() => window.WebPlayer.whenTurnOver());
        }
        await page.waitForFunction(() => !document.querySelector('.preview-pane .preview-pane-replay')?.disabled, null, { timeout: 10000 })
            .catch(async () => { throw new Error(`Replay to here stayed off after playing two commands, though the player says ${JSON.stringify(await frame.evaluate(() => window.QuestVivaTest.replayState()))}`); });
        const replayTitle = await replayButton.getAttribute('title');
        if (!replayTitle?.includes('2 steps')) throw new Error(`Replay to here's title doesn't say it replays 2 steps: ${replayTitle}`);
        await setDescription('The replayed description.');
        await replayButton.click();
        await waitForText(frame, 'The replayed description.', 'Replay to here didn\'t play the edited game');
        await frame.waitForFunction(() => { const s = window.QuestVivaTest.replayState(); return !s.replaying && s.canReplay; }, null, { timeout: 60000 });
        const replayed = await frame.evaluate(() => ({
            output: document.querySelector('[data-qv-part="output"]')?.textContent ?? '',
            notices: document.querySelectorAll('.qv-replay-notice').length,
            changedStep: window.QuestVivaTest.replayState().changedStep,
        }));
        if (!replayed.output.includes('The replayed description.') || replayed.output.includes('The third description.')) throw new Error(`Replay to here didn't replay the edited game: ${JSON.stringify(replayed.output)}`);
        if (replayed.changedStep === null || replayed.notices !== 1) throw new Error(`Replay to here didn't mark the changed turn: ${JSON.stringify(replayed)}`);
        if (!(await frame.evaluate(() => window.__paneMarker === true))) throw new Error('Replay to here reloaded the pane\'s frame');
        await setDescription('The third description.');
        console.log('PASS: the pane\'s Replay to here replays what was played on the edited game, and marks what changed');

        // A Restart clicked while the game is still starting plays the game as it is then, once
        // it's running, rather than being dropped
        await page.click('.preview-pane button[title="Close the Preview"]');
        await setDescription('The fourth description.');
        const starting = await openPreview(page);
        await page.click('.preview-pane button[title="Restart"]');
        await setDescription('The fifth description.');
        await page.click('.preview-pane button[title="Restart"]');
        await waitForText(starting, 'The fifth description.', 'A Restart while the game was starting was dropped');
        await setDescription('The third description.');
        await page.click('button[title="Preview game"]');
        await waitForText(starting, 'The third description.', 'Preview after an early Restart didn\'t restart');
        console.log('PASS: a Restart while the game is starting restarts it once it\'s running');
        frame = starting;

        // 3: the Debugger, docked below on a wide window (debugger-panel.spec.mjs has the rest)
        await page.click('.preview-pane button[title="Debugger"]');
        await page.waitForSelector('.debugger-panel #qv-debugger-tabs [data-tab="Objects"]', { timeout: 10000 });
        await page.click('.debugger-panel button[title="Close the Debugger"]');
        await page.waitForSelector('.debugger-panel', { state: 'detached', timeout: 10000 });
        console.log('PASS: the pane\'s Debugger button opens the Debugger');

        // 5: Open in new tab, from the pane's header, then from the Preview button's menu
        const [tab] = await Promise.all([ctx.waitForEvent('page'), page.click('.preview-pane button[title="Open in new tab"]')]);
        await waitForText(tab, 'The third description.', 'Open in new tab didn\'t play the game');
        if (await page.locator('.preview-pane').count()) throw new Error('The pane stayed open after Open in new tab');
        await tab.close();
        const tab2 = await openPreview(page, { mode: 'tab' });
        await waitForText(tab2, 'The third description.', 'Preview didn\'t play the game in a tab again');
        await tab2.close();
        console.log('PASS: Open in new tab, from the pane, plays the game in a tab instead, and so does Preview after it');

        // 6: Close
        const frame2 = await openPreview(page);
        await waitForText(frame2, 'The third description.', 'The pane didn\'t open again');
        await page.click('.preview-pane button[title="Close the Preview"]');
        await page.waitForSelector('.preview-pane', { state: 'detached', timeout: 5000 });
        await page.waitForSelector('.map-dock-side', { timeout: 5000 });
        if (await page.locator('.map-dock-side .map-panel-dock').count() !== 1) throw new Error('Expected the "Where the map goes" menu back once the Preview pane is closed');
        console.log('PASS: Close closes the pane, and the map goes back beside the properties');

        // 7: a narrow window
        await page.click('button[title="Map"]');  // the map would take the narrow view first
        await page.setViewportSize({ width: 600, height: 900 });
        const narrowFrame = await openPreview(page);
        await waitForText(narrowFrame, 'The third description.', 'The narrow view didn\'t play the game');
        const paneBox = await page.locator('.preview-pane').boundingBox();
        if (!paneBox || paneBox.width < 560) throw new Error(`On a narrow window the pane should fill the width: ${JSON.stringify(paneBox)}`);
        await page.click('.preview-pane button[title="Back"]');
        await page.waitForSelector('.preview-pane', { state: 'detached', timeout: 5000 });
        console.log('PASS: on a narrow window the pane is a view of its own, and Back closes it');

        // Going to another view (the map, from the ⋯ menu) takes the frame away, and Preview again
        // starts a fresh one. The game loads first: a frame taken away while it's still fetching the
        // runtime logs each cancelled fetch as an error.
        await waitForText(await openPreview(page), 'The third description.', 'The narrow view didn\'t play the game again');
        await page.click('button[title="More"]');
        await page.getByRole('menuitem', { name: 'Map' }).click();
        await page.waitForSelector('.preview-pane', { state: 'detached', timeout: 5000 });
        await page.locator('.map-panel button', { hasText: 'Back' }).click({ timeout: 10000 });
        await setDescription('The sixth description.');
        const again = await openPreview(page);
        await waitForText(again, 'The sixth description.', 'Preview after leaving the narrow Preview view didn\'t play the game');
        console.log('PASS: on a narrow window, Preview after going to another view plays the game again');

        if (errors.length) throw new Error(`Errors: ${JSON.stringify(errors)}`);
    } finally {
        await browser.close();
    }
});
