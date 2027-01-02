// A walkthrough started while the game was already holding the turn - a start script's wait, or
// a menu dialog - didn't answer that prompt. Its steps ran alongside the suspended script, so
// whatever the script set up after the wait never happened, and steps that relied on it failed
// (#3042). The walkthrough now answers a prompt that's already showing, as it does one that a
// step opens, and the UI puts the prompt away.
//
// Fixture: tests/e2e/fixtures/walkthrough-start-wait-test.aslx's start script waits for a key,
// sets up a dictionary, then shows a menu dialog. "fromwait" runs with the wait on screen and
// "frommenu" with the menu on screen. Each answers the menu and runs a command that reads the
// dictionary. Checked on both the legacy UI and v2.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const UIS = {
    legacy: {
        output: '#divOutput',
        continueShown: () => $('#endWaitLink').is(':visible'),
        inputShown: () => $('#txtCommand').is(':visible'),
        dialogShown: () => ['#dialog', '#msgbox'].some(s => !!$(s).dialog('instance') && $(s).dialog('isOpen')),
    },
    v2: {
        output: 'qv-output',
        continueShown: () => !document.querySelector('qv-command-bar .qv-continue').hidden,
        inputShown: () => !document.querySelector('qv-command-bar form').hidden,
        dialogShown: () => !!document.querySelector('dialog.qv-dialog[open]'),
    },
};

test('walkthrough-start-wait', async ({ baseURL }) => {
    const browser = await chromium.launch();

    async function open(ui) {
        const { output } = UIS[ui];
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));
        await page.goto(`${baseURL}/?url=/e2e-fixtures/walkthrough-start-wait-test.aslx&ui=${ui}`);
        await page.waitForFunction(
            sel => !document.getElementById('qv-start') && document.querySelector(sel)?.textContent.includes('Press a key to begin.'),
            output, { timeout: 30000 })
            .catch(() => { throw new Error(`${ui}: the game never started`); });
        return { page, errors };
    }

    const state = (page, ui) => page.evaluate(([fns, sel]) => ({
        continue: eval(fns.continueShown)(),
        input: eval(fns.inputShown)(),
        dialog: eval(fns.dialogShown)(),
        output: document.querySelector(sel).textContent,
    }), [Object.fromEntries(Object.entries(UIS[ui]).filter(([k]) => k !== 'output').map(([k, f]) => [k, f.toString()])), UIS[ui].output]);

    // Runs a walkthrough from the debugger. Clicks go through the DOM rather than the mouse, since
    // a menu dialog is modal and would take the mouse's clicks.
    async function runWalkthrough(page, name) {
        await page.evaluate(() => WebPlayer.setCanDebug(true));
        await page.evaluate(() => document.getElementById('cmdDebug').click());
        await page.waitForSelector('#questVivaDebugger[open]', { state: 'attached', timeout: 5000 });
        await page.evaluate(() => [...document.querySelectorAll('#qv-debugger-tabs button')]
            .find(b => b.textContent.trim() === 'Walkthrough').click());
        await page.waitForSelector(`#qv-debugger-list [data-item="${name}"]`, { state: 'attached', timeout: 5000 });
        await page.evaluate(n => document.querySelector(`#qv-debugger-list [data-item="${n}"]`).click(), name);
        await page.waitForSelector(`[data-run-walkthrough="${name}"]`, { state: 'attached', timeout: 5000 });
        await page.evaluate(n => document.querySelector(`[data-run-walkthrough="${n}"]`).click(), name);
        await page.waitForFunction(() => {
            const status = document.querySelector('[data-walkthrough-status]')?.textContent;
            return status && status !== 'Running…';
        }, null, { timeout: 30000 });
        const status = await page.$eval('[data-walkthrough-status]', el => el.textContent);
        if (status !== 'Done') throw new Error(`${name}: walkthrough status was "${status}", expected "Done"`);
        await page.evaluate(() => document.getElementById('questVivaDebugger').close());
    }

    function expectOutput(what, output, texts) {
        for (const text of texts) {
            if (!output.includes(text)) throw new Error(`${what}: "${text}" missing from output, tail: ${output.slice(-300)}`);
        }
    }

    async function expectPromptGone(what, page, ui) {
        await page.waitForFunction(fns => !eval(fns.c)() && !eval(fns.d)() && eval(fns.i)(), {
            c: UIS[ui].continueShown.toString(), d: UIS[ui].dialogShown.toString(), i: UIS[ui].inputShown.toString(),
        }, { timeout: 5000 }).catch(async () => {
            throw new Error(`${what}: expected the prompt put away and the input back, got ${JSON.stringify(await state(page, ui))}`);
        });
    }

    try {
        for (const ui of Object.keys(UIS)) {
            // The start script's wait is on screen.
            {
                const { page, errors } = await open(ui);
                const before = await state(page, ui);
                if (!before.continue) throw new Error(`${ui}: expected the start script's wait on screen`);
                await runWalkthrough(page, 'fromwait');
                expectOutput(`${ui} fromwait`, (await state(page, ui)).output, ['Set up.', 'You picked Red.', 'The sky is blue.']);
                await expectPromptGone(`${ui} fromwait`, page, ui);
                if (errors.length) throw new Error(`${ui} fromwait: page errors: ${errors.join('; ')}`);
                console.log(`PASS: ${ui}: a walkthrough answers a wait already on screen`);
                await page.close();
            }

            // The wait is over and the menu dialog is on screen.
            {
                const { page, errors } = await open(ui);
                await page.keyboard.press('Space');
                await page.waitForFunction(UIS[ui].dialogShown, null, { timeout: 10000 })
                    .catch(() => { throw new Error(`${ui}: the menu dialog never opened`); });
                await runWalkthrough(page, 'frommenu');
                expectOutput(`${ui} frommenu`, (await state(page, ui)).output, ['Set up.', 'You picked Blue.', 'The sky is blue.']);
                await expectPromptGone(`${ui} frommenu`, page, ui);
                if (errors.length) throw new Error(`${ui} frommenu: page errors: ${errors.join('; ')}`);
                console.log(`PASS: ${ui}: a walkthrough answers a menu dialog already on screen`);
                await page.close();
            }
        }
    } finally {
        await browser.close();
    }
});
