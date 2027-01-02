// The editor's walkthrough Play and Record buttons start the game with a fixed random seed (#2673),
// so a walkthrough through something random replays the same way every time, and the same way
// `qv walkthrough` runs it: the walkthrough's own Random seed if it has one, or else the default.
// Plain Preview keeps a random seed.
//
// Each run asks the game for a random number once the walkthrough's steps have run: two Plays and a
// Record must agree, and two Previews must not (the chance of a clash is one in a million).
//
// Requires both dev servers running (./dev.sh): AppShell on 5174 (proxies /player to WasmPlayer
// on 5175, so BroadcastChannel — same-origin only — actually works between the two tabs).
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openPreview } from '../lib/open-preview.mjs';

test('walkthrough-seed', async ({ baseURL }) => {
    const baseUrl = baseURL;
    const RANDOM_EXPRESSION = 'GetRandomInt(1, 1000000)';

    const browser = await chromium.launch();

    // Opens the Preview pane that clicking `button` starts, waits until `ready` says the game has got to
    // the point to sample, and returns the game's random seed and a random number from the game.
    async function sampleRun(ctx, page, button, ready) {
        const errors = [];
        const onError = err => errors.push(err.message);
        page.on('pageerror', onError);
        const player = await openPreview(page, { clickPreview: () => button.click() });
        await player.waitForSelector('qv-command-bar input, #txtCommandDiv', { state: 'visible', timeout: 30000 });
        await player.waitForFunction(ready, null, { timeout: 30000 });
        const value = await player.evaluate(expr => window.QuestVivaTest.evaluate(expr), RANDOM_EXPRESSION);
        const seed = await player.evaluate(() => window.QuestVivaTest.seed());
        // Closed, so the next one starts afresh: Preview again would restart this one, which keeps its seed
        await page.click('.preview-pane button[title="Close the Preview"]');
        await page.waitForSelector('.preview-pane', { state: 'detached' });
        page.off('pageerror', onError);
        if (errors.length) throw new Error(`Player errors: ${JSON.stringify(errors)}`);
        return { seed, value: String(value) };
    }

    // Replay to here can start from a walkthrough only once its Play has run every step. (The banner
    // being hidden wouldn't do: it's hidden in the page's markup until the walkthrough starts.)
    const playFinished = () => window.QuestVivaTest?.replayState().canReplay === true;
    const recording = () => document.getElementById('qv-recording-status')?.textContent?.startsWith('Recording') ?? false;

    try {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
        const page = await ctx.newPage();
        page.on('pageerror', err => console.log('[pageerror]', err.message));

        await page.goto(`${baseUrl}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Walkthrough Seed Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Preview game"]', { timeout: 30000 });
        await page.waitForSelector('.save-chip-saved', { timeout: 10000 });
        console.log('PASS: local draft created');

        const tree = page.locator('.overflow-y-auto.p-1.text-xs');
        await tree.getByText('Advanced', { exact: true }).click();
        await page.getByRole('button', { name: '+ Add Walkthrough', exact: true }).click();
        await page.fill('#element-name', 'seedtest');
        await page.getByRole('button', { name: 'Add Walkthrough', exact: true }).click();
        await tree.getByText('seedtest', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });

        const stepInput = page.locator('input[data-staging]').last();
        await stepInput.fill('look');
        await stepInput.press('Enter');
        const play = page.getByRole('button', { name: /Play/ }).and(page.locator(':not([disabled])')).first();
        await play.waitFor({ state: 'visible', timeout: 5000 });
        await page.waitForSelector('.save-chip-saved', { timeout: 10000 });
        console.log('PASS: walkthrough "seedtest" created with one step');

        const play1 = await sampleRun(ctx, page, play, playFinished);
        const play2 = await sampleRun(ctx, page, play, playFinished);
        if (play1.seed !== 1234) throw new Error(`Play didn't use the default seed, 1234: ${play1.seed}`);
        if (play1.value !== play2.value) throw new Error(`Two Plays gave different random numbers: ${play1.value} vs ${play2.value}`);
        console.log(`PASS: two Plays give the same random number (${play1.value})`);

        const record = page.getByRole('button', { name: /Record/ }).first();
        const recorded = await sampleRun(ctx, page, record, recording);
        if (recorded.value !== play1.value) throw new Error(`Record gave a different random number from Play: ${recorded.value} vs ${play1.value}`);
        console.log('PASS: Record gives the same random number as Play');

        // The walkthrough's own Random seed setting: Play and Record use it, and clearing it goes back
        // to the default seed.
        const seedField = page.locator('input[type="number"]').first();
        await seedField.fill('99');
        await seedField.press('Enter');
        await seedField.blur();
        const seeded1 = await sampleRun(ctx, page, play, playFinished);
        const seeded2 = await sampleRun(ctx, page, play, playFinished);
        if (seeded1.seed !== 99) throw new Error(`Play didn't use the walkthrough's seed: ${seeded1.seed}`);
        if (seeded1.value === play1.value) throw new Error(`Seed 99 gave the same random number as the default seed (${play1.value})`);
        if (seeded1.value !== seeded2.value) throw new Error(`Two Plays with seed 99 differed: ${seeded1.value} vs ${seeded2.value}`);
        const seededRecord = await sampleRun(ctx, page, record, recording);
        if (seededRecord.value !== seeded1.value) throw new Error(`Record with seed 99 differed from Play: ${seededRecord.value} vs ${seeded1.value}`);
        console.log(`PASS: Play and Record use the walkthrough's own seed (${seeded1.value})`);

        await seedField.fill('');
        await seedField.press('Enter');
        await seedField.blur();
        const cleared = await sampleRun(ctx, page, play, playFinished);
        if (cleared.value !== play1.value) throw new Error(`Clearing the seed didn't go back to the default: ${cleared.value} vs ${play1.value}`);
        console.log('PASS: clearing the seed goes back to the default seed');

        // Pasting several lines into the add-step box - such as the steps from a player's bug report -
        // adds each line as a step of its own.
        await stepInput.evaluate(input => {
            const clipboardData = new DataTransfer();
            clipboardData.setData('text/plain', 'inventory\r\n\r\nwait  \nlook\n');
            input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
        });
        for (const step of ['inventory', 'wait']) {
            await page.getByText(step, { exact: true }).first().waitFor({ state: 'visible', timeout: 5000 });
        }
        if (await stepInput.inputValue() !== '') throw new Error('The pasted lines were left in the add-step box');
        console.log('PASS: a multi-line paste adds one step per line');

        const preview = page.locator('button[title="Preview game"]');
        const preview1 = await sampleRun(ctx, page, preview, () => true);
        const preview2 = await sampleRun(ctx, page, preview, () => true);
        if (preview1.value === preview2.value) throw new Error(`Two Previews gave the same random number (${preview1.value}), so Preview looks seeded`);
        console.log('PASS: Preview stays unseeded');

        // In the Preview pane, a plain Preview after a walkthrough's Play loads a fresh frame, rather
        // than restarting with the walkthrough's seed
        const played = await openPreview(page, { clickPreview: () => play.click() });
        await played.waitForFunction(playFinished, null, { timeout: 30000 });
        const plain = await openPreview(page, { clickPreview: () => preview.click() });
        if (plain === played) throw new Error('Preview after a walkthrough\'s Play restarted its frame');
        await plain.waitForSelector('qv-command-bar input', { state: 'visible', timeout: 30000 });
        const plainSeed = await plain.evaluate(() => window.QuestVivaTest.seed());
        if (plainSeed === 1234) throw new Error('Preview after a walkthrough\'s Play kept the walkthrough\'s seed');
        console.log('PASS: Preview after a walkthrough\'s Play loads a fresh, unseeded game');

        // Closing the pane while recording keeps the steps recorded so far
        const recorder = await openPreview(page, { clickPreview: () => record.click() });
        // Recording, once the walkthrough's existing steps have replayed: the banner is showing
        await recorder.waitForFunction(() => !document.getElementById('qv-recording')?.classList.contains('hidden')
            && document.getElementById('qv-recording-status')?.textContent === 'Recording — 0 steps', null, { timeout: 30000 });
        const command = recorder.locator('qv-command-bar input');
        await command.fill('xyzzy');
        await command.press('Enter');
        // The step is recorded once its turn is over
        await recorder.waitForFunction(() => document.getElementById('qv-recording-status')?.textContent === 'Recording — 1 step', null, { timeout: 10000 })
            .catch(async () => { throw new Error(`The recorded step wasn't counted: ${await recorder.evaluate(() => document.getElementById('qv-recording-status')?.textContent)}, output ${JSON.stringify(await recorder.evaluate(() => document.querySelector('[data-qv-part="output"]')?.textContent.slice(-200)))}`); });
        await page.click('.preview-pane button[title="Close the Preview"]');
        await page.getByText('xyzzy', { exact: true }).first().waitFor({ state: 'visible', timeout: 10000 })
            .catch(() => { throw new Error('Closing the Preview pane while recording lost the recorded step'); });
        console.log('PASS: closing the pane while recording keeps the recorded steps');

        console.log('PASS: all checks passed');
    } catch (err) {
        console.error('FAIL:', err.message);
        throw err;
    } finally {
        await browser.close();
    }
});
