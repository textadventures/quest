// Checks AddObjectPane (#3388), a pane of the game's own that lists objects as the Inventory pane
// does, by playing fixtures/object-pane-test.aslx (610), whose hold-all pane lists the hold-all's
// contents:
//
// - v2: each object is an item that expands to its verbs, the same verbs as the Inventory pane
//   gives, and a verb runs its command. The pane follows the objects after a turn and after a
//   timer, and keeps the open item across turns. The hold-all has hidefrominventory, so its
//   objects are in their own pane and not the Inventory pane.
// - Classic interface: each object is an object link whose pop-up menu has its verbs, and a verb
//   runs its command.
// - Both: QuestUI.setPaneContent leaves an object pane's list alone.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const pane = 'qv-pane[data-qv-pane="holdall"]';

function check(condition, what) {
    if (!condition) throw new Error(what);
    console.log(`PASS: ${what}`);
}

test('object-pane', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        // ── v2 ──────────────────────────────────────────────────────────────
        const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
        const errors = [];
        page.on('pageerror', (err) => errors.push(String(err)));
        page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

        await page.goto(`${baseURL}/?url=/e2e-fixtures/object-pane-test.aslx&ui=v2&clock=manual`);
        await page.waitForFunction(
            (p) => !document.getElementById('qv-start') && window.canSendCommand
                && document.querySelector(`${p} .qv-pane-item`),
            pane, { timeout: 30000 })
            .catch(() => { throw new Error('the game never started on v2 with its hold-all pane filled'); });

        const items = (selector) => page.$$eval(`${selector} .qv-pane-item`, (els) => els.map((e) => e.textContent.trim()));
        check(JSON.stringify(await items(pane)) === '["comb"]', 'the hold-all pane lists the comb');
        check((await page.$eval(pane, (el) => el.querySelector('.qv-pane-heading').textContent)) === 'Hold-all',
            'the hold-all pane has its heading');
        const inventory = await items('qv-pane[data-qv-pane="inventory"]');
        check(inventory.includes('lamp') && !inventory.includes('comb') && !inventory.includes('hold-all'),
            `the Inventory pane leaves out the hold-all and its comb (has ${JSON.stringify(inventory)})`);

        // setPaneContent leaves an object pane's list alone
        await page.evaluate(() => window.QuestUI.setPaneContent('holdall', 'replaced'));
        check(JSON.stringify(await items(pane)) === '["comb"]', 'setPaneContent leaves the object pane\'s list');

        // The comb expands to the verbs the Inventory pane would give it.
        await page.click(`${pane} .qv-pane-item:text-is("comb")`, { timeout: 5000 });
        const verbs = await page.$$eval(`${pane} .qv-pane-verbs:not([hidden]) .qv-pane-verb`, (els) => els.map((b) => b.textContent));
        check(verbs.includes('Look at') && verbs.includes('Drop'), `the comb's verbs are Look at and Drop (got ${JSON.stringify(verbs)})`);

        await page.click(`${pane} .qv-pane-verb:text-is("Look at")`, { timeout: 5000 });
        await page.waitForFunction(() => window.canSendCommand
            && document.querySelector('qv-output').textContent.includes('A tortoiseshell comb.'), null, { timeout: 10000 })
            .catch(() => { throw new Error('Look at on the comb never showed its description'); });
        check(true, 'Look at runs on the comb');

        // A turn: the lamp goes in, and the comb stays open.
        await page.fill('qv-command-bar input', 'pack');
        await page.press('qv-command-bar input', 'Enter');
        await page.waitForFunction((p) => window.canSendCommand
            && [...document.querySelectorAll(`${p} .qv-pane-item`)].some((b) => b.textContent === 'lamp'), pane, { timeout: 10000 })
            .catch(() => { throw new Error('the lamp never appeared in the hold-all pane after a turn'); });
        check(true, 'the pane follows its objects after a turn');
        check(await page.$eval(`${pane} .qv-pane-item[aria-expanded="true"]`, (b) => b.textContent) === 'comb',
            'the comb stays open across the turn');

        // A timer: the pen goes in.
        await page.evaluate(() => window.QuestVivaTest.tick(5));
        await page.waitForFunction((p) => [...document.querySelectorAll(`${p} .qv-pane-item`)].some((b) => b.textContent === 'pen'),
            pane, { timeout: 10000 })
            .catch(() => { throw new Error('the pen never appeared in the hold-all pane after its timer'); });
        check(true, 'the pane follows its objects after a timer');

        // Drop runs, and the comb leaves the pane.
        await page.click(`${pane} .qv-pane-verb:text-is("Drop")`, { timeout: 5000 });
        await page.waitForFunction((p) => window.canSendCommand
            && ![...document.querySelectorAll(`${p} .qv-pane-item`)].some((b) => b.textContent === 'comb'), pane, { timeout: 10000 })
            .catch(() => { throw new Error('Drop never took the comb out of the hold-all pane'); });
        check(true, 'Drop runs on the comb, which leaves the pane');
        check(errors.length === 0, `v2 logged no errors (${errors.join('; ')})`);
        await page.close();

        // ── Classic interface ───────────────────────────────────────────────
        const classic = await browser.newPage({ viewport: { width: 1200, height: 800 } });
        const classicErrors = [];
        classic.on('pageerror', (err) => classicErrors.push(String(err)));
        classic.on('console', (msg) => { if (msg.type() === 'error') classicErrors.push(msg.text()); });
        await classic.goto(`${baseURL}/?url=/e2e-fixtures/object-pane-test.aslx&ui=legacy`);
        const link = '[data-qv-pane="holdall"] a.elementmenu';
        await classic.waitForFunction((l) => window.canSendCommand && document.querySelector(l), link, { timeout: 30000 })
            .catch(() => { throw new Error('the game never started on the classic interface with its hold-all pane filled'); });
        const links = await classic.$$eval(link, (els) => els.map((e) => e.textContent));
        check(JSON.stringify(links) === '["comb"]', `the classic hold-all pane lists the comb (got ${JSON.stringify(links)})`);

        check(await classic.$eval(link, (e) => e.getAttribute('data-elementname')) === 'comb',
            'the classic pane link names the object for its commands');
        await classic.evaluate(() => window.QuestUI.setPaneContent('holdall', 'replaced'));
        check((await classic.$$(link)).length === 1, 'setPaneContent leaves the classic object pane\'s list');

        await classic.click(`${link}:text-is("comb")`, { timeout: 5000 });
        await classic.getByRole('menuitem', { name: 'Look at' }).click({ timeout: 5000 })
            .catch((e) => { throw new Error(`the comb's verb menu never offered Look at: ${e.message}`); });
        await classic.waitForFunction(() => document.querySelector('#divOutput').textContent.includes('A tortoiseshell comb.'),
            null, { timeout: 10000 })
            .catch(() => { throw new Error('Look at from the classic verb menu never showed the description'); });
        check(true, 'the classic verb menu runs Look at on the comb');

        // A turn later the link still has its verbs: updateObjectLinks leaves pane links alone.
        await classic.fill('#txtCommand', 'pack');
        await classic.press('#txtCommand', 'Enter');
        await classic.waitForFunction((l) => [...document.querySelectorAll(l)].some((e) => e.textContent === 'lamp'), link, { timeout: 10000 })
            .catch(() => { throw new Error('the lamp never appeared in the classic hold-all pane'); });
        check(await classic.$eval(`${link}`, (e) => !e.classList.contains('disabled') && !!e.getAttribute('data-verbs')),
            'the classic pane links keep their verbs after a turn');
        check(classicErrors.length === 0, `the classic interface logged no errors (${classicErrors.join('; ')})`);
    } finally {
        await browser.close();
    }
});
