// An ASL 700 game in the browser (docs/asl-700.md, Engine in TypeScript): Cloak of Darkness,
// from a .qvg package, plays in the v2 UI on the TypeScript engine (src/v7), and the .NET
// runtime is never downloaded for it. A 6.x game, .aslx or .quest, still loads the runtime.
//
// The dev server packages src/v7/examples/<name>/ on each request as
// /v7-examples/<name>.qvg, with Core frozen in, as a published game would be.
//
// The walkthrough's expected text is the 6.x engine's own transcript of the original game
// (src/v7/test/transcripts/walkthrough.6x.txt), which the slice's Node tests also check.
//
// Run against the WasmPlayer dev server:
//   node src/WasmPlayer/dev-server.mjs
//   (cd tests/e2e && npx playwright test --project=wasmplayer asl700-cloak-of-darkness)
import { test } from '@playwright/test';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const transcriptPath = path.join(import.meta.dirname, '..', '..', '..', 'src', 'v7', 'test', 'transcripts', 'walkthrough.6x.txt');
const STEPS = ['l', 'west', 'west', 'i', 'x hook', 'put cloak on hook', 'east', 'south', 'x message'];

/** The 6.x transcript's game text, in order: everything but the header, the commands and the summary. */
function expectedLines() {
    const lines = fs.readFileSync(transcriptPath, 'utf8').split('\n');
    return lines.filter(l => l !== '' && !l.startsWith('=== ') && !l.startsWith('> ') && !l.startsWith('PASS '));
}

test('asl700-cloak-of-darkness', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        // ── Cloak of Darkness plays in the v2 UI, with no .NET ─────────────────────────
        {
            const page = await browser.newPage();
            const framework = [];
            const pageErrors = [];
            page.on('request', r => { if (r.url().includes('/_framework/')) framework.push(r.url()); });
            page.on('pageerror', err => pageErrors.push(err.message));

            await page.goto(`${baseURL}/?url=/v7-examples/cloak-of-darkness.qvg`);
            await page.waitForFunction(
                () => !document.getElementById('qv-start') && document.querySelector('qv-output')?.textContent.includes('Foyer'),
                null, { timeout: 30000 });
            const engine = await page.evaluate(() => window.QuestVivaTest?.engine);
            if (engine !== 'qv') throw new Error(`expected the TypeScript engine (QuestVivaTest.engine "qv"), got ${JSON.stringify(engine)}`);
            if (!(await page.locator('qv-player').count())) throw new Error('the v2 UI (qv-player) isn\'t on the page');

            const input = page.locator('qv-command-bar input:visible').first();
            for (const step of STEPS) {
                await page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 10000 });
                await input.fill(step);
                await input.press('Enter');
            }
            // The last step ends the game.
            await page.waitForFunction(() => window.QuestVivaTest.session.finished, null, { timeout: 10000 });

            const output = await page.locator('qv-output').innerText();
            // Every line of the 6.x transcript's game text, in order.
            let at = 0;
            for (const line of expectedLines()) {
                const found = output.indexOf(line, at);
                if (found < 0) {
                    throw new Error(`expected "${line}" in the output, after position ${at}. The output was:\n${output}`);
                }
                at = found + line.length;
            }
            // Each command is echoed, as 6.x's Core does.
            for (const step of STEPS) {
                if (!output.includes(`> ${step}`)) throw new Error(`the command "${step}" wasn't echoed in the output`);
            }
            if (framework.length) {
                throw new Error(`an ASL 700 game downloaded ${framework.length} .NET runtime files, e.g. ${framework.slice(0, 3).join(', ')}`);
            }
            if (pageErrors.length) throw new Error(`page errors: ${pageErrors.join('; ')}`);
            await page.close();
        }

        // ── How long a turn takes in the browser, output to the v2 UI included ─────────
        {
            const runs = [];
            for (let run = 0; run < 4; run++) {
                const page = await browser.newPage();
                await page.goto(`${baseURL}/?url=/v7-examples/cloak-of-darkness.qvg`);
                await page.waitForFunction(() => window.QuestVivaTest?.engine === 'qv' && !document.getElementById('qv-start'), null, { timeout: 30000 });
                runs.push(await page.evaluate((steps) => window.QuestVivaTest.timeCommands(steps), STEPS) / STEPS.length);
                await page.close();
            }
            // The first run warms the JIT up, as src/v7/src/bench.ts's does.
            const warm = runs.slice(1);
            const mean = warm.reduce((a, b) => a + b, 0) / warm.length;
            console.log(`Cloak of Darkness in Chromium: ${mean.toFixed(2)} ms a turn (${STEPS.length} turns, mean of ${warm.length} runs; first run ${runs[0].toFixed(2)} ms)`);
            if (!(mean < 50)) throw new Error(`a turn took ${mean.toFixed(1)} ms in the browser, far slower than expected`);
        }

        // ── A 6.x game still gets the .NET runtime: an .aslx, and a .quest ─────────────
        for (const game of ['/examples/simple.aslx', '/examples/published.quest']) {
            const page = await browser.newPage();
            const framework = [];
            page.on('request', r => { if (r.url().includes('/_framework/')) framework.push(r.url()); });
            await page.goto(`${baseURL}/?url=${game}`);
            await page.waitForFunction(() => !document.getElementById('qv-start') && typeof Bridge !== 'undefined', null, { timeout: 120000 });
            const engine = await page.evaluate(() => window.QuestVivaTest?.engine ?? 'dotnet');
            if (engine === 'qv') throw new Error(`${game} was taken for an ASL 700 game`);
            if (framework.length < 20) throw new Error(`${game} loaded only ${framework.length} .NET runtime files`);
            await page.close();
        }
    } finally {
        await browser.close();
    }
});
