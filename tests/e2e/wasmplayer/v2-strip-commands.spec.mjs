// Checks that player UI v2 can show the command pane's commands in the exits strip on a phone
// (game.commandsinexitstrip, SetCommandsInExitStrip), playing fixtures/v2-strip-commands-test.aslx:
//
// - Narrow: the strip shows the exits, then the command pane's commands (Look, Inv) as buttons,
//   44px touch targets, with no WCAG A/AA violations.
// - Tapping a command button sends its command ("Inv" sends INVENTORY), and the buttons stay
//   after the player moves.
// - The buttons go during a wait, so a tap can't answer it, and come back after.
// - Hiding the command pane hides its buttons in the strip, leaving the exits; showing it again
//   brings them back.
// - SetCommandsInExitStrip (false) takes them out of the strip.
// - Wide: no strip, since the panes are on screen.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

test('v2-strip-commands', async ({ baseURL }) => {
    const require = createRequire(import.meta.url);
    const axePath = require.resolve('axe-core/axe.min.js');
    const input = 'qv-command-bar input';

    function check(condition, what) {
        if (!condition) throw new Error(what);
        console.log(`PASS: ${what}`);
    }

    const browser = await chromium.launch();
    try {
        async function open(width) {
            const page = await browser.newPage({ viewport: { width, height: 700 } });
            const errors = [];
            page.on('pageerror', (err) => errors.push(String(err)));
            page.on('console', (msg) => {
                if (msg.type() === 'error') errors.push(msg.text());
            });
            await page.goto(`${baseURL}/?url=/e2e-fixtures/v2-strip-commands-test.aslx&ui=v2`);
            await page.waitForFunction(
                () => !document.getElementById('qv-start') && window.canSendCommand
                    && document.querySelector('qv-output')?.textContent.includes('A hall.'),
                null, { timeout: 30000 })
                .catch(() => { throw new Error('the game never started on v2'); });
            return { page, errors };
        }

        // What the strip shows: each button's direction, or "cmd:" and its label for a command.
        const strip = (page) => page.evaluate(() => {
            const nav = document.querySelector('[data-qv-part="exits"]');
            const buttons = [...nav.querySelectorAll('.qv-exit')];
            return {
                shown: nav.offsetHeight > 0,
                items: buttons.map((b) => b.dataset.qvDirection ?? `cmd:${b.textContent}`).join(','),
                minHeight: Math.min(...buttons.map((b) => b.offsetHeight)),
            };
        });
        async function waitForStrip(page, expected, what) {
            await page.waitForFunction((want) => {
                const nav = document.querySelector('[data-qv-part="exits"]');
                const items = [...nav.querySelectorAll('.qv-exit')].map((b) => b.dataset.qvDirection ?? `cmd:${b.textContent}`).join(',');
                return window.canSendCommand && nav.offsetHeight > 0 && items === want;
            }, expected, { timeout: 10000 })
                .catch(async () => { throw new Error(`${what}: the strip should show ${expected}, but shows ${JSON.stringify(await strip(page))}`); });
            console.log(`PASS: ${what} (${expected})`);
        }
        async function send(page, command, expect) {
            await page.waitForFunction(() => window.canSendCommand, null, { timeout: 10000 });
            await page.fill(input, command);
            await page.press(input, 'Enter');
            await page.waitForFunction((t) => document.querySelector('qv-output').textContent.includes(t), expect, { timeout: 10000 })
                .catch(() => { throw new Error(`"${command}": "${expect}" never appeared`); });
        }

        // ── Narrow ──────────────────────────────────────────────────────────────

        {
            const { page, errors } = await open(390);
            await waitForStrip(page, 'north,cmd:Look,cmd:Inv', 'on a phone the strip shows the exits, then the command pane\'s commands');
            const s = await strip(page);
            check(s.minHeight >= 44, `the strip's buttons are 44px touch targets (${s.minHeight}px)`);

            await page.addScriptTag({ path: axePath });
            const violations = await page.evaluate(async () => {
                const result = await window.axe.run(document, {
                    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
                });
                return result.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')})`);
            });
            if (violations.length) throw new Error(`axe found WCAG violations with commands in the strip:\n    ${violations.join('\n    ')}`);
            console.log('PASS: no WCAG A/AA violations with commands in the strip');

            await page.click('.qv-exit[data-qv-command="inventory"]');
            await page.waitForFunction(() => /carrying/i.test(document.querySelector('qv-output').textContent), null, { timeout: 10000 })
                .catch(() => { throw new Error('tapping Inv never ran INVENTORY'); });
            console.log('PASS: tapping Inv sends INVENTORY');

            await page.click('.qv-exit[data-qv-direction="north"]');
            await waitForStrip(page, 'south,cmd:Look,cmd:Inv', 'the commands stay in the strip after moving');

            await page.fill(input, 'waitcmd');
            await page.press(input, 'Enter');
            await page.waitForFunction(() => !document.querySelector('qv-command-bar .qv-continue').hidden, null, { timeout: 10000 });
            check(!(await strip(page)).shown, 'the strip, commands and all, goes during a wait');
            await page.click('qv-command-bar .qv-continue');
            await waitForStrip(page, 'south,cmd:Look,cmd:Inv', 'the commands come back once the wait is over');

            await send(page, 'hidecommands', 'Commands hidden.');
            await waitForStrip(page, 'south', 'hiding the command pane takes its commands out of the strip');
            await send(page, 'showcommands', 'Commands shown.');
            await waitForStrip(page, 'south,cmd:Look,cmd:Inv', 'showing it again brings them back');

            await send(page, 'nostrip', 'Strip commands off.');
            await waitForStrip(page, 'south', 'SetCommandsInExitStrip (false) takes them out of the strip');

            if (errors.length) throw new Error(`narrow: page errors:\n  ${errors.join('\n  ')}`);
            await page.close();
        }

        // ── Wide ────────────────────────────────────────────────────────────────

        {
            const { page, errors } = await open(1200);
            await page.waitForFunction(() => window.canSendCommand, null, { timeout: 10000 });
            check(!(await strip(page)).shown, "the strip isn't shown on a wide layout, where the command pane is on screen");
            if (errors.length) throw new Error(`wide: page errors:\n  ${errors.join('\n  ')}`);
            await page.close();
        }
    } finally {
        await browser.close();
    }
});
