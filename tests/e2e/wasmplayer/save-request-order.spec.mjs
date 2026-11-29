// A save a game's own script asks for (request (RequestSave, "")) prints "Game saved." where it
// asked, between what the script printed before and after, and saves the whole turn (#2985).
// It used to be sent to the UI straight away, ahead of the turn's buffered text, and saved 100ms
// later, so the message landed before, inside or after the turn's text depending on timing, and
// the save could miss the end of the turn.
//
// Neither that save nor one made with the Save button (GameSaver.save) has "Game saved." in its
// transcript: a save shouldn't record its own announcement, and the typed save prints it before
// the snapshot while the button prints it after, so the restored transcript used to differ by
// that line depending on how the game was saved (#3027).
//
// Plays fixtures/save-request-order-test.aslx on both player UIs. Its savenow command prints
// BEFORE-SAVE, asks for a save, does slow work, then prints AFTER-SAVE.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const uis = [
    { ui: 'legacy', output: '#divOutput', input: '#txtCommand' },
    { ui: 'v2', output: 'qv-output', input: 'qv-command-bar input' },
];

for (const { ui, output, input } of uis) {
    test(`save-request-order (${ui})`, async ({ baseURL }) => {
        const browser = await chromium.launch();
        try {
            const page = await browser.newPage();
            const errors = [];
            page.on('pageerror', (err) => errors.push(String(err)));

            const outputText = () => page.$eval(output, el => el.textContent);
            // The transcript a save will restore (its <output> element), not the whole save,
            // which also has the game's own GameSaved template.
            const savedTranscript = (slotIndex) => page.evaluate(async (slotIndex) => {
                const xml = new TextDecoder().decode(await GameSaver.load(slotIndex));
                return /<output>\s*<html><!\[CDATA\[([\s\S]*?)\]\]><\/html>/.exec(xml)?.[1] ?? null;
            }, slotIndex);

            await page.goto(`${baseURL}/?url=/e2e-fixtures/save-request-order-test.aslx&ui=${ui}`);
            await page.waitForFunction(
                (sel) => !document.getElementById('qv-start') && document.querySelector(sel)?.textContent.includes('You are in'),
                output, { timeout: 30000 })
                .catch(() => { throw new Error(`the game never started on ${ui}`); });

            await page.fill(input, 'savenow');
            await page.press(input, 'Enter');

            await page.waitForFunction(
                (sel) => document.querySelector(sel)?.textContent.includes('AFTER-SAVE'),
                output, { timeout: 15000 })
                .catch(() => { throw new Error('the savenow turn never finished'); });

            // The save finishes after the turn: wait for it rather than for a fixed time.
            // Polled from here, not with waitForFunction, which doesn't await an async
            // predicate: the Promise is truthy, so it would stop at the first poll.
            let saves = [];
            for (const deadline = Date.now() + 10000; !saves.length && Date.now() < deadline;) {
                saves = await page.evaluate(() => GameSaver.listSaves());
                if (!saves.length) await page.waitForTimeout(100);
            }
            if (!saves.length) throw new Error('no save was made');
            if (saves.length !== 1) throw new Error(`expected one save, got ${saves.length}`);

            const text = await outputText();
            const before = text.indexOf('BEFORE-SAVE');
            const saved = text.indexOf('Game saved.');
            const after = text.indexOf('AFTER-SAVE');
            if (saved < 0) throw new Error(`no "Game saved." in the output: ${text.slice(-200)}`);
            if (text.indexOf('Game saved.', saved + 1) >= 0) throw new Error('"Game saved." was printed twice');
            if (!(before < saved && saved < after)) {
                throw new Error(`expected BEFORE-SAVE, Game saved., AFTER-SAVE in that order, got: ${text.slice(-200)}`);
            }

            // The save has the whole turn: its transcript ends with AFTER-SAVE.
            const requested = await savedTranscript(saves[0].slotIndex);
            if (requested === null) throw new Error('the save has no transcript');
            if (!requested.includes('AFTER-SAVE')) throw new Error("the save doesn't have the end of the turn it was asked for in");
            if (requested.includes('Game saved.')) throw new Error(`the typed save's transcript has "Game saved." in it: ${requested.slice(-300)}`);

            // The Save button's path: the notice is shown after the snapshot, and the first
            // save's notice, still on screen, is left out too.
            const { slotIndex } = await page.evaluate(() => GameSaver.save());
            const shown = await outputText();
            if (shown.split('Game saved.').length - 1 !== 2) {
                throw new Error(`expected "Game saved." on screen once per save, got: ${shown.slice(-200)}`);
            }
            const button = await savedTranscript(slotIndex);
            if (button === null) throw new Error("the Save button's save has no transcript");
            if (!button.includes('AFTER-SAVE')) throw new Error("the Save button's save is missing the turn before it");
            if (button.includes('Game saved.')) throw new Error(`the Save button's transcript has "Game saved." in it: ${button.slice(-300)}`);

            if (errors.length) throw new Error(`page errors: ${errors.join('; ')}`);
        } finally {
            await browser.close();
        }
    });
}
