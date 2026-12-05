// Save As on a game opened through File System Access (a new game kept "In a folder on this
// device"). showDirectoryPicker and showSaveFilePicker are stubbed to hand back folders and files
// in the page's own origin-private file system, which the test can read from page.evaluate.
//
// 1. Save As into another folder (#3259): File System Access can't give the folder of the picked
//    file, so the editor saves a copy there, says so, and carries on saving the game where it was.
// 2. Save As with a new name in the game's own folder: the editor follows the game to the new file.
// 3. Cancelling Save As (#3260) leaves unsaved edits unsaved. Run with the game file missing, so
//    autosave can't hide the bug by saving them anyway.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

const FOLDER = 'save-as-game';
const OTHER_FOLDER = 'save-as-elsewhere';
const FILE = 'Save As Test.aslx';

test('save-as', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));
    page.on('console', msg => { if (msg.type() === 'error') console.log('[console.error]', msg.text()); });

    await page.addInitScript((folder) => {
        window.showDirectoryPicker = async () =>
            (await navigator.storage.getDirectory()).getDirectoryHandle(folder, { create: true });
        // window.__saveAsTarget is { folder, name } for the file to pick, or null to cancel.
        window.showSaveFilePicker = async () => {
            const target = window.__saveAsTarget;
            if (!target) throw new DOMException('The user aborted a request.', 'AbortError');
            const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(target.folder, { create: true });
            return dir.getFileHandle(target.name, { create: true });
        };
    }, FOLDER);

    const setSaveAsTarget = (target) => page.evaluate((t) => { window.__saveAsTarget = t; }, target);

    const readDisk = (folder, file) => page.evaluate(async ([f, n]) => {
        const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(f);
        try {
            return await (await dir.getFileHandle(n)).getFile().then(file => file.text());
        } catch {
            return null;
        }
    }, [folder, file]);

    const removeFromDisk = (folder, file) => page.evaluate(async ([f, n]) => {
        const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(f);
        await dir.removeEntry(n);
    }, [folder, file]);

    // The game node is selected on load; its first text field is the description. See
    // autosave.spec.mjs for why the Filter box is excluded and the events dispatched by hand.
    const descriptionBox = () => page.locator('textarea, input[type="text"]:not([placeholder="Filter..."])').first();
    async function editDescription(text) {
        const box = descriptionBox();
        await box.waitFor({ timeout: 10000 });
        await box.fill(text);
        await box.dispatchEvent('input');
        await box.dispatchEvent('change');
        await page.click('.toolbar-divider');
        await page.locator('.save-chip-unsaved').waitFor({ state: 'visible', timeout: 5000 });
    }

    async function saveAs() {
        await page.locator('button[title="File"]').click();
        await page.getByRole('menuitem', { name: 'Save As…' }).click();
    }

    async function waitForDisk(folder, file, marker) {
        for (let i = 0; i < 50; i++) {
            if ((await readDisk(folder, file))?.includes(marker)) return;
            await page.waitForTimeout(200);
        }
        throw new Error(`Expected ${folder}/${file} to contain "${marker}"`);
    }

    try {
        await page.goto(`${baseURL}/open`);
        await page.getByTestId('new-game').click();
        await page.fill('input[placeholder="Game name"]', 'Save As Test');
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.check('input[name="where"][value="folder"]');
        await page.getByTestId('create-game').click();
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
        if ((await readDisk(FOLDER, FILE)) === null) throw new Error(`Expected the new game at ${FOLDER}/${FILE}`);

        // --- 1. Save As into another folder saves a copy, and editing carries on in the game ---
        const marker1 = `Copied ${Date.now()}`;
        await editDescription(marker1);
        await setSaveAsTarget({ folder: OTHER_FOLDER, name: 'Elsewhere.aslx' });
        await saveAs();
        await page.getByText('Saved a copy as "Elsewhere.aslx"').waitFor({ timeout: 10000 });
        if (!(await readDisk(OTHER_FOLDER, 'Elsewhere.aslx'))?.includes(marker1)) throw new Error('The copy in the other folder does not have the edit');
        // The game's own file still gets the edit, by autosave.
        await waitForDisk(FOLDER, FILE, marker1);
        const marker2 = `After copy ${Date.now()}`;
        await editDescription(marker2);
        await waitForDisk(FOLDER, FILE, marker2);
        if ((await readDisk(OTHER_FOLDER, 'Elsewhere.aslx')).includes(marker2)) throw new Error('A later edit went to the copy');
        if (await page.getByTestId('file-changed-banner').isVisible()) throw new Error('The file banner showed after saving a copy');
        console.log('PASS: Save As into another folder saves a copy and keeps editing the game');

        // --- 2. Save As within the game's folder moves the editor to the new file ---
        await setSaveAsTarget({ folder: FOLDER, name: 'Renamed.aslx' });
        await saveAs();
        await page.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 10000 });
        const marker3 = `Renamed ${Date.now()}`;
        await editDescription(marker3);
        await waitForDisk(FOLDER, 'Renamed.aslx', marker3);
        if ((await readDisk(FOLDER, FILE)).includes(marker3)) throw new Error('An edit after Save As went to the old file');
        console.log('PASS: Save As in the same folder saves later edits to the new file');

        // --- 3. Cancelling Save As leaves edits unsaved ---
        await removeFromDisk(FOLDER, 'Renamed.aslx');
        const banner = page.getByTestId('file-changed-banner');
        await banner.waitFor({ state: 'visible', timeout: 10000 });
        await editDescription(`Unsaved ${Date.now()}`);
        await setSaveAsTarget(null);
        await saveAs();
        await page.waitForTimeout(1500);
        if (!(await page.locator('.save-chip-unsaved').isVisible())) throw new Error('Cancelling Save As marked the unsaved edit as saved');
        console.log('PASS: cancelling Save As leaves the edit unsaved');

        // Choosing a file after all saves it there.
        const marker4 = `Rescued ${Date.now()}`;
        await editDescription(marker4);
        await setSaveAsTarget({ folder: FOLDER, name: 'Rescued.aslx' });
        await saveAs();
        await banner.waitFor({ state: 'hidden', timeout: 10000 });
        await page.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 10000 });
        if (!(await readDisk(FOLDER, 'Rescued.aslx'))?.includes(marker4)) throw new Error('Save As did not save the unsaved edit');
        console.log('PASS: Save As after the file went missing saves the edits to the new file');
    } finally {
        await browser.close();
    }
});
