// The game's "Keep a menu in the text after a choice is made" and "Print the chosen menu option"
// options apply to the ShowMenu() and Ask() functions in an ASL 620 game, as they always have to
// the block form (#2357), on fixtures/menu-options-620-test.aslx with both options on, in both
// player UIs:
//
// - choosing a ShowMenu() option prints ">> " and the option, not the old " - " line;
// - the options stay in the text, disabled, and clicking one again does nothing;
// - the block form prints the same line;
// - Ask() prints its answer the same way.
//
// The engine tests (InlinePromptMenuOptionsTests) cover the engine side, including 610 games
// keeping the old behaviour. This checks what the player sees: that disableSection, which only the
// block form used before, also disables the {command:} links the function forms draw.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

test('menu-options-620', async ({ baseURL }) => {
    const browser = await chromium.launch();

    function check(condition, what) {
        if (!condition) throw new Error(what);
        console.log(`PASS: ${what}`);
    }

    async function run(ui, input) {
        const page = await browser.newPage();
        const pageErrors = [];
        page.on('pageerror', err => { pageErrors.push(err.message); console.log('[pageerror]', err.message); });
        const text = () => page.evaluate(() => document.body.innerText);
        const waitForText = async (expected) => {
            try {
                await page.waitForFunction(t => document.body.innerText.includes(t), expected, { timeout: 15000 });
            } catch {
                throw new Error(`[${ui}] timed out waiting for "${expected}", got tail: ${(await text()).slice(-300)}`);
            }
        };
        const send = async (command) => {
            await page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 15000 });
            await page.fill(input, command);
            await page.press(input, 'Enter');
        };
        // The options of the menu most recently shown, by their text.
        const option = (name) => page.locator('a.cmdlink', { hasText: new RegExp(`^${name}$`) }).last();
        const isDisabled = (link) => link.evaluate(el => el.classList.contains('disabled'));
        const count = (haystack, needle) => haystack.split(needle).length - 1;

        try {
            await page.goto(`${baseURL}/?url=/e2e-fixtures/menu-options-620-test.aslx&ui=${ui}`);
            await page.waitForSelector(input, { state: 'visible', timeout: 30000 });

            // ShowMenu()
            await send('menufn');
            await waitForText('Function menu');
            await option('Green').click();
            await waitForText('Function says Green.');
            let output = await text();
            check(output.includes('>> Green'), `[${ui}] ShowMenu() prints the choice as ">> Green"`);
            check(!output.includes('- Green'), `[${ui}] ShowMenu() doesn't print the old "- Green" line`);
            for (const name of ['Red', 'Green', 'Blue']) {
                const link = option(name);
                check(await link.isVisible(), `[${ui}] ShowMenu()'s "${name}" option is still in the text`);
                check(await isDisabled(link), `[${ui}] ShowMenu()'s "${name}" option is disabled`);
            }
            // el.click(): Playwright's own click waits for an aria-disabled link to be enabled.
            await option('Red').evaluate(el => el.click());
            await page.waitForTimeout(1000);
            check(!(await text()).includes('Function says Red.'), `[${ui}] clicking a kept option again does nothing`);

            // The block form, for comparison
            await send('menublock');
            await waitForText('Block menu');
            await option('Green').click();
            await waitForText('Block says Green.');
            output = await text();
            check(count(output, '>> Green') === 2, `[${ui}] the block form prints the same ">> Green" line`);
            check(await isDisabled(option('Blue')), `[${ui}] the block form's options are disabled the same way`);

            // Ask()
            await send('askfn');
            await waitForText('Really?');
            await option('Yes').click();
            await waitForText('Ask says True.');
            check((await text()).includes('>> Yes'), `[${ui}] Ask() prints the answer as ">> Yes"`);
            check(await isDisabled(option('No')), `[${ui}] Ask()'s options are disabled`);

            check(pageErrors.length === 0, `[${ui}] no page errors`);
        } finally {
            await page.close();
        }
    }

    try {
        await run('v2', 'qv-command-bar input');
        await run('legacy', '#txtCommand');
    } finally {
        await browser.close();
    }
});
