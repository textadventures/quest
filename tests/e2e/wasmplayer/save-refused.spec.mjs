// A game can refuse saves for a while by setting game.cansave to false, with its reason in
// game.cansavemessage (#3026). The typed save command says why instead of saving. The Save button's
// dialog says why too and hides what would make a new save (the Save form, Save to file, a save's
// Overwrite), but loading a save and downloading one that already exists stay. Saving comes back
// once the game sets cansave to true again.
//
// Plays fixtures/save-refused-test.aslx on both player UIs: "enter dungeon" refuses saves, "leave
// dungeon" allows them again.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const uis = [
    { ui: 'legacy', output: '#divOutput', input: '#txtCommand' },
    { ui: 'v2', output: 'qv-output', input: 'qv-command-bar input' },
];

const reason = "You can't save in the dungeon.";

for (const { ui, output, input } of uis) {
    test(`save-refused (${ui})`, async ({ baseURL }) => {
        const browser = await chromium.launch();
        try {
            const page = await browser.newPage();
            const errors = [];
            page.on('pageerror', (err) => errors.push(String(err)));

            const check = (condition, message) => {
                if (!condition) throw new Error(message);
            };
            const outputText = () => page.$eval(output, el => el.textContent);
            const send = async (command, expect) => {
                await page.fill(input, command);
                await page.press(input, 'Enter');
                await page.waitForFunction(
                    ([sel, text]) => document.querySelector(sel)?.textContent.includes(text),
                    [output, expect], { timeout: 15000 })
                    .catch(() => { throw new Error(`"${command}" never printed ${expect}`); });
            };
            const saveCount = async () => (await page.evaluate(() => GameSaver.listSaves())).length;
            const openDialog = async () => {
                await page.evaluate(() => WebPlayer.onSaveClick());
                await page.locator('#qv-saves[open]').waitFor({ timeout: 5000 });
            };
            const closeDialog = async () => {
                await page.click('#qv-saves-close');
                await page.locator('#qv-saves[open]').waitFor({ state: 'detached', timeout: 5000 })
                    .catch(async () => {
                        if (await page.locator('#qv-saves[open]').count()) throw new Error('the dialog never closed');
                    });
            };

            await page.goto(`${baseURL}/?url=/e2e-fixtures/save-refused-test.aslx&ui=${ui}`);
            await page.waitForFunction(
                (sel) => !document.getElementById('qv-start') && document.querySelector(sel)?.textContent.includes('You are in')
                    && typeof WebPlayer.onSaveClick === 'function',
                output, { timeout: 30000 })
                .catch(() => { throw new Error(`the game never started on ${ui}`); });

            // One save from before the dungeon, to load later.
            const first = await page.evaluate(() => GameSaver.save());
            check(first, 'the first save was made');
            check(await saveCount() === 1, 'there is one save');

            await send('enter dungeon', 'IN-DUNGEON');

            // The typed save command says why, and nothing is saved.
            await send('save', reason);
            await page.waitForTimeout(500);
            check(await saveCount() === 1, `the typed save made a save anyway (${await saveCount()} saves)`);
            check(!(await outputText()).includes('Game saved.', (await outputText()).indexOf('IN-DUNGEON')),
                'the typed save printed "Game saved." while refused');

            // The dialog says why and offers only loading.
            await openDialog();
            const notice = page.locator('#qv-saves-refused');
            check(await notice.isVisible(), 'the dialog shows the refusal');
            check((await notice.innerText()).includes(reason), `the refusal says ${reason}, got "${await notice.innerText()}"`);
            check(!await page.locator('#qv-saves-save-form').isVisible(), 'the Save form is hidden');
            check(!await page.locator('#qv-saves-download').isVisible(), 'Save to file is hidden');
            check(await page.locator('#qv-saves-upload-btn').isVisible(), 'Load from file is still offered');
            check(await page.locator(`#qv-saves-list [data-slot="${first.slotIndex}"]`).isVisible(), 'the existing save can still be loaded');

            await page.click(`#qv-saves-list [data-slot-options="${first.slotIndex}"]`);
            await page.locator('#qv-saves-menu:popover-open').waitFor({ timeout: 5000 });
            check(!await page.locator('#qv-saves-menu [data-menu-action="overwrite"]').isVisible(), 'Overwrite is hidden');
            check(await page.locator('#qv-saves-menu [data-menu-action="download"]').isVisible(), "an existing save's Save to file is still offered");
            await page.keyboard.press('Escape');

            // GameSaver refuses too, should the dialog's controls be reached anyway.
            check(await page.evaluate(() => GameSaver.save()) === null, 'GameSaver.save refused');
            check(await page.evaluate((slot) => GameSaver.overwrite(slot), first.slotIndex) === null, 'GameSaver.overwrite refused');
            check(await saveCount() === 1, 'nothing was saved while refused');
            await closeDialog();

            // Saving comes back with cansave.
            await send('leave dungeon', 'OUT-OF-DUNGEON');
            await openDialog();
            check(!await page.locator('#qv-saves-refused').isVisible(), 'the refusal is gone');
            check(await page.locator('#qv-saves-save-form').isVisible(), 'the Save form is back');
            check(await page.locator('#qv-saves-download').isVisible(), 'Save to file is back');
            await page.click('#qv-saves-save-new');
            for (const deadline = Date.now() + 10000; await saveCount() < 2 && Date.now() < deadline;) {
                await page.waitForTimeout(100);
            }
            check(await saveCount() === 2, 'the dialog saved once allowed again');

            check(errors.length === 0, `page errors: ${errors.join('; ')}`);
        } finally {
            await browser.close();
        }
    });
}
