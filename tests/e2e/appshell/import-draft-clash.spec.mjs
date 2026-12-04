// Importing a game whose gameid matches a local draft that's already here (#3258) asks first,
// instead of silently writing over that draft:
// - Import as a copy gives the import a new gameid (not the one in a comment) and adds " (copy)" to
//   its filename, so both drafts are kept and can be told apart;
// - Cancel imports nothing and leaves the drafts as they were;
// - Replace draft writes over the old draft, keeps its assets, and doesn't leave its old game file
//   behind.
// LocalDraftAdapter.rekey also refuses to move a draft onto a gameid another draft already has.
import { test } from '@playwright/test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '../lib/tracked-chromium.mjs';

const GAME_ID = 'e2e-import-clash-0000-0000-000000000001';

function aslx(description) {
    return `<asl version="580">
  <include ref="English.aslx" />
  <include ref="Core.aslx" />
  <game name="Import Clash Test">
    <!-- <gameid>commented-out-id</gameid> -->
    <gameid>${GAME_ID}</gameid>
    <version>1.0</version>
    <firstpublished>2026</firstpublished>
    <description>${description}</description>
  </game>
  <object name="room">
    <inherit name="editor_room" />
    <object name="player">
      <inherit name="editor_object" />
      <inherit name="editor_player" />
    </object>
  </object>
</asl>`;
}

