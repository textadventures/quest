// When the open game reloads by itself because a file changed outside the editor (#2922), the
// element still selected shows it as it is now, not as it was: issue #3431, where a function
// whose library was changed in a text editor kept showing its old script after "Reloaded". Drives
// a game opened through "Save to folder…", with showDirectoryPicker stubbed to hand back a folder
// in the page's own origin-private file system, which the test also writes to from
// page.evaluate, standing in for the other program (as disk-change-follow.spec.mjs does).
//
// 1. A library function's script, in the visual script editor, after the library changes.
// 2. A field of a game function the author switched to an expression, after the game file
//    changes its script: the switch belonged to the command that was there before.
// 3. The same function in the script editor's code view, after the game file changes again.
//    (A library element is read-only, so its script editor can't be switched to code view.)
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';

const FOLDER = 'disk-change-reload-script';
const FILE = 'Reload Script Test.aslx';
const LIBRARY = 'scriptlib.aslx';
const RELOADED = 'Reloaded: the file was changed outside the editor.';

test('disk-change-reload-script', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    page.on('pageerror', err => console.log('[pageerror]', err.message));
    page.on('console', msg => { if (msg.type() === 'error') console.log('[console.error]', msg.text()); });

    await page.addInitScript((folder) => {
        window.showDirectoryPicker = async () =>
            (await navigator.storage.getDirectory()).getDirectoryHandle(folder, { create: true });
    }, FOLDER);

    const readDisk = (file = FILE) => page.evaluate(async ([folder, name]) => {
        const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder);
        return await (await (await dir.getFileHandle(name)).getFile()).text();
    }, [FOLDER, file]);

    const writeDisk = (text, file = FILE) => page.evaluate(async ([folder, name, content]) => {
        const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder);
        const writable = await (await dir.getFileHandle(name, { create: true })).createWritable();
        await writable.write(content);
        await writable.close();
    }, [FOLDER, file, text]);

    const library = (text) =>
        `<library>\n  <function name="libfn">\n    msg ("${text}")\n  </function>\n</library>\n`;

    const toast = page.getByText(RELOADED);
    // Toasts last a few seconds: waits for the last one to go, so the next wait sees a new one.
    async function expectReloaded() {
        await toast.waitFor({ timeout: 15000 });
        await toast.waitFor({ state: 'hidden', timeout: 15000 });
    }

    // What the page shows, field values included: a script's parameters are in input boxes.
    const pageShows = (text) => page.evaluate((wanted) => {
        const values = [...document.querySelectorAll('input, textarea')].map(e => e.value);
        return [document.body.innerText, ...values].some(v => v.includes(wanted));
    }, text);
    async function waitForShown(text) {
        for (let i = 0; i < 50; i++) {
            if (await pageShows(text)) return;
            await page.waitForTimeout(200);
        }
        throw new Error(`Never saw "${text}"`);
    }

    try {
        await page.goto(`${baseURL}/open`);
        await page.getByTestId('new-game').click();
        await page.fill('input[placeholder="Game name"]', 'Reload Script Test');
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.check('input[name="where"][value="folder"]');
        await page.getByTestId('create-game').click();
        await page.waitForSelector('button[title="Manage assets"]', { timeout: 30000 });

        await writeDisk(library('first version'), LIBRARY);
        const xml = await readDisk();
        await writeDisk(xml.replace('</asl>', `  <include ref="${LIBRARY}" />\n</asl>`));
        await expectReloaded();

        await page.getByRole('button', { name: 'View options' }).click();
        await page.getByText('Show Library Elements').click();
        const filter = page.locator('input[placeholder="Filter..."]');
        await filter.fill('libfn');
        await page.locator('[data-value="libfn"][data-part="item"]').click();
        await waitForShown('first version');

        // --- 1. The visual script editor ---
        await writeDisk(library('second version'), LIBRARY);
        await expectReloaded();
        if (!(await pageShows('second version'))) {
            throw new Error('The script editor still shows the function as it was before the reload');
        }

        // --- 2. Code view ---
        const gameFunction = (text) => `  <function name="gamefn">\n    msg ("${text}")\n  </function>\n`;
        const withFunction = (await readDisk()).replace('</asl>', `${gameFunction('game first')}</asl>`);
        await writeDisk(withFunction);
        await expectReloaded();
        await filter.fill('gamefn');
        await page.locator('[data-value="gamefn"][data-part="item"]').click({ timeout: 10000 });
        await waitForShown('game first');

        // --- 2. A field switched to an expression ---
        const fx = page.getByRole('button', { name: 'fx: Use an expression for Print', exact: true });
        await fx.click({ timeout: 10000 });
        if ((await fx.getAttribute('aria-pressed')) !== 'true') throw new Error('Print did not switch to an expression');
        await page.click('.toolbar-divider');
        const changed = (await readDisk()).replace(/<function name="gamefn"[\s\S]*?<\/function>/, gameFunction('game second').trim());
        await writeDisk(changed);
        await expectReloaded();
        await waitForShown('game second');
        if ((await fx.getAttribute('aria-pressed')) !== 'false') {
            throw new Error('A new command kept the expression switch of the one that was there before the reload');
        }

        // --- 3. Code view ---
        await page.getByRole('button', { name: 'Code view', exact: true }).click({ timeout: 10000 });
        await waitForShown('msg ("game second")');
        // Leaves the code view's text box, so nothing is being edited when the file changes.
        await page.click('.toolbar-divider');
        await writeDisk(changed.replace('game second', 'game third'));
        await expectReloaded();
        if (!(await pageShows('game third'))) {
            throw new Error('Code view still shows the function as it was before the reload');
        }
    } catch (err) {
        await page.screenshot({ path: '/tmp/appshell-disk-change-reload-script-failure.png' });
        throw err;
    } finally {
        await browser.close();
    }
});
