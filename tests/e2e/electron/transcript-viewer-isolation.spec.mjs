// The TranscriptViewer gets transcript-viewer-preload.ts's bridge, which
// lists, reads and deletes every game's transcripts. A game's own script can
// window.open the viewer just as the player's "view transcript" link does.
// It used to open as the player window's popup, so window.open handed the
// game a same-origin reference to it, and through that the bridge (#3351).
// Main now opens the viewer as a window of its own: window.open gets null,
// and the viewer still works.
//
// Uses Playwright's Electron launcher (through ../lib/electron.mjs) against the already-built
// src/ElectronApp/dist — run electron.sh once first (or the build steps
// inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { electron } from '../lib/electron.mjs';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

test('transcript-viewer-isolation', async () => {
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');

    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    // Another game's transcript, already on disk (transcript-store.ts's format).
    const otherTranscript = 'Other Game';
    const otherTranscriptPath = join(userDataDir, 'transcripts', encodeURIComponent(otherTranscript) + '.transcript');
    mkdirSync(join(userDataDir, 'transcripts'));
    writeFileSync(otherTranscriptPath, 'the other game\'s transcript');

    let app;
    try {
        app = await electron.launch({
            executablePath: electronExecutablePath,
            args: [electronAppDir, `--user-data-dir=${userDataDir}`],
        });
        const win = await app.firstWindow();
        await win.waitForFunction(() => !!window.electronApp?.player, null, { timeout: 30000 });

        // Any player window will do: the game's script is played by this test.
        const [playerWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.evaluate(() => window.electronApp.player.openWindow({ id: 'transcript-viewer-isolation-id' })),
        ]);
        await playerWindow.waitForFunction(() => !!window.electronTranscripts, null, { timeout: 30000 });

        // What a game's script would try: open the viewer, then use its bridge.
        const [viewer, reached] = await Promise.all([
            app.waitForEvent('window'),
            playerWindow.evaluate(async () => {
                const w = window.open('TranscriptViewer/index.html?from=game#x');
                if (!w) return { gotWindow: false };
                // Before #3351 this was the viewer itself, same-origin with the game.
                const deadline = Date.now() + 10000;
                while (!w.electronTranscripts && Date.now() < deadline) await new Promise(r => setTimeout(r, 50));
                if (!w.electronTranscripts) return { gotWindow: true, bridge: false };
                return { gotWindow: true, bridge: true, names: await w.electronTranscripts.list() };
            }),
        ]);
        if (reached.gotWindow) throw new Error(`window.open gave the game the TranscriptViewer window: ${JSON.stringify(reached)}`);
        console.log('PASS: window.open of the TranscriptViewer gives the game nothing back');

        // The viewer still opened, as main's own window, on its one page, with its bridge.
        await viewer.waitForLoadState('domcontentloaded');
        const viewerUrl = new URL(viewer.url());
        if (viewerUrl.pathname !== '/player/TranscriptViewer/index.html' || viewerUrl.search || viewerUrl.hash) {
            throw new Error(`the TranscriptViewer opened at ${viewer.url()}`);
        }
        await viewer.locator('td.transcript-name', { hasText: otherTranscript }).waitFor({ timeout: 10000 });
        if (await viewer.evaluate(() => window.opener !== null)) throw new Error('the TranscriptViewer has an opener');
        console.log('PASS: the TranscriptViewer opens at index.html, with no opener, and lists the transcripts');

        // A frame of the viewer in the game's own page gets no bridge: a
        // preload never runs in a frame.
        const framed = await playerWindow.evaluate(async () => {
            const frame = document.createElement('iframe');
            frame.src = 'TranscriptViewer/index.html';
            await new Promise(resolve => { frame.onload = resolve; document.body.appendChild(frame); });
            // A frame the static server refuses to be framed in shows an error page of another
            // origin, which the game can't reach at all.
            try {
                return typeof frame.contentWindow.electronTranscripts;
            } catch (err) {
                return err.name;
            }
        });
        if (framed !== 'undefined' && framed !== 'SecurityError') throw new Error(`a framed TranscriptViewer has a ${framed} electronTranscripts`);
        console.log('PASS: a TranscriptViewer framed by the game has no bridge');

        if (!existsSync(otherTranscriptPath)) throw new Error('the other game\'s transcript was deleted');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir);
    }
});
