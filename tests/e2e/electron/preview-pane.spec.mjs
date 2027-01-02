// The editor's Preview pane in the desktop app (#2937, docs/preview-pane-and-replay.md, step 5).
// The pane's player comes from the static server's player-only port, as http://localhost:<port>,
// so the game in it is on another site from the editor (http://127.0.0.1:<port>) and can't reach
// the editor window's window.electronApp, which can read and write files. Checks that:
//   1. Preview plays the game in the pane, from that other origin, with no electronApp of its own.
//   2. The game can't reach the editor window: not through window.parent or window.top, not by
//      framing a page from the editor's port inside the pane (which would be the editor's origin),
//      not by navigating the editor window, and not by opening a player window (which gets the
//      player windows' preload). Web links still go to the OS browser.
//   3. The pane's Open in new window opens the usual Preview window, with the player windows'
//      preload, and no opener, which would be the editor window.
//
// Uses Playwright's Electron launcher (through ../lib/electron.mjs) against the already-built src/ElectronApp/dist - run
// electron.sh once first (or the build steps inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { electron } from '../lib/electron.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

test('preview-pane', async () => {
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
        const errors = [];
        win.on('pageerror', err => errors.push(`[editor] ${err.message}`));

        // What the app hands to the OS browser, kept here instead
        await app.evaluate(({ shell }) => {
            globalThis.__openedExternally = [];
            shell.openExternal = async (url) => { globalThis.__openedExternally.push(url); };
        });
        const openedExternally = () => app.evaluate(() => globalThis.__openedExternally);

        // A new game
        await app.evaluate(({ dialog }, dir) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
        }, gamesRoot);
        await win.waitForSelector('a:has-text("Create")', { timeout: 30000 });
        await win.click('a:has-text("Create")');
        await win.getByTestId('new-game').click({ timeout: 30000 });
        await win.fill('input[placeholder="Game name"]', 'Pane');
        await win.waitForSelector('text=Text adventure', { timeout: 10000 });
        await win.click('button:has-text("Change location…")');
        await win.waitForFunction((dir) => document.body.innerText.includes(dir), gamesRoot, { timeout: 10000 });
        await win.getByTestId('create-game').click();
        await win.waitForSelector('button[title="Preview game"]', { timeout: 30000 });
        const editorOrigin = new URL(win.url()).origin;

        // 1: the pane
        const windowsBefore = app.windows().length;
        await win.click('button[title="Preview game"]');
        const frame = await (await win.waitForSelector('.preview-pane iframe', { timeout: 10000 })).contentFrame();
        await frame.waitForSelector('qv-command-bar input', { state: 'visible', timeout: 60000 });
        if (app.windows().length !== windowsBefore) throw new Error('Preview opened a window instead of the pane');
        const frameUrl = new URL(frame.url());
        if (frameUrl.hostname !== 'localhost' || frameUrl.origin === editorOrigin) {
            throw new Error(`The pane's player isn't on another site from the editor (${editorOrigin}): ${frame.url()}`);
        }
        if (await frame.evaluate(() => typeof window.electronApp) !== 'undefined') throw new Error('The pane\'s player has window.electronApp');
        console.log(`PASS: Preview plays the game in the pane, from ${frameUrl.origin}`);

        // The player-only port answers on ::1 too, so localhost reaches it whichever address
        // Chromium tries first (where the machine has IPv6)
        const v6 = await app.evaluate(async (_electron, port) => {
            const http = process.mainModule.require('node:http');
            return await new Promise((resolve) => {
                const req = http.get({ host: '::1', port, path: '/player/' }, (res) => { res.resume(); resolve(res.statusCode); });
                req.on('error', (err) => resolve(err.code));
            });
        }, Number(frameUrl.port));
        if (v6 !== 200 && v6 !== 'EADDRNOTAVAIL' && v6 !== 'EAFNOSUPPORT') throw new Error(`The player-only port doesn't answer on ::1: ${v6}`);
        console.log(`PASS: the player-only port answers on ::1 (${v6})`);

        // Another origin gets only the features the frame's allow attribute gives: a game's
        // controller, sound and videos still work
        const features = await frame.evaluate(() => ['gamepad', 'autoplay', 'encrypted-media', 'fullscreen']
            .filter(f => !document.featurePolicy?.allowsFeature(f)));
        if (features.length) throw new Error(`The pane's frame isn't allowed: ${features.join(', ')}`);
        // With no preload, there's nowhere to keep a transcript: the player says so, rather than
        // offering a viewer that has nothing in it
        if (await frame.evaluate(() => window.WebPlayer.appendToTranscript('Pane', 'text')) !== false) {
            throw new Error('The pane\'s player claims to keep a transcript, with nowhere to keep it');
        }
        console.log('PASS: the frame gets the gamepad, autoplay and video features, and no transcripts');

        // 2: the game can't reach the editor window
        const reach = await frame.evaluate(() => {
            const found = [];
            for (const [name, w] of [['parent', window.parent], ['top', window.top]]) {
                try {
                    if (w.electronApp !== undefined) found.push(name);
                } catch { /* cross-origin, as it should be */ }
            }
            return found;
        });
        if (reach.length) throw new Error(`The pane's game can reach electronApp through ${reach.join(', ')}`);
        console.log('PASS: the game can\'t reach electronApp through window.parent or window.top');

        // A page from the editor's port, framed inside the pane, would be the editor's origin
        await frame.evaluate((origin) => {
            for (const path of ['/player/', '/']) {
                const nested = document.createElement('iframe');
                nested.className = 'nested-test-frame';
                nested.src = origin + path;
                document.body.appendChild(nested);
            }
        }, editorOrigin);
        await win.waitForTimeout(2000);
        for (const f of win.frames()) {
            if (f === win.mainFrame() || f === frame) continue;
            let reached;
            try {
                reached = await f.evaluate(() => {
                    try { return typeof window.top.electronApp; } catch { return 'blocked'; }
                });
            } catch {
                reached = 'gone';
            }
            if (reached === 'object') throw new Error(`A page from the editor's port framed in the pane reached electronApp: ${f.url()}`);
        }
        await frame.evaluate(() => document.querySelectorAll('.nested-test-frame').forEach(e => e.remove()));
        console.log('PASS: the editor\'s port can\'t be framed inside the pane');

        // Navigating the whole window, after a click in the game (so the frame has user activation)
        const editorUrl = win.url();
        for (const target of [`${editorOrigin}/player/`, 'https://example.com/']) {
            await frame.evaluate((url) => {
                const button = document.createElement('button');
                button.id = 'nav-test';
                button.textContent = 'Go';
                button.style.cssText = 'position:fixed;top:0;left:0;z-index:99999';
                button.onclick = () => { window.top.location.href = url; };
                document.body.appendChild(button);
            }, target);
            await frame.click('#nav-test');
            await win.waitForTimeout(1500);
            if (win.url() !== editorUrl) throw new Error(`The pane's game navigated the editor window to ${win.url()}`);
            await frame.evaluate(() => document.getElementById('nav-test')?.remove());
        }
        console.log('PASS: the game can\'t navigate the editor window');

        // Opening a player window from the frame, which would get the player windows' preload
        await frame.evaluate((origin) => { window.open(`${origin}/player/?source=editor`, '_blank'); }, editorOrigin);
        await frame.evaluate((origin) => { window.open(`${origin}/player/?source=editor`, '_blank', 'noreferrer'); }, editorOrigin);
        await frame.evaluate(() => { window.open('https://example.com/from-the-game', '_blank'); });
        await win.waitForTimeout(1500);
        if (app.windows().length !== windowsBefore) throw new Error(`The pane's game opened a window: ${app.windows().map(w => w.url()).join(', ')}`);
        const external = await openedExternally();
        if (!external.includes('https://example.com/from-the-game')) throw new Error(`A web link from the game didn't go to the OS browser: ${JSON.stringify(external)}`);
        console.log('PASS: the game can\'t open a player window, and its web links go to the OS browser');

        // 3: Open in new window
        const [previewWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.click('.preview-pane button[title="Open in new window"]'),
        ]);
        await previewWindow.waitForSelector('qv-command-bar input', { state: 'visible', timeout: 60000 });
        if (new URL(previewWindow.url()).origin !== editorOrigin) throw new Error(`The Preview window isn't on the editor's port: ${previewWindow.url()}`);
        if (await previewWindow.evaluate(() => typeof window.electronTranscripts) !== 'object') throw new Error('The Preview window has no player-window preload');
        if (await previewWindow.evaluate(() => { try { return typeof window.opener?.electronApp; } catch { return 'blocked'; } }) === 'object') {
            throw new Error('The game in the Preview window can reach the editor\'s electronApp through window.opener');
        }
        if (await win.locator('.preview-pane').count()) throw new Error('The pane stayed open after Open in new window');
        console.log('PASS: Open in new window opens the Preview window, with its preload');

        if (errors.length) throw new Error(`Errors: ${JSON.stringify(errors)}`);
    } catch (err) {
        console.error('FAIL:', err.message);
        throw err;
    } finally {
        await app?.close();
        removeTempDirs(userDataDir, gamesRoot);
    }
});
