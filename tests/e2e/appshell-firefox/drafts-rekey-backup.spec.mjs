// Ad-hoc manual verification, Firefox only (the real non-FSA target browser —
// see local-drafts.spec.mjs for why WebKit can't stand in here in a
// headless sandbox): two scenarios for the OPFS local-drafts feature that aren't
// covered by the basic create/reload/asset-persistence check.
//
// 1. GameId rekey: regenerating the gameid field (PropertyEditor.svelte's
//    "Generate" button) and saving must move the OPFS draft to the new key, not
//    fork a second empty draft under it — asserted by the drafts list staying at
//    exactly one entry.
// 2. Backup/Import round trip: Backup bundles the game + assets into a .zip;
//    deleting the local draft and re-importing that same .zip must restore both
//    the game content and the asset.
//
// Requires the AppShell dev server running against a Release WasmEditor build.
import { test } from '@playwright/test';
import { firefox } from 'playwright';
import { ignoreFileChooserCancel } from '../lib/file-chooser-cancel.mjs';
import { fileURLToPath } from 'node:url';

test('drafts-rekey-backup', async ({ baseURL }) => {
    const baseUrl = baseURL;

    const browser = await firefox.launch();
    const page = await browser.newPage();
    await ignoreFileChooserCancel(page);
    page.on('pageerror', err => console.log('[pageerror]', err.message));
    page.on('console', msg => { if (msg.type() === 'error') console.log('[console.error]', msg.text()); });
    // Firefox warns before leaving a draft that isn't backed up (backup-warning-store.ts), and
    // Playwright would dismiss the question, which stays on the page. Going back to the Create
    // tab with goto() is meant to leave, so say yes.
    page.on('dialog', dialog => { if (dialog.type() === 'beforeunload') void dialog.accept(); });

    // /open in vite dev is hundreds of unbundled modules, and the nightly once took more than
    // goto's default 30s to reach "load" for the first one in a fresh Firefox. Every step after a
    // navigation waits for the element it needs anyway, so DOM-ready is all goto has to wait for.
    async function gotoOpen() {
        await page.goto(`${baseUrl}/open`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    }

    async function createDraft(name) {
        await gotoOpen();
        await page.getByTestId('new-game').click({ timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', name);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.getByTestId('create-game').click();
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
    }

    async function draftCount() {
        await gotoOpen();
        // refreshDrafts() is async (reads OPFS) — wait for it to actually settle
        // rather than counting immediately, or this races the render.
        await page.locator('text=Your local drafts').waitFor({ timeout: 5000 }).catch(() => {});
        // Icon-only since #2020 — "Delete draft" only lives in its title/aria-label
        // now, not as visible text content.
        return page.locator('button[title="Delete draft"]').count();
    }

    try {
        // --- Scenario 1: GameId rekey ---
        await createDraft('Rekey Test'); // exactly 1 draft now, still inside the editor
        // gameid is an <advanced/> control (CoreEditorGame.aslx) and lives inside the
        // collapsed "Advanced" <details> expander since PropertyEditor.svelte's
        // progressive-disclosure rework (#1934) — open it before the button is clickable.
        await page.locator('summary', { hasText: 'Advanced' }).click();
        // No explicit Save button anymore (debounced autosave-on-edit replaced it, see
        // appshell/autosave.spec.mjs), so wait for the save chip to go through saving to saved.
        // "Saving…" is only up for about 300ms (editor-store.ts's MIN_SAVING_VISIBLE_MS), so on
        // a busy runner a wait started after the click can begin once it has already gone. The
        // page records the chip's states from before the click instead, which can't miss one.
        await page.evaluate(() => {
            const states = window.__saveStates = [];
            const record = () => {
                const state = ['error', 'saving', 'unsaved', 'saved'].find(s => document.querySelector(`.save-chip-${s}`));
                if (state && state !== states.at(-1)) states.push(state);
            };
            record();
            new MutationObserver(record).observe(document.body, { subtree: true, childList: true, attributes: true });
        });
        await page.click('button:has-text("Generate")'); // regenerate gameid
        await page.waitForFunction(() => {
            const saving = window.__saveStates.indexOf('saving');
            return saving !== -1 && window.__saveStates.indexOf('saved', saving) !== -1;
        }, null, { timeout: 20000 }).catch(async err => {
            const states = await page.evaluate(() => window.__saveStates);
            throw new Error(`The new gameid was never saved; the save chip went: ${states.join(', ')}`, { cause: err });
        });

        const after = await draftCount();
        console.log('drafts after rekey + save (expect 1, not 2):', after);
        if (after !== 1) throw new Error(`Rekey forked the draft: expected 1, got ${after}`);
        console.log('rekey PASS');

        // --- Scenario 2: Backup / Import round trip ---
        await createDraft('Backup Test');
        await page.click('button[title="Manage assets"]');
        const dialog = page.locator('div[role="dialog"]');
        const [fileChooser] = await Promise.all([
            page.waitForEvent('filechooser'),
            dialog.locator('button:has-text("Upload")').click(),
        ]);
        await fileChooser.setFiles(fileURLToPath(new URL('../fixtures/restart-test.js', import.meta.url)));
        await dialog.locator('text=restart-test.js').waitFor({ timeout: 10000 });
        await dialog.locator('button:has-text("Close")').click();

        // Backup… lives inside the File ▾ menu, not a standalone toolbar button
        // (see the responsive Toolbar rework, a50f713a) — open it first. The
        // backup reminder's own button isn't a reliable alternative here: it only
        // appears once a draft has been edited on two different days.
        await page.click('button:has-text("File")');
        const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.click('button:has-text("Backup…")'),
        ]);
        const zipPath = `/tmp/appshell-backup-test-${Date.now()}.zip`;
        await download.saveAs(zipPath);
        console.log('backup zip saved to', zipPath);

        // Delete the draft, then re-import the backed-up zip. Deletion is
        // confirmed through the app's own ConfirmDialog.svelte (a promise-based
        // in-page modal — see lib/confirm.ts), not a native window.confirm(), so
        // there's no browser "dialog" event to auto-accept; the confirm button
        // (also labelled "Delete", as the primary/danger action) must be clicked
        // directly, scoped to the dialog to avoid matching a different draft
        // row's own "Delete" button.
        await gotoOpen();
        await page.click('button[title="Delete draft"]');
        await page.locator('div[role="dialog"] button:has-text("Delete")').click();
        await page.waitForTimeout(500);

        const [fileChooser2] = await Promise.all([
            page.waitForEvent('filechooser'),
            page.click('button:has-text("Import game file")'),
        ]);
        await fileChooser2.setFiles(zipPath);
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
        await page.click('button[title="Manage assets"]');
        const assetRestored = await page.locator('div[role="dialog"]').locator('text=restart-test.js').isVisible();
        console.log('asset restored after backup/import round trip:', assetRestored);
        if (!assetRestored) throw new Error('Asset missing after re-importing backed-up zip');
        console.log('backup/import PASS');

        console.log('ALL PASS');
    } catch (err) {
        console.error('FAIL:', err.message);
        await page.screenshot({ path: '/tmp/appshell-rekey-backup-failure.png' });
        throw err;
    } finally {
        await browser.close();
    }
});
