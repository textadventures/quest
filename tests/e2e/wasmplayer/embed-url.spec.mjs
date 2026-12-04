// A game played with ?url=, as the docs' playable examples play theirs (#2338): their /demo/ page
// frames /demo/?url=<game>&embed=1.
//   1. An embedded .aslx gets no Debug button: it's a reader's example, not the author's work in
//      progress. Without ?embed=1 it still gets one (debugger.spec.mjs checks that too).
//   2. A picture the game doesn't carry loads from beside the game, not from beside the page, and
//      one it names by its full address loads from that address.
//   3. A ?url= relative to the page resolves against the page's address, not its <base href>, as
//      on the docs' /demo/ page, whose base is the player's CDN copy.
//   4. Leaving the page with unsaved progress asks first, except in an embedded player: leaving
//      the page around it (a docs page) is the reader's business. In both UIs.
//   5. A docs example (?embed=1&demo=1) has no Save / Load or light or dark button; ?embed=1
//      alone keeps both.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';
import { deflateSync, crc32 } from 'node:zlib';

// A 1x1 PNG.
function png() {
    const chunk = (type, data) => {
        const length = Buffer.alloc(4);
        length.writeUInt32BE(data.length);
        const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
        const crc = Buffer.alloc(4);
        crc.writeUInt32BE(crc32(typeAndData));
        return Buffer.concat([length, typeAndData, crc]);
    };
    const header = Buffer.alloc(13);
    header.writeUInt32BE(1, 0);
    header.writeUInt32BE(1, 4);
    header[8] = 8;  // bit depth
    header[9] = 2;  // RGB
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk('IHDR', header),
        chunk('IDAT', deflateSync(Buffer.from([0, 255, 0, 0]))),
        chunk('IEND', Buffer.alloc(0)),
    ]);
}

const GAME = `<asl version="610">
  <include ref="English.aslx" />
  <include ref="Core.aslx" />
  <game name="EmbedUrlTest">
    <start type="script">
      msg ("Embed URL test.")
      picture ("beside.png")
      picture ("https://elsewhere.example.test/full.png")
    </start>
  </game>
  <object name="room">
    <inherit name="editor_room" />
    <object name="player">
      <inherit name="editor_object" />
      <inherit name="editor_player" />
    </object>
  </object>
</asl>`;

