// Issue #2335: the Debugger's Errors tab lists the script errors printed this play session,
// newest first, each saying where it happened (element › attribute, the object for an inherited
// script, the failing statement). In the Editor's play-test (?source=editor) each also has a
// "Show in editor" link, which posts {type:'show-in-editor'} over the preview channel; elsewhere
// there's no link. The list refreshes while the dialog is open after a command, the end of a
// wait and a timer that failed, and a restart (with the dialog open) empties it. Issue #3403:
// each also says what called the script that failed, and in the play-test, so does its output.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';
import { handOffPreviewGame } from '../lib/preview-handoff.mjs';

const FIXTURE = '/e2e-fixtures/debugger-errors-test.aslx';

function expect(condition, message) {
    if (!condition) throw new Error(message);
}

async function send(page, command) {
    const input = page.locator('qv-command-bar input, #txtCommand').first();
    await input.fill(command);
    await input.press('Enter');
}

async function openErrorsTab(page) {
    await page.click('#cmdDebug');
    await page.waitForSelector('#questVivaDebugger[open]', { timeout: 5000 });
    await page.click('#qv-debugger-tabs [data-tab="Errors"]');
}

async function errorRows(page) {
    return page.$$eval('#qv-debugger-detail .qv-debugger-error', rows => rows.map(row => ({
        message: row.querySelector('.qv-debugger-error-message')?.textContent ?? '',
        where: (row.querySelector('.qv-debugger-error-where')?.textContent ?? '').replace(/\s+/g, ' '),
        statement: row.querySelector('.qv-debugger-error-statement code')?.textContent ?? '',
        callers: [...row.querySelectorAll('.qv-debugger-error-caller')].map(el => el.textContent.replace(/\s+/g, ' ')),
        callerLinks: [...row.querySelectorAll('.qv-debugger-error-caller a.qv-show-in-editor')]
            .map(a => ({ element: a.dataset.element, attribute: a.dataset.attribute })),
        link: row.querySelector('a.qv-show-in-editor')
            ? { element: row.querySelector('a.qv-show-in-editor').dataset.element, attribute: row.querySelector('a.qv-show-in-editor').dataset.attribute }
            : null,
    })));
}

async function waitForErrorCount(page, count) {
    await page.waitForFunction(
        n => document.querySelectorAll('#qv-debugger-detail .qv-debugger-error').length === n,
        count,
        { timeout: 10000 });
}

test('debugger errors: listed after each turn, without a link outside the Editor', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        // Both UIs host the same dialog: the game is ASL 620, so v2 by default; legacy forced.
        for (const ui of ['v2', 'legacy']) {
            const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
            page.on('pageerror', err => console.log(`[${ui} pageerror]`, err.message));
            await page.goto(`${baseURL}/?url=${FIXTURE}&ui=${ui}`);
            await page.locator('qv-command-bar input, #txtCommand').first().waitFor({ state: 'visible', timeout: 30000 });

            // Opened before any error, and left open: the turn refreshes it.
            await openErrorsTab(page);
            const empty = await page.textContent('#qv-debugger-detail');
            expect(empty.includes('No script errors so far.'), `[${ui}] Expected an empty Errors view, got "${empty}"`);
            const listDisplay = await page.$eval('#qv-debugger-list', el => getComputedStyle(el).display);
            expect(listDisplay === 'none', `[${ui}] Expected the object list hidden on the Errors tab, got display ${listDisplay}`);

            await send(page, 'speak');
            await waitForErrorCount(page, 1);
            await send(page, 'callbroken');
            await waitForErrorCount(page, 2);

            const rows = await errorRows(page);
            // Newest first.
            expect(rows[0].message.includes('nosuchfunctionthing.alias'), `[${ui}] Expected the newest error first, got "${rows[0].message}"`);
            expect(rows[0].where === 'In Broken › script', `[${ui}] Expected "In Broken › script", got "${rows[0].where}"`);
            expect(rows[0].statement === 'msg (nosuchfunctionthing.alias)', `[${ui}] Unexpected statement "${rows[0].statement}"`);
            expect(rows[1].message.includes('nosuchthing.alias'), `[${ui}] Unexpected message "${rows[1].message}"`);
            expect(rows[1].where === 'In talker › speak (for cindy)', `[${ui}] Expected "In talker › speak (for cindy)", got "${rows[1].where}"`);
            expect(rows[1].statement === 'msg (nosuchthing.alias)', `[${ui}] Unexpected statement "${rows[1].statement}"`);
            // What called each: the commands, not Core's parser that ran them
            expect(JSON.stringify(rows[0].callers) === JSON.stringify(['called from callbroken › script, at: Broken']),
                `[${ui}] Unexpected callers ${JSON.stringify(rows[0].callers)}`);
            expect(JSON.stringify(rows[1].callers) === JSON.stringify(['called from speak › script, at: do (cindy, "speak")']),
                `[${ui}] Unexpected callers ${JSON.stringify(rows[1].callers)}`);
            expect(rows.every(row => row.link === null), `[${ui}] Expected no Show in editor link outside the Editor`);

            const tabLabel = await page.textContent('#qv-debugger-tabs [data-tab="Errors"]');
            expect(tabLabel === 'Errors (2)', `[${ui}] Expected the tab to read "Errors (2)", got "${tabLabel}"`);

            // A timer's script, with no command after it.
            await send(page, 'later');
            await waitForErrorCount(page, 3);
            const [timerRow] = await errorRows(page);
            expect(timerRow.message.includes('nosuchtimerthing.alias'), `[${ui}] Expected the timer's error first, got "${timerRow.message}"`);

            // The end of a wait. The dialog may cover the Continue control, so click it directly.
            await send(page, 'waitbroken');
            // Legacy's link is always in the page, so wait for it to show: clicking it before the
            // wait starts does nothing.
            await page.waitForSelector('qv-command-bar .qv-continue:not([hidden]), #endWaitLink', { state: 'visible', timeout: 10000 });
            await page.$eval('qv-command-bar .qv-continue:not([hidden]), #endWaitLink', el => el.click());
            await waitForErrorCount(page, 4);
            const [waitRow] = await errorRows(page);
            expect(waitRow.message.includes('nosuchwaitthing.alias'), `[${ui}] Expected the wait's error first, got "${waitRow.message}"`);

            // The other tabs still show their object list.
            await page.click('#qv-debugger-tabs [data-tab="Objects"]');
            const objectsListDisplay = await page.$eval('#qv-debugger-list', el => getComputedStyle(el).display);
            expect(objectsListDisplay !== 'none', `[${ui}] Expected the object list back on the Objects tab`);

            await page.close();
        }
    } finally {
        await browser.close();
    }
});

