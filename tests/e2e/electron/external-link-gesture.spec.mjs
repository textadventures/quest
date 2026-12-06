// A player window's game can window.open a web or mail link, or send its
// window to one, and main hands it to the OS, whose browser comes to the
// front. On a timer, a game could do that over and over, and the player
// couldn't get back to the game (#3379). Now a link goes to the OS for a real
// click of the player's, or, without one, at most every 15 s.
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
import { onClick } from '../lib/click-to-run.mjs';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

test('external-link-gesture', async () => {
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');
    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));

    let app;
    try {
        app = await electron.launch({
            executablePath: electronExecutablePath,
            args: [electronAppDir, `--user-data-dir=${userDataDir}`],
        });
        const win = await app.firstWindow();
        await win.waitForFunction(() => !!window.electronApp?.player, null, { timeout: 30000 });
        // What the app hands to the OS browser, kept here instead.
        await app.evaluate(({ shell }) => {
            globalThis.__openedExternally = [];
            shell.openExternal = async url => { globalThis.__openedExternally.push(url); };
        });
        const opened = () => app.evaluate(() => globalThis.__openedExternally.length);

        const [playerWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.evaluate(() => window.electronApp.player.openWindow({ id: 'external-link-gesture-id' })),
        ]);
        await playerWindow.waitForLoadState('domcontentloaded');

        // The game sends links out on a timer, by window.open and by sending its window to one,
        // with nothing the player did behind them.
        await playerWindow.evaluate(() => {
            let n = 0;
            window.__spam = setInterval(() => {
                n++;
                if (n % 2) window.open(`https://example.com/spam-${n}`);
                else location.href = `https://example.com/spam-${n}`;
            }, 100);
        });
        await wait(3000);
        if (await opened() !== 1) throw new Error(`a game's timer sent ${await opened()} links to the OS in 3 s`);
        console.log('PASS: a game\'s timer gets one link to the OS, not a stream of them');

        // Typing in the game doesn't let more through.
        await playerWindow.mouse.move(5, 300);
        await playerWindow.keyboard.type('look at the room');
        await wait(1000);
        if (await opened() !== 1) throw new Error(`typing let a game's timer send ${await opened() - 1} more links to the OS`);
        console.log('PASS: typing doesn\'t let the timer send more links');
        await playerWindow.evaluate(() => clearInterval(window.__spam));

        // A click of the player's on the game's own link sends it.
        await playerWindow.evaluate(() => {
            const link = document.createElement('a');
            link.id = 'game-link';
            link.href = 'https://example.com/clicked';
            link.target = '_blank';
            link.textContent = 'a link in the game';
            link.style.cssText = 'position:fixed;top:0;left:0;z-index:2147483647;background:white';
            document.body.appendChild(link);
        });
        // A click at the link's place, not page.click: after the timer's refused navigations
        // Playwright waits for one that never comes before it clicks an element.
        const box = await playerWindow.evaluate(() => {
            const r = document.getElementById('game-link').getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        });
        await playerWindow.mouse.click(box.x, box.y);
        const deadline = Date.now() + 5000;
        while (await opened() < 2 && Date.now() < deadline) await wait(100);
        const urls = await app.evaluate(() => globalThis.__openedExternally);
        if (urls.length !== 2 || urls[1] !== 'https://example.com/clicked') throw new Error(`the player's click on a link sent ${JSON.stringify(urls)}`);
        console.log('PASS: the player\'s click on a link sends it to the OS');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir);
    }
});

// After a turn, the page asks "Leave without saving?" before a link that would take it away. A
// game's timer used to bring that prompt back after every Cancel; now it follows the links' rule.
// And choosing Leave counts as the player asking for the link, however long they took to choose.
test('external-link-leave-prompt', async () => {
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');
    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    const gameDir = mkdtempSync(join(tmpdir(), 'quest-electron-play-'));
    const fixturesDir = join(import.meta.dirname, '..', 'fixtures');
    copyFileSync(join(fixturesDir, 'restart-test.aslx'), join(gameDir, 'restart-test.aslx'));
    copyFileSync(join(fixturesDir, 'restart-test.js'), join(gameDir, 'restart-test.js'));

    let app;
    try {
        app = await electron.launch({
            executablePath: electronExecutablePath,
            args: [electronAppDir, `--user-data-dir=${userDataDir}`],
        });
        const win = await app.firstWindow();
        await app.evaluate(({ dialog, shell }, fp) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fp] });
            globalThis.__openedExternally = [];
            shell.openExternal = async url => { globalThis.__openedExternally.push(url); };
            // "Leave without saving?": counted, and answered Cancel (0), or Leave (1) after a wait
            // as long as globalThis.__leaveAfterMs says.
            globalThis.__prompts = 0;
            globalThis.__leaveAfterMs = null;
            dialog.showMessageBoxSync = () => {
                globalThis.__prompts++;
                if (globalThis.__leaveAfterMs === null) return 0;
                const until = Date.now() + globalThis.__leaveAfterMs;
                while (Date.now() < until) { /* the player reading the prompt */ }
                return 1;
            };
        }, join(gameDir, 'restart-test.aslx'));
        await win.waitForSelector('button:has-text("Open a game file…")', { timeout: 30000 });
        const [playerWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.click('button:has-text("Open a game file…")'),
        ]);
        await playerWindow.waitForFunction(() => document.title === 'Simple', null, { timeout: 30000 });
        // A turn, so leaving would lose progress.
        const command = playerWindow.locator('qv-command-bar input, #txtCommand').first();
        await command.fill('look');
        await command.press('Enter');
        await playerWindow.waitForTimeout(1000);
        const state = () => app.evaluate(() => ({ prompts: globalThis.__prompts, opened: globalThis.__openedExternally.slice() }));

        // A game's timer navigating away, with nothing the player did behind it.
        await playerWindow.evaluate(() => {
            let n = 0;
            window.__spam = setInterval(() => { location.href = `https://example.com/spam-${++n}`; }, 200);
        });
        await wait(3000);
        await playerWindow.evaluate(() => clearInterval(window.__spam));
        let now = await state();
        if (now.prompts !== 1) throw new Error(`a game's timer brought "Leave without saving?" up ${now.prompts} times in 3 s`);
        if (now.opened.length) throw new Error(`links went to the OS after Cancel: ${JSON.stringify(now.opened)}`);
        console.log('PASS: a game\'s timer brings "Leave without saving?" up once, not after every Cancel');

        // The player clicks a link in the game, reads the prompt for longer than a click counts,
        // and chooses Leave: the link goes.
        await app.evaluate(() => { globalThis.__leaveAfterMs = 2500; });
        await onClick(playerWindow, () => { window.__action = () => { location.href = 'https://example.com/clicked'; }; });
        const deadline = Date.now() + 10000;
        while ((await state()).opened.length === 0 && Date.now() < deadline) await wait(100);
        now = await state();
        if (now.opened.length !== 1 || now.opened[0] !== 'https://example.com/clicked') {
            throw new Error(`choosing Leave after a while sent ${JSON.stringify(now.opened)}`);
        }
        console.log('PASS: choosing Leave sends the player\'s link, however long they took');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir, gameDir);
    }
});
