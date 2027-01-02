// A docs page's "Open in editor" link (#3314, site/src/components/QuestDemo.astro) goes to
// /open?url=<example>: the example is fetched, kept as a local draft and opened in the editor.
// - only the docs sites' own /examples/ and forum attachments (open-forum-attachment.spec.mjs) are
//   accepted (src/lib/docs-example-url.ts); any other URL isn't fetched at all;
// - a second click finds the draft the first one made, and Open my draft opens it as it is;
// - Import as a copy keeps both;
// - an example that can't be downloaded says so.
// The docs site isn't running here, so its example is served by page.route, with the CORS header
// site/public/_headers gives it.
import { test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '../lib/tracked-chromium.mjs';

const EXAMPLE = readFileSync(fileURLToPath(new URL('../../../site/public/examples/cloak_of_darkness.aslx', import.meta.url)), 'utf8');
const GAME_ID = EXAMPLE.match(/<gameid>(.*?)<\/gameid>/)[1];
const EXAMPLE_URL = 'https://beta.questviva.com/examples/cloak_of_darkness.aslx';
const MISSING_URL = 'https://questviva.com/examples/missing.aslx';

test('open-docs-example', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));

    const fetched = [];
    await page.route('https://*.questviva.com/**', route => route.abort());
    await page.route('https://questviva.com/**', async route => {
        fetched.push(route.request().url());
        await route.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' }, body: 'Not found' });
    });
    await page.route(EXAMPLE_URL, async route => {
        fetched.push(route.request().url());
        await route.fulfill({
            status: 200,
            headers: { 'Content-Type': 'application/xml', 'Access-Control-Allow-Origin': '*' },
            body: EXAMPLE,
        });
    });
    await page.route('https://elsewhere.example/**', async route => {
        fetched.push(route.request().url());
        await route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: EXAMPLE });
    });

    // Every draft in OPFS: its gameid (directory), meta.json's filename and its game file's text.
    async function readDrafts() {
        return page.evaluate(async () => {
            const root = await navigator.storage.getDirectory();
            const games = await root.getDirectoryHandle('games', { create: true });
            const drafts = [];
            for await (const [gameId, dir] of games.entries()) {
                if (dir.kind !== 'directory') continue;
                const meta = JSON.parse(await (await (await dir.getFileHandle('meta.json')).getFile()).text());
                const text = await (await (await dir.getFileHandle(meta.filename)).getFile()).text();
                drafts.push({ gameId, filename: meta.filename, text });
            }
            return drafts.sort((a, b) => a.filename.localeCompare(b.filename));
        });
    }

    const openUrl = url => `${baseURL}/open?${new URLSearchParams({ url })}`;
    const clashDialog = page.getByRole('dialog').filter({ hasText: 'You already have a local draft of this example' });
    const editorOpen = () => page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });
    const errorText = text => page.getByText(text).waitFor({ timeout: 15000 });

    async function run() {
        await page.goto(`${baseURL}/open`);
        await page.getByTestId('import-game').waitFor({ timeout: 30000 });
        await page.evaluate(async () => {
            const root = await navigator.storage.getDirectory();
            await root.removeEntry('games', { recursive: true }).catch(() => {});
        });

        // A URL that isn't a docs example: refused, and not fetched.
        await page.goto(openUrl('https://elsewhere.example/examples/cloak_of_darkness.aslx'));
        await errorText('The editor opens only the example games on questviva.com');
        if (fetched.length) throw new Error(`A URL that isn't a docs example was fetched: ${fetched.join(', ')}`);
        if (new URL(page.url()).search !== '') throw new Error(`?url= was left in the address: ${page.url()}`);
        if ((await readDrafts()).length) throw new Error('A refused URL made a draft');
        console.log('PASS: a URL that is not a docs example is refused without fetching it');

        // A docs example that isn't there: says so.
        await page.goto(openUrl(MISSING_URL));
        await errorText("Couldn't download the example game");
        if ((await readDrafts()).length) throw new Error('A missing example made a draft');
        console.log('PASS: an example that cannot be downloaded says so');

        // First click: the example opens in the editor as a draft under its own gameid.
        fetched.length = 0;
        await page.goto(openUrl(EXAMPLE_URL));
        await editorOpen();
        if (!fetched.includes(EXAMPLE_URL)) throw new Error(`The example was not fetched: ${fetched.join(', ')}`);
        if (!page.url().endsWith('/edit')) throw new Error(`Expected the editor, got ${page.url()}`);
        let drafts = await readDrafts();
        if (drafts.length !== 1 || drafts[0].gameId !== GAME_ID || drafts[0].filename !== 'cloak_of_darkness.aslx') {
            throw new Error(`Expected one draft of the example, got ${JSON.stringify(drafts.map(d => ({ ...d, text: undefined })))}`);
        }
        await page.getByText('foyer', { exact: true }).first().waitFor({ timeout: 10000 });
        console.log('PASS: the example opens in the editor as a local draft');

        // The reader changes their draft. A second click asks, and Open my draft opens it as it is.
        await page.goto(`${baseURL}/open`);
        await page.getByTestId('import-game').waitFor({ timeout: 30000 });
        await page.evaluate(async ({ gameId, filename }) => {
            const games = await (await navigator.storage.getDirectory()).getDirectoryHandle('games');
            const handle = await (await games.getDirectoryHandle(gameId)).getFileHandle(filename);
            const text = await (await handle.getFile()).text();
            const w = await handle.createWritable();
            await w.write(text.replace('<game name="Cloak of Darkness">', '<game name="Cloak of Darkness">\n    <readerchange>kept</readerchange>'));
            await w.close();
        }, { gameId: GAME_ID, filename: 'cloak_of_darkness.aslx' });
        await page.goto(openUrl(EXAMPLE_URL));
        await clashDialog.waitFor({ timeout: 15000 });
        if (!(await clashDialog.textContent()).includes('cloak_of_darkness.aslx')) {
            throw new Error('The prompt does not name the draft that is already here');
        }
        await clashDialog.getByRole('button', { name: 'Open my draft' }).click();
        await editorOpen();
        drafts = await readDrafts();
        if (drafts.length !== 1 || !drafts[0].text.includes('<readerchange>kept</readerchange>')) {
            throw new Error('Open my draft did not open the reader\'s own draft as it was');
        }
        console.log('PASS: Open my draft opens the draft already here, unchanged');

        // Import as a copy keeps both.
        await page.goto(openUrl(EXAMPLE_URL));
        await clashDialog.waitFor({ timeout: 15000 });
        await clashDialog.getByRole('button', { name: 'Import as a copy' }).click();
        await editorOpen();
        drafts = await readDrafts();
        if (drafts.length !== 2 || drafts[0].filename !== 'cloak_of_darkness (copy).aslx' || drafts[0].gameId === GAME_ID
            || !drafts[1].text.includes('<readerchange>kept</readerchange>')) {
            throw new Error(`Import as a copy is wrong: ${JSON.stringify(drafts.map(d => ({ ...d, text: undefined })))}`);
        }
        console.log('PASS: Import as a copy keeps the reader\'s draft and adds the example again');
    }

    try {
        await run();
    } catch (err) {
        console.error('FAIL:', err.message);
        await page.screenshot({ path: '/tmp/appshell-open-docs-example-failure.png' });
        throw err;
    } finally {
        await browser.close();
    }
});
