// Checks that player UI v2's pane buttons (the compass, an item's verbs, the command pane's links)
// follow the panes' colours, by playing fixtures/v2-theme-test.aslx (610) under ?ui=v2:
//
// - With each pane theme (panestheme, sent only with classicinterface, so the game is forced onto
//   v2 with ?ui=v2), every button is a tint of the pane's text colour over the pane's background,
//   in the pane's text colour, and its text keeps WCAG AA contrast (4.5:1) against the tint, at
//   rest and with the pointer over it (when its border turns the text colour).
// - Pane colours sent without --qv-pane-accent, as a game published with an older Core sends a
//   pane theme, give the buttons the pane's text colour.
// - Without a pane theme the pane buttons are tints of the page's accent over the page, as the
//   exits strip's are.
// - A stylesheet's --qv-pane-bg and --qv-pane-accent colour the pane buttons too.
// - The exits strip, outside the panes, keeps the page's colours under a pane theme.
// - axe-core finds no WCAG A/AA violations in the panes with any pane theme.
//
// Screenshots of the panes with each theme go in the test's output folder under test-results/.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

// panestheme's text and background colours, as Core's AddPanesThemeTokens sends them, in sRGB.
const paneThemes = {
    Black: { fg: [255, 165, 0], bg: [0, 0, 0] },
    Blood: { fg: [255, 165, 0], bg: [128, 0, 0] },
    Tranquil: { fg: [25, 25, 112], bg: [135, 206, 235] },
    Parchment: { fg: [0x49, 0x3d, 0x26], bg: [0xfa, 0xeb, 0xd7] },
    Vanilla: { fg: [0, 0, 0], bg: [255, 255, 255] },
    Midnight: { fg: [255, 255, 255], bg: [25, 25, 112] },
    Nature: { fg: [0xa1, 0xc9, 0x35], bg: [0x25, 0x41, 0x17] },
};

// What a button looks like: its text colour, and the three layers of its background (the tint,
// the pane's background under it, and the page's background under that), each as [r, g, b, a]
// on a 0-255 scale, read from the computed style whatever syntax the browser serialises it in.
function readButton(selector) {
    const el = document.querySelector(selector);
    if (!el) return null;
    const style = getComputedStyle(el);
    const parse = (text) => {
        const out = [];
        const re = /rgba?\(([^)]*)\)|color\(srgb ([^)]*)\)/g;
        let m;
        while ((m = re.exec(text))) {
            if (m[1] !== undefined) {
                const n = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
                out.push([n[0], n[1], n[2], n.length > 3 ? n[3] : 1]);
            } else {
                const n = m[2].split(/[\s/]+/).filter(Boolean).map(Number);
                out.push([n[0] * 255, n[1] * 255, n[2] * 255, n.length > 3 ? n[3] : 1]);
            }
        }
        return out;
    };
    // Each gradient is one colour, written twice.
    const layers = parse(style.backgroundImage);
    return {
        color: parse(style.color)[0],
        tint: layers[0],
        under: layers[2],
        base: parse(style.backgroundColor)[0],
        border: parse(style.borderTopColor)[0],
    };
}

