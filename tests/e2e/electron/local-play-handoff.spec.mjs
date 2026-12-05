// A game opened from the Play tab used to reach its player window over a
// BroadcastChannel (local-play.ts, wasm-player.js's `source=local` branch).
// Every player window is on the same origin, and the channel used to have a
// fixed name, so a game in another player window could join it (#3352):
// answer the new window's 'ready' with a game of its own, or send 'ready'
// itself and be handed the player's game, and ask for any file beside it.
// The channel was then named after a random token that only the new window
// learns, from its URL; since #3368 main hands the window its game and files
// itself, and there's no channel at all.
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
        console.log('PASS: the new window plays the game the player opened');

        // Its sibling file still loads (from main, since #3368).
        await playerWindow.waitForSelector('.newwindow-test-pane', { timeout: 10000 });
        console.log('PASS: the game\'s own files still load');

        // Opening another game leaves this window's files loading.
        const [secondWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.click('button:has-text("Open a game file…")'),
        ]);
        await secondWindow.waitForFunction(() => document.title === 'Simple', null, { timeout: 30000 });
        const stillLoads = await playerWindow.evaluate(async () => (await getResourceUrl('restart-test.js')).startsWith('data:'));
        if (!stillLoads) throw new Error('the first window\'s files stopped loading after a second game was opened');
        console.log('PASS: a second launch leaves the first window\'s files loading');

        // The other window, opened for a catalog game, gets neither the game nor its files from main.
        const fromMain = await attacker.evaluate(async () => ({
            game: await window.electronLocalGame.get(),
            file: await window.electronLocalGame.getResource('restart-test.js'),
        }));
        if (fromMain.game !== null || fromMain.file !== null) throw new Error(`another window was handed the game or its files by main: ${JSON.stringify(fromMain)}`);
        console.log('PASS: another window gets nothing from electronLocalGame');

        // A local-play page with no game of its own (here the other window, sent to one) says so,
        // and to open the game again: not the browser's message about a Play tab going away.
        await attacker.evaluate(() => { clearInterval(window.__asking); });
        const seenBefore = await attacker.evaluate(() => window.__seen);
        const localUrl = `${new URL(attacker.url()).origin}/player/?source=local`;
        await attacker.evaluate(url => { location.href = url; }, localUrl);
        await attacker.waitForSelector('#qv-error', { state: 'visible', timeout: 30000 });
        const noGameText = await attacker.$eval('#qv-error', el => el.textContent);
        if (!noGameText.includes('Open the game again from the Play tab') || noGameText.includes('Couldn\'t reconnect')) {
            throw new Error(`a local-play page with no game shows: ${JSON.stringify(noGameText)}`);
        }
        console.log('PASS: a local-play page with no game asks the player to open it again');

        const seen = seenBefore;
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
