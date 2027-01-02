// Save As into another folder on desktop (#3259): the editor moves to the new folder, copies the
// files the game uses into it, and keeps any file of the same name that's already there.
//
// 1. Create a game, and put two pictures, two libraries and another game next to it. A change to
//    the game file makes the editor reload, so it has the libraries loaded.
// 2. Save As into another folder that already has one of those pictures and one of the libraries.
//    The others are copied, the ones already there are kept, and the editor says so. The libraries
//    are copied (a library can be included by another one, so every library goes), and the other
//    game isn't. The editor reloads to use the new folder's copy of the library.
// 3. A later edit is saved to the new file, not to a file of that name in the old folder, and the
//    disk check doesn't call the new file missing.
// 4. With the game's folder deleted, Save As into a third folder still moves the game there: there
//    are no files left to copy, but the game is saved, and so are the libraries, from the editor's
//    own copy.
//
// Uses Playwright's Electron launcher (through ../lib/electron.mjs) against the already-built src/ElectronApp/dist — run the
// build steps in electron.sh once first so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { electron } from '../lib/electron.mjs';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { killElectronApp, removeTempDirs } from '../lib/electron-cleanup.mjs';

test('save-as-new-folder', async () => {
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');

    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    const gamesRoot = mkdtempSync(join(tmpdir(), 'quest-electron-games-'));
    const oldDir = join(gamesRoot, 'Mover');
    const newDir = join(gamesRoot, 'Elsewhere');

    const OLD_COMMON = '<?xml version="1.0"?>\n<library>\n  <!-- old folder -->\n</library>\n';
    const NEW_COMMON = '<?xml version="1.0"?>\n<library>\n  <!-- new folder -->\n</library>\n';

    let app;
    let win;

    // The toast the disk check shows when it reloads the game. Waits for it to go too, so the
    // next wait sees a new one.
    async function expectReloaded() {
        const toast = win.getByText('Reloaded: the file was changed outside the editor.');
        await toast.waitFor({ timeout: 15000 });
        await toast.waitFor({ state: 'hidden', timeout: 15000 });
    }

    try {
        app = await electron.launch({
            executablePath: electronExecutablePath,
            args: [electronAppDir, `--user-data-dir=${userDataDir}`],
        });
        win = await app.firstWindow();
        win.on('pageerror', err => console.log('[pageerror]', err.message));
        win.on('console', msg => { if (msg.type() === 'error') console.log('[console.error]', msg.text()); });

        // See appshell/autosave.spec.mjs for why the Filter box is excluded and the events
        // dispatched by hand.
        async function editDescription(text) {
            const box = win.locator('textarea, input[type="text"]:not([placeholder="Filter..."])').first();
            await box.waitFor({ timeout: 10000 });
            await box.fill(text);
            await box.dispatchEvent('input');
            await box.dispatchEvent('change');
            await win.click('.toolbar-divider');
        }

        // --- 1. A game with two pictures next to it ---
        await app.evaluate(({ dialog }, dir) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
        }, gamesRoot);
        await win.waitForSelector('a:has-text("Create")', { timeout: 30000 });
        await win.click('a:has-text("Create")');
        await win.getByTestId('new-game').click({ timeout: 30000 });
        await win.fill('input[placeholder="Game name"]', 'Mover');
        await win.waitForSelector('text=Text adventure', { timeout: 10000 });
        await win.click('button:has-text("Change location…")');
        await win.waitForFunction((dir) => document.body.innerText.includes(dir), gamesRoot, { timeout: 10000 });
        await win.getByTestId('create-game').click();
        await win.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
        if (!existsSync(join(oldDir, 'Mover.aslx'))) throw new Error(`Expected the new game at ${oldDir}`);
        writeFileSync(join(oldDir, 'picture.png'), 'old folder picture');
        writeFileSync(join(oldDir, 'shared.png'), 'old folder shared');
        writeFileSync(join(oldDir, 'helper.aslx'), '<?xml version="1.0"?>\n<library>\n</library>\n');
        writeFileSync(join(oldDir, 'common.aslx'), OLD_COMMON);
        writeFileSync(join(oldDir, 'other.aslx'), '<?xml version="1.0"?>\n<asl version="580">\n</asl>\n');
        writeFileSync(join(oldDir, 'Mover.aslx'), readFileSync(join(oldDir, 'Mover.aslx'), 'utf8') + '\n');
        await expectReloaded();

        // --- 2. Save As into a folder that already has shared.png ---
        mkdirSync(newDir);
        writeFileSync(join(newDir, 'shared.png'), 'new folder shared');
        writeFileSync(join(newDir, 'common.aslx'), NEW_COMMON);
        await app.evaluate(({ dialog }, path) => {
            dialog.showSaveDialog = async () => ({ canceled: false, filePath: path });
        }, join(newDir, 'Moved.aslx'));
        await win.locator('button[title="File"]').click();
        await win.getByRole('menuitem', { name: 'Save As…' }).click();
        await win.getByText('These files were already in the new folder').waitFor({ timeout: 10000 });
        if (!existsSync(join(newDir, 'Moved.aslx'))) throw new Error('Save As did not write the new file');
        if (readFileSync(join(newDir, 'picture.png'), 'utf8') !== 'old folder picture') throw new Error('picture.png was not copied to the new folder');
        if (readFileSync(join(newDir, 'shared.png'), 'utf8') !== 'new folder shared') throw new Error('shared.png in the new folder was overwritten');
        if (!existsSync(join(newDir, 'helper.aslx'))) throw new Error('The library was not copied to the new folder');
        if (existsSync(join(newDir, 'other.aslx'))) throw new Error('Another game was copied to the new folder');
        if (readFileSync(join(newDir, 'common.aslx'), 'utf8') !== NEW_COMMON) throw new Error('common.aslx in the new folder was overwritten');
        console.log('PASS: Save As copies the game\'s files to the new folder and keeps the ones already there');
        await expectReloaded();
        console.log('PASS: the editor reloads to use the library that was already in the new folder');

        // --- 3. Later edits go to the new file ---
        const marker = `Moved ${Date.now()}`;
        await editDescription(marker);
        await win.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 10000 });
        if (!readFileSync(join(newDir, 'Moved.aslx'), 'utf8').includes(marker)) throw new Error('A later edit was not saved to the new file');
        if (existsSync(join(oldDir, 'Moved.aslx'))) throw new Error('A later edit was saved to the old folder');
        await win.waitForTimeout(2500);
        if (await win.getByTestId('file-changed-banner').isVisible()) throw new Error('The file banner showed after Save As into another folder');
        console.log('PASS: after Save As into another folder, edits are saved there');

        // --- 4. Save As after the game's folder was deleted ---
        rmSync(newDir, { recursive: true, force: true });
        const thirdDir = join(gamesRoot, 'Rescued');
        mkdirSync(thirdDir);
        await app.evaluate(({ dialog }, path) => {
            dialog.showSaveDialog = async () => ({ canceled: false, filePath: path });
        }, join(thirdDir, 'Rescued.aslx'));
        await win.locator('button[title="File"]').click();
        await win.getByRole('menuitem', { name: 'Save As…' }).click();
        for (let i = 0; i < 50 && !existsSync(join(thirdDir, 'Rescued.aslx')); i++) await win.waitForTimeout(200);
        if (!existsSync(join(thirdDir, 'Rescued.aslx'))) throw new Error('Save As did not write the new file after the old folder was deleted');
        const rescued = `Rescued ${Date.now()}`;
        await editDescription(rescued);
        for (let i = 0; i < 50 && !readFileSync(join(thirdDir, 'Rescued.aslx'), 'utf8').includes(rescued); i++) await win.waitForTimeout(200);
        if (!readFileSync(join(thirdDir, 'Rescued.aslx'), 'utf8').includes(rescued)) throw new Error('After Save As from a deleted folder, a later edit was not saved to the new file');
        if (!existsSync(join(thirdDir, 'helper.aslx'))) throw new Error('After Save As from a deleted folder, helper.aslx was not written to the new folder');
        if (readFileSync(join(thirdDir, 'common.aslx'), 'utf8') !== NEW_COMMON) throw new Error('After Save As from a deleted folder, common.aslx is not the copy the editor had loaded');
        console.log('PASS: Save As from a deleted folder moves the game to the new one');
    } catch (err) {
        await win?.screenshot({ path: '/tmp/electron-save-as-new-folder-failure.png' });
        throw err;
    } finally {
        await killElectronApp(app);
        removeTempDirs(userDataDir, gamesRoot);
    }
});
