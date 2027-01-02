// A local draft open in two tabs at once (#3481). Each tab used to save its own copy, so the last
// to save wrote over the other's changes. Now:
// 1. Opening a draft that's open in another tab asks first (a Web Lock, draft-lock.ts).
// 2. A tab with nothing unsaved reloads the draft when the other tab saves it.
// 3. A tab with an edit in progress doesn't save over the other tab's change: the banner asks
//    which version to keep, in words about another tab, not another program.
// 4. Replacing the draft by importing a file over it says it's open in another tab, and that tab
//    then loads the replacement, which has a game file of another name, and saves under that name.
import { test } from '@playwright/test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '../lib/tracked-chromium.mjs';

const GAME_NAME = 'Two Tabs Test';

test('draft-two-tabs', async ({ baseURL }) => {
    const browser = await chromium.launch();
    // One context, so both tabs share the same OPFS drafts and Web Locks.
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const tabA = await context.newPage();
    const tabB = await context.newPage();
    for (const [name, page] of [['A', tabA], ['B', tabB]]) {
        page.on('pageerror', err => console.log(`[${name} pageerror]`, err.message));
    }

    const editorOpen = page => page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
    // The game node is selected on load; its first text field is the description. See
    // autosave.spec.mjs for why the Filter box is excluded and the events dispatched by hand.
    const descBox = page => page.locator('textarea, input[type="text"]:not([placeholder="Filter..."])').first();
    async function startEdit(page, text) {
        await descBox(page).waitFor({ timeout: 10000 });
        await descBox(page).fill(text);
        await descBox(page).dispatchEvent('input');
    }
    async function finishEdit(page) {
        await descBox(page).dispatchEvent('change');
        await page.click('.toolbar-divider');
        await page.locator('.save-chip-unsaved').waitFor({ state: 'visible', timeout: 5000 });
    }
    async function editAndSave(page, text) {
        await startEdit(page, text);
        await finishEdit(page);
        await page.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 10000 });
    }
    async function waitForDescription(page, text) {
        await page.waitForFunction(
            ([selector, expected]) => document.querySelector(selector)?.value === expected,
            ['textarea, input[type="text"]:not([placeholder="Filter..."])', text],
            { timeout: 15000 },
        );
    }

    // The one draft in OPFS: its gameid, meta.json's filename, the files in its folder and its
    // game file's text.
    const readDraft = () => tabA.evaluate(async () => {
        const games = await (await navigator.storage.getDirectory()).getDirectoryHandle('games');
        for await (const [gameId, dir] of games.entries()) {
            if (dir.kind !== 'directory') continue;
            const meta = JSON.parse(await (await (await dir.getFileHandle('meta.json')).getFile()).text());
            const files = [];
            for await (const [name] of dir.entries()) files.push(name);
            const text = await (await (await dir.getFileHandle(meta.filename)).getFile()).text();
            return { gameId, filename: meta.filename, files: files.sort(), text };
        }
        throw new Error('No draft');
    });

    const banner = page => page.getByTestId('file-changed-banner');

    try {
        await tabA.goto(`${baseURL}/open`);
        await tabA.evaluate(async () => {
            const root = await navigator.storage.getDirectory();
            await root.removeEntry('games', { recursive: true }).catch(() => {});
        });
        await tabA.reload();
        await tabA.click('button:has-text("New game")', { timeout: 30000 });
        await tabA.fill('input[placeholder="Game name"]', GAME_NAME);
        await tabA.waitForSelector('text=Text adventure', { timeout: 10000 });
        await tabA.click('[role="dialog"] button:has-text("Create")');
        await editorOpen(tabA);

        // --- 1. Opening it in a second tab asks first ---
        await tabB.goto(`${baseURL}/open`);
        await tabB.waitForSelector('text=Your local drafts', { timeout: 30000 });
        await tabB.click(`button:has-text("${GAME_NAME}.aslx")`);
        const openElsewhere = tabB.getByRole('dialog').filter({ hasText: 'is already open in another tab or window' });
        await openElsewhere.waitFor({ timeout: 10000 });
        await openElsewhere.getByRole('button', { name: 'Open here too' }).click();
        await editorOpen(tabB);
        console.log('PASS: opening a draft that is open in another tab asks first');

        // --- 2. A tab with nothing unsaved follows the other tab's save ---
        const fromB = `From tab B ${Date.now()}`;
        await editAndSave(tabB, fromB);
        await tabA.getByText('Reloaded: the draft was changed in another tab or window.').waitFor({ timeout: 15000 });
        await waitForDescription(tabA, fromB);
        console.log('PASS: the other tab reloads the draft when it has nothing unsaved');

        // --- 3. A tab with an edit in progress asks instead of saving over the other tab ---
        const keptA = `Kept from tab A ${Date.now()}`;
        await startEdit(tabA, keptA);
        const fromB2 = `From tab B again ${Date.now()}`;
        await editAndSave(tabB, fromB2);
        await banner(tabA).getByText('This draft was changed in another tab or window').waitFor({ timeout: 15000 });
        await finishEdit(tabA);
        // Longer than the autosave debounce: tab A would have saved by now without the check.
        await tabA.waitForTimeout(2000);
        let draft = await readDraft();
        if (!draft.text.includes(fromB2) || draft.text.includes(keptA)) {
            throw new Error('Tab A saved over tab B\'s change');
        }
        await banner(tabA).getByRole('button', { name: 'Keep my changes' }).click();
        await tabA.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 10000 });
        draft = await readDraft();
        if (!draft.text.includes(keptA)) throw new Error('"Keep my changes" did not save tab A\'s edit');
        // And tab B, with nothing unsaved, follows that.
        await waitForDescription(tabB, keptA);
        console.log('PASS: a tab with an edit in progress asks which version to keep');

        // --- 4. Replacing the draft while it's open in another tab ---
        const replacedText = draft.text.replace(keptA, 'Replacement');
        const replacement = join(mkdtempSync(join(tmpdir(), 'draft-two-tabs-')), 'Replacement.aslx');
        writeFileSync(replacement, replacedText, 'utf8');
        await tabB.goto(`${baseURL}/open`);
        await tabB.getByTestId('import-game').waitFor({ timeout: 30000 });
        const [chooser] = await Promise.all([tabB.waitForEvent('filechooser'), tabB.getByTestId('import-game').click()]);
        await chooser.setFiles(replacement);
        const clash = tabB.getByRole('dialog').filter({ hasText: 'You already have a local draft of this game' });
        await clash.waitFor({ timeout: 10000 });
        if (!(await clash.textContent()).includes("It's also open in another tab or window")) {
            throw new Error('The clash prompt does not say the draft is open in another tab');
        }
        await clash.getByRole('button', { name: 'Replace draft' }).click();
        await editorOpen(tabB);
        await waitForDescription(tabA, 'Replacement');
        console.log('PASS: replacing a draft says it is open elsewhere, and that tab loads the replacement');

        // Tab A now saves to the replacement's game file, and doesn't bring back the old one.
        const afterReplace = `After replace ${Date.now()}`;
        await editAndSave(tabA, afterReplace);
        draft = await readDraft();
        if (draft.filename !== 'Replacement.aslx' || !draft.text.includes(afterReplace)) {
            throw new Error(`Tab A did not save to the replacement: ${JSON.stringify({ ...draft, text: undefined })}`);
        }
        if (draft.files.includes(`${GAME_NAME}.aslx`)) {
            throw new Error(`Tab A's save brought back the old game file: ${JSON.stringify(draft.files)}`);
        }
        if (await banner(tabA).isVisible()) throw new Error('Tab A shows the banner after saving the replacement');
        console.log('PASS: the other tab saves to the replacement\'s game file');
    } catch (err) {
        await tabA.screenshot({ path: '/tmp/appshell-draft-two-tabs-failure-a.png' }).catch(() => {});
        await tabB.screenshot({ path: '/tmp/appshell-draft-two-tabs-failure-b.png' }).catch(() => {});
        throw err;
    } finally {
        await browser.close();
    }
});
