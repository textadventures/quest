// The Preview's restart protocol (docs/preview-pane-and-replay.md, step 2), with this spec as the
// editor:
//   1. A 'restart' message from the editor restarts the game, and the player asks for the game
//      again ('game-request'), so the restart plays the edited game.
//   2. An answer with another Preview's request id is ignored.
//   3. With no answer (the editor tab was closed), the restart goes ahead with the game the
//      player already has.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

test('preview-restart-protocol', async ({ baseURL }) => {
    test.setTimeout(120000);
    const browser = await chromium.launch();

    try {
        // One context, so the BroadcastChannel reaches between the two pages (see debugger.spec.mjs).
        const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
        const previewPage = await context.newPage();
        const previewErrors = [];
        const previewWarnings = [];
        previewPage.on('pageerror', err => previewErrors.push(err.message));
        previewPage.on('console', msg => {
            if (msg.type() === 'error') previewErrors.push(msg.text());
            if (msg.type() === 'warning') previewWarnings.push(msg.text());
        });

        const editorPage = await context.newPage();
        await editorPage.goto(baseURL);

        // The stand-in editor. It answers 'ready' with the fixture, and 'game-request' with the
        // fixture's "Version one" replaced by window.__version, unless window.__answer is false.
        // The listener is set up before the player page loads, since a BroadcastChannel drops a
        // message nobody is listening for (see lib/preview-handoff.mjs).
        await editorPage.evaluate(async (url) => {
            const text = await (await fetch(url)).text();
            const bytesFor = (version) => new TextEncoder().encode(text.replace('Version one.', `Version ${version}.`));
            const bc = new BroadcastChannel('quest-preview');
            window.__bc = bc;
            window.__version = 'one';
            window.__answer = true;
            window.__requests = [];
            window.__ready = new Promise((resolve) => {
                bc.onmessage = ({ data }) => {
                    if (data.type === 'ready') {
                        bc.postMessage({ type: 'game', bytes: bytesFor('one'), filename: 'preview-restart-test.aslx' });
                        resolve();
                    } else if (data.type === 'game-request') {
                        window.__requests.push(data.id);
                        if (!window.__answer) return;
                        // Another Preview's answer first, which the player has to ignore.
                        bc.postMessage({ type: 'game', requestId: 'another-preview', bytes: bytesFor('wrong'), filename: 'preview-restart-test.aslx' });
                        bc.postMessage({ type: 'game', requestId: data.id, bytes: bytesFor(window.__version), filename: 'preview-restart-test.aslx' });
                    }
                };
            });
        }, `${baseURL}/e2e-fixtures/preview-restart-test.aslx`);

        await previewPage.goto(`${baseURL}/?source=editor`);
        await editorPage.evaluate(() => Promise.race([
            window.__ready,
            new Promise((_, reject) => setTimeout(() => reject(new Error("no 'ready' from the player")), 30000)),
        ]));

        const output = () => previewPage.evaluate(() => document.querySelector('[data-qv-part="output"]')?.textContent ?? '');
        const waitForOutput = async (text, what) => {
            try {
                await previewPage.waitForFunction((t) => document.querySelector('[data-qv-part="output"]')?.textContent.includes(t),
                    text, { timeout: 20000 });
            } catch {
                throw new Error(`${what}: no "${text}" in the output: ${JSON.stringify(await output())}`);
            }
        };
        await waitForOutput('Version one.', 'The game didn\'t start');
        await previewPage.evaluate(() => { window.__marker = true; });
        console.log('PASS: the Preview started');

        // 1 and 2: the editor's 'restart', answered with an edited game.
        await editorPage.evaluate(() => {
            window.__version = 'two';
            window.__bc.postMessage({ type: 'restart' });
        });
        await waitForOutput('Version two.', 'A restart from the editor didn\'t play the edited game');
        const afterRestart = await output();
        if (afterRestart.includes('Version one.')) throw new Error(`The old game's output is still shown: ${JSON.stringify(afterRestart)}`);
        if (afterRestart.includes('Version wrong.')) throw new Error(`The player took another Preview's answer: ${JSON.stringify(afterRestart)}`);
        const requests = await editorPage.evaluate(() => window.__requests);
        if (requests.length !== 1) throw new Error(`Expected one game-request, got ${JSON.stringify(requests)}`);
        if (!(await previewPage.evaluate(() => window.__marker === true))) throw new Error('The Preview reloaded instead of restarting in place');
        console.log('PASS: the editor\'s restart plays the edited game, and another Preview\'s answer is ignored');

        // 3: no answer. The Restart button goes ahead with the game it has (version two) after
        // the time limit.
        await editorPage.evaluate(() => { window.__answer = false; window.__version = 'three'; });
        await previewPage.evaluate(() => document.querySelector('[data-qv-part="output"]').insertAdjacentHTML('beforeend', '<p>Before the restart.</p>'));
        await previewPage.locator('#cmdRestart').click();
        await previewPage.waitForFunction(() => !document.querySelector('[data-qv-part="output"]')?.textContent.includes('Before the restart.'),
            null, { timeout: 20000 });
        await waitForOutput('Version two.', 'A restart with no answer from the editor didn\'t restart the game');
        if (!previewWarnings.some(w => w.includes('did not send the game'))) throw new Error(`No warning about the missing answer: ${JSON.stringify(previewWarnings)}`);
        if ((await editorPage.evaluate(() => window.__requests.length)) !== 2) throw new Error('The Restart button didn\'t ask the editor for the game');
        console.log('PASS: with no answer from the editor, Restart plays the game the Preview has');

        if (previewErrors.length) throw new Error(`Preview errors: ${JSON.stringify(previewErrors)}`);
    } finally {
        await browser.close();
    }
});
