// The Preview's restart protocol (docs/preview-pane-and-replay.md, step 2), with this spec as the
// editor:
//   1. A 'restart' message from the editor restarts the game, and the player asks for the game
//      again ('game-request', naming the editor's link), so the restart plays the edited game.
//   2. An answer with another Preview's request id is ignored.
//   3. With no answer, the restart goes ahead with the game the player already has, and later
//      restarts don't ask again.
//   4. When the editor says it has let go of the Preview ('closed'), Restart doesn't ask at all.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const FILENAME = 'preview-restart-test.aslx';

test('preview-restart-protocol', async ({ baseURL }) => {
    test.setTimeout(180000);
    const browser = await chromium.launch();

    try {
        // One context, so the BroadcastChannel reaches between the pages (see debugger.spec.mjs).
        const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
        const editorPage = await context.newPage();
        await editorPage.goto(baseURL);

        // The stand-in editor, with the link id 'ed1'. It answers every 'ready' with the fixture,
        // and a 'game-request' with the fixture's "Version one" replaced by window.__version, unless
        // window.__answer is false. The listener is set up before a player page loads, since a
        // BroadcastChannel drops a message nobody is listening for (see lib/preview-handoff.mjs).
        await editorPage.evaluate(async ({ url, filename }) => {
            const text = await (await fetch(url)).text();
            const bytesFor = (version) => new TextEncoder().encode(text.replace('Version one.', `Version ${version}.`));
            // Every Preview page here has the same handoff token in its URL (#3359).
            const bc = new BroadcastChannel('quest-preview:0123456789abcdef0123456789abcdef');
            window.__bc = bc;
            window.__version = 'one';
            window.__answer = true;
            window.__requests = [];
            window.__readyCount = 0;
            bc.onmessage = ({ data }) => {
                if (data.type === 'ready') {
                    bc.postMessage({ type: 'game', editor: 'ed1', bytes: bytesFor('one'), filename });
                    window.__readyCount++;
                } else if (data.type === 'game-request') {
                    window.__requests.push(data);
                    if (!window.__answer) return;
                    // Another Preview's answer first, which the player has to ignore.
                    bc.postMessage({ type: 'game', editor: 'ed1', requestId: 'another-preview', bytes: bytesFor('wrong'), filename });
                    bc.postMessage({ type: 'game', editor: 'ed1', requestId: data.id, bytes: bytesFor(window.__version), filename });
                }
            };
        }, { url: `${baseURL}/e2e-fixtures/${FILENAME}`, filename: FILENAME });

        async function openPreview() {
            const page = await context.newPage();
            const errors = [];
            const warnings = [];
            page.on('pageerror', err => errors.push(err.message));
            page.on('console', msg => {
                if (msg.type() === 'error') errors.push(msg.text());
                if (msg.type() === 'warning') warnings.push(msg.text());
            });
            const readyBefore = await editorPage.evaluate(() => window.__readyCount);
            await page.goto(`${baseURL}/?source=editor&handoff=0123456789abcdef0123456789abcdef`);
            await editorPage.waitForFunction((n) => window.__readyCount > n, readyBefore, { timeout: 30000 })
                .catch(() => { throw new Error("no 'ready' from the player"); });
            const output = () => page.evaluate(() => document.querySelector('[data-qv-part="output"]')?.textContent ?? '');
            const waitForOutput = async (text, what) => {
                try {
                    await page.waitForFunction((t) => document.querySelector('[data-qv-part="output"]')?.textContent.includes(t),
                        text, { timeout: 20000 });
                } catch {
                    throw new Error(`${what}: no "${text}" in the output: ${JSON.stringify(await output())}`);
                }
            };
            // Restarts with the Restart button, after marking the output, and waits for the mark to go.
            const restart = async () => {
                await page.evaluate(() => document.querySelector('[data-qv-part="output"]').insertAdjacentHTML('beforeend', '<p>Before the restart.</p>'));
                const started = Date.now();
                await page.locator('#cmdRestart').click();
                await page.waitForFunction(() => !document.querySelector('[data-qv-part="output"]')?.textContent.includes('Before the restart.'),
                    null, { timeout: 20000 });
                return Date.now() - started;
            };
            await waitForOutput('Version one.', 'The game didn\'t start');
            return { page, errors, warnings, output, waitForOutput, restart };
        }
        const requestCount = () => editorPage.evaluate(() => window.__requests.length);

        const first = await openPreview();
        await first.page.evaluate(() => { window.__marker = true; });
        console.log('PASS: the Preview started');

        // 1 and 2: the editor's 'restart', answered with an edited game.
        await editorPage.evaluate(() => {
            window.__version = 'two';
            window.__bc.postMessage({ type: 'restart', editor: 'ed1' });
        });
        await first.waitForOutput('Version two.', 'A restart from the editor didn\'t play the edited game');
        const afterRestart = await first.output();
        if (afterRestart.includes('Version one.')) throw new Error(`The old game's output is still shown: ${JSON.stringify(afterRestart)}`);
        if (afterRestart.includes('Version wrong.')) throw new Error(`The player took another Preview's answer: ${JSON.stringify(afterRestart)}`);
        const requests = await editorPage.evaluate(() => window.__requests);
        if (requests.length !== 1 || requests[0].editor !== 'ed1') throw new Error(`Expected one game-request naming ed1, got ${JSON.stringify(requests)}`);
        if (!(await first.page.evaluate(() => window.__marker === true))) throw new Error('The Preview reloaded instead of restarting in place');
        console.log('PASS: the editor\'s restart plays the edited game, and another Preview\'s answer is ignored');

        // 3: no answer. Restart goes ahead with the game it has (version two) after the time limit,
        // and the next Restart doesn't ask.
        await editorPage.evaluate(() => { window.__answer = false; window.__version = 'three'; });
        await first.restart();
        await first.waitForOutput('Version two.', 'A restart with no answer from the editor didn\'t restart the game');
        if (!first.warnings.some(w => w.includes('did not send the game'))) throw new Error(`No warning about the missing answer: ${JSON.stringify(first.warnings)}`);
        if (await requestCount() !== 2) throw new Error('The Restart button didn\'t ask the editor for the game');
        const quick = await first.restart();
        if (await requestCount() !== 2) throw new Error('Restart asked again after the editor didn\'t answer');
        if (quick > 4000) throw new Error(`Restart took ${quick}ms after the editor didn't answer, as if it waited again`);
        await first.waitForOutput('Version two.', 'The second restart with no editor didn\'t restart the game');
        if (first.errors.length) throw new Error(`Preview errors: ${JSON.stringify(first.errors)}`);
        await first.page.close();
        console.log('PASS: with no answer from the editor, Restart plays the game the Preview has, and stops asking');

        // 4: 'closed' from the editor's link: Restart doesn't ask.
        await editorPage.evaluate(() => { window.__answer = true; });
        const second = await openPreview();
        await editorPage.evaluate(() => window.__bc.postMessage({ type: 'closed', editor: 'ed1' }));
        const before = await requestCount();
        const took = await second.restart();
        await second.waitForOutput('Version one.', 'A restart after the editor let go didn\'t restart the game');
        if (await requestCount() !== before) throw new Error('Restart asked the editor for the game after it let go of the Preview');
        if (took > 4000) throw new Error(`Restart took ${took}ms after the editor let go, as if it waited for an answer`);
        if (second.errors.length) throw new Error(`Preview errors: ${JSON.stringify(second.errors)}`);
        console.log('PASS: after the editor lets go of the Preview, Restart plays the game it has without asking');
    } finally {
        await browser.close();
    }
});
