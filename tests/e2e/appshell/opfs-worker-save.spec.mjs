// Safari has no createWritable() on the main thread, so local drafts are written by a worker
// with a sync access handle (opfs-writer.worker.ts). That worker writes each file to a temporary
// file first and moves it over the old one, so a save cut off part-way can't leave the game file
// short (#3261). Chromium has createWritable(), so this takes it away from the page to send
// writes down the worker path, and checks a draft is created and saved through it: the game file
// gets the new bytes and no temporary file is left behind.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

// Every file in every draft folder, with its text
async function draftFiles(page) {
    return page.evaluate(async () => {
        const files = {};
        const games = await (await navigator.storage.getDirectory()).getDirectoryHandle('games');
        for await (const [id, dir] of games) {
            if (dir.kind !== 'directory') continue;
            for await (const [name, file] of dir) {
                if (file.kind === 'file') files[`${id}/${name}`] = await (await file.getFile()).text();
            }
        }
        return files;
    });
}

test('opfs-worker-save', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));
    await page.addInitScript(() => { delete FileSystemFileHandle.prototype.createWritable; });

    try {
        await page.goto(`${baseURL}/open`);
        if (await page.evaluate(() => 'createWritable' in FileSystemFileHandle.prototype)) {
            throw new Error('createWritable() is still there, so writes would not go through the worker');
        }

        await page.getByTestId('new-game').click({ timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', 'Worker Save Test');
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.getByTestId('create-game').click();
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
        await page.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 10000 });

        const created = await draftFiles(page);
        const gameFile = Object.keys(created).find(name => name.endsWith('/Worker Save Test.aslx'));
        if (!gameFile) throw new Error(`No game file was written: ${Object.keys(created).join(', ')}`);
        if (!created[gameFile].includes('<asl')) throw new Error('The game file is not a game');

        // An edit, saved by autosave, goes through the worker again, this time over a file
        // that's there. See autosave.spec.mjs for why the events are sent by hand.
        const descBox = page.locator('textarea, input[type="text"]:not([placeholder="Filter..."])').first();
        await descBox.waitFor({ timeout: 10000 });
        const marker = `Worker save marker ${Date.now()}`;
        await descBox.fill(marker);
        await descBox.dispatchEvent('input');
        await descBox.dispatchEvent('change');
        await page.click('.toolbar-divider');
        await page.locator('.save-chip-unsaved').waitFor({ state: 'visible', timeout: 5000 });
        await page.locator('.save-chip-saved').waitFor({ state: 'visible', timeout: 10000 });

        const saved = await draftFiles(page);
        if (!saved[gameFile]?.includes(marker)) throw new Error('The saved game file does not have the edit');
        const leftOver = Object.keys(saved).filter(name => name.endsWith('.qv-saving'));
        if (leftOver.length > 0) throw new Error(`A temporary file was left behind: ${leftOver.join(', ')}`);
    } finally {
        await browser.close();
    }
});
