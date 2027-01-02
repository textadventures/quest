// Open in new tab from the Preview pane's header carries on from where the pane's game is (#3401):
//   1. The tab replays what was played in the pane, with the same random numbers, so it's in the
//      same room with the same state, with a pause in the game's start.
//   2. The tab's own Replay to here then works, with the pane's steps in its record.
//
// Requires both dev servers running (./dev.sh): AppShell on 5174, proxying /player to WasmPlayer.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openPreview } from '../lib/open-preview.mjs';

test('preview-pane-to-tab', async ({ baseURL }) => {
    test.setTimeout(180000);
    const browser = await chromium.launch();

    // Paste rather than fill()/type(): see code-view.spec.mjs for why neither works on CodeMirror.
    const selectAllKey = process.platform === 'darwin' ? 'Meta+A' : 'Control+A';
    const pasteKey = process.platform === 'darwin' ? 'Meta+V' : 'Control+V';

    try {
        const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
        await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(`[editor] ${err.message}`));
        page.on('console', msg => { if (msg.type() === 'error') errors.push(`[console] ${msg.text()}`); });

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Preview Pane To Tab Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Preview game"]', { timeout: 30000 });

        // A second room north of the first, and a random number picked when the game starts, so
        // the tab has to replay the move, with the pane's seed, to match. And a pause in the start,
        // whose end is a step of its own.
        await page.click('button[title="Raw XML code view"]');
        await page.waitForSelector('.cm-editor', { timeout: 5000 });
        const xml = await page.locator('.cm-content').first().innerText();
        if (!xml.includes('<object name="room">') || !xml.includes('</game>')) throw new Error(`Unexpected new game XML: ${xml}`);
        const edited = xml
            .replace('</game>', '<start type="script">game.luck = GetRandomInt(1, 1000000)\nmsg ("Before the pause.")\nrequest (Pause, "1500")\nmsg ("After the pause.")</start>\n</game>')
            .replace('<object name="room">', '<object name="room">\n<exit alias="north" to="hall"><inherit name="northdirection" /></exit>')
            .replace('</asl>', '<object name="hall"><inherit name="editor_room" /><description>You are in the hall.</description></object>\n</asl>');
        const cm = page.locator('.cm-editor .cm-content').first();
        await cm.click();
        await page.keyboard.press(selectAllKey);
        await page.evaluate(t => navigator.clipboard.writeText(t), edited);
        await page.keyboard.press(pasteKey);
        // The panel learns about edits when the editor loses focus, and Preview applies them
        await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
        await page.waitForSelector('[data-testid="code-view-not-applied"]', { timeout: 5000 });

        const where = (target) => target.evaluate(async () => ({
            room: await window.QuestVivaTest.evaluate('player.parent.name'),
            luck: await window.QuestVivaTest.evaluate('game.luck'),
        }));
        const waitForReplayed = async (target, what) => {
            try {
                await target.waitForFunction(() => {
                    const s = window.QuestVivaTest?.replayState();
                    return s && !s.replaying && s.canReplay && document.getElementById('qv-restarting')?.classList.contains('hidden') !== false;
                }, null, { timeout: 60000 });
            } catch {
                throw new Error(`${what}: ${JSON.stringify(await target.evaluate(() => window.QuestVivaTest?.replayState() ?? null))}`);
            }
        };

        // Play in the pane
        const frame = await openPreview(page);
        // Once the game has started, so its opening text isn't taken as part of the first command's
        await frame.waitForFunction(() => document.querySelector('[data-qv-part="output"]')?.textContent.includes('After the pause.')
            && document.querySelector('qv-command-bar input'), null, { timeout: 60000 });
        const command = frame.locator('qv-command-bar input');
        for (const word of ['north', 'look']) {
            // Count the steps added since the command was sent, not all of them: the end of the
            // start's pause is a step too, recorded before any command, so a total would be reached
            // before the command was recorded.
            const before = await frame.evaluate(() => window.QuestVivaTest.replayState().steps.filter(s => !s.startsWith('tick:')).length);
            await command.fill(word);
            await command.press('Enter');
            await frame.waitForFunction((before) => window.QuestVivaTest.replayState().steps.filter(s => !s.startsWith('tick:')).length > before, before, { timeout: 10000 })
                .catch(async () => { throw new Error(`"${word}" wasn't recorded: ${JSON.stringify(await frame.evaluate(() => window.QuestVivaTest.replayState()))}`); });
            await frame.evaluate(() => window.WebPlayer.whenTurnOver());
        }
        const inPane = await where(frame);
        if (inPane.room !== 'hall') throw new Error(`"north" didn't move the player in the pane: ${JSON.stringify(inPane)}`);
        const paneSteps = (await frame.evaluate(() => window.QuestVivaTest.replayState().steps)).filter(s => !s.startsWith('tick:'));

        // 1: Open in new tab carries on from there
        const [tab] = await Promise.all([ctx.waitForEvent('page'), page.click('.preview-pane button[title="Open in new tab"]')]);
        tab.on('pageerror', err => errors.push(`[tab] ${err.message}`));
        await waitForReplayed(tab, 'The tab didn\'t finish replaying the pane\'s game');
        const inTab = await where(tab);
        if (JSON.stringify(inTab) !== JSON.stringify(inPane)) throw new Error(`The tab isn't where the pane was: pane ${JSON.stringify(inPane)}, tab ${JSON.stringify(inTab)}`);
        const tabState = await tab.evaluate(() => window.QuestVivaTest.replayState());
        const tabSteps = tabState.steps.filter(s => !s.startsWith('tick:'));
        if (JSON.stringify(tabSteps) !== JSON.stringify(paneSteps)) throw new Error(`The tab's record isn't the pane's: pane ${JSON.stringify(paneSteps)}, tab ${JSON.stringify(tabSteps)}`);
        if (!tabState.steps.includes('pause:')) throw new Error(`The pane's record has no end of the start's pause: ${JSON.stringify(tabState.steps)}`);
        if (tabState.changedStep !== null || await tab.locator('.qv-replay-notice').count()) throw new Error(`The tab marked a changed step, though nothing was edited: ${JSON.stringify(tabState)}`);
        if (await page.locator('.preview-pane').count()) throw new Error('The pane stayed open after Open in new tab');
        console.log('PASS: Open in new tab from the pane replays the pane\'s game, to the same room and random numbers');

        // 2: the tab's Replay to here
        // A replay starts the game again with a fresh copy of the UI, so the output is a new element
        await tab.evaluate(() => { window.__outputBeforeReplay = document.querySelector('[data-qv-part="output"]'); });
        await tab.click('#cmdReplay');
        await tab.waitForFunction(() => document.querySelector('[data-qv-part="output"]') !== window.__outputBeforeReplay, null, { timeout: 30000 })
            .catch(() => { throw new Error('The tab\'s Replay to here didn\'t start the game again'); });
        await waitForReplayed(tab, 'The tab\'s Replay to here didn\'t finish');
        const afterReplay = await where(tab);
        if (JSON.stringify(afterReplay) !== JSON.stringify(inPane)) throw new Error(`The tab's Replay to here didn't get back to the same place: ${JSON.stringify(afterReplay)}`);
        if (await tab.locator('.qv-replay-notice').count()) throw new Error('The tab\'s Replay to here marked a changed step, though nothing was edited');
        console.log('PASS: the tab\'s own Replay to here replays the same steps');
        await tab.close();

        if (errors.length) throw new Error(`Errors: ${JSON.stringify(errors)}`);
    } finally {
        await browser.close();
    }
});
