// A .zip played with ?url=, as textadventures.co.uk's forums play one attached to a post
// (wasm-player.js's openZippedGame):
//   1. The game is the .aslx whose root is <asl>, not its library or a Quest 4 .asl beside it; the
//      library is loaded, and a picture in the zip is shown, whatever the case of its name. Files
//      Finder adds to a zip are ignored.
//   2. A .quest in the zip is played rather than the source beside it.
//   3. A zip with no game in it says so.
//   4. Libraries whose names differ only in case, an .xml library, and pictures whose accented names
//      are in Windows' code page or in the decomposed form a Mac can write, are all found.
//   5. The start screen's URL box takes a zip too.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';
import { strToU8, zipSync } from 'fflate';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const game = (greeting, { library = false } = {}) => strToU8(`<asl version="610">
  <include ref="English.aslx" />
  <include ref="Core.aslx" />
  ${library ? '<include ref="Greeting.aslx" />' : ''}
  <game name="Zipped Game">
    <start type="script">
      msg ("${greeting}")
      ${library ? 'ZipGreeting\n      picture ("Cover.PNG")' : ''}
    </start>
  </game>
  <object name="room">
    <inherit name="editor_room" />
    <object name="player">
      <inherit name="editor_object" />
      <inherit name="editor_player" />
    </object>
  </object>
</asl>`);

const LIBRARY = strToU8(`<library>
  <function name="ZipGreeting">
    msg ("The zipped library loaded.")
  </function>
</library>`);

const SOURCE = {
    '__MACOSX/My game/._My game.aslx': strToU8('junk'),
    'My game/Greeting.aslx': LIBRARY,
    'My game/MY GAME.ASL': strToU8('define game <Old>\nend define\n'),
    'My game/My game.aslx': game('The source started.', { library: true }),
    'My game/cover.png': PNG,
};

// fflate writes names as UTF-8 with no way to choose, so this swaps in the byte code page 437 has for
// \u00fc, padded with a second letter to keep the length the same.
const inCodePage = (zip) => {
    const bytes = Buffer.from(zip);
    const utf8 = Buffer.from('Schl\u00fcssel.png');
    const cp437 = Buffer.concat([Buffer.from('Schl'), Buffer.from([0x81]), Buffer.from('ssel_.png')]);
    let found = 0;
    for (let i = bytes.indexOf(utf8); i >= 0; i = bytes.indexOf(utf8, i + 1), found++) cp437.copy(bytes, i);
    if (found !== 2) throw new Error(`Expected the name twice in the zip, found it ${found} times`);
    return bytes;
};

const NAMES_GAME = strToU8(new TextDecoder().decode(game('The names game started.', { library: true }))
    .replace('<include ref="Greeting.aslx" />', '<include ref="Greeting.xml" />')
    .replace('picture ("Cover.PNG")', 'picture ("Schl\u00fcssel_.png")\n      picture ("caf\u00e9.png")'));

const ZIPS = {
    'names.zip': inCodePage(zipSync({
        'game.aslx': NAMES_GAME,
        'Greeting.xml': LIBRARY,
        'Spare.aslx': LIBRARY,
        'old/spare.aslx': LIBRARY,
        'Schl\u00fcssel.png': PNG,
        'cafe\u0301.png': PNG,
    })),
    'source game.zip': zipSync(SOURCE),
    'both.zip': zipSync({
        ...SOURCE,
        'My game/published/My game.quest': zipSync({ 'game.aslx': game('The package started.') }),
    }),
    'nothing.zip': zipSync({ 'readme.txt': strToU8('No game here.'), 'Greeting.aslx': LIBRARY }),
};

test('zipped-game-url', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const open = async () => {
            const page = await browser.newPage();
            page.on('pageerror', err => console.log('[pageerror]', err.message));
            await page.route(url => url.pathname.startsWith('/zip-test/'), route => {
                const name = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
                return ZIPS[name]
                    ? route.fulfill({ status: 200, contentType: 'application/octet-stream', body: Buffer.from(ZIPS[name]) })
                    : route.fulfill({ status: 404, body: '' });
            });
            return page;
        };
        const play = name => `${baseURL}/?url=${encodeURIComponent(`/zip-test/${encodeURIComponent(name)}`)}`;
        const shows = async (page, text) => {
            await page.waitForFunction(t => document.body?.innerText.includes(t), text, { timeout: 30000 }).catch(async () => {
                throw new Error(`Expected "${text}", got: ${await page.evaluate(() => document.body.innerText)}`);
            });
        };
        const showsPicture = (page, count = 1) => page.waitForFunction(
            n => [...document.querySelectorAll('img[src^="data:image/png"]')].filter(img => img.naturalWidth === 1).length === n,
            count, { timeout: 10000 });

        await Promise.all([
            (async () => {
                const page = await open();
                await page.goto(play('source game.zip'));
                await shows(page, 'The source started.');
                await shows(page, 'The zipped library loaded.');
                await showsPicture(page);
            })(),
            (async () => {
                const page = await open();
                await page.goto(play('both.zip'));
                await shows(page, 'The package started.');
            })(),
            (async () => {
                const page = await open();
                await page.goto(play('nothing.zip'));
                await shows(page, "There's no Quest game in that zip file.");
            })(),
            (async () => {
                const page = await open();
                await page.goto(play('names.zip'));
                await shows(page, 'The names game started.');
                await shows(page, 'The zipped library loaded.');
                await showsPicture(page, 2);
            })(),
            (async () => {
                const page = await open();
                await page.goto(`${baseURL}/`);
                await page.locator('#qv-url-input').fill(`${new URL(baseURL).origin}/zip-test/source%20game.zip`);
                await page.locator('#qv-url-btn').click();
                await shows(page, 'The zipped library loaded.');
                await showsPicture(page);
            })(),
        ]);
    } finally {
        await browser.close();
    }
});
