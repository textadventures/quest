// Regression coverage for issue #3265: a game's window.open went straight to
// shell.openExternal, whatever the URL, so game JavaScript could make the OS
// open a file: path (launching an app) or any custom scheme handler. Only
// http, https and mailto links may leave the app now, from the player
// window's and the editor window's window.open handlers and from the
// shell:openExternal IPC handler. Navigating to a custom scheme (an iframe,
// a link click, location.href) asks for Electron's "openExternal"
// permission, which the app's permission handler now decides the same way.
//
// Replaces shell.openExternal in the main process with a recorder, so nothing
// really opens. The player window is a catalog one: the window.open handler
// is attached when the window is created, so the game itself needn't boot.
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

const SAFE = ['https://example.com/safe-https', 'http://example.com/safe-http', 'mailto:someone@example.com'];
const UNSAFE = [
    'file:///System/Applications/Calculator.app',
    'smb://attacker.example/share',
    'vscode://file/etc/passwd',
    'ms-settings:',
    'mailto:someone@example.com?attach=/etc/passwd',
];
// Navigations that Chromium hands to the OS. An http(s) navigation is the
// player window's navigation guard's to send out (player-navigation-guard.spec.mjs),
// so only mail links are safe ones here.
const NAV_SAFE = ['mailto:someone@example.com?subject=Hi'];
const NAV_UNSAFE = ['vscode://file/etc/passwd', 'smb://attacker.example/share', 'ms-settings:'];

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

test('open-external-schemes', async () => {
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

        const check = async (where, opened, safe = SAFE) => {
            const unexpected = opened.filter(url => !safe.includes(url));
            const missing = safe.filter(url => !opened.includes(url));
            if (unexpected.length || missing.length) {
                throw new Error(`${where}: opened ${JSON.stringify(opened)}; ` +
                    `unexpected ${JSON.stringify(unexpected)}, missing ${JSON.stringify(missing)}`);
            }
            console.log(`PASS: ${where} sent only http/https/mailto links to the OS`);
        };

        // The player window, where game JavaScript runs.
        const [playerWindow] = await Promise.all([
            app.waitForEvent('window'),
            win.evaluate(() => window.electronApp.player.openWindow({ id: 'open-external-test' })),
        ]);
        await playerWindow.waitForLoadState('domcontentloaded');
        for (const url of [...UNSAFE, ...SAFE]) {
            await onClick(playerWindow, (url) => { window.__action = () => window.open(url); }, url);
        }
        // setWindowOpenHandler runs in the main process after window.open
        // returns; wait until the safe links have arrived.
        await expectEventually(async () => (await app.evaluate(() => globalThis.__openedExternally.length)) >= SAFE.length);
        await check('player window window.open', await takeOpened());

        // Navigating to a scheme from the player window: an iframe, a link
        // click and location.href, unsafe ones first.
        for (const how of ['iframe', 'anchor', 'location']) {
            for (const url of [...NAV_UNSAFE, ...NAV_SAFE]) {
                await onClick(playerWindow, ([how, url]) => {
                    window.__action = () => {
                        if (how === 'iframe') {
                            const frame = document.createElement('iframe');
                            frame.src = url;
                            document.body.appendChild(frame);
                        } else if (how === 'anchor') {
                            const link = document.createElement('a');
                            link.href = url;
                            document.body.appendChild(link);
                            link.click();
                        } else {
                            location.href = url;
                        }
                    };
                }, [how, url]);
            }
            await expectEventually(async () => (await app.evaluate(() => globalThis.__openedExternally.length)) >= NAV_SAFE.length);
            // Give any unsafe request that is still on its way time to arrive.
            await new Promise(resolve => setTimeout(resolve, 500));
            await check(`player window ${how} navigation`, await takeOpened(), NAV_SAFE);
        }
        await playerWindow.close();

        // The editor window's own window.open handler.
        for (const url of [...UNSAFE, ...SAFE]) {
            await onClick(win, (url) => { window.__action = () => window.open(url); }, url);
        }
        await expectEventually(async () => (await app.evaluate(() => globalThis.__openedExternally.length)) >= SAFE.length);
        await check('editor window window.open', await takeOpened());

        // The shell:openExternal IPC handler behind window.electronApp.shell.
        const results = await win.evaluate(async urls => {
            const out = {};
            for (const url of urls) {
                try {
                    await window.electronApp.shell.openExternal(url);
                    out[url] = 'opened';
                } catch {
                    out[url] = 'rejected';
                }
            }
            return out;
        }, [...UNSAFE, ...SAFE]);
        for (const url of UNSAFE) {
            if (results[url] !== 'rejected') throw new Error(`shell:openExternal did not reject ${url}`);
        }
        for (const url of SAFE) {
            if (results[url] !== 'opened') throw new Error(`shell:openExternal did not open ${url}`);
        }
        await check('shell:openExternal IPC', await takeOpened());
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
