// A transcript that InitInterface turns on, rather than "transcript on", records on both player
// UIs (#3502). On legacy, enableTranscript read transcriptName before anything had defined it, so
// the game recorded nothing.
//
// - A game with "savetranscript" set records from its first turn, under the game's name.
// - A save made while recording carries on recording when it's loaded into a fresh page, under the
//   name the player chose.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const uis = {
    v2: { input: 'qv-command-bar input', output: 'qv-output' },
    legacy: { input: '#txtCommand', output: '#divOutput' },
};

for (const [ui, sel] of Object.entries(uis)) {
    test(`transcript-from-start on ${ui}`, async ({ baseURL }) => {
        const browser = await chromium.launch();
        try {
            async function open(context, fixture, expect) {
                const page = await context.newPage();
                const errors = [];
                page.on('pageerror', (err) => errors.push(String(err)));
                page.on('console', (msg) => {
                    if (msg.type() === 'error') errors.push(msg.text());
                });
                await page.goto(`${baseURL}/?url=/e2e-fixtures/${fixture}.aslx&ui=${ui}`);
                await printed(page, expect);
                return { page, errors };
            }
            const printed = (page, text) => page.waitForFunction(([s, t]) => !document.getElementById('qv-start')
                && window.canSendCommand && document.querySelector(s)?.textContent.includes(t),
            [sel.output, text], { timeout: 30000 })
                .catch(() => { throw new Error(`[${ui}] never printed "${text}"`); });
            async function send(page, command, expect) {
                await page.fill(sel.input, command);
                await page.press(sel.input, 'Enter');
                await printed(page, expect);
            }
            const transcripts = (page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)
                .filter(([key]) => key.startsWith('questtranscript-'))
                .map(([key, text]) => [key.slice('questtranscript-'.length), text])));
            function check(condition, what, detail) {
                if (!condition) throw new Error(`[${ui}] ${what}: ${JSON.stringify(detail)}`);
                console.log(`PASS: [${ui}] ${what}`);
            }

            {
                const context = await browser.newContext();
                const { page, errors } = await open(context, 'transcript-from-start-test', 'A recorded room.');
                await send(page, 'jabber', "I don't understand your command.");
                const stored = await transcripts(page);
                check(Object.keys(stored).join() === 'TranscriptFromStartTest',
                    "a game with savetranscript set records under the game's name", stored);
                const text = stored.TranscriptFromStartTest;
                check(text.includes('A recorded room.') && text.includes('> jabber') && text.includes("I don't understand"),
                    'what is printed from the start goes in', text);
                check(errors.length === 0, 'the game starts without errors', errors);
                await context.close();
            }

            {
                const context = await browser.newContext();
                const { page } = await open(context, 'v2-transcript-test', 'A recording room.');
                await send(page, 'transcript on', 'name');
                await send(page, 'My run', 'DATE AND TIME');
                const save = await page.evaluate(async () => {
                    await Bridge.PrepareSaveGame('');
                    return [...Bridge.GetSaveGameBytes()];
                });
                await page.close();

                const resumed = await open(context, 'v2-transcript-test', 'A recording room.');
                const before = await transcripts(resumed.page);
                await resumed.page.evaluate((bytes) => restartGameCore(new Uint8Array(bytes)), save);
                await resumed.page.waitForFunction(() => window.canSendCommand, null, { timeout: 30000 });
                await send(resumed.page, 'jabber', "I don't understand your command.");
                const after = await transcripts(resumed.page);
                check(Object.keys(after).join() === 'My run', 'a loaded save keeps to the name the player chose', after);
                check(after['My run'].slice(before['My run'].length).includes('> jabber'),
                    'a loaded save carries on recording', after);
                check(resumed.errors.length === 0, 'the save loads without errors', resumed.errors);
                await context.close();
            }
        } finally {
            await browser.close();
        }
    });
}
