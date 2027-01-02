// The messages the editor's Debugger panel reads an embedded Preview with
// (docs/debugger-in-editor.md, step 2), with this spec's host page as the editor's Preview pane.
//   1. 'debug-watch' turns 'debug-changed' on: one now, and one after each turn.
//   2. 'debug-query' answers with the tabs, the list, and the selected item's detail, or no item
//      when it has gone.
//   3. 'debug-set' overrides an attribute, or says why it can't.
//   4. 'debug-run' runs a walkthrough, and says when it's done, or why it can't.
//   5. The Errors tab's query has the error list and no object list.
//   6. A request that isn't well formed gets no answer.
//   7. With 'debug-watch' off, a turn sends no 'debug-changed'.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const FIXTURE = 'debugger-test.aslx';

// The stand-in Preview pane: it answers the frame's 'ready' with a MessagePort and sends the game
// on it. window.ask posts a request and waits for the answer with its id.
const HOST_HTML = `<!DOCTYPE html>
<html><body>
<div id="frame-slot"></div>
<script>
window.__messages = [];
let nextId = 1;
const waiting = new Map();
window.ask = (message) => new Promise((resolve) => {
    const id = 'q' + nextId++;
    waiting.set(id, resolve);
    window.__port.postMessage({ ...message, id, editor: 'pane' });
});
window.changedCount = () => window.__messages.filter(m => m.type === 'debug-changed').length;
window.openPreview = async (src) => {
    const bytes = new Uint8Array(await (await fetch('/e2e-fixtures/${FIXTURE}')).arrayBuffer());
    const frame = document.createElement('iframe');
    frame.id = 'preview';
    frame.style.cssText = 'width:560px;height:700px;border:1px solid #888';
    window.addEventListener('message', (event) => {
        if (event.source !== frame.contentWindow || event.data?.type !== 'ready') return;
        const channel = new MessageChannel();
        window.__port = channel.port1;
        channel.port1.onmessage = ({ data }) => {
            window.__messages.push(data);
            if (data.id !== undefined && waiting.has(data.id)) {
                waiting.get(data.id)(data);
                waiting.delete(data.id);
            }
        };
        frame.contentWindow.postMessage({ type: 'preview-port' }, '*', [channel.port2]);
        channel.port1.postMessage({ type: 'game', editor: 'pane', bytes, filename: '${FIXTURE}' });
    });
    frame.src = src;
    document.getElementById('frame-slot').append(frame);
};
</script>
</body></html>`;

