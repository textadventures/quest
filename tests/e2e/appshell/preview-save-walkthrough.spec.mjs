// The Preview pane's Save as walkthrough, and Replay to here after a walkthrough's Play (#3320):
//   1. Save as walkthrough makes a walkthrough of what was played in the pane, with the pane's
//      random seed and the clock's ticks, so its Play gets to the same place, timer included.
//   2. After a walkthrough's Play that ran to the end, what's played next is saved as a
//      sub-walkthrough of it, with only those steps, and Replay to here plays the walkthrough
//      again and then those steps.
//
// Requires both dev servers running (./dev.sh): AppShell on 5174, proxying /player to WasmPlayer.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openPreview } from '../lib/open-preview.mjs';

test('preview-save-walkthrough', async ({ baseURL }) => {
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
        await page.fill('input[placeholder="Game name"]', `Preview Save Walkthrough Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Preview game"]', { timeout: 30000 });

        // A hall north of the first room, a random number picked when the game starts, and a
        // button whose timer goes off 3 seconds later: only a walkthrough with the pane's seed and
        // its ticks gets to the same place.
        await page.click('button[title="Raw XML code view"]');
        await page.waitForSelector('.cm-editor', { timeout: 5000 });
        const xml = await page.locator('.cm-content').first().innerText();
        if (!xml.includes('<object name="room">') || !xml.includes('</game>')) throw new Error(`Unexpected new game XML: ${xml}`);
        const edited = xml
            .replace('</game>', '<start type="script">game.luck = GetRandomInt(1, 1000000)</start>\n</game>')
            .replace('<object name="room">', '<object name="room">\n<exit alias="north" to="hall"><inherit name="northdirection" /></exit>')
            .replace('</asl>', [
                '<object name="hall"><inherit name="editor_room" /><description>You are in the hall.</description>',
                '<exit alias="south" to="room"><inherit name="southdirection" /></exit></object>',
                '<command name="pushbutton"><pattern>push button</pattern><script>msg ("Click.")\nSetTimeout (3) {\ngame.bang = true\nmsg ("Bang!")\n}</script></command>',
                '</asl>',
            ].join('\n'));
        const cm = page.locator('.cm-editor .cm-content').first();
        await cm.click();
        await page.keyboard.press(selectAllKey);
        await page.evaluate(t => navigator.clipboard.writeText(t), edited);
        await page.keyboard.press(pasteKey);
        await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
        await page.waitForSelector('[data-testid="code-view-not-applied"]', { timeout: 5000 });

        const where = (frame) => frame.evaluate(async () => ({
            room: await window.QuestVivaTest.evaluate('player.parent.name'),
            luck: await window.QuestVivaTest.evaluate('game.luck'),
            bang: await window.QuestVivaTest.evaluate('GetBoolean(game, "bang")'),
        }));
        const waitForBang = async (frame, what) => {
            for (let i = 0; i < 100; i++) {
                // The engine gives its values as strings. A frame that's still starting has no game yet.
                if ((await where(frame).catch(() => null))?.bang === 'True') return;
                await new Promise(resolve => setTimeout(resolve, 100));
            }
            throw new Error(`${what}: the button's timer didn't go off`);
        };
        const waitForGame = (frame) => frame.waitForFunction(() => document.querySelector('qv-command-bar input')
            && document.getElementById('qv-recording')?.classList.contains('hidden') !== false
            && window.QuestVivaTest?.replayState().replaying === false, null, { timeout: 60000 });
        const inputs = (frame) => frame.evaluate(() => window.QuestVivaTest.replayState().steps.filter(s => !s.startsWith('tick:')));
        const send = async (frame, word) => {
            const before = (await inputs(frame)).length;
            const command = frame.locator('qv-command-bar input');
            await command.fill(word);
            await command.press('Enter');
            await frame.waitForFunction((before) => window.QuestVivaTest.replayState().steps.filter(s => !s.startsWith('tick:')).length > before, before, { timeout: 10000 })
                .catch(async () => { throw new Error(`"${word}" wasn't recorded: ${JSON.stringify(await frame.evaluate(() => window.QuestVivaTest.replayState()))}`); });
            await frame.evaluate(() => window.WebPlayer.whenTurnOver());
        };
        // The game as Code View has it, with the walkthrough called name (and those inside it)
        const codeViewOpen = async () => await page.locator('.cm-editor').count() > 0;
        const walkthroughXml = async (name) => {
            if (!await codeViewOpen()) await page.click('button[title="Raw XML code view"]');
            await page.waitForSelector('.cm-editor', { timeout: 5000 });
            const text = await page.locator('.cm-content').first().innerText();
            await page.click('button[title="Raw XML code view"]');
            await page.waitForSelector('.cm-editor', { state: 'detached', timeout: 5000 });
            const start = text.indexOf(`<walkthrough name="${name}">`);
            if (start < 0) throw new Error(`The game has no walkthrough "${name}": ${text}`);
            return text.slice(start);
        };
        const saveAsWalkthrough = async (name, heading) => {
            const save = page.locator('.preview-pane button[aria-label="Save as walkthrough"]');
            await page.waitForFunction(() => document.querySelector('.preview-pane button[aria-label="Save as walkthrough"]')?.disabled === false, null, { timeout: 10000 })
                .catch(() => { throw new Error('Save as walkthrough stayed off'); });
            await save.click();
            const dialog = page.locator('[role="dialog"]');
            await dialog.getByText(heading, { exact: true }).first().waitFor({ state: 'visible', timeout: 5000 })
                .catch(async () => { throw new Error(`The dialog isn't "${heading}": ${await dialog.innerText().catch(() => '(none)')}`); });
            await page.fill('#element-name', name);
            await page.getByRole('button', { name: 'Save walkthrough', exact: true }).click();
            await page.locator('.overflow-y-auto.p-1.text-xs').getByText(name, { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
        };

        // 1: Save as walkthrough, and its Play
        const pane = await openPreview(page);
        await waitForGame(pane);
        // Preview applied the pasted game, so Code View can close
        if (await codeViewOpen()) await page.click('button[title="Raw XML code view"]');
        await send(pane, 'north');
        await send(pane, 'push button');
        await waitForBang(pane, 'In the pane');
        // The tick that set it off is a step of its own once its turn is over
        await pane.waitForFunction(() => window.QuestVivaTest.replayState().steps.some(s => s.startsWith('tick:')), null, { timeout: 10000 })
            .catch(() => { throw new Error('The timer\'s tick wasn\'t recorded'); });
        const played = await where(pane);
        const seed = await pane.evaluate(() => window.QuestVivaTest.seed());

        await saveAsWalkthrough('saved', 'Save as walkthrough');
        const saved = (await walkthroughXml('saved')).split('</walkthrough>')[0];
        for (const step of ['north', 'push button', 'tick:', String(seed)]) {
            if (!saved.includes(step)) throw new Error(`The saved walkthrough has no "${step}": ${saved}`);
        }
        console.log('PASS: Save as walkthrough saves the steps, the tick and the seed');

        // By its title: the map's "Players don't see a map" button has "Play" in its name too
        const play = page.locator('button[title="Play the game and run these steps"]:not([disabled])');
        const replayed = await openPreview(page, { clickPreview: () => play.click() });
        // Its steps have all run once the timer has gone off, and Replay to here can start from it
        await waitForBang(replayed, 'The saved walkthrough\'s Play');
        const afterPlay = await where(replayed);
        if (JSON.stringify(afterPlay) !== JSON.stringify(played)) throw new Error(`The saved walkthrough's Play isn't where the pane was: pane ${JSON.stringify(played)}, Play ${JSON.stringify(afterPlay)}`);
        console.log('PASS: the saved walkthrough\'s Play gets to the same place, timer included');

        // 2: after the Play, Replay to here and Save as walkthrough start from the walkthrough
        await replayed.waitForFunction(() => window.QuestVivaTest.replayState().canReplay, null, { timeout: 10000 })
            .catch(async () => { throw new Error(`Replay to here is off after the walkthrough's Play: ${JSON.stringify(await replayed.evaluate(() => window.QuestVivaTest.replayState()))}`); });
        // The editor hears of it in a message from the player, so its button can be a moment behind the frame
        await page.waitForFunction(() => document.querySelector('.preview-pane-replay')?.title.includes('saved'), null, { timeout: 10000 })
            .catch(async () => { throw new Error(`Replay to here's title doesn't name the walkthrough: ${await page.locator('.preview-pane-replay').getAttribute('title')}`); });
        await send(replayed, 'south');
        const steps = await inputs(replayed);
        if (JSON.stringify(steps) !== JSON.stringify(['south'])) throw new Error(`The record after the walkthrough isn't just what was played after it: ${JSON.stringify(steps)}`);

        await saveAsWalkthrough('back', 'Save as walkthrough in "saved"');
        const back = (await walkthroughXml('back')).split('</walkthrough>')[0];
        if (!back.includes('south') || back.includes('north') || back.includes('seed')) throw new Error(`The sub-walkthrough isn't just the steps after its parent: ${back}`);
        const parentXml = await walkthroughXml('saved');
        if (parentXml.indexOf('<walkthrough name="back">') < 0 || parentXml.indexOf('<walkthrough name="back">') > parentXml.indexOf('</walkthrough>')) {
            throw new Error(`"back" isn't inside "saved": ${parentXml}`);
        }
        console.log('PASS: after a walkthrough\'s Play, Save as walkthrough saves a sub-walkthrough of it');

        const beforeReplay = await where(replayed);
        await replayed.evaluate(() => { window.__outputBeforeReplay = document.querySelector('[data-qv-part="output"]'); });
        await page.click('.preview-pane-replay');
        await replayed.waitForFunction(() => document.querySelector('[data-qv-part="output"]') !== window.__outputBeforeReplay, null, { timeout: 30000 })
            .catch(() => { throw new Error('Replay to here didn\'t start the game again'); });
        await replayed.waitForFunction(() => {
            const s = window.QuestVivaTest?.replayState();
            return s && !s.replaying && s.canReplay;
        }, null, { timeout: 60000 }).catch(async () => { throw new Error(`Replay to here didn't finish: ${JSON.stringify(await replayed.evaluate(() => window.QuestVivaTest?.replayState() ?? null))}`); });
        const afterReplay = await where(replayed);
        if (JSON.stringify(afterReplay) !== JSON.stringify(beforeReplay)) throw new Error(`Replay to here after the walkthrough isn't where it was: before ${JSON.stringify(beforeReplay)}, after ${JSON.stringify(afterReplay)}`);
        if (await replayed.locator('.qv-replay-notice').count()) throw new Error(`Replay to here marked a changed step, though nothing was edited: ${await replayed.locator('.qv-replay-notice').first().innerText()}`);
        if (JSON.stringify(await inputs(replayed)) !== JSON.stringify(['south'])) throw new Error(`The record after the replay isn't the steps after the walkthrough: ${JSON.stringify(await inputs(replayed))}`);
        console.log('PASS: Replay to here plays the walkthrough again, then what was played after it');

        if (errors.length) throw new Error(`Errors: ${JSON.stringify(errors)}`);
    } finally {
        await browser.close();
    }
});
