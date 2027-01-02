// The "Open in new editor" button beside a game made in textadventures.co.uk's own online editor goes to
// /open?url=<a zip of the game>&key= (src/lib/textadventures-game-url.ts, whose unit tests cover which
// URLs count):
// - the author is asked first, and nothing is fetched until they say yes;
// - it opens as a local draft, with the pictures in it;
// - a second click finds the draft the first one made, even for an old game with no gameid;
// - a link that has expired says to go back to Your games.
// The site isn't running here, so its zip is served by page.route.
import { test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { strToU8, zipSync } from 'fflate';
import { chromium } from '../lib/tracked-chromium.mjs';

const GAME = readFileSync(fileURLToPath(new URL('../../../site/public/examples/cloak_of_darkness.aslx', import.meta.url)), 'utf8');
const GAME_ID = GAME.match(/<gameid>(.*?)<\/gameid>/)[1];
const ADDRESS = 'https://textadventures.co.uk/api/editorgame/7/My%20cloak.zip';
const ZIP = zipSync({ 'My cloak.aslx': strToU8(GAME), 'cover.png': strToU8('png') });
const OLD_ADDRESS = 'https://textadventures.co.uk/api/editorgame/8/Old.zip';
const OLD_ZIP = zipSync({ 'Old.aslx': strToU8(GAME.replace(/<gameid>.*?<\/gameid>/, '')) });

test('open-online-editor-game', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));
    let fetched = 0;
    await page.route('https://textadventures.co.uk/**', route => {
        const url = new URL(route.request().url());
        // The Play tab's catalog is fetched from there too
        if (!url.pathname.startsWith('/api/editorgame/')) return route.abort();
        fetched++;
        const ok = url.searchParams.get('key') === 'good';
        return route.fulfill({
            status: ok ? 200 : 404,
            headers: { 'Access-Control-Allow-Origin': '*' },
            contentType: 'application/zip',
            body: ok ? Buffer.from(url.pathname.includes('/8/') ? OLD_ZIP : ZIP) : '',
        });
    });

    const openWithKey = (key, address = ADDRESS) => page.goto(`${baseURL}/open?${new URLSearchParams({ url: `${address}?key=${key}` })}`);
    const confirm = page.getByRole('dialog').filter({ hasText: 'from the online editor on textadventures.co.uk?' });
    const accept = () => confirm.getByRole('button', { name: 'Open in the editor' }).click({ timeout: 30000 });
    const editorOpen = () => page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });

    try {
        await openWithKey('good');
        await confirm.waitFor({ timeout: 30000 });
        if (!(await confirm.textContent()).includes('My cloak.zip')) throw new Error('The question does not name the file');
        await confirm.getByRole('button', { name: 'Cancel' }).click();
        await confirm.waitFor({ state: 'hidden' });
        if (fetched) throw new Error('Fetched before the author said yes');

        await openWithKey('good');
        await accept();
        await editorOpen();
        const files = await page.evaluate(async gameId => {
            const games = await (await navigator.storage.getDirectory()).getDirectoryHandle('games');
            const names = [];
            for await (const name of (await games.getDirectoryHandle(gameId)).keys()) names.push(name);
            return names;
        }, GAME_ID);
        if (!files.includes('My cloak.aslx') || !files.includes('cover.png')) {
            throw new Error(`Expected the game and its picture, got ${JSON.stringify(files)}`);
        }

        await openWithKey('good');
        await accept();
        const clash = page.getByRole('dialog').filter({ hasText: 'import the one from textadventures.co.uk as a copy' });
        await clash.getByRole('button', { name: 'Open my draft' }).click({ timeout: 15000 });
        await editorOpen();

        // An old game with no gameid is given the same one each time
        await openWithKey('good', OLD_ADDRESS);
        await accept();
        await editorOpen();
        await openWithKey('good', OLD_ADDRESS);
        await accept();
        await clash.getByRole('button', { name: 'Open my draft' }).click({ timeout: 15000 });
        await editorOpen();

        await openWithKey('expired');
        await accept();
        await page.getByText("Couldn't download the game from textadventures.co.uk.").waitFor({ timeout: 15000 });
    } catch (err) {
        await page.screenshot({ path: '/tmp/appshell-open-online-editor-game-failure.png' });
        throw err;
    } finally {
        await browser.close();
    }
});
