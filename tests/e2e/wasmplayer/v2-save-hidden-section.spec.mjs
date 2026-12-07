// A save taken while player UI v2 is still fading out a hidden output section leaves that section
// out (#3248). hideSection keeps the block for 250ms so it can fade, and a save a game asks for in
// the same turn is taken well inside that, so the save used to keep the block, and loading it
// brought it back as an invisible gap with its links disabled.
//
// Plays fixtures/v2-save-hidden-section-test.aslx (610, so v2): "show" prints DOOMED-LINE in an
// output section, and "hideandsave" hides it and asks for a save in the same turn.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

test('v2-save-hidden-section', async ({ baseURL }) => {
    const input = 'qv-command-bar input';
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', (err) => errors.push(String(err)));

        async function send(command, expect) {
            await page.waitForFunction(() => window.canSendCommand, null, { timeout: 15000 });
            await page.fill(input, command);
            await page.press(input, 'Enter');
            await page.waitForFunction((t) => window.canSendCommand && document.querySelector('qv-output').textContent.includes(t),
                expect, { timeout: 15000 })
                .catch(() => { throw new Error(`"${command}" never printed "${expect}"`); });
        }

        await page.goto(`${baseURL}/?url=/e2e-fixtures/v2-save-hidden-section-test.aslx`);
        await page.waitForFunction(() => !document.getElementById('qv-start') && window.canSendCommand
            && document.querySelector('qv-output')?.textContent.includes('A room.'), null, { timeout: 30000 })
            .catch(() => { throw new Error('the game never started on v2'); });

        await send('show', 'DOOMED-LINE');
        // Note whether the section was still fading out when the save was taken: if it had already
        // gone, this test couldn't tell the fix from no fix.
        await page.evaluate(() => {
            const save = WebPlayer.uiSaveGame;
            WebPlayer.uiSaveGame = (...args) => {
                window.savedWhileFading = !!document.querySelector('qv-output .qv-hiding');
                return save.apply(WebPlayer, args);
            };
        });
        await send('hideandsave', 'AFTER-HIDE');

        // The save finishes after the turn: poll for it (waitForFunction doesn't await an async predicate).
        let saves = [];
        for (const deadline = Date.now() + 10000; !saves.length && Date.now() < deadline;) {
            saves = await page.evaluate(() => GameSaver.listSaves());
            if (!saves.length) await page.waitForTimeout(50);
        }
        if (saves.length !== 1) throw new Error(`expected one save, got ${saves.length}`);
        if (await page.evaluate(() => window.savedWhileFading) !== true) {
            throw new Error('the save was taken after the section had finished fading out, so this checks nothing');
        }

        const transcript = await page.evaluate(async (slotIndex) => {
            const xml = new TextDecoder().decode(await GameSaver.load(slotIndex));
            return /<output>\s*<html><!\[CDATA\[([\s\S]*?)\]\]><\/html>/.exec(xml)?.[1] ?? null;
        }, saves[0].slotIndex);
        if (transcript === null) throw new Error('the save has no transcript');
        if (!transcript.includes('AFTER-HIDE')) throw new Error("the save doesn't have the turn it was asked for in");
        if (transcript.includes('DOOMED-LINE') || transcript.includes('qv-hiding')) {
            throw new Error(`the save kept the section that was being hidden: ${transcript.slice(-400)}`);
        }
        console.log('PASS: a save taken while a section fades out leaves the section out');

        // A save made before the fix can still have the block: loading it leaves the block out.
        const restored = await page.evaluate(() => {
            const output = document.querySelector('qv-output');
            output.loadHtml('<div class="qv-block qv-hiding">OLD-FADING</div><div class="qv-block">OLD-KEPT</div>');
            return output.innerHTML;
        });
        if (restored.includes('OLD-FADING') || !restored.includes('OLD-KEPT')) {
            throw new Error(`loading an older save kept a fading block: ${restored}`);
        }
        console.log('PASS: loading an older save with a fading block leaves the block out');

        if (errors.length) throw new Error(`page errors: ${errors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