test('import-draft-clash', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));

    const tmpDir = mkdtempSync(join(tmpdir(), 'quest-e2e-'));
    function fixture(name, description) {
        const path = join(tmpDir, name);
        writeFileSync(path, aslx(description), 'utf8');
        return path;
    }
    const original = fixture('Original.aslx', 'original version');
    const variant = fixture('Variant.aslx', 'variant version');
    const replacement = fixture('Replacement.aslx', 'replacement version');

    // Every draft in OPFS: its gameid (directory), meta.json's filename, the files in it, and
    // the description in its game file.
    async function readDrafts() {
        return page.evaluate(async () => {
            const root = await navigator.storage.getDirectory();
            const games = await root.getDirectoryHandle('games', { create: true });
            const drafts = [];
            for await (const [gameId, dir] of games.entries()) {
                if (dir.kind !== 'directory') continue;
                const meta = JSON.parse(await (await (await dir.getFileHandle('meta.json')).getFile()).text());
                const files = [];
                for await (const [name] of dir.entries()) files.push(name);
                const text = await (await (await dir.getFileHandle(meta.filename)).getFile()).text();
                const description = text.match(/<description>(.*?)<\/description>/)?.[1] ?? null;
                drafts.push({ gameId, filename: meta.filename, files: files.sort(), description });
            }
            return drafts.sort((a, b) => a.filename.localeCompare(b.filename));
        });
    }

    const importButton = () => page.locator('button:has-text("Import game file")');

    async function gotoOpen() {
        await page.goto(`${baseURL}/open`);
        await importButton().waitFor({ timeout: 30000 });
    }

    async function importFile(path) {
        const [fileChooser] = await Promise.all([
            page.waitForEvent('filechooser'),
            importButton().click(),
        ]);
        await fileChooser.setFiles(path);
    }

    const clashDialog = page.getByRole('dialog').filter({ hasText: 'You already have a local draft of this game' });
    const editorOpen = () => page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });

    async function run() {
        await gotoOpen();
        await page.evaluate(async () => {
            const root = await navigator.storage.getDirectory();
            await root.removeEntry('games', { recursive: true }).catch(() => {});
        });

        // First import: no draft has this gameid yet, so nothing is asked.
        await importFile(original);
        await editorOpen();
        let drafts = await readDrafts();
        if (drafts.length !== 1 || drafts[0].gameId !== GAME_ID) {
            throw new Error(`Expected one draft under ${GAME_ID}, got ${JSON.stringify(drafts)}`);
        }
        console.log('PASS: first import makes a draft under the game\'s own gameid');

        // Same gameid again: asks, and Import as a copy keeps both drafts.
        await gotoOpen();
        await importFile(variant);
        await clashDialog.waitFor({ timeout: 10000 });
        if (!(await clashDialog.textContent()).includes('Original.aslx')) {
            throw new Error('The clash prompt does not name the draft that is already here');
        }
        await clashDialog.getByRole('button', { name: 'Import as a copy' }).click();
        await editorOpen();
        drafts = await readDrafts();
        if (drafts.length !== 2) throw new Error(`Expected two drafts after Import as a copy, got ${JSON.stringify(drafts)}`);
        const [kept, copy] = drafts;
        if (kept.filename !== 'Original.aslx' || kept.gameId !== GAME_ID || kept.description !== 'original version') {
            throw new Error(`The original draft changed: ${JSON.stringify(kept)}`);
        }
        if (copy.filename !== 'Variant (copy).aslx' || copy.gameId === GAME_ID || copy.description !== 'variant version') {
            throw new Error(`The copy is wrong: ${JSON.stringify(copy)}`);
        }
        const copyText = await page.evaluate(async (gameId) => {
            const games = await (await navigator.storage.getDirectory()).getDirectoryHandle('games');
            const dir = await games.getDirectoryHandle(gameId);
            return (await (await dir.getFileHandle('Variant (copy).aslx')).getFile()).text();
        }, copy.gameId);
        if (!copyText.includes(`<gameid>${copy.gameId}</gameid>`) || copyText.includes(`<gameid>${GAME_ID}</gameid>`)) {
            throw new Error(`The copy's game file doesn't have the gameid it is kept under (${copy.gameId})`);
        }
        if (!copyText.includes('<!-- <gameid>commented-out-id</gameid> -->')) {
            throw new Error('The gameid in a comment was changed instead of the real one');
        }
        console.log('PASS: Import as a copy keeps the original draft and gives the copy a new gameid');

        // Cancel imports nothing.
        await gotoOpen();
        await importFile(replacement);
        await clashDialog.waitFor({ timeout: 10000 });
        await clashDialog.getByRole('button', { name: 'Cancel' }).click();
        await clashDialog.waitFor({ state: 'hidden', timeout: 5000 });
        if (!page.url().endsWith('/open')) throw new Error(`Cancel left the Open page for ${page.url()}`);
        const afterCancel = await readDrafts();
        if (JSON.stringify(afterCancel) !== JSON.stringify(drafts)) {
            throw new Error(`Cancel changed the drafts: ${JSON.stringify(afterCancel)}`);
        }
        console.log('PASS: Cancel imports nothing');

        // Replace draft writes over the original, and its old game file goes with it. An asset the
        // original draft had is kept, since a bare .aslx brings none of its own.
        await page.evaluate(async (gameId) => {
            const games = await (await navigator.storage.getDirectory()).getDirectoryHandle('games');
            const dir = await games.getDirectoryHandle(gameId);
            const w = await (await dir.getFileHandle('picture.png', { create: true })).createWritable();
            await w.write('not really a picture');
            await w.close();
        }, GAME_ID);
        drafts = await readDrafts();
        await importFile(replacement);
        await clashDialog.waitFor({ timeout: 10000 });
        await clashDialog.getByRole('button', { name: 'Replace draft' }).click();
        await editorOpen();
        drafts = await readDrafts();
        const replaced = drafts.find(d => d.gameId === GAME_ID);
        if (drafts.length !== 2 || !replaced || replaced.filename !== 'Replacement.aslx' || replaced.description !== 'replacement version') {
            throw new Error(`Replace draft did not replace the original: ${JSON.stringify(drafts)}`);
        }
        if (!replaced.files.includes('picture.png')) {
            throw new Error(`Replace draft removed the draft's assets: ${JSON.stringify(replaced.files)}`);
        }
        if (replaced.files.includes('Original.aslx')) {
            throw new Error(`The replaced draft's old game file was left behind: ${JSON.stringify(replaced.files)}`);
        }
        console.log('PASS: Replace draft writes over the original draft');

        // rekey onto another draft's gameid is refused, and both drafts stay as they were.
        const rekeyError = await page.evaluate(async ({ from, to }) => {
            const { LocalDraftAdapter } = await import('/src/lib/filesystem/local-adapter.ts');
            try {
                await new LocalDraftAdapter(from, 'Variant.aslx').rekey(to);
                return null;
            } catch (err) {
                return err.name;
            }
        }, { from: copy.gameId, to: GAME_ID });
        if (rekeyError !== 'DraftExistsError') throw new Error(`rekey onto a taken gameid gave ${rekeyError}, not DraftExistsError`);
        const afterRekey = await readDrafts();
        if (JSON.stringify(afterRekey) !== JSON.stringify(drafts)) {
            throw new Error(`A refused rekey changed the drafts: ${JSON.stringify(afterRekey)}`);
        }
        console.log('PASS: rekey refuses a gameid another draft has');
    }

    try {
        await run();
    } catch (err) {
        console.error('FAIL:', err.message);
        await page.screenshot({ path: '/tmp/appshell-import-draft-clash-failure.png' });
        throw err;
    } finally {
        await browser.close();
    }
});
