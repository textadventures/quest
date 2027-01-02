// The player's embedded mode (?embed=1) and the framed Preview handshake
// (docs/preview-pane-and-replay.md, step 3), with this spec's host page as the editor's Preview
// pane. The host page is served on the player's own origin, as the editor's pane is.
//   1. The start screen has no branding in embedded mode, and has it without.
//   2. A framed ?source=editor player posts 'ready' to the page around it, takes a MessagePort
//      ('preview-port') and gets the game over it.
//   3. It shows no Restart or Debug button of its own, and tells the host it can debug ('state').
//   4. It doesn't take focus from the host page on start or restart, in either UI.
//   5. The host's 'restart' and 'open-debugger' messages work over the port.
//   6. Once the frame has focus, a restart puts it in the command box again.
//   7. A menu in the start script doesn't take focus from the host page either.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const FIXTURE = 'preview-restart-test.aslx';

// The stand-in Preview pane: a text box to type in, and the frame. It answers the frame's 'ready'
// with a MessagePort and sends the game on it; a 'game-request' gets the game with "Version one"
// changed to window.__version.
const HOST_HTML = `<!DOCTYPE html>
<html><body>
<input id="host-input" type="text" style="width:300px">
<div id="frame-slot"></div>
<script>
window.__messages = [];
window.__version = 'one';
window.__menu = false;
window.openPreview = async (src) => {
    const text = await (await fetch('/e2e-fixtures/${FIXTURE}')).text();
    // window.__menu adds a menu to the game's start script: v2 shows it with showModal(), which
    // focuses the dialog's first button without calling focus().
    const menu = '<start type="script">ShowMenu ("Pick one", Split ("red;blue", ";"), false) { msg ("Picked " + result + ".") }</start>';
    const bytesFor = (version) => new TextEncoder().encode(text.replace('Version one.', 'Version ' + version + '.')
        .replace('<game name="PreviewRestartTest">', '<game name="PreviewRestartTest">' + (window.__menu ? menu : '')));
    const frame = document.createElement('iframe');
    frame.id = 'preview';
    frame.style.cssText = 'width:560px;height:700px;border:1px solid #888';
    window.addEventListener('message', (event) => {
        if (event.source !== frame.contentWindow || event.data?.type !== 'ready') return;
        const channel = new MessageChannel();
        window.__port = channel.port1;
        channel.port1.onmessage = ({ data }) => {
            window.__messages.push(data.type === 'state' ? data : { type: data.type });
            if (data.type === 'game-request') {
                channel.port1.postMessage({ type: 'game', editor: 'pane', requestId: data.id, bytes: bytesFor(window.__version), filename: '${FIXTURE}' });
            }
        };
        frame.contentWindow.postMessage({ type: 'preview-port' }, '*', [channel.port2]);
        channel.port1.postMessage({ type: 'game', editor: 'pane', bytes: bytesFor('one'), filename: '${FIXTURE}' });
    });
    frame.src = src;
    document.getElementById('frame-slot').append(frame);
};
</script>
</body></html>`;

