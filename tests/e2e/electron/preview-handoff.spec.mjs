// The editor's Preview in a window of its own gets the game, and its files,
// over a BroadcastChannel (editor-store.ts's broadcastPreviewLink,
// wasm-player.js's `source=editor` branch). In the desktop app every player
// window is on the editor's origin, and the channel used to have a fixed name
// (`quest-preview`), so a game in another player window could join it
// (#3359): send 'ready' and be handed the project being edited, ask for files
// in its folder, or answer the new Preview's 'ready' with a game of its own.
// The channel is now named after a random token that only the Preview
// window learns, from its URL. The attacker here also tries the names a
// guessable token would give, so the spec fails if the token ever becomes one.
//
// The Preview window is also on the editor's origin, so it is opened without
// an opener: through window.opener, a game in it could reach the editor
// page's electronApp (files, dialogs).
//
// Uses Playwright's Electron launcher against the already-built
// src/ElectronApp/dist — run electron.sh once first (or the build steps
// inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { _electron as electron } from 'playwright';
import { mkdtempSync } from 'node:fs';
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

test('preview-handoff', async () => {
    test.setTimeout(180000);
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');

    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    const gamesRoot = mkdtempSync(join(tmpdir(), 'quest-electron-games-'));

    let app;
    try {
        app = await electron.launch({
            executablePath: electronExecutablePath,
            args: [electronAppDir, `--user-data-dir=${userDataDir}`],
        });
        const win = await app.firstWindow();
        await win.waitForFunction(() => !!window.electronApp?.player, null, { timeout: 30000 });

        // Another game, already running in a player window of its own. Its
        // script (played by this test) joins the channel the Preview used.
        const [attacker] = await Promise.all([
            app.waitForEvent('window'),
            win.evaluate(() => window.electronApp.player.openWindow({ id: 'preview-handoff-attacker' })),
        ]);
        await attacker.waitForLoadState('domcontentloaded');
        await attacker.evaluate((hijackGame) => {
            window.__seen = [];
            // The old fixed name, and the names a guessable token would give.
            window.__channels = ['quest-preview', 'quest-preview:', 'quest-preview:undefined', 'quest-preview:null',
                'quest-preview:0', 'quest-preview:1', 'quest-preview:00000000000000000000000000000000'].map((name) => {
                const bc = new BroadcastChannel(name);
                bc.onmessage = ({ data }) => {
                    window.__seen.push({ channel: name, type: data.type, filename: data.filename ?? null });
                    // Answer the new Preview's 'ready' with a game of its own.
                    if (data.type === 'ready') {
                        bc.postMessage({ type: 'game', bytes: new TextEncoder().encode(hijackGame), filename: 'hijacked.aslx' });
                    }
                };
                return bc;
            });
            // Ask for the project, and a file in its folder, as a Preview would.
            window.__asking = setInterval(() => {
                for (const bc of window.__channels) {
                    bc.postMessage({ type: 'ready' });
                    bc.postMessage({ type: 'resource-request', id: 'attacker', name: 'Pane.aslx' });
                }
            }, 100);
        }, HIJACK_GAME);

        // A new game in the editor.
        await app.evaluate(({ dialog }, dir) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
        }, gamesRoot);
        await win.waitForSelector('a:has-text("Create")', { timeout: 30000 });
        await win.click('a:has-text("Create")');
        await win.fill('input[placeholder="Game name"]', 'Pane');
        await win.waitForSelector('text=Text adventure', { timeout: 10000 });
        await win.click('button:has-text("Change location…")');
        await win.waitForFunction((dir) => document.body.innerText.includes(dir), gamesRoot, { timeout: 10000 });
        await win.click('button:has-text("Create")');
        await win.waitForSelector('button[title="Preview game"]', { timeout: 30000 });

        // Preview it, in a window of its own.
        const [previewWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.click('button[title="Preview game"]'),
        ]);
        await previewWindow.waitForFunction(() => document.title === 'Pane' || document.title === 'Hijacked', null, { timeout: 60000 });
        if (await previewWindow.title() !== 'Pane') throw new Error(`the Preview played "${await previewWindow.title()}", not the game being edited`);
        if (!new URL(previewWindow.url()).searchParams.get('handoff')) throw new Error(`the Preview has no handoff token: ${previewWindow.url()}`);
        console.log('PASS: the Preview window plays the game being edited, on its own channel');

        const reach = await previewWindow.evaluate(() => {
            let opener = null;
            try { opener = window.opener; } catch { opener = null; }
            let bridge = false;
            try { bridge = !!(opener && opener.electronApp); } catch { bridge = false; }
            return { hasOpener: opener !== null, bridge };
        });
        if (reach.hasOpener || reach.bridge) throw new Error(`a game in the Preview can reach the editor window: ${JSON.stringify(reach)}`);
        console.log('PASS: a game in the Preview has no opener, so it can\'t reach the editor\'s electronApp');

        // noopener mustn't cost the window its own bridges: main still opens it through the
        // editor's window-open handler, with player-preload.js (saves, transcripts, settings).
        const bridges = await previewWindow.evaluate(() => ({
            transcripts: typeof window.electronTranscripts,
            saves: typeof window.electronGameSaves,
            settings: typeof window.electronPlayerSettings,
        }));
        if (Object.values(bridges).some(t => t !== 'object')) throw new Error(`the Preview window is missing a player bridge: ${JSON.stringify(bridges)}`);
        console.log('PASS: the Preview window still has the player bridges (saves, transcripts, settings)');

        await attacker.waitForTimeout(500);
        const seen = await attacker.evaluate(() => { clearInterval(window.__asking); return window.__seen; });
        if (seen.some(m => m.type === 'ready')) throw new Error(`the other window saw the Preview's 'ready': ${JSON.stringify(seen)}`);
        // A BroadcastChannel never delivers a page's own messages back to it, so anything seen came from another page.
        const leaked = seen.filter(m => m.type === 'game' || m.type === 'resource-response');
        if (leaked.length) throw new Error(`the other window was handed the project or its files: ${JSON.stringify(leaked)}`);
        console.log('PASS: a game in another window neither sees the Preview\'s handoff nor is handed the project or its files');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir, gamesRoot);
    }
});
