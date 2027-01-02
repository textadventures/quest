// Each Preview window has a channel of its own (#3359), named after the handoff token in its URL.
// Opening another Preview used to close the earlier window's link, so nothing answered it any
// more: a refresh hung on the loading screen, its pictures, sounds and scripts went unanswered,
// and walkthrough steps recorded in it were lost. Now each window keeps its link until it closes.
//
// Uses Playwright's Electron launcher (through ../lib/electron.mjs) against the already-built
// src/ElectronApp/dist — run electron.sh once first (or the build steps
// inside it) so dist/ and resources/app-static exist.
import { test } from '@playwright/test';
import { electron } from '../lib/electron.mjs';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { removeTempDirs } from '../lib/electron-cleanup.mjs';

test('preview-windows', async () => {
    test.setTimeout(180000);
    const electronAppDir = join(import.meta.dirname, '..', '..', '..', 'src', 'ElectronApp');
    const electronExecutablePath = createRequire(join(electronAppDir, 'package.json'))('electron');

    const userDataDir = mkdtempSync(join(tmpdir(), 'quest-electron-userdata-'));
    const gamesRoot = mkdtempSync(join(tmpdir(), 'quest-electron-games-'));

    let app;
    try {
        app = await electron.launch({
            executablePath: electronExecutablePath,
            args: [electronAppDir, `--user-data-dir=${userDataDir}`],
        });
        const win = await app.firstWindow();

        // A new game in the editor.
        await app.evaluate(({ dialog }, dir) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
        }, gamesRoot);
        await win.waitForSelector('a:has-text("Create")', { timeout: 30000 });
        await win.click('a:has-text("Create")');
        await win.getByTestId('new-game').click({ timeout: 30000 });
        await win.fill('input[placeholder="Game name"]', 'Pane');
        await win.waitForSelector('text=Text adventure', { timeout: 10000 });
        await win.click('button:has-text("Change location…")');
        await win.waitForFunction((dir) => document.body.innerText.includes(dir), gamesRoot, { timeout: 10000 });
        await win.getByTestId('create-game').click();
        await win.waitForSelector('button[title="Preview game"]', { timeout: 30000 });

        // Opens the game's Preview in a window of its own: the first time from the pane, which
        // makes a window the Preview button's choice (#3402), and then from the button itself.
        const openPreviewWindow = async () => {
            const opensWindow = await win.locator('button[title="Preview game in a new window"]').count() > 0;
            if (!opensWindow) {
                await win.click('button[title="Preview game"]');
                await win.waitForSelector('.preview-pane iframe', { timeout: 10000 });
            }
            const [previewWindow] = await Promise.all([
                app.waitForEvent('window'),
                win.click(opensWindow ? 'button[title="Preview game in a new window"]' : '.preview-pane button[title="Open in new window"]'),
            ]);
            await previewWindow.waitForFunction(() => document.title === 'Pane', null, { timeout: 60000 });
            return previewWindow;
        };
        // Asks for a file the way the player does (getResourceUrl): a data: URL when the editor
        // answers, the bare name when nothing does in time.
        const loads = (page) => page.evaluate(async () => (await getResourceUrl('Pane.aslx')).startsWith('data:'));

        const first = await openPreviewWindow();
        const firstHandoff = new URL(first.url()).searchParams.get('handoff');
        const second = await openPreviewWindow();
        console.log('PASS: two Preview windows are open');
        // The choice of a window is kept in userData, as the editor's origin changes every launch
        const target = JSON.parse(readFileSync(join(userDataDir, 'preview-target.json'), 'utf-8'));
        if (target.target !== 'tab') throw new Error(`Expected preview-target.json to keep the window choice: ${JSON.stringify(target)}`);
        console.log('PASS: opening a Preview window makes it Preview\'s choice, kept in userData');

        // The first one still has its link: a refresh is answered, and so are its files.
        await first.reload();
        await first.waitForFunction(() => document.title === 'Pane' && !!document.querySelector('qv-command-bar input, #txtCommand'), null, { timeout: 60000 });
        if (!(await loads(first))) throw new Error('the earlier Preview window\'s files went unanswered once another was opened');
        console.log('PASS: the earlier Preview window refreshes, and gets its files, after another is opened');

        // Closing it closes its link: its channel no longer answers (asked from the other window,
        // the same way, naming the link the earlier window was given).
        const firstLinkId = await first.evaluate(() => editorLinkId);
        const answered = (page) => page.evaluate(({ handoff, editor }) => new Promise((resolve) => {
            const bc = new BroadcastChannel(`quest-preview:${handoff}`);
            const id = `probe-${Math.random()}`;
            const timer = setTimeout(() => { bc.close(); resolve(false); }, 3000);
            bc.onmessage = ({ data }) => {
                if (data.type === 'resource-response' && data.id === id) {
                    clearTimeout(timer);
                    bc.close();
                    resolve(true);
                }
            };
            bc.postMessage({ type: 'resource-request', id, name: 'Pane.aslx', editor });
        }), { handoff: firstHandoff, editor: firstLinkId });
        if (!(await answered(second))) throw new Error('the earlier Preview window\'s link didn\'t answer while it was open');
        await first.close();
        const deadline = Date.now() + 10000;
        while (await answered(second)) {
            if (Date.now() > deadline) throw new Error('a closed Preview window\'s link is still open');
        }
        console.log('PASS: closing a Preview window closes its link');

        if (!(await loads(second))) throw new Error('closing one Preview window cut the other off from its files');
        console.log('PASS: the other Preview window keeps its link');
    } finally {
        await app?.close();
        removeTempDirs(userDataDir, gamesRoot);
    }
});
