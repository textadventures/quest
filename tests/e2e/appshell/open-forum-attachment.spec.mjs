// The "Open in editor" link beside a game attached to a post on textadventures.co.uk's forums goes to
// /open?url=<attachment> (src/lib/textadventures-game-url.ts, whose unit tests cover which URLs count):
// - the reader is asked first, and nothing is fetched until they say yes;
// - a zip opens as a local draft, with the pictures and libraries in it;
// - a zip with several games in it asks which one to open;
// - a second click finds the draft the first one made.
// The site isn't running here, so its attachments are served by page.route.
import { test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { strToU8, zipSync } from 'fflate';
import { chromium } from '../lib/tracked-chromium.mjs';

const GAME = readFileSync(fileURLToPath(new URL('../../../site/public/examples/cloak_of_darkness.aslx', import.meta.url)), 'utf8');
const GAME_ID = GAME.match(/<gameid>(.*?)<\/gameid>/)[1];
const OTHER = GAME.replace(GAME_ID, '11111111-2222-3333-4444-555555555555');
const API = 'https://textadventures.co.uk/api/forumattachment';
const ZIPS = {
    '/api/forumattachment/1/my%20cloak.zip': zipSync({ 'cloak/cloak.aslx': strToU8(GAME), 'cloak/cover.png': strToU8('png') }),
    '/api/forumattachment/2/two.zip': zipSync({ 'one.aslx': strToU8(GAME), 'two.aslx': strToU8(OTHER) }),
};

test('open-forum-attachment', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));
    const fetched = [];
    await page.route('https://textadventures.co.uk/**', route => {
        const { pathname } = new URL(route.request().url());
        // The Play tab's catalog is fetched from there too
        if (!pathname.startsWith('/api/forumattachment/')) return route.abort();
        fetched.push(pathname);
        const body = ZIPS[pathname];
        return route.fulfill({
            status: body ? 200 : 404,
            headers: { 'Access-Control-Allow-Origin': '*' },
            contentType: 'application/octet-stream',
            body: body ? Buffer.from(body) : '',
        });
    });

    const openUrl = url => `${baseURL}/open?${new URLSearchParams({ url })}`;
    const confirm = page.getByRole('dialog').filter({ hasText: 'from the textadventures.co.uk forums?' });
    const editorOpen = () => page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
    // The files of each draft in OPFS, by gameid
    const readDrafts = () => page.evaluate(async () => {
        const games = await (await navigator.storage.getDirectory()).getDirectoryHandle('games', { create: true });
        const drafts = {};
        for await (const [gameId, dir] of games.entries()) {
            if (dir.kind !== 'directory') continue;
            drafts[gameId] = [];
            for await (const name of dir.keys()) drafts[gameId].push(name);
        }
        return drafts;
    });

    try {
        // Asked first, and Cancel fetches nothing.
        await page.goto(openUrl(`${API}/1/my%20cloak.zip`));
        await confirm.waitFor({ timeout: 30000 });
        if (!(await confirm.textContent()).includes('my cloak.zip')) throw new Error('The question does not name the file');
        await confirm.getByRole('button', { name: 'Cancel' }).click();
        await confirm.waitFor({ state: 'hidden' });
        if (fetched.length) throw new Error(`Fetched before the reader said yes: ${fetched.join(', ')}`);
        if (Object.keys(await readDrafts()).length) throw new Error('Cancel made a draft');

        // Yes opens it, with the picture from the zip.
        await page.goto(openUrl(`${API}/1/my%20cloak.zip`));
        await confirm.getByRole('button', { name: 'Open in the editor' }).click();
        await editorOpen();
        let drafts = await readDrafts();
        const files = drafts[GAME_ID] ?? [];
        if (Object.keys(drafts).length !== 1 || !files.includes('cloak.aslx') || !files.includes('cover.png')) {
            throw new Error(`Expected one draft with its picture, got ${JSON.stringify(drafts)}`);
        }

        // Again: the draft is already here.
        await page.goto(openUrl(`${API}/1/my%20cloak.zip`));
        await confirm.getByRole('button', { name: 'Open in the editor' }).click();
        const clash = page.getByRole('dialog').filter({ hasText: 'You already have a local draft of this game' });
        await clash.getByRole('button', { name: 'Open my draft' }).click({ timeout: 15000 });
        await editorOpen();

        // Several games: the page asks which.
        await page.goto(openUrl(`${API}/2/two.zip`));
        await confirm.getByRole('button', { name: 'Open in the editor' }).click();
        await page.getByRole('button', { name: 'two.aslx' }).click({ timeout: 15000 });
        await editorOpen();
        drafts = await readDrafts();
        if (!drafts['11111111-2222-3333-4444-555555555555']?.includes('two.aslx')) {
            throw new Error(`The chosen game was not opened: ${JSON.stringify(drafts)}`);
        }

        // One that has gone says so.
        await page.goto(openUrl(`${API}/3/gone.aslx`));
        await confirm.getByRole('button', { name: 'Open in the editor' }).click();
        await page.getByText("Couldn't download the game from the forums").waitFor({ timeout: 15000 });
    } catch (err) {
        await page.screenshot({ path: '/tmp/appshell-open-forum-attachment-failure.png' });
        throw err;
    } finally {
        await browser.close();
    }
});
