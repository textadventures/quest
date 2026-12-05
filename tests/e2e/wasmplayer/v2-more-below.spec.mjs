// Checks player UI v2's "More below" button (more.ts) by playing fixtures/v2-more-below-test.aslx
// (610) under ?ui=v2, in the side layout (wide, light), the drawer (narrow, dark, reduced motion)
// and the bottom bar (wide, from setLayoutPreset):
//
// - It never shows while everything fits: not at the start, not for a short reply, and not even
//   for a moment on the way.
// - After a turn too long for the screen, the turn's start is still what's scrolled to, and the
//   button shows above the command bar (or bottom bar), over the transcript, named "More below",
//   and outside any live region.
// - Clicking it pages down by less than a screen, so nothing is skipped, and it hides once the
//   end of the turn is in view above the command bar. With the keyboard, Enter does the same and
//   focus ends up back in the command input.
// - Once the end has been in view, scrolling back up leaves it hidden; the next long turn shows
//   it again, and clearing the screen leaves it hidden.
// - axe-core finds no WCAG A/AA violations while it shows, in light and dark.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

test('v2-more-below', async ({ baseURL }) => {
    const require = createRequire(import.meta.url);
    const axePath = require.resolve('axe-core/axe.min.js');
    const input = 'qv-command-bar input';
    const more = 'qv-more .qv-more';

    function check(condition, what) {
        if (!condition) throw new Error(what);
        console.log(`PASS: ${what}`);
    }

    let browser;
    try {
        browser = await chromium.launch();

        async function open({ width, colorScheme, reducedMotion }) {
            const context = await browser.newContext({ viewport: { width, height: 700 }, colorScheme, reducedMotion });
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', (err) => errors.push(String(err)));
            page.on('console', (msg) => {
                if (msg.type() === 'error') errors.push(msg.text());
            });
            await page.goto(`${baseURL}/?url=/e2e-fixtures/v2-more-below-test.aslx&ui=v2`);
            await page.waitForFunction(() => !document.getElementById('qv-start') && window.canSendCommand
                && document.querySelector('qv-output')?.textContent.includes('A hall.'), null, { timeout: 30000 })
                .catch(() => { throw new Error('the game never started on v2'); });
            await page.addScriptTag({ path: axePath });
            // Counts every time the button is shown, to catch it flashing up when it shouldn't.
            await page.evaluate((sel) => {
                window.__moreShown = 0;
                const button = document.querySelector(sel);
                new MutationObserver(() => { if (!button.hidden) window.__moreShown++; })
                    .observe(button, { attributes: true, attributeFilter: ['hidden'] });
            }, more);
            return { page, errors, context };
        }

        async function send(page, command, expect) {
            await page.waitForFunction(() => window.canSendCommand, null, { timeout: 15000 });
            await page.fill(input, command);
            await page.press(input, 'Enter');
            await page.waitForFunction((t) => window.canSendCommand && document.querySelector('qv-output').textContent.includes(t),
                expect, { timeout: 15000 })
                .catch(() => { throw new Error(`"${command}" never printed "${expect}"`); });
        }

        // Waits until the page has stopped scrolling.
        async function settle(page) {
            let last = -1;
            for (let i = 0; i < 40; i++) {
                const y = await page.evaluate(() => scrollY);
                if (y === last) break;
                last = y;
                await page.waitForTimeout(120);
            }
            // Past more.ts's delay before showing.
            await page.waitForTimeout(300);
        }

        const shown = (page) => page.evaluate((sel) => {
            const button = document.querySelector(sel);
            return !!button && !button.hidden && getComputedStyle(button).display !== 'none';
        }, more);

        // Where the button, the end of the turn and what stays at the bottom of the window are.
        const geometry = (page) => page.evaluate((sel) => {
            const button = document.querySelector(sel).getBoundingClientRect();
            const footer = document.querySelector('.qv-footer');
            const bar = getComputedStyle(footer).display === 'contents' ? document.querySelector('qv-command-bar') : footer;
            const output = document.querySelector('qv-output').getBoundingClientRect();
            const rect = (id) => document.getElementById(id)?.getBoundingClientRect();
            return {
                scrollY,
                innerHeight,
                buttonTop: button.top,
                buttonBottom: button.bottom,
                buttonCentre: button.left + button.width / 2,
                barTop: bar.getBoundingClientRect().top,
                outputLeft: output.left,
                outputRight: output.right,
                startTop: rect('longstart')?.top,
                endBottom: rect('longend')?.bottom,
                headerBottom: document.querySelector('.qv-header').getBoundingClientRect().bottom,
            };
        }, more);

        // reducedMotion: the run's own setting, put back afterwards.
        async function audit(page, state, reducedMotion) {
            // The button fades in (v2.css's qv-more-in), and the audit can come part-way through:
            // axe then sees its text at part opacity and reports its contrast. Reduced motion shows
            // it at once, and the audit checks the colours it settles on.
            await page.emulateMedia({ reducedMotion: 'reduce' });
            let violations;
            try {
                violations = await page.evaluate(async () => {
                    const result = await window.axe.run(document, {
                        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
                    });
                    return result.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')})`);
                });
            } finally {
                await page.emulateMedia({ reducedMotion: reducedMotion ?? null });
            }
            if (violations.length) throw new Error(`axe found WCAG violations ${state}:\n    ${violations.join('\n    ')}`);
            console.log(`PASS: no WCAG A/AA violations ${state}`);
        }

        async function run(name, options, before) {
            const { page, errors, context } = await open(options);
            const label = `[${name}]`;
            if (before) await before(page);
            await settle(page);

            check(!(await shown(page)), `${label} no button when the opening text fits`);
            await send(page, 'short', 'A short reply.');
            await settle(page);
            check(!(await shown(page)) && (await page.evaluate(() => window.__moreShown)) === 0,
                `${label} no button for a short reply, not even for a moment`);

            // ── A turn too long for the screen ──────────────────────────────────
            await send(page, 'long', 'The long turn ends here.');
            await settle(page);
            let g = await geometry(page);
            check(g.startTop >= g.headerBottom - 1 && g.startTop < g.innerHeight / 2,
                `${label} the long turn is still scrolled to its start (${Math.round(g.startTop)}px)`);
            check(await shown(page), `${label} the button shows while the turn carries on below`);
            check(g.buttonBottom <= g.barTop && g.buttonTop > g.innerHeight / 2,
                `${label} it sits just above the command bar (${Math.round(g.buttonBottom)} <= ${Math.round(g.barTop)})`);
            check(g.buttonCentre > g.outputLeft && g.buttonCentre < g.outputRight, `${label} it's over the transcript`);
            const a11y = await page.evaluate((sel) => {
                const button = document.querySelector(sel);
                return {
                    tag: button.tagName,
                    name: button.textContent.trim(),
                    inLiveRegion: !!button.closest('[aria-live], [role="log"], [role="status"], [role="alert"]'),
                };
            }, more);
            check(a11y.tag === 'BUTTON' && a11y.name === 'More below' && !a11y.inLiveRegion,
                `${label} it's a button named "More below", outside any live region (${JSON.stringify(a11y)})`);
            await audit(page, `${label} with the button showing`, options.reducedMotion);

            // ── Clicking pages down, then it hides at the end ─────────────────────
            const before1 = g.scrollY;
            await page.click(more);
            await settle(page);
            g = await geometry(page);
            const step = g.scrollY - before1;
            check(step > 100 && step < g.innerHeight, `${label} a click pages down by less than a screen (${Math.round(step)}px)`);
            let clicks = 1;
            while (await shown(page)) {
                if (++clicks > 30) throw new Error(`${label} the button never hid`);
                await page.click(more);
                await settle(page);
            }
            g = await geometry(page);
            check(g.endBottom <= g.barTop + 1, `${label} after ${clicks} clicks the end of the turn is in view above the command bar, and the button has gone`);

            // ── Reading back up doesn't bring it back ────────────────────────────
            await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
            await settle(page);
            check(!(await shown(page)), `${label} scrolling back up after reading to the end leaves it hidden`);

            // ── Another long turn, with the keyboard ────────────────────────────
            await send(page, 'long', 'The long turn ends here.');
            await settle(page);
            check(await shown(page), `${label} new output below the fold shows it again`);
            await page.focus(more);
            let presses = 0;
            while (await shown(page)) {
                if (++presses > 60) throw new Error(`${label} Enter never got to the end`);
                await page.keyboard.press('Enter');
                await settle(page);
            }
            const focus = await page.evaluate(() => document.activeElement?.matches('qv-command-bar input'));
            check(focus, `${label} Enter pages down too, and once it hides focus is back in the command input`);

            await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
            await settle(page);
            check(!(await shown(page)), `${label} it stays hidden after scrolling up again`);
            await page.evaluate(() => window.scrollTo({ top: document.scrollingElement.scrollHeight, behavior: 'instant' }));
            await settle(page);
            check(!(await shown(page)), `${label} and at the end`);

            // ── innerHeight short of where the bar is drawn ─────────────────────
            // Firefox on Android does this while its toolbar slides in or out: at the end of the
            // page the sticky bar's rect ends past innerHeight with nothing left to scroll, which
            // once left the button showing and doing nothing. A shortened innerHeight stands in.
            const shorten = (px) => page.evaluate((by) => {
                window.__realInnerHeight ??= Object.getOwnPropertyDescriptor(window, 'innerHeight')
                    ?? Object.getOwnPropertyDescriptor(Window.prototype, 'innerHeight');
                const real = window.__realInnerHeight;
                Object.defineProperty(window, 'innerHeight', by
                    ? { configurable: true, get: () => real.get.call(window) - by }
                    : real);
            }, px);
            await shorten(12);
            await send(page, 'long', 'The long turn ends here.');
            await settle(page);
            check(await shown(page), `${label} with innerHeight short of the bar, a long turn shows it`);
            await page.evaluate(() => window.scrollTo({ top: document.scrollingElement.scrollHeight, behavior: 'instant' }));
            await settle(page);
            check(!(await shown(page)), `${label} with innerHeight short of the bar, scrolled to the end hides it`);
            await shorten(0);

            // ── A click that doesn't move the page ──────────────────────────────
            // Whatever made the button think there was more, a click that goes nowhere hides it.
            await send(page, 'long', 'The long turn ends here.');
            await settle(page);
            check(await shown(page), `${label} another long turn shows it`);
            await page.evaluate(() => {
                window.__scrollBy = window.scrollBy;
                window.scrollBy = () => {};
            });
            await page.click(more);
            await settle(page);
            check(!(await shown(page)), `${label} a click that doesn't scroll the page hides it`);
            await page.evaluate(() => { window.scrollBy = window.__scrollBy; });

            await send(page, 'cls', 'Cleared.');
            await settle(page);
            check(!(await shown(page)), `${label} clearing the screen leaves it hidden`);

            if (errors.length) throw new Error(`${label} page errors:\n  ${errors.join('\n  ')}`);
            await context.close();
        }

        await run('side', { width: 1200, colorScheme: 'light' }, async (page) => {
            check(await page.evaluate(() => document.querySelector('qv-player').dataset.qvLayout === 'side'), '[side] wide gives the side layout');
        });
        await run('drawer', { width: 390, colorScheme: 'dark', reducedMotion: 'reduce' }, async (page) => {
            check(await page.evaluate(() => document.querySelector('qv-player').dataset.qvLayout === 'drawer'), '[drawer] narrow gives the drawer');
        });
        await run('sheet', { width: 1200, colorScheme: 'dark' }, async (page) => {
            await send(page, 'bottombar', 'Bottom bar.');
            check(await page.evaluate(() => document.querySelector('qv-player').dataset.qvLayout === 'sheet'), '[sheet] bottombar gives the sheet layout');
        });
    } finally {
        await browser?.close();
    }
});
