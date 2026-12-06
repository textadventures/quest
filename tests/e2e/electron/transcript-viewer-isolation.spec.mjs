// The TranscriptViewer gets transcript-viewer-preload.ts's bridge, which
// lists, reads and deletes every game's transcripts. A game's own script can
// window.open the viewer just as the player's "view transcript" link does.
// It used to open as the player window's popup, so window.open handed the
// game a same-origin reference to it, and through that the bridge (#3351).
// Main now opens the viewer as a window of its own: window.open gets null,
// and the viewer still works. It keeps to one window, and to its one page.
//
// Uses Playwright's Electron launcher against the already-built
// src/ElectronApp/dist — run electron.sh once first (or the build steps
// inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { _electron as electron } from 'playwright';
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

        // What a game's script would try: open the viewer, then use its bridge. A game's click
        // handler, so the player's click is the gesture main asks for (#3366).
        await playerWindow.evaluate(() => {
            const button = document.createElement('button');
            button.id = 'game-opens-viewer';
            button.textContent = 'Open';
            button.style.cssText = 'position:fixed;top:0;left:0;z-index:2147483647';
            button.addEventListener('click', () => {
                window.__reached = (async () => {
                    const w = window.open('TranscriptViewer/index.html?from=game#x');
                    if (!w) return { gotWindow: false };
                    // Before #3351 this was the viewer itself, same-origin with the game.
                    const deadline = Date.now() + 10000;
                    while (!w.electronTranscripts && Date.now() < deadline) await new Promise(r => setTimeout(r, 50));
                    if (!w.electronTranscripts) return { gotWindow: true, bridge: false };
                    const names = await w.electronTranscripts.list();
                    await w.electronTranscripts.delete('Other Game');
                    return { gotWindow: true, bridge: true, names };
                })();
            });
            document.body.appendChild(button);
        });
        const [viewer] = await Promise.all([
            app.waitForEvent('window'),
            playerWindow.click('#game-opens-viewer'),
        ]);
        const reached = await playerWindow.evaluate(() => window.__reached);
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

        // Opening it again reuses the same window (#3378 reloads it, rather than
        // bringing it forward): a game that can't close the windows it opens
        // can't pile them up either.
        await playerWindow.click('#game-opens-viewer');
        await viewer.waitForTimeout(1000);
        const viewerCount = await app.evaluate(({ BrowserWindow }) =>
            BrowserWindow.getAllWindows().filter(w => w.webContents.getURL().includes('/player/TranscriptViewer/')).length);
        if (viewerCount !== 1) throw new Error(`${viewerCount} TranscriptViewer windows are open`);
        await viewer.locator('td.transcript-name', { hasText: otherTranscript }).waitFor({ timeout: 10000 });
        console.log('PASS: opening the TranscriptViewer again reuses its one window');

        // Its DOWNLOAD button still works (a download isn't a navigation).
        const downloadPath = join(userDataDir, 'downloaded.txt');
        await app.evaluate(({ session }, savePath) => {
            session.defaultSession.once('will-download', (_event, item) => item.setSavePath(savePath));
        }, downloadPath);
        await viewer.locator('tr.transcript-entry-holder', { hasText: otherTranscript }).locator('button.transcript-download-link').click();
        const downloadDeadline = Date.now() + 10000;
        while (!existsSync(downloadPath) && Date.now() < downloadDeadline) await viewer.waitForTimeout(100);
        if (!existsSync(downloadPath)) throw new Error('DOWNLOAD saved nothing');
        console.log('PASS: the TranscriptViewer\'s DOWNLOAD still saves the transcript');

        // The viewer never leaves index.html: on a player page its bridge would
        // go to whatever game that page runs.
        const playerPageUrl = `${viewerUrl.origin}/player/?id=transcript-viewer-isolation-other`;
        await viewer.evaluate(url => { location.href = url; }, playerPageUrl);
        await new Promise(resolve => setTimeout(resolve, 1000));
        // Read from main: the refused navigation leaves Playwright's page waiting for one.
        const viewerUrls = await app.evaluate(({ BrowserWindow }) =>
            BrowserWindow.getAllWindows().map(w => w.webContents.getURL()).filter(u => !u.includes('?id=transcript-viewer-isolation-id')));
        if (viewerUrls.some(u => u.includes('transcript-viewer-isolation-other')) || !viewerUrls.some(u => u.endsWith('/player/TranscriptViewer/index.html'))) {
            throw new Error(`the TranscriptViewer navigated: ${JSON.stringify(viewerUrls)}`);
        }
        console.log('PASS: the TranscriptViewer can\'t be navigated to a player page');

        if (!existsSync(otherTranscriptPath)) throw new Error('the other game\'s transcript was deleted');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir);
    }
});
