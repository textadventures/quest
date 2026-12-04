// When the browser blocks IndexedDB (a Firefox private window, all site data blocked, a privacy
// add-on), the Save dialog still opens and says saving here isn't available, instead of failing to
// open at all (#2908). Save to file and Load from file don't use the browser's storage, so they
// stay; the Save form, which would write to IndexedDB, goes. indexedDB.open is stubbed to throw the
// way Firefox's does when storage is blocked.
//
// A typed SAVE (request (RequestSave) from the game) used to print "Game saved." before saving and
// clear the leave-page warning, so a save the browser refused looked like it had worked and closing
// the tab lost the game without a warning. It now says saving here isn't available and keeps the
// warning on, and the dialog's Save button says so too when the write fails (#3246).
//
// That message is only for storage the browser won't give. A save the engine fails to make (it
// throws from WebPlayer.uiSaveGame) says only that the game could not be saved, since a different
// window or Save to file wouldn't help.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

function check(condition, message) {
    if (!condition) throw new Error(message);
    console.log(`PASS: ${message}`);
}

// Whether leaving the page would ask first: both UIs' beforeunload handlers call preventDefault.
const leaveWarningOn = (page) => page.evaluate(() => {
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    return e.defaultPrevented;
});

test('save-storage-blocked', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', err => pageErrors.push(err.message));
    await page.addInitScript(() => {
        IDBFactory.prototype.open = () => { throw new DOMException('The operation is insecure.', 'SecurityError'); };
    });

    try {
        await page.goto(`${baseURL}/?url=/examples/simple.aslx`);
        // The boot-time "Continue your game?" check lists saves too; it should carry on into the game.
        // canSendCommand alone isn't enough: loading the v2 UI bundle sets it partway through
        // Bridge.Initialise, and the host only assigns WebPlayer.onSaveClick once that returns.
        await page.waitForFunction(() => window.canSendCommand === true && typeof WebPlayer.onSaveClick === 'function', null, { timeout: 30000 });

        await page.evaluate(() => WebPlayer.onSaveClick());
        await page.locator('#qv-saves[open]').waitFor({ timeout: 5000 });

        const error = page.locator('#qv-saves-error');
        check(await error.isVisible(), 'the dialog shows a message');
        check((await error.innerText()).includes("Saving here isn't available"), "the message says saving here isn't available");
        check(!await page.locator('#qv-saves-save-form').isVisible(), 'the Save form is hidden');
        check(await page.locator('#qv-saves-list .qv-saves-empty').count() === 0, 'the list doesn\'t also say "No saved games yet."');
        check(await page.locator('#qv-saves-download').isVisible(), 'Save to file is still offered');
        check(await page.locator('#qv-saves-upload-btn').isVisible(), 'Load from file is still offered');
        check(pageErrors.length === 0, `no uncaught page errors (${pageErrors.join('; ')})`);
    } finally {
        await browser.close();
    }
});

const uis = [
    { ui: 'legacy', output: '#divOutput', input: '#txtCommand' },
    { ui: 'v2', output: 'qv-output', input: 'qv-command-bar input' },
];

