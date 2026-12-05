// Player UI v2 pads the page by 100lvh - 100dvh in Firefox only (v2.css, under
// @supports (-moz-appearance: none)), because Firefox on Android won't scroll a page further than
// its height less 100lvh while its toolbar shows. The toolbar can't be reproduced here, so this
// checks what can go wrong elsewhere:
//
// - The rule is there, inside a Firefox-only @supports, on qv-player.
// - Chromium doesn't match that @supports: no bottom padding, and a page that fits the window is
//   no taller than it.
// - Desktop Firefox does match it (so the fix still reaches Firefox for Android, and this fails if
//   Firefox ever stops recognising -moz-appearance), and with no toolbar the padding is 0px and
//   the page no taller than the window.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium, firefox } from 'playwright';

function expect(condition, message) {
    if (!condition) throw new Error(message);
    console.log(`PASS: ${message.replace(/^Expected /, '')}`);
}

async function check(browserType, name, isFirefox, baseURL) {
    const browser = await browserType.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1000, height: 590 } });
        await page.goto(`${baseURL}/?url=/e2e-fixtures/v2-more-below-test.aslx&ui=v2`);
        await page.waitForFunction(() => window.canSendCommand && document.querySelector('qv-output')?.textContent.includes('A hall.'), null, { timeout: 30000 })
            .catch(() => { throw new Error(`[${name}] the game never started on v2`); });

        const found = await page.evaluate(() => {
            const rules = [];
            const walk = (list, supports) => {
                for (const rule of list) {
                    // Style rules first: with CSS nesting they have a cssRules list too.
                    if (rule instanceof CSSStyleRule) {
                        if (rule.selectorText === 'qv-player' && rule.style.paddingBottom) rules.push({ supports, padding: rule.style.paddingBottom });
                    } else if (rule instanceof CSSSupportsRule) {
                        walk(rule.cssRules, rule.conditionText);
                    } else if (rule.cssRules) {
                        walk(rule.cssRules, supports);
                    }
                }
            };
            for (const sheet of document.styleSheets) {
                try { walk(sheet.cssRules, null); } catch { /* another origin's sheet */ }
            }
            return rules;
        });
        // Browsers write the calc() back in their own order, e.g. calc(-100dvh + 100lvh).
        expect(found.length === 1 && /-moz-appearance/.test(found[0].supports) && /^calc\((100lvh - 100dvh|-100dvh \+ 100lvh)\)$/.test(found[0].padding),
            `Expected [${name}] one qv-player bottom padding of 100lvh - 100dvh, inside a Firefox-only @supports (${JSON.stringify(found)})`);

        const state = await page.evaluate(() => ({
            matches: CSS.supports('-moz-appearance', 'none'),
            padding: getComputedStyle(document.querySelector('qv-player')).paddingBottom,
            scrollHeight: document.scrollingElement.scrollHeight,
            innerHeight,
        }));
        expect(state.matches === isFirefox, `Expected [${name}] ${isFirefox ? '' : 'not '}to match the Firefox-only @supports`);
        expect(state.padding === '0px', `Expected [${name}] no bottom padding on qv-player with no toolbar (${state.padding})`);
        expect(state.scrollHeight === state.innerHeight,
            `Expected [${name}] a page that fits to be no taller than the window (${state.scrollHeight} vs ${state.innerHeight})`);
    } finally {
        await browser.close();
    }
}

test('v2-firefox-scroll-padding', async ({ baseURL }) => {
    await check(chromium, 'chromium', false, baseURL);
    await check(firefox, 'firefox', true, baseURL);
});
