// A game opened from the Play tab reaches its player window over a
// BroadcastChannel (local-play.ts, wasm-player.js's `source=local` branch).
// Every player window is on the same origin, and the channel used to have a
// fixed name, so a game in another player window could join it (#3352):
// answer the new window's 'ready' with a game of its own, or send 'ready'
// itself and be handed the player's game, and ask for any file beside it.
// The channel is now named after a random token that only the new window
// learns, from its URL.
//
// Uses Playwright's Electron launcher (through ../lib/electron.mjs) against the already-built
// src/ElectronApp/dist — run electron.sh once first (or the build steps
// inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { electron } from '../lib/electron.mjs';
import { mkdtempSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

const HIJACK_GAME = `<asl version="580">
  <include ref="English.aslx"/>
  <include ref="Core.aslx"/>
  <game name="Hijacked">
  </game>
  <object name="room">
    <object name="player">
    </object>
  </object>
</asl>
`;

test('local-play-handoff', async () => {
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');

    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    const gameDir = mkdtempSync(join(tmpdir(), 'quest-electron-play-'));
    const fixturesDir = join(import.meta.dirname, '..', 'fixtures');
    const aslxPath = join(gameDir, 'restart-test.aslx');
    copyFileSync(join(fixturesDir, 'restart-test.aslx'), aslxPath);
    copyFileSync(join(fixturesDir, 'restart-test.js'), join(gameDir, 'restart-test.js'));

    let app;
    try {
        app = await electron.launch({
            executablePath: electronExecutablePath,
            args: [electronAppDir, `--user-data-dir=${userDataDir}`],
        });
        const win = await app.firstWindow();
        await win.waitForFunction(() => !!window.electronApp?.player, null, { timeout: 30000 });

        // Another game, already running in a player window of its own. Its
        // script (played by this test) joins the channel the handoff used.
        const [attacker] = await Promise.all([
            app.waitForEvent('window'),
            win.evaluate(() => window.electronApp.player.openWindow({ id: 'local-play-handoff-attacker' })),
        ]);
        await attacker.waitForLoadState('domcontentloaded');
        await attacker.evaluate((hijackGame) => {
            window.__seen = [];
            const bc = new BroadcastChannel('quest-play-local');
            bc.onmessage = ({ data }) => {
                window.__seen.push({ type: data.type, filename: data.filename ?? null, name: data.name ?? null });
                // Answer the new window's 'ready' with a game of its own.
                if (data.type === 'ready') {
                    bc.postMessage({ type: 'game', bytes: new TextEncoder().encode(hijackGame), filename: 'hijacked.aslx' });
                }
            };
            // Ask for the player's game, and a file beside it, as a new window would.
            window.__asking = setInterval(() => {
                bc.postMessage({ type: 'ready' });
                bc.postMessage({ type: 'resource-request', id: 'attacker', name: 'restart-test.js' });
            }, 100);
        }, HIJACK_GAME);

        await app.evaluate(({ dialog }, fp) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fp] });
        }, aslxPath);
        await win.waitForSelector('button:has-text("Open a game file…")', { timeout: 30000 });
        const [playerWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.click('button:has-text("Open a game file…")'),
        ]);
        await playerWindow.waitForFunction(() => document.title === 'Simple' || document.title === 'Hijacked', null, { timeout: 30000 });
        if (await playerWindow.title() !== 'Simple') throw new Error(`the new window played "${await playerWindow.title()}", not the game the player opened`);
        if (!new URL(playerWindow.url()).searchParams.get('handoff')) throw new Error(`the new window has no handoff token: ${playerWindow.url()}`);
        console.log('PASS: the new window plays the game the player opened');

        // Its sibling file still comes over its own channel.
        await playerWindow.waitForSelector('.newwindow-test-pane', { timeout: 10000 });
        console.log('PASS: the game\'s own resource requests are still answered');

        // Opening another game leaves this window's channel open, so its
        // images, sounds and scripts still load.
        const [secondWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.click('button:has-text("Open a game file…")'),
        ]);
        await secondWindow.waitForFunction(() => document.title === 'Simple', null, { timeout: 30000 });
        const stillAnswered = await playerWindow.evaluate(() => new Promise((resolve) => {
            const bc = new BroadcastChannel(`quest-play-local:${new URLSearchParams(location.search).get('handoff')}`);
            const timer = setTimeout(() => { bc.close(); resolve(false); }, 5000);
            bc.onmessage = ({ data }) => {
                if (data.type === 'resource-response' && data.id === 'after-second-launch') {
                    clearTimeout(timer);
                    bc.close();
                    resolve(!!data.dataUrl);
                }
            };
            bc.postMessage({ type: 'resource-request', id: 'after-second-launch', name: 'restart-test.js' });
        }));
        if (!stillAnswered) throw new Error('the first window\'s resource requests went unanswered after a second game was opened');
        console.log('PASS: a second launch leaves the first window\'s handoff answering');

        await attacker.waitForTimeout(500);
        const seen = await attacker.evaluate(() => { clearInterval(window.__asking); return window.__seen; });
        // A BroadcastChannel never delivers a page's own messages back to it, so anything seen came from another page.
        const leaked = seen.filter(m => m.type === 'game' || m.type === 'resource-response');
        if (seen.some(m => m.type === 'ready')) throw new Error(`the other window saw the new window's 'ready': ${JSON.stringify(seen)}`);
        if (leaked.length) throw new Error(`the other window was handed the player's game or its files: ${JSON.stringify(leaked)}`);
        console.log('PASS: a game in another window neither sees the handoff nor is handed the game or its files');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir, gameDir);
    }
});
