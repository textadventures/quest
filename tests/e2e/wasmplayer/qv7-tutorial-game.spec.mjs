// The tutorial game as a QV7 game in the browser (src/qv7/examples/tutorial-game): the bee's timer
// runs on the player's own clock, a dialogue page's options are links, the score and turns show in
// the status pane.
//
// What the game prints is checked against the 6.x engine by src/qv7/test/tutorial.test.ts.
//
// Run against the WasmPlayer dev server:
//   node src/WasmPlayer/dev-server.mjs
//   (cd tests/e2e && npx playwright test --project=wasmplayer qv7-tutorial-game)
import { test, expect } from '@playwright/test';

test('qv7-tutorial-game', async ({ page, baseURL }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(`${baseURL}/?url=/qv7-examples/tutorial-game.qvg`);
    await page.waitForFunction(() => window.QuestVivaTest?.engine === 'qv' && !document.getElementById('qv-start'), null, { timeout: 30000 });

    const output = page.locator('qv-output');
    const status = () => page.evaluate(() => window.QuestUI.lists().status.map((item) => item.text));
    const input = page.locator('qv-command-bar input:visible').first();
    const send = async (command) => {
        await input.fill(command);
        await input.press('Enter');
        await page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 10000 });
    };
    // From here the page's clock only moves when the test says so.
    await page.clock.install();

    await expect.poll(status).toEqual(['Score: 0', 'Turns: 0']);
    await expect(output).toContainText('Bob and a defibrillator');

    // A dialogue page: the option is a link, and the choice doesn't count as a turn.
    await send('take defibrillator');
    await send('use defibrillator');
    await expect.poll(status).toEqual(['Score: 2', 'Turns: 2']);
    await send('speak to bob');
    await output.locator('a.commandlink', { hasText: 'Ask about his heart attack' }).click();
    await page.clock.runFor(1000);
    await expect(output).toContainText('Then you showed up," he says.');
    await expect(output.locator('a.commandlink', { hasText: 'Ask something else' })).toBeVisible();
    await expect.poll(status).toEqual(['Score: 2', 'Turns: 2']);

    // The bee buzzes 20 seconds after the window is opened, and every 20 seconds after that.
    await send('south');
    await send('open window');
    await expect(output).toContainText('a bee flies into the kitchen');
    const buzzes = async () => (await output.innerText()).split('Pesky bee.').length - 1;
    await page.clock.runFor(15000);
    expect(await buzzes()).toBe(0);
    // A command in between doesn't start the count again.
    await send('x bee');
    await page.clock.runFor(6000);
    await expect.poll(buzzes).toBe(1);
    await page.clock.runFor(20000);
    await expect.poll(buzzes).toBe(2);

    // The end: the last points, scored as the game finishes, show in the status pane.
    await send('open cupboard');
    await send('take brass key');
    await send('unlock back door');
    await send('south');
    await expect(output).toContainText('with 10 points out of 10');
    await expect.poll(async () => (await status())[0]).toBe('Score: 10');
    await page.clock.runFor(60000);
    expect(await buzzes()).toBe(2);

    expect(errors).toEqual([]);
});
