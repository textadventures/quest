// beforecommand scripts (#2838) in the browser, on examples/before-command.aslx, in both player
// UIs: the troll answers HIT and KICK with one script, the photo refuses TAKE ALL while
// everything else is taken, and the boat stops JUMP while the player is in it.
//
// The engine tests (BeforeCommandTests) cover hook order and StopCommand in detail. This checks
// that the example game plays as it should in the real player.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

test('before-command', async ({ baseURL }) => {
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
        const count = (haystack, needle) => haystack.split(needle).length - 1;
        const waitForCount = async (expected, n) => {
            try {
                await page.waitForFunction(([t, k]) => document.body.innerText.split(t).length - 1 >= k,
                    [expected, n], { timeout: 15000 });
            } catch {
                throw new Error(`[${ui}] timed out waiting for "${expected}" x${n}, got tail: ${(await text()).slice(-300)}`);
            }
        };
        const send = async (command) => {
            await page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 15000 });
            await page.fill(input, command);
            await page.press(input, 'Enter');
        };

        try {
            await page.goto(`${baseURL}/?url=/examples/before-command.aslx&ui=${ui}`);
            await page.waitForSelector(input, { state: 'visible', timeout: 30000 });

            const troll = 'The troll opens one eye. You decide against it.';
            await send('hit troll');
            await waitForCount(troll, 1);
            await send('kick troll');
            await waitForCount(troll, 2);
            check(!(await text()).includes('You kick'), `[${ui}] the troll's script stops KICK as well as HIT`);

            await send('take all');
            await waitForCount('biscuit: You pick it up.', 1);
            const output = await text();
            check(output.includes("photo: Linda won't let go of it."), `[${ui}] TAKE ALL: the photo refuses, with its prefix`);
            check(output.includes('cushion: You pick it up.'), `[${ui}] TAKE ALL: the cushion is taken`);
            check(count(output, 'photo: You pick it up.') === 0, `[${ui}] TAKE ALL: the photo isn't taken`);

            await send('take photo');
            await waitForCount("Linda won't let go of it.", 2);
            check(count(await text(), "photo: Linda won't let go of it.") === 1, `[${ui}] TAKE PHOTO: no prefix`);

            await send('enter boat');
            await waitForCount('You climb into the boat.', 1);
            await send('jump');
            await waitForCount("You'd better not. You might sink.", 1);
            await send('get out');
            await waitForCount('You climb out of the boat.', 1);
            await send('jump');
            await waitForCount('You jump, but nothing happens.', 1);
            check(count(await text(), "You'd better not.") === 1, `[${ui}] out of the boat, JUMP isn't stopped`);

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