test('debugger errors: Show in editor in the play-test, cleared by a restart', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        // One context, so the BroadcastChannel reaches between the two pages (see debugger.spec.mjs).
        const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
        const previewPage = await context.newPage();
        previewPage.on('pageerror', err => console.log('[pageerror]', err.message));
        const senderPage = await context.newPage();
        await senderPage.goto(baseURL);

        const handoff = await handOffPreviewGame(senderPage, previewPage, {
            previewUrl: `${baseURL}/?source=editor`,
            fixtureUrl: `${baseURL}${FIXTURE}`,
            filename: 'debugger-errors-test.aslx',
        });
        await previewPage.locator('qv-command-bar input, #txtCommand').first().waitFor({ state: 'visible', timeout: 30000 });

        // Listen for what the player sends the "Editor".
        await senderPage.evaluate((channelName) => {
            window.__showInEditor = [];
            const bc = new BroadcastChannel(channelName);
            bc.onmessage = ({ data }) => {
                if (data.type === 'show-in-editor') window.__showInEditor.push(data);
            };
        }, `quest-preview:${handoff}`);

        await send(previewPage, 'speak');
        await previewPage.locator('.qv-error-location').first().waitFor({ timeout: 15000 });
        // The output says what called the script, with a link of its own
        const output = await previewPage.$eval('.qv-error-location', el => ({
            text: el.textContent.replace(/\s+/g, ' '),
            links: [...el.querySelectorAll('a.qv-show-in-editor')].map(a => [a.dataset.element, a.dataset.attribute]),
        }));
        expect(output.text.includes('called from speak › script, at: do (cindy, "speak") · Show in editor'),
            `Expected the output to say what called the script, got "${output.text}"`);
        expect(JSON.stringify(output.links) === JSON.stringify([['talker', 'speak'], ['speak', 'script']]),
            `Expected links to talker/speak and speak/script, got ${JSON.stringify(output.links)}`);
        await openErrorsTab(previewPage);
        await waitForErrorCount(previewPage, 1);

        const [row] = await errorRows(previewPage);
        expect(row.where.startsWith('In talker › speak (for cindy) · Show in editor'),
            `Expected the location with a Show in editor link, got "${row.where}"`);
        expect(row.link?.element === 'talker' && row.link?.attribute === 'speak',
            `Expected the link to point at talker/speak, got ${JSON.stringify(row.link)}`);
        expect(JSON.stringify(row.callerLinks) === JSON.stringify([{ element: 'speak', attribute: 'script' }]),
            `Expected the caller's link to point at speak/script, got ${JSON.stringify(row.callerLinks)}`);

        await previewPage.click('#qv-debugger-detail a.qv-show-in-editor');
        await senderPage.waitForFunction(() => window.__showInEditor.length > 0, null, { timeout: 5000 });
        const messages = await senderPage.evaluate(() => window.__showInEditor);
        expect(messages.length === 1 && messages[0].element === 'talker' && messages[0].attribute === 'speak',
            `Expected one show-in-editor message for talker/speak, got ${JSON.stringify(messages)}`);

        // A restart is a new play session: the open dialog empties without waiting for a turn.
        // The dialog may cover the Restart button, so click it directly.
        await previewPage.$eval('#cmdRestart', el => el.click());
        await previewPage.waitForFunction(() => {
            const detail = document.querySelector('#qv-debugger-detail');
            const tab = document.querySelector('#qv-debugger-tabs [data-tab="Errors"]');
            return detail?.textContent.includes('No script errors so far.') && tab?.textContent === 'Errors';
        }, null, { timeout: 30000 });
        const stillOpen = await previewPage.$eval('#questVivaDebugger', el => el.open);
        expect(stillOpen, 'Expected the Debugger to stay open through the restart');
    } finally {
        await browser.close();
    }
});
