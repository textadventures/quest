// A player window runs the game's own JavaScript, which can call the
// window.electronGameSaves bridge (player-preload.ts) with any game id. It
// used to reach every game's saves that way: list, load, overwrite or delete
// them (#3268). Now the player's own startGame claims its game's saves before
// any game script runs, and main refuses every other game's, a second claim,
// and any call before the claim. Only the page main opened the window with
// may claim: any other page the game sends its window to may not.
//
// Uses Playwright's Electron launcher (through ../lib/electron.mjs) against the already-built
// src/ElectronApp/dist — run electron.sh once first (or the build steps
// inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { electron } from '../lib/electron.mjs';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

test('game-save-scope', async () => {
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');

    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    const gameDir = mkdtempSync(join(tmpdir(), 'quest-electron-play-'));

    const fixturesDir = join(import.meta.dirname, '..', 'fixtures');
    const aslxPath = join(gameDir, 'restart-test.aslx');
    copyFileSync(join(fixturesDir, 'restart-test.aslx'), aslxPath);
    copyFileSync(join(fixturesDir, 'restart-test.js'), join(gameDir, 'restart-test.js'));
    // The player keys a local game's saves by its file name.
    const ownGameId = 'restart-test.aslx';

    // Another game's save, already on disk.
    const otherGameId = 'other-game.quest';
    const otherSaveDir = join(userDataDir, 'saves', otherGameId);
    mkdirSync(otherSaveDir, { recursive: true });
    const otherManifest = JSON.stringify([{ slotIndex: 0, name: 'Other game\'s save', timestamp: 1, chromeStrings: null, location: null }]);
    writeFileSync(join(otherSaveDir, 'manifest.json'), otherManifest);
    writeFileSync(join(otherSaveDir, '0.bin'), 'other game\'s save');

    let app;
    try {
        app = await electron.launch({
            executablePath: electronExecutablePath,
            args: [electronAppDir, `--user-data-dir=${userDataDir}`],
        });
        const win = await app.firstWindow();
        await app.evaluate(({ dialog }, fp) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fp] });
        }, aslxPath);

        // Play the local game, as a player would: its page claims its own saves as it boots.
        await win.waitForSelector('button:has-text("Open a game file…")', { timeout: 30000 });
        const [playerWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.click('button:has-text("Open a game file…")'),
        ]);
        playerWindow.on('pageerror', err => console.log('[player] [pageerror]', err.message));
        await playerWindow.waitForFunction(() => document.title === 'Simple', null, { timeout: 30000 });

        // Calls one bridge method the way a game's own script could, and reports
        // whether it rejected, and the value if not.
        const call = (method, args) => playerWindow.evaluate(async ({ method, args }) => {
            try {
                const value = await window.electronGameSaves[method](...args);
                return { rejected: false, value: value instanceof Uint8Array ? new TextDecoder().decode(value) : value };
            } catch (err) {
                return { rejected: true, message: String(err?.message ?? err) };
            }
        }, { method, args });
        const expectRejected = async (method, args) => {
            const result = await call(method, args);
            if (!result.rejected) throw new Error(`${method}(${JSON.stringify(args)}) was accepted: ${JSON.stringify(result)}`);
        };

        // The game's own saves work.
        const ownSave = await call('save', [ownGameId, 0, new TextEncoder().encode('own save'), 'Own save']);
        if (ownSave.rejected) throw new Error(`saving the game's own save failed: ${ownSave.message}`);
        const ownLoad = await call('load', [ownGameId, 0]);
        if (ownLoad.rejected || ownLoad.value !== 'own save') throw new Error(`loading the game's own save gave ${JSON.stringify(ownLoad)}`);
        console.log('PASS: the game saves and loads its own saves');

        // Another game's saves are out of reach.
        await expectRejected('list', [otherGameId]);
        await expectRejected('load', [otherGameId, 0]);
        await expectRejected('save', [otherGameId, 0, new TextEncoder().encode('overwritten'), 'Overwritten']);
        await expectRejected('save', [otherGameId, 1, new TextEncoder().encode('added'), 'Added']);
        await expectRejected('rename', [otherGameId, 0, 'Renamed']);
        await expectRejected('delete', [otherGameId, 0]);
        await expectRejected('move', [otherGameId, 0, ownGameId, 5]);
        await expectRejected('move', [ownGameId, 0, otherGameId, 5]);
        console.log('PASS: list, load, save, rename, delete and move of another game\'s saves rejected');

        // The game can't widen its page's claim.
        await expectRejected('claim', [[ownGameId, otherGameId]]);
        await expectRejected('list', [otherGameId]);
        console.log('PASS: a second claim rejected');

        if (readFileSync(join(otherSaveDir, '0.bin'), 'utf-8') !== 'other game\'s save') throw new Error('the other game\'s save changed');
        if (readFileSync(join(otherSaveDir, 'manifest.json'), 'utf-8') !== otherManifest) throw new Error('the other game\'s manifest changed');
        if (existsSync(join(otherSaveDir, '1.bin'))) throw new Error('a save was added to the other game');
        console.log('PASS: the other game\'s save folder is untouched');

        // A game can send its window to another player page, such as
        // /player/?url= with a game it chose, named like the one whose saves it
        // wants: that page's own boot code would claim them. Only the page main
        // opened the window with may claim, so a later page gets nothing. No
        // game loads for this id, and this test claims as boot code would.
        const otherPageUrl = `${new URL(playerWindow.url()).origin}/player/?id=game-save-scope-no-such-game`;
        await Promise.all([
            playerWindow.waitForURL(otherPageUrl, { timeout: 10000 }),
            playerWindow.evaluate(url => { location.href = url; }, otherPageUrl),
        ]);
        await playerWindow.waitForFunction(() => !!window.electronGameSaves, null, { timeout: 30000 });
        await expectRejected('claim', [[otherGameId]]);
        await expectRejected('list', [otherGameId]);
        await expectRejected('list', [ownGameId]);
        console.log('PASS: a page the game navigated its window to can claim no saves');

        // Nor can a reload after history.replaceState has changed the address.
        const replacedUrl = `${new URL(playerWindow.url()).origin}/player/?source=local`;
        await playerWindow.evaluate(url => history.replaceState(null, '', url), replacedUrl);
        await Promise.all([
            playerWindow.waitForEvent('load', { timeout: 10000 }),
            playerWindow.evaluate(() => location.reload()),
        ]);
        await playerWindow.waitForFunction(() => !!window.electronGameSaves, null, { timeout: 30000 });
        await expectRejected('claim', [[otherGameId]]);
        console.log('PASS: a reload at a replaced address can claim no saves either');

        if (readFileSync(join(otherSaveDir, '0.bin'), 'utf-8') !== 'other game\'s save') throw new Error('the other game\'s save changed');

        // A game with an IFID keeps its saves under "ifid:<gameid>" (#3247), and the player moves
        // the ones it kept under its file name before that over as it boots. The page claims both
        // keys, so that move works, but still nothing else.
        const ifid = 'cccccccc-3333-4333-8333-cccccccccccc';
        const ifidGamePath = join(gameDir, 'ifid-game.aslx');
        writeFileSync(ifidGamePath, `<asl version="580">
  <include ref="English.aslx"/>
  <include ref="Core.aslx"/>
  <game name="Ifid game">
    <gameid>${ifid}</gameid>
  </game>
  <object name="room">
    <object name="player">
    </object>
  </object>
</asl>
`);
        const fileNameSaveDir = join(userDataDir, 'saves', 'ifid-game.aslx');
        mkdirSync(fileNameSaveDir, { recursive: true });
        writeFileSync(join(fileNameSaveDir, 'manifest.json'), JSON.stringify([{ slotIndex: 0, name: 'Old save', timestamp: 2, chromeStrings: null, location: null }]));
        // Only the game's <gameid> in it matters for the move.
        writeFileSync(join(fileNameSaveDir, '0.bin'), `<asl version="580"><game name="Ifid game"><gameid>${ifid}</gameid></game></asl>`);

        await app.evaluate(({ dialog }, fp) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fp] });
        }, ifidGamePath);
        const [ifidWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.click('button:has-text("Open a game file…")'),
        ]);
        ifidWindow.on('pageerror', err => console.log('[ifid player] [pageerror]', err.message));
        // The moved save makes the player ask "Continue your game?".
        await ifidWindow.waitForSelector('#qv-saves[open]', { timeout: 30000 });
        const ifidSaveDir = join(userDataDir, 'saves', encodeURIComponent(`ifid:${ifid}`));
        if (!existsSync(join(ifidSaveDir, '0.bin'))) throw new Error('the old save was not moved to the game\'s IFID key');
        const leftUnderFileName = JSON.parse(readFileSync(join(fileNameSaveDir, 'manifest.json'), 'utf-8'));
        if (leftUnderFileName.length !== 0) throw new Error(`saves left under the file name: ${JSON.stringify(leftUnderFileName)}`);
        console.log('PASS: the player moved the game\'s old save to its IFID key under its claim');

        const ifidCall = (method, args) => ifidWindow.evaluate(async ({ method, args }) => {
            try {
                await window.electronGameSaves[method](...args);
                return { rejected: false };
            } catch (err) {
                return { rejected: true, message: String(err?.message ?? err) };
            }
        }, { method, args });
        for (const id of [`ifid:${ifid}`, 'ifid-game.aslx']) {
            const result = await ifidCall('list', [id]);
            if (result.rejected) throw new Error(`listing claimed key ${id} failed: ${result.message}`);
        }
        for (const [method, args] of [['list', [otherGameId]], ['move', [otherGameId, 0, `ifid:${ifid}`, 9]], ['claim', [[otherGameId]]]]) {
            const result = await ifidCall(method, args);
            if (!result.rejected) throw new Error(`${method}(${JSON.stringify(args)}) was accepted in the IFID game's window`);
        }
        if (readFileSync(join(otherSaveDir, '0.bin'), 'utf-8') !== 'other game\'s save') throw new Error('the other game\'s save changed');
        console.log('PASS: the IFID game\'s page reaches its two keys and nothing else');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir, gameDir);
    }
});