test('embed-mode', async ({ baseURL }) => {
    test.setTimeout(240000);
    const browser = await chromium.launch();

    try {
        const context = await browser.newContext({ viewport: { width: 1000, height: 900 } });
        await context.route(`${baseURL}/embed-host.html`, route => route.fulfill({ contentType: 'text/html', body: HOST_HTML }));

        // 1: branding. With no editor to answer, the player stays on its loading screen.
        // Loaded as pages of their own, not in a frame, both wait on a handoff channel, which the
        // token in their URL names (#3359); with none they'd show an error instead of loading.
        for (const [query, branded] of [['?source=editor&embed=1&handoff=0123456789abcdef0123456789abcdef', false], ['?source=editor&handoff=0123456789abcdef0123456789abcdef', true]]) {
            const page = await context.newPage();
            await page.goto(`${baseURL}/${query}`);
            await page.locator('#qv-loading-msg').waitFor({ state: 'visible', timeout: 10000 });
            const brand = await page.locator('#qv-brand').isVisible();
            if (brand !== branded) throw new Error(`${query}: the start screen's branding is ${brand ? 'shown' : 'hidden'}`);
            await page.close();
        }
        console.log('PASS: the start screen has no branding in embedded mode, and has it without');

        for (const ui of ['v2', 'legacy']) {
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', err => errors.push(err.message));
            // Legacy's jQuery 2.1.1 adds an 'unload' listener when it runs in a frame, which Chrome
            // refuses and logs. The listener only clears jQuery's caches, so nothing is lost.
            page.on('console', msg => {
                if (msg.type() === 'error' && !msg.text().includes('unload is not allowed')) errors.push(msg.text());
            });
            await page.goto(`${baseURL}/embed-host.html`);

            // The author is typing in the page around the Preview while it starts.
            await page.click('#host-input');
            await page.keyboard.type('abc');
            await page.evaluate((src) => window.openPreview(src), `/?source=editor&embed=1&ui=${ui}`);
            const frame = page.frameLocator('#preview');
            const previewFrame = await (await page.waitForSelector('#preview')).contentFrame();
            const frameHandle = () => previewFrame;
            const output = () => frameHandle().evaluate(() => document.body?.innerText ?? "");
            const waitForOutput = async (text, what) => {
                try {
                    await frameHandle().waitForFunction((t) => (document.body?.innerText ?? "").includes(t) && !document.getElementById('qv-start'),
                        text, { timeout: 60000 });
                } catch {
                    throw new Error(`[${ui}] ${what}: no "${text}" in the frame: ${JSON.stringify((await output()).slice(0, 400))}`);
                }
            };
            const hostHasFocus = () => page.evaluate(() => document.activeElement?.id === 'host-input');

            // 2: the handshake.
            await waitForOutput('Version one.', 'The framed player didn\'t start the game it got over the port');
            console.log(`PASS [${ui}]: the framed player takes a port from the page around it and plays the game sent on it`);

            // 3: no Restart or Debug of its own, and 'state' says it can debug.
            await page.waitForTimeout(500);
            if (await frame.locator('#cmdRestart').count()) throw new Error(`[${ui}] the embedded Preview shows its own Restart button`);
            if (await frame.locator('#cmdDebug').isVisible()) throw new Error(`[${ui}] the embedded Preview shows its own Debug button`);
            const states = await page.evaluate(() => window.__messages.filter(m => m.type === 'state'));
            if (!states.length || states[states.length - 1].canDebug !== true || states[states.length - 1].editor !== 'pane') throw new Error(`[${ui}] expected a 'state' message for editor 'pane' with canDebug true, got ${JSON.stringify(states)}`);
            console.log(`PASS [${ui}]: no Restart or Debug button of its own, and 'state' says it can debug`);

            // 4: the host keeps focus through the start, and a restart, and the typing went on.
            if (!(await hostHasFocus())) throw new Error(`[${ui}] the Preview took focus from the host page when the game started`);
            await page.evaluate(() => { window.__version = 'two'; window.__port.postMessage({ type: 'restart', editor: 'pane' }); });
            await waitForOutput('Version two.', 'The host\'s restart didn\'t play the edited game');
            if (!(await hostHasFocus())) throw new Error(`[${ui}] the Preview took focus from the host page on restart`);
            await page.keyboard.type('def');
            if (await page.inputValue('#host-input') !== 'abcdef') throw new Error(`[${ui}] typing in the host page was interrupted: ${await page.inputValue('#host-input')}`);
            console.log(`PASS [${ui}]: the Preview doesn't take focus from the host page on start or restart`);

            // 5: the host's Debug button.
            await page.evaluate(() => window.__port.postMessage({ type: 'open-debugger', editor: 'pane' }));
            await frame.locator('#questVivaDebugger[open]').waitFor({ timeout: 10000 });
            await frameHandle().evaluate(() => document.getElementById('qv-debugger-close').click());
            console.log(`PASS [${ui}]: the host's 'open-debugger' opens the Debugger`);

            // 6: once the player is using the frame, a restart puts the cursor back in its command box.
            const command = frame.locator('qv-command-bar input, #txtCommand').first();
            await command.click();
            await page.evaluate(() => { window.__version = 'three'; window.__port.postMessage({ type: 'restart', editor: 'pane' }); });
            await waitForOutput('Version three.', 'The second restart didn\'t play the edited game');
            await frameHandle().waitForFunction(() => document.activeElement?.matches('qv-command-bar input, #txtCommand'), null, { timeout: 10000 })
                .catch(async () => {
                    throw new Error(`[${ui}] after a restart in a focused frame, the command box doesn't have focus: ${await frameHandle().evaluate(() => document.activeElement?.outerHTML.slice(0, 120))}`);
                });
            console.log(`PASS [${ui}]: once the frame has focus, a restart focuses the command box`);

            // 7: a menu in the start script doesn't take focus from the host either.
            await page.click('#host-input');
            await page.evaluate(() => { window.__version = 'four'; window.__menu = true; window.__port.postMessage({ type: 'restart', editor: 'pane' }); });
            await frameHandle().waitForFunction(() => (document.body?.innerText ?? '').includes('Pick one') && !document.getElementById('qv-start'), null, { timeout: 60000 })
                .catch(async () => { throw new Error(`[${ui}] no menu: start screen ${await frameHandle().evaluate(() => !!document.getElementById('qv-start'))}, text ${JSON.stringify((await output()).slice(-300))}`); });
            await page.waitForTimeout(500);
            if (!(await hostHasFocus())) throw new Error(`[${ui}] the start script's menu took focus from the host page: ${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80))}`);
            await page.evaluate(() => { window.__menu = false; });
            console.log(`PASS [${ui}]: a menu in the start script doesn't take focus from the host page`);

            if (errors.length) throw new Error(`[${ui}] page errors: ${JSON.stringify(errors)}`);
            await page.close();
        }
    } finally {
        await browser.close();
    }
});
