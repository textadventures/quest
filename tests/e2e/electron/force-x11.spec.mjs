// On a Linux Wayland desktop, some compositors and drivers draw the desktop
// app's window wrongly, and --ozone-platform=x11 fixes it without turning the
// GPU off, so Settings has a "Run under X11 instead of Wayland" switch. Electron
// reads that flag before the main script runs, so the switch works by
// relaunching the app with the flag added at startup (force-x11-store.ts).
//
// The first test runs anywhere: the switch is hidden outside a Wayland session,
// but the setting is still saved through window.electronApp.forceX11, and
// "Restart now" has to take the flag back off when it was the app's own and the
// switch is now off, or keep it when the switch is on.
//
// The second test is Linux-only, since it needs an X server: with the setting
// on and WAYLAND_DISPLAY set, starting the app has to start another copy with
// --ozone-platform=x11 and exit.
import { test } from '@playwright/test';
import { _electron as electron } from 'playwright';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

const SETTINGS_BUTTON = 'header button.home-header-link';
const HW_SWITCH = 'label:has-text("Use hardware acceleration")';
const X11_SWITCH = 'label:has-text("Run under X11 instead of Wayland")';
const RESTART_BUTTON = 'button:has-text("Restart now")';
const FLAG = '--ozone-platform=x11';

const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');

async function launch(userDataDir, { args = [], env = {} } = {}) {
    const app = await electron.launch({
        executablePath: electronExecutablePath,
        args: [electronAppDir, `--user-data-dir=${userDataDir}`, ...args],
        env: { ...process.env, ...env },
    });
    const win = await app.firstWindow();
    win.on('pageerror', err => console.log('[editor] [pageerror]', err.message));
    await win.waitForSelector(SETTINGS_BUTTON, { timeout: 30000 });
    return { app, win };
}

// Clicks "Restart now" with app.relaunch stubbed to record what it was given,
// and returns that.
async function restartAndCapture(app, win, userDataDir) {
    const marker = join(userDataDir, 'relaunched.json');
    await app.evaluate(({ app }, markerPath) => {
        const fs = process.mainModule.require('node:fs');
        app.relaunch = (options) => fs.writeFileSync(markerPath, JSON.stringify(options ?? null));
    }, marker);
    await win.click(SETTINGS_BUTTON);
    await win.waitForSelector(HW_SWITCH, { timeout: 10000 });
    const closed = app.waitForEvent('close', { timeout: 15000 });
    await win.click(RESTART_BUTTON);
    await closed;
    if (!existsSync(marker)) throw new Error('Expected "Restart now" to quit and relaunch the app');
    return JSON.parse(readFileSync(marker, 'utf-8'));
}

async function setForced(win, forced) {
    const state = await win.evaluate(f => window.electronApp.forceX11.set(f), forced);
    if (state.forced !== forced) throw new Error(`Expected the saved setting to become ${forced}`);
    if (!state.restartNeeded) throw new Error('Expected a change to the setting to need a restart');
    return state;
}

test('force-x11 setting and restart arguments', async () => {
    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    // Without a Wayland session, the switch has nothing to do.
    const env = { WAYLAND_DISPLAY: '', XDG_SESSION_TYPE: 'x11' };
    try {
        // --- Off by default and hidden; turning it on keeps the flag on restart ---
        {
            const { app, win } = await launch(userDataDir, { env });
            const state = await win.evaluate(() => window.electronApp.forceX11.get());
            if (state.available || state.forced || state.restartNeeded) {
                throw new Error(`Expected unavailable, off and unchanged, got ${JSON.stringify(state)}`);
            }
            await win.click(SETTINGS_BUTTON);
            await win.waitForSelector(HW_SWITCH, { timeout: 10000 });
            if (await win.locator(X11_SWITCH).count() !== 0) throw new Error('Expected the X11 switch to be hidden outside Wayland');
            await win.keyboard.press('Escape');
            await setForced(win, true);
            const options = await restartAndCapture(app, win, userDataDir);
            if (!options?.args) throw new Error(`Expected relaunch arguments, got ${JSON.stringify(options)}`);
            if (!options.args.some(a => a.startsWith(`--user-data-dir=`))) {
                throw new Error(`Expected the relaunch to keep this run's arguments, got ${JSON.stringify(options.args)}`);
            }
        }

        // --- A run the app put under X11 itself: turning it off drops the flag ---
        {
            const { app, win } = await launch(userDataDir, { args: [FLAG], env: { ...env, QUEST_VIVA_FORCED_X11: '1' } });
            const state = await win.evaluate(() => window.electronApp.forceX11.get());
            if (!state.forced || state.restartNeeded) throw new Error(`Expected on and unchanged, got ${JSON.stringify(state)}`);
            await setForced(win, false);
            const options = await restartAndCapture(app, win, userDataDir);
            if (options.args.includes(FLAG)) throw new Error(`Expected the app's own ${FLAG} to be dropped, got ${JSON.stringify(options.args)}`);
        }

        // --- The user's own flag stays with the switch off ---
        // The X11 switch is already off, so change the hardware acceleration
        // one to make "Restart now" appear.
        {
            const { app, win } = await launch(userDataDir, { args: [FLAG], env });
            const state = await win.evaluate(() => window.electronApp.forceX11.get());
            if (state.forced) throw new Error(`Expected the switch off, got ${JSON.stringify(state)}`);
            await win.evaluate(() => window.electronApp.hardwareAcceleration.set(false));
            const options = await restartAndCapture(app, win, userDataDir);
            if (!options.args.includes(FLAG)) throw new Error(`Expected the user's own ${FLAG} to be kept, got ${JSON.stringify(options.args)}`);
        }
    } finally {
        removeTempDirs(userDataDir);
    }
});

test('force-x11 relaunches under X11 at startup', async () => {
    test.skip(process.platform !== 'linux' || !process.env.DISPLAY, 'Needs Linux with an X server');
    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    writeFileSync(join(userDataDir, 'force-x11.json'), JSON.stringify({ forced: true }));
    // Not a real Wayland socket: the app only looks at whether it's set, and the
    // relaunched copy runs under X11, so never connects to it.
    const env = { ...process.env, WAYLAND_DISPLAY: 'wayland-quest-test', XDG_SESSION_TYPE: 'wayland' };
    const first = spawn(electronExecutablePath, [electronAppDir, `--user-data-dir=${userDataDir}`], { env, stdio: 'ignore' });
    let relaunchedPid = null;
    try {
        const [code] = await new Promise(resolve => first.on('exit', (...a) => resolve(a)));
        if (code !== 0) throw new Error(`Expected the first run to exit cleanly to relaunch, got ${code}`);
        // The relauncher waits for the first run to exit before starting the copy.
        for (let i = 0; i < 100 && !relaunchedPid; i++) {
            const ps = execFileSync('ps', ['-eo', 'pid=,args='], { encoding: 'utf-8' });
            const line = ps.split('\n').find(l => l.includes(`--user-data-dir=${userDataDir}`) && l.includes(FLAG) && !l.includes('--type='));
            if (line) relaunchedPid = Number(line.trim().split(/\s+/)[0]);
            else await new Promise(r => setTimeout(r, 100));
        }
        if (!relaunchedPid) throw new Error(`Expected a relaunched copy with ${FLAG}`);
    } finally {
        if (relaunchedPid) {
            try { process.kill(relaunchedPid); } catch { /* already gone */ }
        }
        removeTempDirs(userDataDir);
    }
});
