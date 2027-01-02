// Issue #3371: while a transcript recorded, the player turned each piece of output into transcript
// text by parsing it into a detached <div> (v2 and the host: wasm-player.js's transcriptText;
// legacy: playercore.js's writeToTranscript). An element made in the page's own document loads its
// images even when it isn't in the page, so an <img onerror> in the output ran its handler a second
// time. Both parse into a <template> now, whose content is inert: the handler runs once, for the
// picture in the page, and the transcript still gets the picture's alt text.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const FIXTURE = '/e2e-fixtures/transcript-image-handler-test.aslx';
const NAME = 'Image handler run';
const UIS = {
    v2: { input: 'qv-command-bar input', output: 'qv-output' },
    legacy: { input: '#txtCommand', output: '#divOutput' },
};

function expect(condition, message) {
    if (!condition) throw new Error(message);
}

async function send(page, sel, command, expected) {
    await page.waitForFunction(() => window.canSendCommand, null, { timeout: 15000 });
    await page.fill(sel.input, command);
    await page.press(sel.input, 'Enter');
    await page.waitForFunction(([s, t]) => window.canSendCommand && document.querySelector(s).textContent.includes(t),
        [sel.output, expected], { timeout: 15000 })
        .catch(() => { throw new Error(`"${command}" never printed "${expected}"`); });
}

test('transcript image handler: an <img onerror> in the output runs once while recording, in both UIs', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        for (const [ui, sel] of Object.entries(UIS)) {
            const page = await browser.newPage();
            page.on('pageerror', err => console.log(`[${ui} pageerror]`, err.message));
            await page.goto(`${baseURL}/?url=${FIXTURE}&ui=${ui}`);
            await page.waitForFunction(([s]) => !document.getElementById('qv-start') && window.canSendCommand
                && document.querySelector(s)?.textContent.includes('A recording room.'), [sel.output], { timeout: 30000 });

            // "transcript on" asks for a name in the command bar.
            await send(page, sel, 'transcript on', 'name');
            await page.fill(sel.input, NAME);
            await page.press(sel.input, 'Enter');
            await page.waitForFunction((s) => window.canSendCommand && document.querySelector(s).textContent.includes('DATE AND TIME'),
                sel.output, { timeout: 15000 });

            await send(page, sel, 'picture', 'Shown here.');
            // The picture is missing, so its onerror runs as soon as it's tried. Chrome makes one
            // request for both copies of a picture (counting requests sees 1 even with the bug),
            // and fails both from its answer, so a second run comes straight after the first.
            await page.waitForFunction(() => window.__imageErrors >= 1, null, { timeout: 10000 });
            await page.waitForTimeout(1000);
            const runs = await page.evaluate(() => window.__imageErrors);
            expect(runs === 1, `[${ui}] Expected the picture's onerror to run once, got ${runs}`);

            await send(page, sel, 'tricky', 'then a');
            const stored = await page.evaluate((n) => localStorage.getItem(`questtranscript-${n}`) ?? '', NAME);
            expect(stored.includes('a missing picture Shown here.') && !stored.includes('<img'),
                `[${ui}] Expected the picture as its alt text in the transcript, got ${JSON.stringify(stored.slice(-300))}`);
            expect(stored.includes('costs $& more then a b c.'),
                `[${ui}] Expected the alt text as written and every &nbsp; as a space, got ${JSON.stringify(stored.slice(-300))}`);
            await page.close();
        }
    } finally {
        await browser.close();
    }
});
