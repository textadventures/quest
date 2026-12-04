// The TranscriptViewer's OPEN button shows a transcript's HTML, which a game
// wrote with writeToTranscript, so it is untrusted. It used to
// document.write that HTML into an about:blank popup, which is same-origin
// with the TranscriptViewer window. A script in the transcript could then
// reach opener.electronTranscripts (transcript-viewer-preload.ts), which can
// list, read and delete every game's transcripts.
//
// Seeds a transcript with a <script> and an <img onerror> payload straight
// into userData/transcripts (transcript-store.ts's format), opens the
// TranscriptViewer from a player window (so it gets its preload through
// ipc/player.ts's attachTranscriptWindowHandling), clicks OPEN, and checks
// that the transcript is shown but neither payload ran.
//
// Uses Playwright's _electron launcher against the already-built
// src/ElectronApp/dist - run electron.sh once first (or the build steps
// inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { _electron as electron } from 'playwright';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

const VISIBLE_TEXT = 'You are in a quiet room.';

// Each payload records what it could reach on every window it can see, so a
// run that only half-works still fails.
function payload(tag) {
    return `(function(){var w=[window.opener,window.parent&&window.parent.opener,window.top&&window.top.opener];` +
        `for(var i=0;i<w.length;i++){try{if(w[i]){w[i].__pwned=w[i].__pwned||[];w[i].__pwned.push('${tag}:'+typeof w[i].electronTranscripts);}}catch(e){}}` +
        `try{window.top.__pwnedSelf='${tag}';}catch(e){}})()`;
}

const TRANSCRIPT =
    `<p>${VISIBLE_TEXT}</p>@@@NEW_LINE@@@` +
    `<script>${payload('script')}</script>@@@NEW_LINE@@@` +
    `<img src="does-not-exist.png" onerror="${payload('img')}">`;

test('transcript-open-isolation', async () => {
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');

    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    const gameDir = mkdtempSync(join(tmpdir(), 'quest-electron-transcript-'));

    const transcriptName = 'Payload Game';
    mkdirSync(join(userDataDir, 'transcripts'));
    writeFileSync(join(userDataDir, 'transcripts', encodeURIComponent(transcriptName) + '.transcript'), TRANSCRIPT);

    const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');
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
        win.on('pageerror', err => console.log('[editor] [pageerror]', err.message));

        await app.evaluate(({ dialog }, fp) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fp] });
        }, aslxPath);

        await win.waitForSelector('button:has-text("Open a game file…")', { timeout: 30000 });
        const [playerWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.click('button:has-text("Open a game file…")'),
        ]);
        await playerWindow.waitForLoadState('domcontentloaded');

        // The same relative link playercore.js's "view transcript" prints.
        const [viewer] = await Promise.all([
            app.waitForEvent('window'),
            playerWindow.evaluate(() => { window.open('TranscriptViewer/index.html'); }),
        ]);
        viewer.on('pageerror', err => console.log('[viewer] [pageerror]', err.message));
        await viewer.waitForLoadState('domcontentloaded');
        if (!(await viewer.evaluate(() => typeof window.electronTranscripts === 'object'))) {
            throw new Error('TranscriptViewer has no electronTranscripts bridge, so this test checks nothing');
        }

        const openButton = viewer.locator('button.transcript-open-link');
        await openButton.waitFor({ timeout: 10000 });
        const [popup] = await Promise.all([
            app.waitForEvent('window'),
            openButton.click(),
        ]);
        popup.on('pageerror', err => console.log('[popup] [pageerror]', err.message));

        // The transcript is shown, wherever in the popup it ends up.
        const shown = async () => {
            for (const frame of popup.frames()) {
                try {
                    if ((await frame.evaluate(() => document.body?.innerText ?? '')).includes(VISIBLE_TEXT)) return true;
                } catch { /* frame went away */ }
            }
            return false;
        };
        const deadline = Date.now() + 10000;
        while (!(await shown())) {
            if (Date.now() > deadline) throw new Error(`Transcript popup never showed "${VISIBLE_TEXT}"`);
            await popup.waitForTimeout(100);
        }
        console.log('PASS: transcript shown');

        // Give the img's onerror time to fire (the request fails fast).
        await popup.waitForTimeout(1000);

        const viewerPwned = await viewer.evaluate(() => window.__pwned ?? null);
        if (viewerPwned) {
            throw new Error(`Transcript script reached the TranscriptViewer window: ${JSON.stringify(viewerPwned)}`);
        }
        const popupPwned = await popup.evaluate(() => window.__pwnedSelf ?? null);
        if (popupPwned) {
            throw new Error(`Transcript script ran in the popup's top window: ${popupPwned}`);
        }
        console.log('PASS: neither payload reached the opener or its bridge');
    } catch (err) {
        console.error('FAIL:', err.message);
        throw err;
    } finally {
        await app?.close();
        removeTempDirs(userDataDir, gameDir);
    }
});
