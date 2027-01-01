// The Preview of a game with its own JavaScript, whose player restarts in a fresh page
// (wasm-player.js's restartInFreshPage), so the pane's frame loads again and gets a new link:
//   1. The pane's Restart plays the game with the .js file as it is now, its const and all, and
//      without the last run's timer.
//   2. Replay to here does too, and replays what was played.
//   3. The pane's new link works: its header knows the steps, and a picture of the game's loads.
//   4. A restart that fails to load the game can be tried again, with Restart and Replay to here.
//   5. A Preview in a tab restarts the same way.
// The player's side of it is in wasmplayer/restart-fresh-page.spec.mjs.
//
// Requires both dev servers running (./dev.sh): AppShell on 5174, proxying /player to WasmPlayer.
import { test, expect } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openPreview } from '../lib/open-preview.mjs';

const FOLDER = 'preview-restart-script';
const GAME = 'Preview Restart Script.aslx';
const script = version => `
const version = '${version}';
window.testTimers = window.testTimers ?? [];
setInterval(() => { window.testTimers.push(version); }, 100);
function showVersion() { QuestUI.addText('Script ' + version); }
`;

test('preview-restart-script', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
        const page = await context.newPage();
        const errors = [];
        context.on('page', p => p.on('pageerror', err => errors.push(err.message)));
        page.on('pageerror', err => errors.push(err.message));
        await page.addInitScript((folder) => {
            window.showDirectoryPicker = async () =>
                (await navigator.storage.getDirectory()).getDirectoryHandle(folder, { create: true });
        }, FOLDER);
        const disk = (name, content = null) => page.evaluate(async ([folder, name, content]) => {
            const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder);
            const handle = await dir.getFileHandle(name, { create: content !== null });
            if (content === null) return await (await handle.getFile()).text();
            const writable = await handle.createWritable();
            await writable.write(content);
            await writable.close();
        }, [FOLDER, name, content]);

        await page.goto(`${baseURL}/open`);
        await page.getByTestId('new-game').click();
        await page.fill('input[placeholder="Game name"]', GAME.replace('.aslx', ''));
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.check('input[name="where"][value="folder"]');
        await page.getByTestId('create-game').click();
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
        await disk('game.js', script('one'));
        await disk('dot.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
        await disk(GAME, (await disk(GAME)).replace('</asl>', `
  <javascript src="game.js"/>
  <command name="version"><pattern>version</pattern><script>JS.showVersion ()</script></command>
  <command name="dot"><pattern>dot</pattern><script>picture ("dot.svg")</script></command>
</asl>`));
        await page.getByText('Reloaded: the file was changed outside the editor.').waitFor({ timeout: 15000 });

        const output = target => target.locator('[data-qv-part="output"]');
        const ready = target => target.waitForFunction(() => window.testTimers && !document.getElementById('qv-start')
            && !document.documentElement.classList.contains('qv-restart-page'), null, { timeout: 60000 });
        const send = async (target, command) => {
            const input = target.locator('qv-command-bar input:visible').first();
            await input.fill(command);
            await input.press('Enter');
        };
        const fresh = async (target, restart) => {
            await target.evaluate(() => { window.testOldPage = true; });
            await restart();
            await expect(async () => expect(await target.evaluate(() => window.testOldPage ?? null)).toBeNull()).toPass({ timeout: 30000 });
            await ready(target);
        };
        const timersRunning = target => target.evaluate(async () => {
            window.testTimers = [];
            await new Promise(resolve => setTimeout(resolve, 1000));
            return [...new Set(window.testTimers)];
        });

        // 1
        const frame = await openPreview(page);
        await ready(frame);
        await send(frame, 'version');
        await expect(output(frame)).toContainText('Script one');
        await disk('game.js', script('two'));
        const pane = page.locator('.preview-pane');
        await fresh(frame, () => pane.getByRole('button', { name: 'Restart' }).click());
        expect(await timersRunning(frame)).toEqual(['two']);
        // The cursor went to the game with the click, and is still there.
        await page.keyboard.type('version');
        await page.keyboard.press('Enter');
        await expect(output(frame)).toContainText('Script two');
        console.log('PASS: Restart in the pane runs the edited script, alone');

        // 2
        await disk('game.js', script('three'));
        await expect(pane.getByRole('button', { name: 'Replay to here' })).toBeEnabled();
        await fresh(frame, () => pane.getByRole('button', { name: 'Replay to here' }).click());
        await expect(output(frame)).toContainText('Script three');
        expect(await timersRunning(frame)).toEqual(['three']);
        console.log('PASS: Replay to here runs the edited script and replays the command');

        // 3
        await send(frame, 'dot');
        await frame.waitForFunction(() => [...document.querySelectorAll('img')].some(i => i.src.startsWith('data:image/svg') && i.complete && i.naturalWidth > 0), null, { timeout: 15000 });
        await expect(pane.getByRole('button', { name: 'Replay to here' })).toHaveAttribute('title', /2/);
        console.log('PASS: the new link answers for the game\'s files, and the header knows its steps');

        // 4: the editor sends a game that doesn't load while window.breakGame is set
        await page.evaluate(() => {
            const post = MessagePort.prototype.postMessage;
            MessagePort.prototype.postMessage = function (message, ...rest) {
                const broken = window.breakGame && message?.type === 'game';
                return post.call(this, broken ? { ...message, bytes: new TextEncoder().encode('<asl version="610"><nonsense') } : message, ...rest);
            };
        });
        for (const name of ['Replay to here', 'Restart']) {
            await page.evaluate(() => { window.breakGame = true; });
            await pane.getByRole('button', { name }).click();
            await expect(frame.locator('#qv-error')).toBeVisible({ timeout: 30000 });
            await page.evaluate(() => { window.breakGame = false; });
            if (name === 'Replay to here') await expect(pane.getByRole('button', { name })).toBeEnabled();
            await fresh(frame, () => pane.getByRole('button', { name }).click());
            if (name === 'Replay to here') await expect(output(frame)).toContainText('Script three');
            else await expect(output(frame)).not.toContainText('Script three');
        }
        console.log('PASS: a restart that failed works once the game is fixed');

        // 5
        const tab = await openPreview(page, { mode: 'tab' });
        await ready(tab);
        await disk('game.js', script('four'));
        await fresh(tab, () => tab.click('#cmdRestart'));
        expect(await timersRunning(tab)).toEqual(['four']);
        console.log('PASS: a Preview in a tab restarts in a fresh page too');
        expect(errors).toEqual([]);
    } finally {
        await browser.close();
    }
});
