// A player page claims its game's saves as it boots, and main refuses a claim
// for any other game (#3268). A catalog game the engine rejects used to leave
// the start screen's file pickers on that page, and a game picked there played
// but could never save (#3353). Now a page that has claimed its saves sends
// the player to the Play tab instead, which opens a game in a new window.
//
// Uses Playwright's Electron launcher (through ../lib/electron.mjs) against the already-built
// src/ElectronApp/dist — run electron.sh once first (or the build steps
// inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { electron } from '../lib/electron.mjs';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

const GAME_ID = 'failed-load-save-id';
const BROKEN_GAME_URL = 'https://games.example.invalid/broken/load-error-test.aslx';
const OK_GAME_URL = 'https://games.example.invalid/ok/ok-game.aslx';
const OK_GAME = `<asl version="580">
  <include ref="English.aslx"/>
  <include ref="Core.aslx"/>
  <game name="OK game">
  </game>
  <object name="room">
    <object name="player">
    </object>
  </object>
</asl>
`;

test('failed-load-save', async () => {
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');
    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    const brokenGame = readFileSync(join(import.meta.dirname, '..', 'fixtures', 'load-error-test.aslx'));

    let app;
    try {
        app = await electron.launch({
            executablePath: electronExecutablePath,
            args: [electronAppDir, `--user-data-dir=${userDataDir}`],
        });
        // The catalog game: textadventures.co.uk's API points at a game file
        // the engine rejects.
        const cors = { 'Access-Control-Allow-Origin': '*' };
        await app.context().route('https://textadventures.co.uk/api/**', route => {
            const url = new URL(route.request().url());
            if (url.pathname === `/api/game/${GAME_ID}`) {
                return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify({ sourceGameUrl: BROKEN_GAME_URL, name: 'Broken game' }) });
            }
            return route.fulfill({ headers: cors, status: 204, body: '' });
        });
        await app.context().route(BROKEN_GAME_URL, route => route.fulfill({ headers: cors, contentType: 'application/xml', body: brokenGame }));
        await app.context().route(OK_GAME_URL, route => route.fulfill({ headers: cors, contentType: 'application/xml', body: OK_GAME }));

        const win = await app.firstWindow();
        await win.waitForFunction(() => !!window.electronApp?.player, null, { timeout: 30000 });
        const [playerWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.evaluate(id => window.electronApp.player.openWindow({ id }), GAME_ID),
        ]);
        await playerWindow.waitForSelector('#qv-error', { state: 'visible', timeout: 30000 });
        const errorText = await playerWindow.$eval('#qv-error', el => el.textContent);
        if (!errorText.includes('missing_object')) throw new Error(`expected the engine's load error, got: ${JSON.stringify(errorText)}`);

        // The page claimed the catalog game's saves before the load failed.
        const ownList = await playerWindow.evaluate(async id => {
            try { await window.electronGameSaves.list(id); return true; } catch { return false; }
        }, GAME_ID);
        if (!ownList) throw new Error('the page did not claim its game\'s saves');

        const pickersVisible = await playerWindow.$eval('#qv-pickers', el => getComputedStyle(el).display !== 'none');
        if (pickersVisible) throw new Error('the start screen offers to pick another game on a page that can only save the failed one');
        if (!errorText.includes('open it from the Play tab')) throw new Error(`the error doesn't point to the Play tab: ${JSON.stringify(errorText)}`);
        console.log('PASS: a failed catalog game sends the player to the Play tab, not the start screen\'s pickers');

        // The other start-screen error (a boot that throws after the claim, such as the runtime
        // failing to start) does the same.
        const afterThrow = await playerWindow.evaluate(() => {
            showError(null, false, new Error('The runtime failed to start.'));
            return {
                pickers: getComputedStyle(document.getElementById('qv-pickers')).display,
                text: document.getElementById('qv-error').textContent,
            };
        });
        if (afterThrow.pickers !== 'none' || !afterThrow.text.includes('open it from the Play tab')) {
            throw new Error(`a boot error after the claim offers the pickers: ${JSON.stringify(afterThrow)}`);
        }
        console.log('PASS: a boot error after the claim also sends the player to the Play tab');

        // A page a game sends its window to can't claim (save-scope.ts), so a game played there
        // can't save: Save is off, rather than failing every time.
        const lockedUrl = `${new URL(playerWindow.url()).origin}/player/?url=${encodeURIComponent(OK_GAME_URL)}`;
        await playerWindow.evaluate(url => { location.href = url; }, lockedUrl);
        await playerWindow.waitForFunction(() => document.title === 'OK game', null, { timeout: 30000 });
        const locked = await playerWindow.evaluate(() => ({
            refused: GameSaver.claimRefused(),
            canSave: WebPlayer.canSave(),
            saveButton: getComputedStyle(document.getElementById('cmdSave')).display,
        }));
        if (!locked.refused || locked.canSave || locked.saveButton !== 'none') {
            throw new Error(`a game on a locked page still offers to save: ${JSON.stringify(locked)}`);
        }
        console.log('PASS: a game on a page main has locked plays with Save turned off');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir);
    }
});
