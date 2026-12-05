// Issue #3361: when a game fails to load, its load errors quote names and values from the game
// file, and the output pane under the start screen put them in as HTML, so markup in them ran
// (an <img onerror> here) although the game never started. They're encoded now, as the start
// screen's copy already was: the markup shows as text and doesn't run.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';
import { handOffPreviewGame } from '../lib/preview-handoff.mjs';

const FIXTURE = '/e2e-fixtures/load-error-markup-test.aslx';
const MARKUP = '<img src=x onerror="window.__pwn=1">';

function expect(condition, message) {
    if (!condition) throw new Error(message);
}

// The start screen shows the error, and nothing in it ran, in the output pane or anywhere else.
async function expectEscaped(page, label) {
    await page.waitForSelector('#qv-error', { state: 'visible', timeout: 30000 });
    const shown = await page.$eval('#qv-error', el => el.textContent);
    expect(shown.includes(`Element not found: '${MARKUP}'`), `[${label}] Expected the error as text on the start screen, got: ${shown}`);

    // The output pane under the start screen has its own copy.
    const output = await page.$eval('#divOutput', el => ({ text: el.textContent, images: el.querySelectorAll('img').length }));
    expect(output.text.includes(MARKUP) && output.images === 0,
        `[${label}] Expected the output pane to show the markup as text, got ${JSON.stringify(output)}`);

    // An <img src=x> fails at once; give its onerror time to run, had it been made.
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => window.__pwn) === undefined, `[${label}] The markup in the load error ran`);
}

test('load error markup: shown as text from a URL', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        page.on('pageerror', err => console.log('[pageerror]', err.message));
        await page.goto(`${baseURL}/?url=${FIXTURE}`);
        await expectEscaped(page, 'url');
    } finally {
        await browser.close();
    }
});

test('load error markup: shown as text in the Editor play-test', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        // One context, so the BroadcastChannel reaches between the two pages.
        const context = await browser.newContext();
        const previewPage = await context.newPage();
        previewPage.on('pageerror', err => console.log('[pageerror]', err.message));
        const senderPage = await context.newPage();
        await senderPage.goto(baseURL);
        await handOffPreviewGame(senderPage, previewPage, {
            previewUrl: `${baseURL}/?source=editor`,
            fixtureUrl: `${baseURL}${FIXTURE}`,
            filename: 'load-error-markup-test.aslx',
        });
        await expectEscaped(previewPage, 'preview');
    } finally {
        await browser.close();
    }
});

// A file that isn't a game, picked after a game that failed to load, mustn't show that game's
// errors (found in review): the bridge returned before clearing them.
test('load error markup: a non-game picked next shows no earlier errors', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        page.on('pageerror', err => console.log('[pageerror]', err.message));
        await page.goto(`${baseURL}/?url=${FIXTURE}`);
        await expectEscaped(page, 'first');
        await page.locator('#qv-file-input').setInputFiles({
            name: 'notes.txt',
            mimeType: 'text/plain',
            buffer: Buffer.from('Not a game.'),
        });
        await page.waitForFunction(() => !document.querySelector('#qv-error')?.textContent.includes('Element not found'),
            null, { timeout: 30000 }).catch(async () => {
            throw new Error(`Expected the earlier errors gone, got: ${await page.textContent('#qv-error')}`);
        });
        const shown = await page.textContent('#qv-error');
        expect(/\S/.test(shown), 'Expected an error for the file that isn\'t a game');
        console.log(`PASS: a non-game shows "${shown.trim()}"`);
    } finally {
        await browser.close();
    }
});
