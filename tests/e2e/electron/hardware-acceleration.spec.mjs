// Some older machines draw the desktop app's window wrongly until the GPU is
// turned off (--disable-gpu fixed it for one user), so Settings has a "Use
// hardware acceleration" switch, applied on the next launch.
//
// Launches Electron three times against the same --user-data-dir:
//   1. on by default; turn it off in Settings (this run keeps using the GPU),
//      and "Restart now" appears; click it, which quits and relaunches (the
//      relaunch itself is stubbed, so the test doesn't leave a process behind);
//   2. off after the relaunch; turn it back on;
//   3. on again, but --disable-hardware-acceleration turns it off for the run
//      without changing the saved setting.
import { test } from '@playwright/test';
import { _electron as electron } from 'playwright';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

const SETTINGS_BUTTON = 'header button.home-header-link';
const SWITCH_INPUT = 'label:has-text("Use hardware acceleration") input[type=checkbox]';
const RESTART_BUTTON = 'button:has-text("Restart now")';

test('hardware-acceleration', async () => {
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');
    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));

    async function launch(extraArgs = []) {
        const app = await electron.launch({
            executablePath: electronExecutablePath,
            args: [electronAppDir, `--user-data-dir=${userDataDir}`, ...extraArgs],
        });
        const win = await app.firstWindow();
        win.on('pageerror', err => console.log('[editor] [pageerror]', err.message));
        await win.waitForSelector(SETTINGS_BUTTON, { timeout: 30000 });
        return { app, win };
    }

    const gpuInUse = app => app.evaluate(({ app }) => app.isHardwareAccelerationEnabled());

    async function openSettings(win) {
        await win.click(SETTINGS_BUTTON);
        await win.waitForSelector(SWITCH_INPUT, { state: 'attached', timeout: 10000 });
    }

    async function expectSwitch(win, expected, when) {
        const input = win.locator(SWITCH_INPUT);
        for (let i = 0; i < 50 && (await input.isChecked()) !== expected; i++) await win.waitForTimeout(100);
        const actual = await input.isChecked();
        if (actual !== expected) {
            throw new Error(`${when}: expected the switch to be ${expected ? 'on' : 'off'}, got ${actual ? 'on' : 'off'}`);
        }
    }

    async function toggle(win, want) {
        await win.click('label:has-text("Use hardware acceleration")');
        const saved = () => win.evaluate(async () => (await window.electronApp.hardwareAcceleration.get()).enabled);
        for (let i = 0; i < 50 && (await saved()) !== want; i++) await win.waitForTimeout(100);
        if ((await saved()) !== want) throw new Error(`Expected the saved setting to become ${want}`);
    }

    async function expectRestartButton(win, visible, when) {
        const button = win.locator(RESTART_BUTTON);
        for (let i = 0; i < 50 && (await button.isVisible()) !== visible; i++) await win.waitForTimeout(100);
        if ((await button.isVisible()) !== visible) {
            throw new Error(`${when}: expected "Restart now" to be ${visible ? 'shown' : 'hidden'}`);
        }
    }

    try {
        // --- Launch 1: on by default; turn it off ---
        {
            const { app, win } = await launch();
            if (!(await gpuInUse(app))) throw new Error('Expected hardware acceleration on by default');
            await openSettings(win);
            await expectSwitch(win, true, 'launch 1');
            await expectRestartButton(win, false, 'launch 1, unchanged');
            await toggle(win, false);
            if (!(await gpuInUse(app))) throw new Error('Expected the change to wait for a restart');
            await expectRestartButton(win, true, 'launch 1, turned off');
            await toggle(win, true);
            await expectRestartButton(win, false, 'launch 1, turned back on');
            await toggle(win, false);
            await expectRestartButton(win, true, 'launch 1, turned off again');

            const marker = join(userDataDir, 'relaunched');
            await app.evaluate(({ app }, markerPath) => {
                const fs = process.mainModule.require('node:fs');
                app.relaunch = () => fs.writeFileSync(markerPath, '1');
            }, marker);
            const closed = app.waitForEvent('close', { timeout: 15000 });
            await win.click(RESTART_BUTTON);
            await closed;
            if (!existsSync(marker)) throw new Error('Expected "Restart now" to quit and relaunch the app');
        }

        // --- Launch 2: off; turn it back on ---
        {
            const { app, win } = await launch();
            if (await gpuInUse(app)) throw new Error('Expected hardware acceleration off after relaunch');
            await openSettings(win);
            await expectSwitch(win, false, 'launch 2');
            await toggle(win, true);
            await app.close();
        }

        // --- Launch 3: on, but the command-line switch overrides it ---
        {
            const { app, win } = await launch(['--disable-hardware-acceleration']);
            if (await gpuInUse(app)) throw new Error('Expected --disable-hardware-acceleration to turn it off');
            await openSettings(win);
            await expectSwitch(win, true, 'launch 3 (saved setting unchanged)');
            await app.close();
        }
    } finally {
        removeTempDirs(userDataDir);
    }
});