for (const { ui, output, input } of uis) {
    test(`save-storage-blocked: typed save (${ui})`, async ({ baseURL }) => {
        const browser = await chromium.launch();
        const page = await browser.newPage();
        const pageErrors = [];
        page.on('pageerror', err => pageErrors.push(err.message));
        await page.addInitScript(() => {
            IDBFactory.prototype.open = () => { throw new DOMException('The operation is insecure.', 'SecurityError'); };
        });
        const outputText = () => page.$eval(output, el => el.textContent);
        const command = async (text) => {
            await page.fill(input, text);
            await page.press(input, 'Enter');
        };

        try {
            await page.goto(`${baseURL}/?url=/examples/simple.aslx&ui=${ui}`);
            await page.waitForFunction(
                (sel) => !document.getElementById('qv-start') && window.canSendCommand === true
                    && document.querySelector(sel)?.textContent.includes('You are in'),
                output, { timeout: 30000 });

            await command('look');
            await page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 10000 });
            check(await leaveWarningOn(page), 'after look, leaving the page warns');

            await command('save');
            await page.waitForFunction(
                (sel) => document.querySelector(sel)?.textContent.includes("Saving here isn't available"),
                output, { timeout: 15000 })
                .catch(async () => { throw new Error(`no "Saving here isn't available" in the output: ${(await outputText()).slice(-300)}`); });

            check(!(await outputText()).includes('Game saved.'), 'the output doesn\'t say "Game saved."');
            check(await leaveWarningOn(page), 'leaving the page still warns');

            // The notice is where the save was asked for, before what the next command prints.
            await command('look');
            await page.waitForFunction(
                (sel) => (document.querySelector(sel)?.textContent.match(/You are in/g) ?? []).length >= 3,
                output, { timeout: 10000 });
            const text = await outputText();
            check(text.indexOf("Saving here isn't available") < text.lastIndexOf('You are in'), 'the notice stays where the save was asked for');
            check(pageErrors.length === 0, `no uncaught page errors (${pageErrors.join('; ')})`);
        } finally {
            await browser.close();
        }
    });
}

// IndexedDB opens, but the write fails (storage full): the dialog's Save button says saving here
// isn't available, instead of doing nothing. A browser reports a full store by aborting the
// transaction when it commits, so the stub aborts it rather than throwing from put().
test('save-storage-blocked: Save button write fails', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', err => pageErrors.push(err.message));
    await page.addInitScript(() => {
        IDBObjectStore.prototype.put = function () { this.transaction.abort(); };
    });

    try {
        await page.goto(`${baseURL}/?url=/examples/simple.aslx`);
        await page.waitForFunction(() => window.canSendCommand === true && typeof WebPlayer.onSaveClick === 'function', null, { timeout: 30000 });

        await page.evaluate(() => WebPlayer.onSaveClick());
        await page.locator('#qv-saves[open]').waitFor({ timeout: 5000 });
        check(await page.locator('#qv-saves-save-form').isVisible(), 'the Save form is shown');

        await page.locator('#qv-saves-save-new').click();
        const error = page.locator('#qv-saves-error');
        await error.waitFor({ state: 'visible', timeout: 5000 })
            .catch(() => { throw new Error('the dialog shows no message after the save failed'); });
        check((await error.innerText()).includes("Saving here isn't available"), "the message says saving here isn't available");
        check(await page.locator('#qv-saves-save-new').isEnabled(), 'the Save button is usable again');
        check(pageErrors.length === 0, `no uncaught page errors (${pageErrors.join('; ')})`);
    } finally {
        await browser.close();
    }
});

// The engine fails to make the save (an object list it can't save, say), with storage working:
// the player is told the game could not be saved, not that the browser is blocking storage.
const ENGINE_ERROR = "An object list that contains null can't be saved";
const stubEngineSaveFailure = (page) => page.evaluate((message) => {
    WebPlayer.uiSaveGame = async () => { throw new Error(message); };
}, ENGINE_ERROR);

