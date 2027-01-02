// Add Library must not write over the game's own file, or over another .aslx next to it, which in
// a real folder may be another game (#3262). Drives a game kept "In a folder on this device", with
// showDirectoryPicker stubbed to hand back a folder in the page's origin-private file system that
// also holds another game, other.aslx.
//
// - A new library named after the game, or after other.aslx, is refused.
// - The default new-library name skips a library.aslx that's already in the folder.
// - Uploading a file with the game's name is refused; uploading other.aslx asks first, and
//   cancelling leaves it as it was.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

const FOLDER = 'add-library-overwrite';
const FILE = 'Overwrite Test.aslx';
const OTHER_GAME = '<?xml version="1.0"?>\n<asl version="580">\n  <game name="Another game" />\n</asl>\n';

test('add-library-overwrite', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));

    await page.addInitScript((folder) => {
        window.showDirectoryPicker = async () =>
            (await navigator.storage.getDirectory()).getDirectoryHandle(folder, { create: true });
    }, FOLDER);

    const readDisk = (file) => page.evaluate(async ([f, n]) => {
        const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(f);
        return (await (await dir.getFileHandle(n)).getFile()).text();
    }, [FOLDER, file]);

    const writeDisk = (file, text) => page.evaluate(async ([f, n, content]) => {
        const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(f, { create: true });
        const writable = await (await dir.getFileHandle(n, { create: true })).createWritable();
        await writable.write(content);
        await writable.close();
    }, [FOLDER, file, text]);

    async function expandBranch(value) {
        const content = page.locator(`[data-value="${value}"][data-part="branch-content"]`);
        for (let i = 0; i < 4; i++) {
            if (await content.isVisible()) return;
            await page
                .locator(`[data-value="${value}"][data-part="branch-control"] [data-tree-toggle="expand"], [data-value="${value}"][data-part="branch-control"] [data-tree-toggle="collapse"]`)
                .first()
                .click();
            await page.waitForTimeout(200);
        }
        throw new Error(`Failed to expand tree branch "${value}"`);
    }

    const dialog = page.locator('[role="dialog"]').filter({ hasText: 'Add Included Library' });
    const filenameInput = dialog.locator('input[aria-label="Library filename"]');
    const addButton = dialog.locator('button:has-text("Add library")');

    async function openAddLibraryDialog() {
        await expandBranch('_advanced');
        await expandBranch('_include');
        await page.locator('[data-value="_include"][data-part="branch-control"] .node-actions [data-node-options]').click();
        await page.click('.tree-dropdown button:has-text("Add library")');
        await dialog.waitFor({ timeout: 5000 });
    }

    async function expectRefused(name, message) {
        await filenameInput.fill(name);
        await dialog.getByText(message).waitFor({ timeout: 5000 });
        if (!(await addButton.isDisabled())) throw new Error(`Expected "Add library" to be disabled for "${name}"`);
    }

    try {
        await page.goto(`${baseURL}/open`);
        // Another game, and a library the game doesn't use, already in the folder.
        await writeDisk('other.aslx', OTHER_GAME);
        await writeDisk('library.aslx', '<?xml version="1.0"?>\n<library>\n</library>\n');
        await page.getByTestId('new-game').click();
        await page.fill('input[placeholder="Game name"]', 'Overwrite Test');
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.check('input[name="where"][value="folder"]');
        await page.getByTestId('create-game').click();
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
        const game = await readDisk(FILE);

        await openAddLibraryDialog();
        await page.waitForFunction(
            () => document.querySelector('input[aria-label="Library filename"]')?.value === 'library1.aslx',
            null, { timeout: 5000 });
        console.log('PASS: the default name skips the library.aslx already in the folder');

        await expectRefused('Overwrite Test', '"Overwrite Test.aslx" is your game\'s own file.');
        await expectRefused('overwrite test.ASLX', '"overwrite test.ASLX" is your game\'s own file.');
        await expectRefused('other', 'Your game already has a file called "other.aslx".');
        console.log('PASS: a new library can\'t be named after the game or another .aslx in the folder');

        const fileInput = dialog.locator('input[type="file"]');
        await fileInput.setInputFiles({ name: FILE, mimeType: 'application/xml', buffer: Buffer.from('<library></library>') });
        await dialog.getByText(`"${FILE}" is your game's own file.`).waitFor({ timeout: 5000 });
        if ((await readDisk(FILE)) !== game) throw new Error('Uploading a file with the game\'s name changed the game file');
        console.log('PASS: uploading a file with the game\'s name is refused');

        await fileInput.setInputFiles({ name: 'other.aslx', mimeType: 'application/xml', buffer: Buffer.from('<library></library>') });
        const confirm = page.locator('[role="alertdialog"], [role="dialog"]').filter({ hasText: 'Replace it?' });
        await confirm.waitFor({ timeout: 5000 });
        await confirm.getByRole('button', { name: 'Cancel' }).click();
        await confirm.waitFor({ state: 'hidden', timeout: 5000 });
        if ((await readDisk('other.aslx')) !== OTHER_GAME) throw new Error('other.aslx changed after cancelling the replace');
        console.log('PASS: uploading over another .aslx asks first, and cancelling keeps it');
    } finally {
        await browser.close();
    }
});
