// A game with its own JavaScript restarts in a fresh page (wasm-player.js's restartInFreshPage), and
// in the desktop app main has to let that page carry on:
//   1. A local game restarts with its script and its picture, which main reads from its folder
//      (ipc/local-game.ts), and with nothing asking whether to leave.
//   2. It can still save, and load what it saved before (save-scope.ts), again after that.
//   3. It still can't reach another game's saves.
//   4. The stored game can't be read from the database another player window shares.
//
// Requires the app built: see the electron-build setup project.
import { test, expect } from '@playwright/test';
import { electron } from '../lib/electron.mjs';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';
import { mkdtempSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

test('restart-script', async () => {
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const executablePath = createRequire(join(electronAppDir, 'package.json'))('electron');
    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    const gameDir = mkdtempSync(join(tmpdir(), 'quest-electron-play-'));
    const fixturesDir = join(import.meta.dirname, '..', 'fixtures');
    const gamePath = join(gameDir, 'restart-fresh-page-test.aslx');
    writeFileSync(gamePath, readFileSync(join(fixturesDir, 'restart-fresh-page-test.aslx'), 'utf-8')
        .replace('</asl>', '  <command name="dot"><pattern>dot</pattern><script>picture ("dot.svg")</script></command>\n</asl>'));
    copyFileSync(join(fixturesDir, 'restart-fresh-page-test.js'), join(gameDir, 'restart-fresh-page-test.js'));
    writeFileSync(join(gameDir, 'dot.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');

    let app;
    try {
        app = await electron.launch({ executablePath, args: [electronAppDir, `--user-data-dir=${userDataDir}`] });
        const win = await app.firstWindow();
        await app.evaluate(({ dialog }, path) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] });
            globalThis.leavePrompts = 0;
            const showMessageBoxSync = dialog.showMessageBoxSync;
            dialog.showMessageBoxSync = (...args) => { globalThis.leavePrompts++; return showMessageBoxSync(...args); };
        }, gamePath);
        await win.waitForSelector('button:has-text("Open a game file…")', { timeout: 30000 });
        const [player] = await Promise.all([app.waitForEvent('window'), win.click('button:has-text("Open a game file…")')]);
        const errors = [];
        player.on('pageerror', err => errors.push(err.message));

        const started = () => player.waitForFunction(() => window.testKeyPresses !== undefined && !document.getElementById('qv-start')
            && !document.documentElement.classList.contains('qv-restart-page'), null, { timeout: 60000 });
        const fresh = async (restart) => {
            await player.evaluate(() => { window.testOldPage = true; });
            await restart();
            await expect(async () => expect(await player.evaluate(() => window.testOldPage ?? null)).toBeNull()).toPass({ timeout: 30000 });
            await started();
        };
        const coins = () => player.evaluate(() => window.QuestVivaTest.evaluate('game.coins'));
        const send = async (command) => {
            const input = player.locator('qv-command-bar input:visible').first();
            await input.fill(command);
            await input.press('Enter');
            await player.evaluate(() => window.WebPlayer.whenTurnOver());
        };
        const save = name => player.evaluate(n => GameSaver.save(n), name);
        const loadFirst = async () => {
            await player.evaluate(() => WebPlayer.onSaveClick());
            await player.locator('#qv-saves-list [data-slot]').last().click();
            await player.click('#qv-saves-confirm-yes');
        };

        await started();
        await send('coin');
        await expect.poll(coins).toBe('1');
        await save('One coin');
        await send('coin');

        // 4: what goes into the database, seen by the page just before it reloads
        await player.evaluate(() => {
            const put = IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put = function (value, ...rest) {
                if (this.name === 'restarts') sessionStorage.setItem('stored', new TextDecoder('latin1').decode(value.data));
                return put.call(this, value, ...rest);
            };
        });
        await fresh(() => player.evaluate(() => window.RestartGame()));
        const stored = await player.evaluate(() => sessionStorage.getItem('stored'));
        expect(stored.length).toBeGreaterThan(1000);
        expect(stored).not.toContain('RestartFreshPageTest');
        console.log('PASS: the stored game is encrypted');

        expect(await coins()).toBe('0');
        await send('dot');
        await player.waitForFunction(() => [...document.images].some(i => i.src.startsWith('data:image/svg') && i.naturalWidth > 0), null, { timeout: 15000 });
        console.log('PASS: the game restarts, and its files still come from its folder');

        expect(await player.evaluate(() => ({ refused: GameSaver.claimRefused(), canSave: WebPlayer.canSave() }))).toEqual({ refused: false, canSave: true });
        await save('No coins');
        await send('coin');
        await fresh(loadFirst);
        expect(await coins()).toBe('1');
        await send('coin');
        await expect.poll(coins).toBe('2');
        await save('Two coins');
        await fresh(loadFirst);
        expect(await player.evaluate(() => GameSaver.claimRefused())).toBe(false);
        console.log('PASS: it saves and loads after restarting, more than once');

        const other = await player.evaluate(async () => {
            const result = [];
            for (const call of [() => electronGameSaves.claim(['other-game.quest']), () => electronGameSaves.list('other-game.quest')]) {
                result.push(await call().then(() => 'accepted', () => 'refused'));
            }
            return result;
        });
        expect(other).toEqual(['refused', 'refused']);
        expect(await app.evaluate(() => globalThis.leavePrompts)).toBe(0);
        expect(errors).toEqual([]);
        console.log('PASS: another game\'s saves are still out of reach, and nothing asked whether to leave');
    } finally {
        // The game's timer counts as progress, so closing its window asks: Leave.
        await app?.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 1; });
        await app?.close();
        removeTempDirs(userDataDir, gameDir);
    }
});
