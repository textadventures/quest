// Regression coverage for issue #3266: a game could navigate its player
// window to any website, and that page kept player-preload.ts's bridges
// (window.electronGameSaves and the rest). A player window now stays on the
// player's own pages: a web link the game navigates to opens in the OS
// browser instead, and anything else is dropped.
//
// Replaces shell.openExternal in the main process with a recorder, so nothing
// really opens. The player window is a catalog one: the guard is attached
// when the window is created, so the game itself needn't boot.
//
// Uses Playwright's Electron launcher (through ../lib/electron.mjs) against the already-built
// src/ElectronApp/dist - run electron.sh once first (or the build steps
// inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { electron } from '../lib/electron.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

const EXTERNAL = 'https://example.org/x';

// Runs a link-opening action as the player's click would: a game's link goes to the OS only for
// a real click (or now and then without one, #3379), so each one here is a button that is
// clicked. The action is set up first, and the button only calls it.
async function onClick(page, setUp, arg) {
    await page.evaluate(setUp, arg);
    await page.evaluate(() => {
        const button = document.createElement('button');
        button.id = 'run-on-click';
        button.textContent = 'Run';
        button.style.cssText = 'position:fixed;top:0;left:0;z-index:2147483647';
        button.onclick = () => { button.remove(); window.__action(); };
        document.body.appendChild(button);
    });
    // A click at the button's place, not page.click: after a refused navigation Playwright waits
    // for one that never comes before it clicks an element.
    const box = await page.evaluate(() => {
        const r = document.getElementById('run-on-click').getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.click(box.x, box.y);
}

test('player-navigation-guard', async () => {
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
        await win.waitForSelector('button:has-text("Open a game file…")', { timeout: 30000 });

        await app.evaluate(({ shell }) => {
            globalThis.__openedExternally = [];
            shell.openExternal = async url => { globalThis.__openedExternally.push(url); };
        });
        const takeOpened = () => app.evaluate(() => globalThis.__openedExternally.splice(0));

        const [playerWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.evaluate(() => window.electronApp.player.openWindow({ id: 'navigation-guard-test' })),
        ]);
        await playerWindow.waitForLoadState('domcontentloaded');
        const playerUrl = playerWindow.url();
        const playerOrigin = new URL(playerUrl).origin;
        if (!playerUrl.startsWith(`${playerOrigin}/player/`)) throw new Error(`Unexpected player URL ${playerUrl}`);

        // An external web page, by location.href and by a link click: refused
        // in the window, opened in the OS browser instead.
        for (const how of ['location', 'anchor']) {
            await onClick(playerWindow, ([how, url]) => {
                window.__action = () => {
                    if (how === 'location') {
                        location.href = url;
                    } else {
                        const link = document.createElement('a');
                        link.href = url;
                        document.body.appendChild(link);
                        link.click();
                    }
                };
            }, [how, EXTERNAL]);
            await expectEventually(async () => (await app.evaluate(() => globalThis.__openedExternally.length)) >= 1);
            // Give a navigation that was let through time to commit.
            await new Promise(resolve => setTimeout(resolve, 500));
            const opened = await takeOpened();
            if (opened.length !== 1 || opened[0] !== EXTERNAL) {
                throw new Error(`${how}: expected only ${EXTERNAL} sent to the OS, got ${JSON.stringify(opened)}`);
            }
            if (playerWindow.url() !== playerUrl) {
                throw new Error(`${how}: player window navigated to ${playerWindow.url()}`);
            }
            console.log(`PASS: ${how} navigation to another site stayed in the player and went to the OS browser`);
        }

        // Another page on the static server that isn't the player (the
        // editor): refused, and not sent to the OS either.
        await playerWindow.evaluate(url => { location.href = url; }, `${playerOrigin}/open`);
        await new Promise(resolve => setTimeout(resolve, 1000));
        if (playerWindow.url() !== playerUrl) {
            throw new Error(`player window navigated to ${playerWindow.url()}`);
        }
        const openedForEditor = await takeOpened();
        if (openedForEditor.length) throw new Error(`sent ${JSON.stringify(openedForEditor)} to the OS`);
        console.log('PASS: navigation to a non-player page on the static server was refused');

        // The player's own pages are still allowed.
        const otherPlayerUrl = `${playerOrigin}/player/?id=navigation-guard-other`;
        await Promise.all([
            playerWindow.waitForURL(otherPlayerUrl, { timeout: 10000 }),
            playerWindow.evaluate(url => { location.href = url; }, otherPlayerUrl),
        ]);
        const hasBridge = await playerWindow.evaluate(() => typeof window.electronGameSaves === 'object');
        if (!hasBridge) throw new Error('player page lost its game-saves bridge after a same-player navigation');
        console.log('PASS: navigation within the player is still allowed');
    } finally {
        if (app) await app.close();
        removeTempDirs(userDataDir);
    }
});

async function expectEventually(predicate, timeout = 5000) {
    const start = Date.now();
    while (!(await predicate())) {
        if (Date.now() - start > timeout) throw new Error('Timed out waiting for openExternal calls');
        await new Promise(resolve => setTimeout(resolve, 50));
    }
}
