// An edit made while a save is still writing the file isn't in that file, so it needs a save of
// its own. The editor used to mark the game as saved when the write finished, and Reload only
// waited for the save that was already running, so it read a file without the edit (which is how
// tab-help.spec.mjs failed now and then: its library was gone after Reload).
//
// The specs hold the game file's write open, rather than hope an edit lands in the few
// milliseconds it takes.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

const LIBRARY = 'heldlib.aslx';

async function withNewGame(name, body) {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    page.on('pageerror', err => console.log('[pageerror]', err.message));

    // writes.mode: "normal", "hold" (the write waits for writes.release()) or "fail"
    await page.addInitScript((library) => {
        const writes = { mode: 'normal', held: 0, release: () => {} };
        window.__writes = writes;
        const original = FileSystemFileHandle.prototype.createWritable;
        FileSystemFileHandle.prototype.createWritable = async function (...args) {
            if (this.name.endsWith('.aslx') && this.name !== library) {
                if (writes.mode === 'fail') throw new Error('Write failed (test)');
                if (writes.mode === 'hold') {
                    writes.mode = 'normal';
                    await new Promise(resolve => { writes.release = resolve; writes.held++; });
                }
            }
            return original.apply(this, args);
        };
    }, LIBRARY);

    try {
        await page.goto(`${test.info().project.use.baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', name);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="More"]', { timeout: 30000 });
        await page.locator('.save-chip-saved').first().waitFor({ state: 'visible', timeout: 10000 });
        await body(page);
    } catch (err) {
        await page.screenshot({ path: '/tmp/appshell-edit-during-save-failure.png' });
        throw err;
    } finally {
        await browser.close();
    }
}

const tree = page => page.locator('.overflow-y-auto.p-1.text-xs');

async function addFunction(page, name) {
    await tree(page).getByText('Advanced', { exact: true }).click();
    await page.getByRole('button', { name: '+ Add Function', exact: true }).click();
    await page.fill('#element-name', name);
    await page.getByRole('button', { name: 'Add Function', exact: true }).click();
    await tree(page).getByText(name, { exact: true }).waitFor({ timeout: 5000 });
}

async function addLibrary(page) {
    await tree(page).getByText('Advanced', { exact: true }).click();
    await page.click('button:has-text("+ Add Library")');
    await page.locator('input[type="file"][accept*=".aslx"]').setInputFiles({
        name: LIBRARY,
        mimeType: 'application/octet-stream',
        buffer: Buffer.from('<library><function name="HeldLibFunction">msg ("Hi")</function></library>', 'utf8'),
    });
    await page.click('div[role="dialog"] button:has-text("Add Library"):not([disabled])');
    await tree(page).getByText(LIBRARY).waitFor({ timeout: 5000 });
}

// Adds a function and waits until its autosave has taken the game and is writing it
async function startHeldSave(page) {
    await page.evaluate(() => { window.__writes.mode = 'hold'; });
    await addFunction(page, 'FirstEdit');
    await page.waitForFunction(() => window.__writes.held === 1, null, { timeout: 10000 });
}

// A file in the draft's folder in OPFS, as it is on disk
const readDraftFile = (page, filename) => page.evaluate(async (wanted) => {
    async function find(dir) {
        for await (const handle of dir.values()) {
            if (handle.kind === 'directory') {
                const text = await find(handle);
                if (text !== null) return text;
            } else if (handle.name === wanted) {
                return (await handle.getFile()).text();
            }
        }
        return null;
    }
    return find(await navigator.storage.getDirectory());
}, filename);

const releaseSave = page => page.evaluate(() => window.__writes.release());
const reloadButton = page => page.getByRole('button', { name: 'Reload', exact: true });

// Waits for a reload started by the banner's button to finish. The button going away doesn't show
// that: its label changes to "Reloading…" as soon as it's clicked. The reloaded editor selects the
// game, and nothing with a Features tab was selected before (addLibrary leaves the library selected).
const waitForReloaded = page =>
    page.getByRole('button', { name: 'Features', exact: true }).waitFor({ timeout: 60000 });

test('Reload keeps an edit made while a save was running', async () => {
    await withNewGame('Edit During Save Reload', async (page) => {
        await startHeldSave(page);
        await addLibrary(page);
        await reloadButton(page).click();
        await releaseSave(page);

        await waitForReloaded(page);
        if (await tree(page).getByText(LIBRARY).count() !== 1) {
            throw new Error('Reload lost the library added while the save was running');
        }
    });
});

test('an edit made while a save was running is saved after it', async () => {
    await withNewGame('Edit During Save Autosave', async (page) => {
        await startHeldSave(page);
        await addFunction(page, 'SecondEdit');
        // Past the autosave delay (800ms), so the second edit's own autosave comes due during the
        // first one's write
        await page.waitForTimeout(1200);
        await releaseSave(page);
        await page.locator('.save-chip-saved').first().waitFor({ state: 'visible', timeout: 10000 });

        const xml = await readDraftFile(page, 'Edit During Save Autosave.aslx');
        if (!xml?.includes('FirstEdit')) throw new Error('The first edit is not in the draft');
        if (!xml.includes('SecondEdit')) throw new Error('The editor says "Saved", but the second edit is not in the draft');
    });
});

test('Reload does not discard edits that could not be saved', async () => {
    await withNewGame('Edit During Save Failure', async (page) => {
        await page.evaluate(() => { window.__writes.mode = 'fail'; });
        await addLibrary(page);
        await reloadButton(page).click();
        await page.locator('.save-chip-error').waitFor({ state: 'visible', timeout: 10000 });
        // Long enough for a reload to have replaced the game
        await page.waitForTimeout(2000);
        if (await tree(page).getByText(LIBRARY).count() !== 1) throw new Error('Reload discarded the unsaved library');

        // Once saving works again, the same button reloads the game with the library in it
        await page.evaluate(() => { window.__writes.mode = 'normal'; });
        await reloadButton(page).click();
        await waitForReloaded(page);
        if (await tree(page).getByText(LIBRARY).count() !== 1) throw new Error('The library is not in the reloaded game');
    });
});

test('applying a library in Code View leaves it alone when the game cannot be saved', async () => {
    await withNewGame('Edit During Save Library', async (page) => {
        await addLibrary(page);
        await reloadButton(page).click();
        await waitForReloaded(page);

        await page.evaluate(() => { window.__writes.mode = 'fail'; });
        await addFunction(page, 'UnsavedEdit');
        await page.locator('.save-chip-error').waitFor({ state: 'visible', timeout: 10000 });

        await page.click('button[title="Raw XML code view"]');
        await page.locator('#code-view-file-select').selectOption({ label: LIBRARY });
        const editor = page.locator('.cm-editor .cm-content').first();
        await editor.getByText('HeldLibFunction').waitFor({ timeout: 5000 });
        await editor.click();
        await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
        await page.keyboard.insertText('<!-- edited -->');

        const apply = async () => {
            await page.getByRole('button', { name: 'Apply', exact: true }).click();
            await page.locator('[role="dialog"]').getByRole('button', { name: 'Apply', exact: true }).click();
        };
        await apply();
        await page.getByText("The library wasn't changed").waitFor({ timeout: 10000 });
        const untouched = await readDraftFile(page, LIBRARY);
        if (!untouched || untouched.includes('edited')) throw new Error(`The library was written although the game could not be saved: ${untouched}`);

        await page.evaluate(() => { window.__writes.mode = 'normal'; });
        await apply();
        // The tree is back once the apply has saved the game, checked the library and reloaded, which
        // takes over 10 seconds on a busy CI runner. (The file select goes as soon as it starts.)
        await tree(page).getByText('UnsavedEdit', { exact: true }).waitFor({ state: 'attached', timeout: 60000 });
        if (!(await readDraftFile(page, LIBRARY))?.includes('edited')) throw new Error('The library edit was not applied');
    });
});