test('embed-debugger', async ({ baseURL }) => {
    test.setTimeout(180000);
    const browser = await chromium.launch();

    try {
        const context = await browser.newContext({ viewport: { width: 1000, height: 900 } });
        await context.route(`${baseURL}/embed-host.html`, route => route.fulfill({ contentType: 'text/html', body: HOST_HTML }));
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));
        await page.goto(`${baseURL}/embed-host.html`);
        await page.evaluate((src) => window.openPreview(src), '/?source=editor&embed=1');
        const frame = await (await page.waitForSelector('#preview')).contentFrame();
        await page.waitForFunction(() => window.__messages.some(m => m.type === 'state' && m.started), null, { timeout: 60000 });

        const ask = (message) => page.evaluate((m) => window.ask(m), message);
        const changedCount = () => page.evaluate(() => window.changedCount());
        const waitForChanged = async (after, what) => {
            try {
                await page.waitForFunction((n) => window.changedCount() > n, after, { timeout: 10000 });
            } catch {
                throw new Error(`No 'debug-changed' ${what}`);
            }
        };
        const command = async (text) => {
            const input = frame.locator('qv-command-bar input, #txtCommand').first();
            await input.fill(text);
            await input.press('Enter');
        };

        // 1: watching sends one 'debug-changed' straight away, and one after a turn.
        if (await changedCount() !== 0) throw new Error('A \'debug-changed\' came before the panel watched');
        await page.evaluate(() => window.__port.postMessage({ type: 'debug-watch', on: true, editor: 'pane' }));
        await waitForChanged(0, 'when the panel started watching');
        let before = await changedCount();
        await command('look');
        await waitForChanged(before, 'after a turn');
        console.log('PASS: \'debug-watch\' turns on \'debug-changed\', now and after each turn');

        // 2: a query.
        let { view, error } = await ask({ type: 'debug-query', tab: 'Objects', item: 'kitchen' });
        if (error) throw new Error(`The query failed: ${error}`);
        if (!view.types.includes('Objects')) throw new Error(`Expected an Objects tab, got ${JSON.stringify(view.types)}`);
        if (!view.items.includes('kitchen') || !view.items.includes('livingroom')) throw new Error(`Expected kitchen and livingroom in the list, got ${JSON.stringify(view.items)}`);
        if (view.item !== 'kitchen' || view.data?.description?.Value !== 'A kitchen.') throw new Error(`Expected the kitchen's description, got ${JSON.stringify({ item: view.item, description: view.data?.description })}`);
        if (view.running !== null || view.errorCount !== 0) throw new Error(`Expected nothing running and no errors, got ${JSON.stringify({ running: view.running, errorCount: view.errorCount })}`);
        ({ view } = await ask({ type: 'debug-query', tab: 'Objects', item: 'nosuchroom' }));
        if (view.item !== null || view.data !== undefined) throw new Error(`Expected no item for an object that isn't there, got ${JSON.stringify({ item: view.item, data: view.data })}`);
        ({ view } = await ask({ type: 'debug-query', tab: 'Walkthrough', item: 'basic' }));
        if (!view.items.includes('slow') || view.steps?.length !== 2 || view.steps[1] !== 'look') throw new Error(`Expected the basic walkthrough's steps, got ${JSON.stringify({ items: view.items, steps: view.steps })}`);
        console.log('PASS: \'debug-query\' answers with the tabs, the list and the item\'s detail');

        // 3: an override, and one that can't be.
        before = await changedCount();
        ({ error } = await ask({ type: 'debug-set', item: 'kitchen', attribute: 'description', value: '"A changed kitchen."' }));
        if (error) throw new Error(`The override failed: ${error}`);
        await waitForChanged(before, 'after an override');
        ({ view } = await ask({ type: 'debug-query', tab: 'Objects', item: 'kitchen' }));
        if (view.data.description.Value !== 'A changed kitchen.') throw new Error(`The override didn't change the value: ${view.data.description.Value}`);
        ({ error } = await ask({ type: 'debug-set', item: 'kitchen', attribute: 'description', value: 'this is not {{{ valid' }));
        if (!error) throw new Error('An override that isn\'t valid script gave no error');
        console.log('PASS: \'debug-set\' overrides an attribute, or says why it can\'t');

        // 4: a walkthrough run.
        before = await changedCount();
        ({ error } = await ask({ type: 'debug-run', name: 'basic' }));
        if (error) throw new Error(`The walkthrough failed: ${error}`);
        await waitForChanged(before, 'after a walkthrough');
        ({ view } = await ask({ type: 'debug-query', tab: 'Walkthrough', item: null }));
        if (view.running !== null) throw new Error(`A walkthrough is still running: ${view.running}`);
        ({ error } = await ask({ type: 'debug-run', name: 'nosuchwalkthrough' }));
        if (!error) throw new Error('A walkthrough that isn\'t there gave no error');
        console.log('PASS: \'debug-run\' runs a walkthrough and says when it\'s done, or why it can\'t');

        // 5: the Errors tab.
        ({ view } = await ask({ type: 'debug-query', tab: 'Errors', item: null }));
        if (!view.errors || view.errors.total !== view.errors.errors.length || view.items.length !== 0) throw new Error(`Expected the errors and no list, got ${JSON.stringify(view)}`);
        console.log('PASS: the Errors tab\'s query has the error list and no object list');

        // 6: requests that aren't well formed get no answer.
        await page.evaluate(() => {
            window.__port.postMessage({ type: 'debug-query', id: 'bad1', tab: 5, item: null, editor: 'pane' });
            window.__port.postMessage({ type: 'debug-query', id: 'bad2', tab: 'Objects', item: { x: 1 }, editor: 'pane' });
            window.__port.postMessage({ type: 'debug-set', id: 'bad3', item: 'kitchen', attribute: 'description', editor: 'pane' });
            window.__port.postMessage({ type: 'debug-query', id: 'bad4', tab: 'Objects', item: null, editor: 'someone-else' });
        });
        await page.waitForTimeout(500);
        const answered = await page.evaluate(() => window.__messages.filter(m => String(m.id).startsWith('bad')).map(m => m.id));
        if (answered.length) throw new Error(`Requests that aren't well formed were answered: ${JSON.stringify(answered)}`);
        console.log('PASS: a request that isn\'t well formed gets no answer');

        // 7: not watching, no 'debug-changed'.
        await page.evaluate(() => window.__port.postMessage({ type: 'debug-watch', on: false, editor: 'pane' }));
        before = await changedCount();
        await command('look');
        await page.waitForTimeout(1000);
        if (await changedCount() !== before) throw new Error('A \'debug-changed\' came after the panel stopped watching');
        console.log('PASS: with \'debug-watch\' off, a turn sends no \'debug-changed\'');

        if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
