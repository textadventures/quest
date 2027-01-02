// Issue #2308: "Add Library" could only upload an existing file, so starting a library meant
// writing a <library> skeleton in a separate text editor first. The dialog now has a "Create a new
// library" option that writes an empty library file next to the game and includes it. This creates
// one through the real dialog, checks it is editable in the tree, checks that a name already in use
// is refused, and checks that the game still loads with the new library after a reload.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

test('new-library', async ({ baseURL }) => {
    const baseUrl = baseURL;
    const browser = await chromium.launch();

    function treeItem(page, name) {
        return page.locator('[data-scope="tree-view"] [data-part="item"]').filter({ hasText: name });
    }

    // Included Libraries live under the "Advanced" header, which is collapsed by default.
    async function expandBranch(page, value) {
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

    async function openAddLibraryDialog(page) {
        await expandBranch(page, '_advanced');
        await expandBranch(page, '_include');
        await page.locator('[data-value="_include"][data-part="branch-control"] .node-actions [data-node-options]').click();
        await page.click('.tree-dropdown button:has-text("Add library")');
        await page.waitForSelector('[role="dialog"]', { timeout: 5000 });
    }

    const dialog = page => page.locator('[role="dialog"]');
    const filenameInput = page => dialog(page).locator('input[aria-label="Library filename"]');
    const addButton = page => dialog(page).locator('button:has-text("Add library")');

    try {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await ctx.newPage();
        page.on('pageerror', err => console.log('[pageerror]', err.message));

        await page.goto(`${baseUrl}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `New Library Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });
        console.log('PASS: local draft created and opened in the editor');

        // --- The dialog opens on "Create a new library", with a free filename filled in ---
        await openAddLibraryDialog(page);
        const newRadio = dialog(page).locator('input[type="radio"][value="new"]');
        if (!(await newRadio.isChecked())) throw new Error('Expected "Create a new library" to be chosen when the dialog opens');
        const defaultName = await filenameInput(page).inputValue();
        if (defaultName !== 'library.aslx') throw new Error(`Expected the filename to default to "library.aslx", got "${defaultName}"`);
        // Enabled once the dialog knows which .aslx files are already next to the game (#3262).
        await page.waitForFunction(
            () => [...document.querySelectorAll('[role="dialog"] button')].some(b => b.textContent.trim().toLowerCase() === 'add library' && !b.disabled),
            null, { timeout: 5000 },
        ).catch(() => { throw new Error('Expected "Add library" to be enabled with the default filename'); });
        console.log('PASS: the dialog defaults to creating a new library called library.aslx');

        // --- A name without an extension gets .aslx added ---
        await filenameInput(page).fill('my-lib');
        await addButton(page).click();
        await dialog(page).waitFor({ state: 'hidden', timeout: 5000 });
        await treeItem(page, 'my-lib.aslx').first().waitFor({ state: 'visible', timeout: 10000 });
        console.log('PASS: "my-lib" creates and includes my-lib.aslx');

        // --- The new library is an empty, editable library ---
        await treeItem(page, 'my-lib.aslx').first().click();
        await page.waitForSelector('.cm-editor', { timeout: 10000 });
        const editable = await page.locator('.cm-content').first().getAttribute('contenteditable');
        if (editable !== 'true') throw new Error(`Expected the new library to be editable (contenteditable=true), got "${editable}"`);
        const content = (await page.locator('.cm-content').first().innerText()).replace(/\s+/g, ' ').trim();
        if (content !== '<?xml version="1.0"?> <library> </library>') throw new Error(`Expected an empty library skeleton, got "${content}"`);
        console.log('PASS: the new library holds an empty <library> skeleton and is editable in the tree');

        // --- A filename that's already taken is refused ---
        await openAddLibraryDialog(page);
        const nextDefault = await filenameInput(page).inputValue();
        if (nextDefault !== 'library.aslx') throw new Error(`Expected the next default to still be "library.aslx", got "${nextDefault}"`);
        await filenameInput(page).fill('my-lib.aslx');
        await dialog(page).locator('text="my-lib.aslx" is already used by another Included Library.').waitFor({ timeout: 5000 });
        if (!(await addButton(page).isDisabled())) throw new Error('Expected "Add library" to be disabled for a filename already in use');
        // In another case too: on a case-insensitive disk it's the same file.
        await filenameInput(page).fill('MY-LIB.aslx');
        await dialog(page).locator('text="MY-LIB.aslx" is already used by another Included Library.').waitFor({ timeout: 5000 });
        if (!(await addButton(page).isDisabled())) throw new Error('Expected "Add library" to be disabled for a filename already in use in another case');
        await filenameInput(page).fill('sub/dir.aslx');
        await dialog(page).locator("text=A library filename can't contain / or \\.").waitFor({ timeout: 5000 });
        if (!(await addButton(page).isDisabled())) throw new Error('Expected "Add library" to be disabled for a filename containing a slash');
        await dialog(page).locator('button:has-text("Cancel")').click();
        await dialog(page).waitFor({ state: 'hidden', timeout: 5000 });
        console.log('PASS: filenames already in use, or containing a slash, are refused');

        // --- The game still loads with the new library after a reload ---
        await page.click('button:has-text("Reload")');
        await page.waitForSelector('text=Reload the editor to apply your library changes', { state: 'hidden', timeout: 90000 });
        await page.waitForSelector('button[title="More"]', { timeout: 90000 });
        await expandBranch(page, '_advanced');
        await expandBranch(page, '_include');
        await treeItem(page, 'my-lib.aslx').first().waitFor({ state: 'visible', timeout: 10000 });
        console.log('PASS: after the editor reloads, the game loads and still includes my-lib.aslx');

        console.log('PASS: all checks passed');
    } catch (err) {
        console.error('FAIL:', err.message);
        throw err;
    } finally {
        await browser.close();
    }
});
