// Checks the editor's live Preview (#2650 part 5): with a game running in Preview, changing the
// accent colour (Appearance tab), the stylesheet (its own node), and the layout and list of panes (Interface tab) in the editor shows
// in the Preview straight away, without it restarting or losing what's been played so far.
// Turning an option back off takes it away again, since the Preview sets up a fresh UI each time.
// In dark mode, a text colour of the game's own makes the Preview light (#2725).
//
// Requires both dev servers running (./dev.sh): AppShell on 5174, proxying /player to WasmPlayer,
// so BroadcastChannel (same-origin only) reaches the Preview tab.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openPreview } from '../lib/open-preview.mjs';

test('live-preview', async ({ baseURL }) => {
    const baseUrl = baseURL;
    const selectAllKey = process.platform === 'darwin' ? 'Meta+A' : 'Control+A';
    const pasteKey = process.platform === 'darwin' ? 'Meta+V' : 'Control+V';

    const browser = await chromium.launch();

    try {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
        await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
        const page = await ctx.newPage();
        page.on('pageerror', err => console.log('[editor pageerror]', err.message));

        await page.goto(`${baseUrl}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Live Preview Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Preview game"]', { timeout: 30000 });
        await page.waitForSelector('.save-chip-saved', { timeout: 10000 });

        // In a tab of its own: this switches the device to dark mode under the Preview, which the
        // Preview pane doesn't follow (it follows the editor's setting)
        const preview = await openPreview(page, { mode: 'tab' });
        const previewErrors = [];
        preview.on('pageerror', err => previewErrors.push(err.message));
        preview.on('console', msg => { if (msg.type() === 'error') previewErrors.push(msg.text()); });
        const commandInput = preview.locator('qv-command-bar input');
        await commandInput.waitFor({ state: 'visible', timeout: 60000 });

        // Something played, to check it's kept, and a marker that's lost if the page reloads.
        await commandInput.fill('x me');
        await commandInput.press('Enter');
        const output = preview.locator('[data-qv-part="output"]');
        await preview.waitForFunction(() => document.querySelector('[data-qv-part="output"]')?.textContent.includes('x me'),
            null, { timeout: 10000 });
        await preview.evaluate(() => { window.__livePreviewMarker = true; });
        const outputBefore = await output.innerText();
        console.log('PASS: Preview is running, with a command played');

        const settle = () => page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); })
            .then(() => page.waitForTimeout(300));
        const openGameTab = async (tab) => {
            await page.locator('[data-value="game"][data-part="branch-control"]').click();
            await page.getByRole('button', { name: tab, exact: true }).click();
        };
        const playerState = () => preview.evaluate(() => {
            const player = document.querySelector('qv-player');
            return {
                accent: player?.style.getPropertyValue('--qv-accent').trim() ?? null,
                layout: player?.dataset.qvLayout ?? null,
                stylesheet: document.getElementById('qv-game-stylesheet')?.textContent ?? null,
                marker: window.__livePreviewMarker === true,
                output: document.querySelector('[data-qv-part="output"]')?.innerText ?? '',
            };
        });
        const waitForPreview = async (check, what) => {
            try {
                await preview.waitForFunction(check, null, { timeout: 10000 });
            } catch {
                throw new Error(`Preview didn't pick up ${what}: ${JSON.stringify(await playerState())}`);
            }
        };
        // A change swaps in a fresh UI, which takes the new colours and layout before the output so
        // far is put back into it (applyInterfaceChangesCore in wasm-player.js), so wait for that.
        const assertKept = async (after) => {
            await preview.waitForFunction((before) => window.__livePreviewMarker !== true
                || document.querySelector('[data-qv-part="output"]')?.innerText.includes(before), outputBefore.trim(), { timeout: 10000 })
                .catch(() => {});
            const state = await playerState();
            if (!state.marker) throw new Error(`Preview reloaded after ${after}`);
            if (!state.output.includes(outputBefore.trim())) {
                throw new Error(`Preview lost its transcript after ${after}: ${JSON.stringify(state.output)}`);
            }
        };

        // The accent colour, on the Appearance tab: a dropdown of colour names that also takes free text.
        await openGameTab('Appearance');
        const accent = page.locator('[data-colour-grid="defaultbackground"]').getByRole('combobox', { name: 'Accent colour', exact: true });
        await accent.waitFor({ timeout: 5000 });
        if (await accent.evaluate(el => el.tagName === 'SELECT')) {
            await accent.selectOption({ label: 'Red' });
        } else {
            await accent.fill('red');
        }
        await settle();
        await waitForPreview(() => document.querySelector('qv-player')?.style.getPropertyValue('--qv-accent').trim() === 'red',
            'the accent colour');
        await assertKept('changing the accent colour');
        console.log('PASS: the accent colour shows in Preview without restarting it');

        // In dark mode, a text colour of the game's own makes the Preview light, as the game will be
        // for a player in dark mode, and clearing it follows dark mode again (#2725).
        await preview.emulateMedia({ colorScheme: 'dark' });
        const pageColours = () => preview.evaluate(() => {
            const player = document.querySelector('qv-player');
            return {
                text: player?.style.getPropertyValue('--qv-text').trim() ?? null,
                bg: player ? getComputedStyle(player).getPropertyValue('--qv-bg').trim() : null,
            };
        });
        // The player picks the scheme up from the media query's change event (scheme.ts), which the
        // browser dispatches a little after emulateMedia returns, so wait for it rather than read at once.
        try {
            await preview.waitForFunction(() => {
                const player = document.querySelector('qv-player');
                return player?.style.getPropertyValue('--qv-text').trim() === ''
                    && getComputedStyle(player).getPropertyValue('--qv-bg').trim() === '#18181b';
            }, null, { timeout: 5000 });
        } catch {
            throw new Error(`A new game's Preview doesn't follow dark mode: ${JSON.stringify(await pageColours())}`);
        }
        const textColour = page.locator('[data-colour-grid="defaultbackground"]').getByRole('combobox', { name: 'Text colour', exact: true });
        await textColour.fill('DarkRed');
        await settle();
        await waitForPreview(() => {
            const player = document.querySelector('qv-player');
            return player?.style.getPropertyValue('--qv-text').trim() === 'DarkRed'
                && getComputedStyle(player).getPropertyValue('--qv-bg').trim() === 'White';
        }, 'the text colour (in dark mode)');
        await assertKept('changing the text colour');
        console.log('PASS: in dark mode, setting a text colour makes the Preview use the game\'s own light colours');

        await page.locator('[data-colour-grid] [data-colour-cell="defaultforeground"]').getByRole('button', { name: 'Clear colour' }).click();
        await settle();
        await waitForPreview(() => {
            const player = document.querySelector('qv-player');
            return player?.style.getPropertyValue('--qv-text').trim() === ''
                && getComputedStyle(player).getPropertyValue('--qv-bg').trim() === '#18181b';
        }, 'clearing the text colour (in dark mode)');
        await assertKept('clearing the text colour');
        await preview.emulateMedia({ colorScheme: 'light' });
        console.log('PASS: clearing it follows dark mode again');

        // The stylesheet, on the Stylesheet node under Advanced in the tree, which the Appearance
        // tab's Advanced section links to.
        await openGameTab('Appearance');
        const summary = page.locator('summary', { hasText: 'Advanced' });
        if (!(await summary.evaluate(el => el.closest('details')?.open))) await summary.click();
        await page.getByRole('button', { name: /^The stylesheet has a page of its own/ }).click();
        const cm = page.getByRole('group', { name: 'Stylesheet' }).locator('.cm-content');
        await cm.click();
        await page.keyboard.press(selectAllKey);
        await page.evaluate(t => navigator.clipboard.writeText(t), 'qv-player { --qv-link: sienna; }');
        await page.keyboard.press(pasteKey);
        await settle();
        await waitForPreview(() => document.getElementById('qv-game-stylesheet')?.textContent.includes('sienna'), 'the stylesheet');
        await assertKept('changing the stylesheet');
        console.log('PASS: the stylesheet shows in Preview without restarting it');

        // The layout, on the Interface tab.
        await openGameTab('Interface');
        const layout = page.locator('label', { hasText: /^\s*Where the panes go/ }).locator('select');
        await layout.selectOption({ label: 'In a sheet opened from beside the command bar' });
        await settle();
        await waitForPreview(() => document.querySelector('qv-player')?.dataset.qvLayout === 'sheet', 'the layout');
        await assertKept('changing the layout');
        console.log('PASS: the layout shows in Preview without restarting it');

        // Back to the default: a fresh UI each time means it goes away again.
        await layout.selectOption({ label: 'Beside the game (in a drawer on a phone)' });
        await settle();
        await waitForPreview(() => document.querySelector('qv-player')?.dataset.qvLayout === 'side', 'the default layout');
        await assertKept('changing the layout back');
        console.log('PASS: going back to the default layout shows in Preview too');

        // The list of panes: the compass first and the inventory hidden, each its own change, and
        // undoing one puts its pane back.
        for (let i = 0; i < 3; i++) {
            await page.getByRole('button', { name: 'Move Compass up', exact: true }).click();
            await settle();
        }
        await page.locator('[data-ordered-list="panes"] li[data-item="inventory"] input[type="checkbox"]').uncheck();
        await settle();
        await waitForPreview(() => [...document.querySelectorAll('qv-pane[data-qv-pane]')]
            .filter(pane => pane.checkVisibility()).map(pane => pane.dataset.qvPane).join() === 'compass,objects', 'the list of panes');
        await assertKept('changing the list of panes');
        await page.getByRole('button', { name: 'Undo', exact: true }).click();
        await settle();
        await waitForPreview(() => [...document.querySelectorAll('qv-pane[data-qv-pane]')]
            .filter(pane => pane.checkVisibility()).map(pane => pane.dataset.qvPane).join() === 'compass,inventory,objects', 'undoing hiding a pane');
        const inventoryShown = await page.locator('[data-ordered-list="panes"] li[data-item="inventory"] input[type="checkbox"]').isChecked();
        if (!inventoryShown) throw new Error('after undoing, the inventory is still unticked');
        console.log('PASS: the list of panes shows in Preview without restarting it, and undo puts a pane back');

        // The game carries on as before.
        await commandInput.fill('look');
        await commandInput.press('Enter');
        await preview.waitForFunction(() => document.querySelector('[data-qv-part="output"]')?.textContent.includes('look'),
            null, { timeout: 10000 });
        const final = await playerState();
        if (final.accent !== 'red' || !final.stylesheet?.includes('sienna')) {
            throw new Error(`The changes didn't last into the next turn: ${JSON.stringify(final)}`);
        }
        console.log('PASS: the game carries on, with the changes, after them');

        if (previewErrors.length) throw new Error(`Preview reported errors: ${previewErrors.join(' | ')}`);
        console.log('PASS: all checks passed');
    } catch (err) {
        console.error('FAIL:', err.message);
        throw err;
    } finally {
        await browser.close();
    }
});
