// An ASL 700 game's interface settings in the v2 UI (docs/asl-700.md, Semantic output): Cloak of
// Darkness as a .qvg (src/v7/examples/cloak-of-darkness) looks the same as the original
// site/public/examples/cloak_of_darkness.aslx on the .NET engine with ?ui=v2. The 6.x game's own
// Core sets v2's tokens and calls QuestUI; the ASL 700 game sends its `interface` element as data
// and v2 maps it (ui-v2/src/interface-settings.ts). This compares what each ends up with: the
// tokens, the command bar, which parts are hidden, and the computed styles of the text.
//
// Run against the WasmPlayer dev server:
//   node src/WasmPlayer/dev-server.mjs
//   (cd tests/e2e && npx playwright test --project=wasmplayer asl700-interface)
import { test } from '@playwright/test';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const original = path.join(import.meta.dirname, '..', '..', '..', 'site', 'public', 'examples', 'cloak_of_darkness.aslx');

// What a game's look comes down to, read from the page once the game has started and its fonts loaded.
async function look(page) {
    await page.evaluate(() => document.fonts.ready);
    return page.evaluate(() => {
        const player = document.querySelector('qv-player');
        const output = document.querySelector('qv-output');
        const input = player.querySelector('.qv-command-input');
        const style = (el, ...props) => {
            const cs = getComputedStyle(el);
            return Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]));
        };
        return {
            tokens: player.getAttribute('style'),
            scheme: player.getAttribute('data-qv-scheme'),
            hidden: {
                panes: player.panes?.hidden ?? null,
                location: player.location?.hidden ?? null,
                commandBar: player.commandBar?.hidden ?? null,
                borderless: player.frame?.classList.contains('qv-borderless') ?? null,
                panesEach: [...player.querySelectorAll('qv-pane')].map((p) => `${p.dataset.qvPane}:${p.hidden}`).join(' '),
            },
            commandInputStyle: input?.getAttribute('style') ?? null,
            commandPrompt: player.commandBar?.textContent.trim() ?? null,
            text: style(output, 'font-family', 'font-size', 'color'),
            page: style(document.body, 'background-color'),
            frame: style(player.frame, 'background-color'),
            kavivanar: document.fonts.check('12pt Kavivanar'),
        };
    });
}

test('asl700-interface', async ({ baseURL }) => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
        const errors = [];
        page.on('pageerror', (err) => errors.push(err.message));
        await page.route('**/cloak-6x/cloak_of_darkness.aslx', (route) =>
            route.fulfill({ body: fs.readFileSync(original), contentType: 'application/xml' }));

        await page.goto(`${baseURL}/?url=/cloak-6x/cloak_of_darkness.aslx&ui=v2`);
        await page.waitForFunction(() => !document.getElementById('qv-start') && document.querySelector('qv-output')?.textContent.includes('Foyer'), null, { timeout: 120000 });
        const dotnet = await look(page);

        await page.goto(`${baseURL}/?url=/v7-examples/cloak-of-darkness.qvg`);
        await page.waitForFunction(() => window.QuestVivaTest?.engine === 'qv' && !document.getElementById('qv-start'), null, { timeout: 30000 });
        const qv = await look(page);

        // The game's own settings, as the original game sets them.
        const tokens = (s) => Object.fromEntries(s.split(';').map((t) => t.trim()).filter(Boolean).map((t) => t.split(/:\s*(.*)/s).slice(0, 2)));
        const expected = {
            '--qv-bg': '#333', '--qv-text': 'Pink', '--qv-font-body': "'Kavivanar', Georgia, serif",
            '--qv-page-bg': '#333', '--qv-status-bg': 'Black', '--qv-status-fg': 'White',
        };
        for (const [name, value] of Object.entries(expected)) {
            if (tokens(qv.tokens)[name] !== value) throw new Error(`${name} should be ${value}, but is ${tokens(qv.tokens)[name]} (${qv.tokens})`);
        }
        if (!qv.hidden.panes || !qv.hidden.location) throw new Error(`the panes and the location bar should be hidden: ${JSON.stringify(qv.hidden)}`);
        if (!qv.kavivanar || !qv.text['font-family'].startsWith('Kavivanar')) throw new Error(`the text isn't in Kavivanar: ${JSON.stringify(qv.text)}`);

        // And everything the same as the original on the .NET engine.
        for (const key of Object.keys(dotnet)) {
            const a = JSON.stringify(dotnet[key]);
            const b = JSON.stringify(qv[key]);
            if (a !== b) throw new Error(`${key} differs.\n  .NET engine, original game: ${a}\n  ASL 700 game:               ${b}`);
        }
        if (errors.length) throw new Error(`page errors: ${errors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