test('save-storage-blocked: Save button, engine fails', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', err => pageErrors.push(err.message));

    try {
        await page.goto(`${baseURL}/?url=/examples/simple.aslx`);
        await page.waitForFunction(() => window.canSendCommand === true && typeof WebPlayer.onSaveClick === 'function', null, { timeout: 30000 });
        await stubEngineSaveFailure(page);

        await page.evaluate(() => WebPlayer.onSaveClick());
        await page.locator('#qv-saves[open]').waitFor({ timeout: 5000 });
        check(await page.locator('#qv-saves-save-form').isVisible(), 'the Save form is shown');

        await page.locator('#qv-saves-save-new').click();
        const error = page.locator('#qv-saves-error');
        await error.waitFor({ state: 'visible', timeout: 5000 })
            .catch(() => { throw new Error('the dialog shows no message after the save failed'); });
        const message = await error.innerText();
        check(message.includes('The game could not be saved.'), `the message says the game could not be saved (${message})`);
        check(!message.includes("Saving here isn't available"), "the message doesn't blame the browser's storage");
        check(await page.locator('#qv-saves-save-new').isEnabled(), 'the Save button is usable again');

        // Save to file goes through the engine too, and says so the same way.
        await page.evaluate(() => {
            const el = document.getElementById('qv-saves-error');
            el.textContent = '';
            el.style.display = 'none';
        });
        await page.locator('#qv-saves-download').click();
        await error.waitFor({ state: 'visible', timeout: 5000 })
            .catch(() => { throw new Error('the dialog shows no message after Save to file failed'); });
        check((await error.innerText()).includes('The game could not be saved.'), 'Save to file says the game could not be saved');
        check(pageErrors.length === 0, `no uncaught page errors (${pageErrors.join('; ')})`);
    } finally {
        await browser.close();
    }
});

// No IndexedDB at all (Firefox with it turned off): a typed save still says saving here isn't
// available, as a blocked store does.
test('save-storage-blocked: typed save, no IndexedDB', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', err => pageErrors.push(err.message));
    await page.addInitScript(() => {
        Object.defineProperty(window, 'indexedDB', { value: null, configurable: true });
    });
    const outputText = () => page.$eval('qv-output', el => el.textContent);

    try {
        await page.goto(`${baseURL}/?url=/examples/simple.aslx&ui=v2`);
        await page.waitForFunction(
            () => !document.getElementById('qv-start') && window.canSendCommand === true
                && document.querySelector('qv-output')?.textContent.includes('You are in'),
            null, { timeout: 30000 });
        await page.fill('qv-command-bar input', 'save');
        await page.press('qv-command-bar input', 'Enter');
        await page.waitForFunction(
            () => document.querySelector('qv-output')?.textContent.includes("Saving here isn't available"),
            null, { timeout: 15000 })
            .catch(async () => { throw new Error(`no "Saving here isn't available" in the output: ${(await outputText()).slice(-300)}`); });
        check(pageErrors.length === 0, `no uncaught page errors (${pageErrors.join('; ')})`);
    } finally {
        await browser.close();
    }
});

for (const { ui, output, input } of uis) {
    test(`save-storage-blocked: typed save, engine fails (${ui})`, async ({ baseURL }) => {
        const browser = await chromium.launch();
        const page = await browser.newPage();
        const pageErrors = [];
        page.on('pageerror', err => pageErrors.push(err.message));
        const outputText = () => page.$eval(output, el => el.textContent);

        try {
            await page.goto(`${baseURL}/?url=/examples/simple.aslx&ui=${ui}`);
            await page.waitForFunction(
                (sel) => !document.getElementById('qv-start') && window.canSendCommand === true
                    && document.querySelector(sel)?.textContent.includes('You are in'),
                output, { timeout: 30000 });
            await stubEngineSaveFailure(page);

            await page.fill(input, 'look');
            await page.press(input, 'Enter');
            await page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 10000 });
            check(await leaveWarningOn(page), 'after look, leaving the page warns');

            await page.fill(input, 'save');
            await page.press(input, 'Enter');
            await page.waitForFunction(
                (sel) => document.querySelector(sel)?.textContent.includes('The game could not be saved.'),
                output, { timeout: 15000 })
                .catch(async () => { throw new Error(`no "The game could not be saved." in the output: ${(await outputText()).slice(-300)}`); });

            const text = await outputText();
            check(!text.includes("Saving here isn't available"), "the output doesn't blame the browser's storage");
            check(!text.includes('Game saved.'), 'the output doesn\'t say "Game saved."');
            check(await leaveWarningOn(page), 'leaving the page still warns');
            check(pageErrors.length === 0, `no uncaught page errors (${pageErrors.join('; ')})`);
        } finally {
            await browser.close();
        }
    });
}
