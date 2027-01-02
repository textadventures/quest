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
// that the transcript is shown but neither payload ran. Also seeds a second
// transcript whose name (which the game picks too) is markup, and checks the
// list shows it as text.
//
// Uses Playwright's Electron launcher (through ../lib/electron.mjs) against the already-built
// src/ElectronApp/dist - run electron.sh once first (or the build steps
// inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { electron } from '../lib/electron.mjs';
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
    `<img src="does-not-exist.png" onerror="${payload('img')}">` +
    // Long enough to need scrolling: the frame must grow to fit it, or the
    // popup would only scroll, print and select one screenful.
    '@@@NEW_LINE@@@filler line'.repeat(300) + '@@@NEW_LINE@@@<p>END OF TRANSCRIPT</p>';

const EVIL_NAME = 'Evil <img src=x onerror="window.__pwnedName=typeof window.electronTranscripts">';

test('transcript-open-isolation', async () => {
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');

    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    const gameDir = mkdtempSync(join(tmpdir(), 'quest-electron-transcript-'));

    const transcriptName = 'Payload Game';
    mkdirSync(join(userDataDir, 'transcripts'));
    writeFileSync(join(userDataDir, 'transcripts', encodeURIComponent(transcriptName) + '.transcript'), TRANSCRIPT);
    writeFileSync(join(userDataDir, 'transcripts', encodeURIComponent(EVIL_NAME) + '.transcript'), 'evil');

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
        // Once the game has started, so the player's UI doesn't replace the link below.
        await playerWindow.waitForFunction(() => document.title === 'Simple', null, { timeout: 30000 });

        // The same relative link playercore.js's "view transcript" prints, clicked, as main opens
        // the viewer only for a gesture (#3366).
        await playerWindow.evaluate(() => {
            const link = document.createElement('a');
            link.id = 'view-transcript';
            link.href = 'TranscriptViewer/index.html';
            link.target = '_blank';
            link.textContent = 'view transcript';
            link.style.cssText = 'position:fixed;top:0;left:0;z-index:2147483647;background:white';
            document.body.appendChild(link);
        });
        const [viewer] = await Promise.all([
            app.waitForEvent('window'),
            playerWindow.click('#view-transcript'),
        ]);
        viewer.on('pageerror', err => console.log('[viewer] [pageerror]', err.message));
        await viewer.waitForLoadState('domcontentloaded');
        if (!(await viewer.evaluate(() => typeof window.electronTranscripts === 'object'))) {
            throw new Error('TranscriptViewer has no electronTranscripts bridge, so this test checks nothing');
        }

        const rows = viewer.locator('tr.transcript-entry-holder');
        await rows.nth(1).waitFor({ timeout: 10000 });
        const names = await viewer.locator('td.transcript-name').allInnerTexts();
        if (!names.includes(EVIL_NAME)) {
            throw new Error(`Transcript list doesn't show the markup name as text: ${JSON.stringify(names)}`);
        }
        await viewer.waitForTimeout(500);
        const namePwned = await viewer.evaluate(() => window.__pwnedName ?? null);
        if (namePwned) throw new Error(`Markup in a transcript's name ran in the TranscriptViewer: ${namePwned}`);
        console.log('PASS: a markup transcript name is listed as text');

        const openButton = rows.filter({ hasText: transcriptName }).locator('button.transcript-open-link');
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

        const fits = await popup.evaluate(() => {
            const frame = document.querySelector('iframe');
            const inner = frame?.contentDocument?.documentElement;
            return {
                frameHeight: frame?.getBoundingClientRect().height ?? 0,
                contentHeight: inner?.scrollHeight ?? -1,
                viewport: window.innerHeight,
            };
        });
        if (!(fits.contentHeight > fits.viewport && Math.abs(fits.frameHeight - fits.contentHeight) <= 1)) {
            throw new Error(`Transcript frame isn't sized to its content: ${JSON.stringify(fits)}`);
        }
        console.log('PASS: the frame is as tall as the whole transcript');
    } catch (err) {
        console.error('FAIL:', err.message);
        throw err;
    } finally {
        await app?.close();
        removeTempDirs(userDataDir, gameDir);
    }
});
