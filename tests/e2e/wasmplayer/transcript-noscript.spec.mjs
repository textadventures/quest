// Issue #3575: a game can put text in <noscript> to show it only in a terminal (qv play). The
// browser hides it, so a transcript kept in the browser must leave it out too, in both UIs.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const FIXTURE = '/e2e-fixtures/transcript-noscript-test.aslx';
const NAME = 'Noscript run';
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

test('transcript noscript: text the browser hides is left out of the transcript, in both UIs', async ({ baseURL }) => {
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
            await send(page, sel, NAME, 'DATE AND TIME');
            await send(page, sel, 'hint', 'After.');
            await send(page, sel, 'unclosed', 'Seen three.');

            const shown = await page.evaluate((s) => document.querySelector(s).innerText, sel.output);
            expect(shown.includes('Before.') && !shown.includes('terminal'),
                `[${ui}] Expected the browser to hide the <noscript> text, got ${JSON.stringify(shown.slice(-300))}`);
            const stored = await page.evaluate((n) => localStorage.getItem(`questtranscript-${n}`) ?? '', NAME);
            expect(stored.includes('Before. After.'),
                `[${ui}] Expected the transcript to leave out the <noscript>, got ${JSON.stringify(stored.slice(-300))}`);
            // The page ends a <noscript> at its first end tag, whatever is left open inside it.
            expect(['Seen one.', 'Seen two.', 'Seen three.'].every(s => stored.includes(s)) && !stored.includes('terminal'),
                `[${ui}] Expected all the text the browser showed and no more, got ${JSON.stringify(stored.slice(-300))}`);
            await page.close();
        }
    } finally {
        await browser.close();
    }
});