const over = (top, bottom) => [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3]));
const surface = (b) => over(b.tint, over(b.under, b.base));
const luminance = (rgb) => {
    const [r, g, b] = rgb.map((v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
};
const near = (a, b, tolerance = 2) => a && b && [0, 1, 2].every((i) => Math.abs(a[i] - b[i]) <= tolerance);
const show = (c) => (c ? `rgb(${c.slice(0, 3).map(Math.round).join(',')})` : 'none');

test('v2-pane-buttons', async ({ baseURL }, testInfo) => {
    const require = createRequire(import.meta.url);
    const axePath = require.resolve('axe-core/axe.min.js');
    const fixture = readFileSync(new URL('../fixtures/v2-theme-test.aslx', import.meta.url), 'utf8');

    function check(condition, what) {
        if (!condition) throw new Error(what);
        console.log(`PASS: ${what}`);
    }

    const compass = 'qv-pane[data-qv-pane="compass"] .qv-compass-button:not(:disabled)';
    const verb = 'qv-pane[data-qv-pane="objects"] .qv-pane-verb';
    const cmdlink = 'qv-pane[data-qv-pane="commands"] a.cmdlink';

    let browser;
    try {
        browser = await chromium.launch();

        async function open({ panesTheme = '', width = 1200 } = {}) {
            const page = await browser.newPage({ viewport: { width, height: 900 } });
            const errors = [];
            page.on('pageerror', (err) => errors.push(String(err)));
            page.on('console', (msg) => {
                if (msg.type() === 'error') errors.push(msg.text());
            });
            await page.route((url) => url.pathname === '/e2e-fixtures/v2-theme-test.aslx', (route) => route.fulfill({
                contentType: 'text/xml',
                body: fixture
                    .replace('<!--THEME-->', '')
                    .replace('<!--PANESTHEME-->', '<commandpane /><commandpanecommands type="simplestringlist">Look:look;Wait:wait</commandpanecommands>' + (panesTheme
                        ? `<panestheme>${panesTheme}</panestheme><classicinterface type="boolean">true</classicinterface>`
                        : '')),
            }));
            await page.goto(`${baseURL}/?url=/e2e-fixtures/v2-theme-test.aslx&ui=v2`);
            await page.waitForFunction(() => !document.getElementById('qv-start') && window.canSendCommand
                && document.querySelector('qv-output')?.textContent.includes('A hall')
                && document.querySelector('.qv-compass-button:not(:disabled)'), null, { timeout: 30000 })
                .catch(() => { throw new Error(`${panesTheme || 'default'}: the game never started on v2`); });
            await page.addScriptTag({ path: axePath });
            return { page, errors };
        }

        async function expandLamp(page) {
            await page.click('qv-pane[data-qv-pane="objects"] .qv-pane-item');
            await page.waitForSelector(verb, { state: 'visible' });
        }

        // A colour the page resolves, as [r, g, b].
        const resolve = (page, css) => page.evaluate((value) => {
            const probe = document.createElement('span');
            probe.style.color = value;
            document.querySelector('qv-player').append(probe);
            const rgb = getComputedStyle(probe).color.match(/[\d.]+/g).slice(0, 3).map(Number);
            probe.remove();
            return rgb;
        }, css);

        for (const [name, theme] of Object.entries(paneThemes)) {
            const { page, errors } = await open({ panesTheme: name });
            await expandLamp(page);
            for (const [what, selector] of [['compass button', compass], ['verb', verb], ['command link', cmdlink]]) {
                const b = await page.evaluate(readButton, selector);
                check(b && b.tint && b.under && b.base, `${name}: a ${what} has a tint over the pane's background`);
                check(near(b.color, theme.fg), `${name}: a ${what} is in the pane's text colour (${show(b.color)})`);
                check(near(b.tint, theme.fg) && b.tint[3] > 0 && b.tint[3] < 0.2,
                    `${name}: a ${what}'s tint is the pane's text colour, see-through (${show(b.tint)} at ${b.tint[3]})`);
                check(near(b.under, theme.bg) && b.under[3] === 1, `${name}: a ${what} is over the pane's background (${show(b.under)})`);
                const ratio = contrast(b.color, surface(b));
                check(ratio >= 4.5, `${name}: a ${what}'s text has ${ratio.toFixed(2)}:1 contrast on ${show(surface(b))}`);
                await page.hover(selector);
                const h = await page.evaluate(readButton, selector);
                const hoverRatio = contrast(h.color, surface(h));
                check(near(h.border, theme.fg) && h.border[3] === 1 && hoverRatio >= 4.5,
                    `${name}: with the pointer over a ${what}, its border is ${show(h.border)} and its text has ${hoverRatio.toFixed(2)}:1 contrast`);
                await page.mouse.move(0, 0);
            }
            const violations = await page.evaluate(async () => {
                const result = await window.axe.run(document.querySelector('[data-qv-part="panes"]'), {
                    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
                });
                return result.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`));
            });
            if (violations.length) throw new Error(`${name}: axe found WCAG violations in the panes:\n    ${violations.join('\n    ')}`);
            console.log(`PASS: ${name}: no WCAG A/AA violations in the panes`);
            await page.locator('[data-qv-part="panes"]').screenshot({ path: testInfo.outputPath(`${name}.png`) });
            check(errors.length === 0, `${name}: no page errors${errors.length ? `: ${errors.join('; ')}` : ''}`);
            await page.close();
        }

        {
            // No pane theme: the page's accent over the page.
            const { page, errors } = await open();
            await expandLamp(page);
            const accent = await resolve(page, 'var(--qv-accent-shown)');
            const bg = await resolve(page, 'var(--qv-bg)');
            const text = await resolve(page, 'var(--qv-text)');
            for (const [what, selector, ink] of [['compass button', compass, accent], ['verb', verb, accent], ['command link', cmdlink, text]]) {
                const b = await page.evaluate(readButton, selector);
                check(near(b.color, ink) && near(b.tint, ink), `default: a ${what} is a tint of ${show(ink)} (${show(b.color)})`);
                check(b.under[3] === 0 && near(b.base, bg), `default: a ${what} is over the page's background (${show(b.base)})`);
            }
            // The tint is as strong as before pane themes counted: 12% of the accent over the page.
            const b = await page.evaluate(readButton, compass);
            const expected = [0, 1, 2].map((i) => accent[i] * 0.12 + bg[i] * 0.88);
            check(near(surface(b), expected), `default: a compass button's background is 12% accent over the page (${show(surface(b))})`);
            await page.locator('[data-qv-part="panes"]').screenshot({ path: testInfo.outputPath('default.png') });

            // A stylesheet's pane colours.
            await page.addStyleTag({ content: 'qv-player { --qv-pane-bg: #1e293b; --qv-pane-fg: #f8fafc; --qv-pane-accent: #fbbf24; }' });
            for (const [what, selector, ink] of [['compass button', compass, [0xfb, 0xbf, 0x24]], ['verb', verb, [0xfb, 0xbf, 0x24]], ['command link', cmdlink, [0xf8, 0xfa, 0xfc]]]) {
                const s = await page.evaluate(readButton, selector);
                check(near(s.color, ink) && near(s.under, [0x1e, 0x29, 0x3b]) && s.under[3] === 1,
                    `stylesheet: a ${what} is ${show(ink)} over --qv-pane-bg (${show(s.color)} over ${show(s.under)})`);
            }
            // Pane colours without --qv-pane-accent, as an older Core sends a pane theme.
            const setTokens = (tokens) => page.evaluate((t) => document.querySelector('qv-player').setTokens(t), tokens);
            await page.evaluate(() => document.querySelectorAll('style').forEach((el) => {
                if (el.textContent.includes('--qv-pane-accent: #fbbf24')) el.remove();
            }));
            await setTokens({ '--qv-pane-fg': 'orange', '--qv-pane-bg': '#800000' });
            let o = await page.evaluate(readButton, compass);
            check(near(o.color, [255, 165, 0]) && near(o.under, [128, 0, 0]),
                `older Core: pane colours without an accent give a compass button the pane's text colour (${show(o.color)} over ${show(o.under)})`);
            await setTokens({ '--qv-pane-accent': 'yellow' });
            o = await page.evaluate(readButton, compass);
            check(near(o.color, [255, 255, 0]), `an accent sent later wins over the pane's text colour (${show(o.color)})`);
            await setTokens({ '--qv-pane-accent': '' });
            o = await page.evaluate(readButton, compass);
            check(near(o.color, [255, 165, 0]), `clearing the accent gives the pane's text colour again (${show(o.color)})`);
            await setTokens({ '--qv-pane-fg': '', '--qv-pane-bg': '' });
            o = await page.evaluate(readButton, compass);
            check(near(o.color, accent) && o.under[3] === 0, `clearing the pane colours gives the page's accent again (${show(o.color)})`);
            check(errors.length === 0, `default: no page errors${errors.length ? `: ${errors.join('; ')}` : ''}`);
            await page.close();
        }

        {
            // Narrow, with a pane theme: the exits strip keeps the page's colours.
            const { page, errors } = await open({ panesTheme: 'Black', width: 400 });
            await page.waitForSelector('.qv-exits.qv-exits-active .qv-exit', { state: 'visible' });
            const accent = await resolve(page, 'var(--qv-accent-shown)');
            const bg = await resolve(page, 'var(--qv-bg)');
            const b = await page.evaluate(readButton, '.qv-exits .qv-exit');
            check(near(b.color, accent) && !near(b.color, paneThemes.Black.fg),
                `Black, narrow: an exit in the strip is in the page's accent, not the pane's (${show(b.color)})`);
            check(b.under[3] === 0 && near(b.base, bg), `Black, narrow: an exit in the strip is over the page's background (${show(b.base)})`);
            check(errors.length === 0, `Black, narrow: no page errors${errors.length ? `: ${errors.join('; ')}` : ''}`);
            await page.close();
        }
    } finally {
        await browser?.close();
    }
});