test('embed-url', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        // ── 1. Debug button ──────────────────────────────────────────────────
        for (const [query, expectVisible] of [['&embed=1', false], ['', true]]) {
            const page = await browser.newPage();
            await page.goto(`${baseURL}/?url=/e2e-fixtures/debugger-test.aslx${query}`);
            // setCanDebug runs before the game's start, so once the room is described it has.
            await page.getByText('A kitchen.').first().waitFor({ timeout: 30000 });
            const display = await page.$eval('#cmdDebug', el => getComputedStyle(el).display);
            if ((display !== 'none') !== expectVisible) {
                throw new Error(`?url= .aslx${query || ' (not embedded)'}: Debug button display is ` +
                    `"${display}", expected it ${expectVisible ? 'shown' : 'hidden'}`);
            }
            await page.close();
        }

        // ── 2. Resources from beside the game ────────────────────────────────
        const page = await browser.newPage();
        const pictureRequests = [];
        await page.route('**/embed-url-test/games/game.aslx', route =>
            route.fulfill({ status: 200, contentType: 'text/xml', body: GAME }));
        await page.route(/\/(beside|full)\.png$/, route => {
            pictureRequests.push(route.request().url());
            return route.fulfill({ status: 200, contentType: 'image/png', body: png() });
        });
        await page.goto(`${baseURL}/?url=/embed-url-test/games/game.aslx&embed=1`);
        await page.getByText('Embed URL test.').waitFor({ timeout: 30000 });
        const img = page.locator('img[src$="beside.png"]');
        await img.waitFor({ state: 'attached', timeout: 10000 });
        const src = await img.getAttribute('src');
        if (new URL(src, baseURL).pathname !== '/embed-url-test/games/beside.png') {
            throw new Error(`The picture's src is ${src}, expected it beside the game at /embed-url-test/games/beside.png`);
        }
        if (!pictureRequests.includes(`${new URL(baseURL).origin}/embed-url-test/games/beside.png`)) {
            throw new Error(`The picture was requested from ${JSON.stringify(pictureRequests)}, not from beside the game`);
        }
        await page.locator('img[src="https://elsewhere.example.test/full.png"]').waitFor({ state: 'attached', timeout: 10000 });
        await page.close();

        // ── 3. ?url= resolved against the page, not its <base href> ──────────
        // The player's own page, served from /nested/ with a <base href> of the site root, so its
        // scripts still load. games/game.aslx is /nested/games/game.aslx from the page, and
        // /games/game.aslx from the base, which 404s.
        const basePage = await browser.newPage();
        const template = await (await basePage.request.get(`${baseURL}/`)).text();
        const nested = template.replace('<head>', `<head>\n    <base href="${baseURL}/" />`);
        await basePage.route(/\/nested\/demo\.html/, route =>
            route.fulfill({ status: 200, contentType: 'text/html', body: nested }));
        await basePage.route('**/nested/games/game.aslx', route =>
            route.fulfill({ status: 200, contentType: 'text/xml', body: GAME }));
        await basePage.route(/\/(beside|full)\.png$/, route =>
            route.fulfill({ status: 200, contentType: 'image/png', body: png() }));
        await basePage.goto(`${baseURL}/nested/demo.html?url=games/game.aslx&embed=1`);
        await basePage.getByText('Embed URL test.').waitFor({ timeout: 30000 });
        await basePage.close();

        // ── 4. No leave warning when embedded ────────────────────────────────
        for (const [ui, gameUrl, ready, input] of [
            ['legacy', '/e2e-fixtures/debugger-test.aslx', 'A kitchen.', '#txtCommand'],
            ['v2', '/embed-url-test/games/game.aslx', 'Embed URL test.', 'qv-command-bar input'],
        ]) {
            for (const embed of [true, false]) {
                const leavePage = await browser.newPage();
                // By path: a glob would also match this page's own ?url=...game.aslx address.
                await leavePage.route(url => url.pathname === '/embed-url-test/games/game.aslx', route =>
                    route.fulfill({ status: 200, contentType: 'text/xml', body: GAME }));
                await leavePage.route(/\/(beside|full)\.png$/, route =>
                    route.fulfill({ status: 200, contentType: 'image/png', body: png() }));
                await leavePage.goto(`${baseURL}/?url=${gameUrl}${embed ? '&embed=1' : ''}`);
                await leavePage.waitForFunction((text) => document.body.innerText.includes(text) && window.canSendCommand,
                    ready, { timeout: 30000 });
                // A command is progress the player hasn't saved.
                await leavePage.locator(input).fill('look');
                await leavePage.locator(input).press('Enter');
                await leavePage.waitForFunction(() => window.canSendCommand, null, { timeout: 15000 });
                const asked = await leavePage.evaluate(() => {
                    const e = new Event('beforeunload', { cancelable: true });
                    window.dispatchEvent(e);
                    return e.defaultPrevented;
                });
                if (asked === embed) {
                    throw new Error(`${ui}${embed ? ', embedded' : ''}: leaving with unsaved progress ` +
                        `${asked ? 'asked first' : "didn't ask first"}`);
                }
                await leavePage.close();
            }
        }

        // ── 5. A docs example's toolbar ──────────────────────────────────────
        for (const [query, shown] of [['&embed=1&demo=1', false], ['&embed=1', true]]) {
            const demoPage = await browser.newPage();
            await demoPage.route(url => url.pathname === '/embed-url-test/games/game.aslx', route =>
                route.fulfill({ status: 200, contentType: 'text/xml', body: GAME }));
            await demoPage.route(/\/(beside|full)\.png$/, route =>
                route.fulfill({ status: 200, contentType: 'image/png', body: png() }));
            await demoPage.goto(`${baseURL}/?url=/embed-url-test/games/game.aslx${query}`);
            await demoPage.waitForFunction(() => document.body.innerText.includes('Embed URL test.') && window.canSendCommand,
                null, { timeout: 30000 });
            const buttons = await demoPage.evaluate(() => ({
                save: getComputedStyle(document.getElementById('cmdSave')).display !== 'none',
                scheme: !document.querySelector('.qv-scheme').hidden,
            }));
            if (buttons.save !== shown || buttons.scheme !== shown) {
                throw new Error(`${query}: Save / Load is ${buttons.save ? 'shown' : 'hidden'} and light or dark is ` +
                    `${buttons.scheme ? 'shown' : 'hidden'}, expected both ${shown ? 'shown' : 'hidden'}`);
            }
            await demoPage.close();
        }
    } finally {
        await browser.close();
    }
});
