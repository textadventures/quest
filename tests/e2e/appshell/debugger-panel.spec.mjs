// The editor's Debugger panel (docs/debugger-in-editor.md, step 3):
//   1. On a wide window the Preview pane's Debugger button opens the Debugger docked below the
//      editor's panels, not the player's own dialog in the frame, and shows the game's objects.
//   2. Selecting an object shows its attributes; an override changes the game, and a Restart in
//      the pane shows in the panel without touching it.
//   3. What the game says is shown as text: a value with markup in it doesn't run in the editor.
//   4. Show in editor selects the object in the tree.
//   5. Closing the Preview pane leaves the panel saying how to get the game back, and Preview fills
//      it again.
//   6. Its height can be dragged, and is remembered; the button closes it again.
//   7. On a narrow window the pane's Debugger button opens the player's own Debugger in the frame.
//
// Requires both dev servers running (./dev.sh): AppShell on 5174, proxying /player to WasmPlayer.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openPreview } from '../lib/open-preview.mjs';

test('debugger-panel', async ({ baseURL }) => {
    test.setTimeout(240000);
    const browser = await chromium.launch();

    try {
        const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(`[editor] ${err.message}`));
        page.on('console', msg => { if (msg.type() === 'error') errors.push(`[console] ${msg.text()}`); });

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Debugger Panel Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Preview game"]', { timeout: 30000 });

        const panel = page.locator('.debugger-panel');
        const waitForStarted = async (frame) => {
            await frame.waitForFunction(() => !!document.querySelector('[data-qv-part="output"]')
                && document.getElementById('qv-restarting')?.classList.contains('hidden') !== false, null, { timeout: 60000 });
        };
        const selectInPanel = async (tab, item) => {
            await panel.locator(`#qv-debugger-tabs [data-tab="${tab}"]`).click();
            await panel.locator(`#qv-debugger-list [data-item="${item}"]`).click();
            await panel.locator(`[data-attr-row]`).first().waitFor({ timeout: 10000 });
        };
        const attrValue = (attr) => panel.locator(`[data-attr-row="${attr}"] td:nth-child(2)`).textContent();

        // 1: the panel, not the frame's dialog
        let frame = await openPreview(page);
        await waitForStarted(frame);
        await page.click('.preview-pane button[title="Debugger"]');
        await panel.waitFor({ timeout: 10000 });
        await panel.locator('#qv-debugger-tabs [data-tab="Objects"]').waitFor({ timeout: 10000 });
        if (await frame.locator('#questVivaDebugger[open]').count()) throw new Error('The player\'s own Debugger opened in the frame too');
        const panelBox = await panel.boundingBox();
        const paneBox = await page.locator('.preview-pane').boundingBox();
        if (panelBox.y < paneBox.y + paneBox.height - 1) throw new Error(`Expected the panel below the Preview pane, got panel ${JSON.stringify(panelBox)} and pane ${JSON.stringify(paneBox)}`);
        if (panelBox.width < 1300) throw new Error(`Expected the panel across the window, got ${panelBox.width}px`);
        if (await page.locator('.preview-pane button[title="Debugger"]').getAttribute('aria-pressed') !== 'true') throw new Error('The Debugger button doesn\'t show the panel is open');
        console.log('PASS: the pane\'s Debugger button opens the Debugger docked below, across the window');

        // 2: an object, an override, and the game changing under the panel
        await selectInPanel('Objects', 'room');
        if ((await attrValue('name')) !== 'room') throw new Error(`Expected the room's name, got ${await attrValue('name')}`);
        await selectInPanel('Objects', 'player');
        const aliasShown = () => page.evaluate(() => document.querySelector('.debugger-panel [data-attr-row="alias"] td:nth-child(2)')?.textContent ?? null);
        const waitForAlias = (test, what) => page.waitForFunction(test, null, { timeout: 10000 })
            .catch(async () => { throw new Error(`${what}: the panel shows alias ${JSON.stringify(await aliasShown())}`); });
        const overrideAlias = async (value) => {
            await panel.locator('#qv-debugger-attr-search').fill('');
            await panel.locator('#qv-debugger-attr-search').fill('alias');
            const row = panel.locator('[data-attr-row="alias"]');
            if (await row.count()) await row.click();
            else {
                // The player has no alias of its own yet: override another attribute to add one
                throw new Error('Expected the player to have an alias attribute to override');
            }
            await panel.locator('#qv-debugger-override-input').fill(value);
            await panel.locator('#qv-debugger-override-apply').click();
        };
        await overrideAlias('"the debugged player"');
        await waitForAlias(() => document.querySelector('.debugger-panel [data-attr-row="alias"] td:nth-child(2)')?.textContent === 'the debugged player',
            'The override didn\'t change the alias');
        // An override that isn't valid script: its error stays, and so does what was typed, as
        // nothing changed in the game for the panel to redraw
        await overrideAlias('this is not {{{ valid');
        await panel.locator('#qv-debugger-override-error:not(.hidden)').waitFor({ timeout: 10000 });
        await page.waitForTimeout(1000);
        if (!(await panel.locator('#qv-debugger-override-error:not(.hidden)').count())) throw new Error('A failed override\'s error went away by itself');
        if (await panel.locator('#qv-debugger-override-input').inputValue() !== 'this is not {{{ valid') throw new Error('A failed override lost what was typed');
        const inGame = await frame.evaluate(() => window.QuestVivaTest.evaluate('player.alias'));
        if (inGame !== 'the debugged player') throw new Error(`The override didn't reach the game: ${inGame}`);
        // Restart in the pane: the panel follows the game without being touched
        await page.click('.preview-pane button[title="Restart"]');
        await waitForAlias(() => document.querySelector('.debugger-panel [data-attr-row="alias"] td:nth-child(2)')?.textContent !== 'the debugged player',
            'The panel didn\'t follow the restarted game');
        console.log('PASS: an object\'s attributes show, an override changes the game or keeps its error, and the panel follows a restart');

        // 3: markup in a value stays text, and runs nothing in the editor
        await waitForStarted(frame);
        await overrideAlias('"<img src=x onerror=\\"window.__pwned = 1\\"><b>bold</b>"');
        await waitForAlias(() => (document.querySelector('.debugger-panel [data-attr-row="alias"] td:nth-child(2)')?.textContent ?? '').startsWith('<img'),
            'The markup wasn\'t shown as text');
        await page.waitForTimeout(300);
        const injected = await page.evaluate(() => ({
            pwned: window.__pwned ?? null,
            img: document.querySelectorAll('.debugger-panel img').length,
            bold: document.querySelectorAll('.debugger-panel td b').length,
        }));
        if (injected.pwned !== null || injected.img || injected.bold) throw new Error(`Markup in a value reached the editor's page: ${JSON.stringify(injected)}`);
        console.log('PASS: markup in a value is shown as text and runs nothing in the editor');

        // 4: Show in editor
        await panel.locator('[data-show-item]').click();
        await page.waitForSelector('[data-value="player"][data-selected]', { timeout: 10000 })
            .catch(() => { throw new Error('Show in editor didn\'t select the player in the tree'); });
        console.log('PASS: Show in editor selects the object in the tree');

        // 5: the pane closes, and opens again
        await page.click('.preview-pane button[title="Close the Preview"]');
        await panel.locator('.debugger-panel-waiting').waitFor({ timeout: 10000 });
        if (await panel.locator('#qv-debugger-panes').isVisible() || await panel.locator('#qv-debugger-tabs').isVisible()) throw new Error('The panel still shows the Debugger with no game running');
        if (!(await panel.locator('button[title="Close the Debugger"]').isVisible())) throw new Error('The panel has no close button with no game running');
        frame = await openPreview(page);
        await waitForStarted(frame);
        await panel.locator('.debugger-panel-waiting').waitFor({ state: 'detached', timeout: 30000 });
        await panel.locator('#qv-debugger-tabs [data-tab="Walkthrough"][aria-pressed="true"]').waitFor({ timeout: 10000 });
        await selectInPanel('Objects', 'player');
        if ((await attrValue('alias')) === 'after the turn') throw new Error('The new game still has the old game\'s override');
        console.log('PASS: with the pane closed the panel says how to get the game back, and Preview fills it again');

        // 6: the height, dragged and remembered, and the button closes it
        const dock = page.locator('.debugger-dock');
        const heightBefore = (await dock.boundingBox()).height;
        const splitter = page.locator('.debugger-dock').locator('xpath=preceding-sibling::div[@role="separator"][1]');
        const box = await splitter.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2, box.y - 100, { steps: 5 });
        await page.mouse.up();
        const heightAfter = (await dock.boundingBox()).height;
        if (Math.abs(heightAfter - heightBefore - 100) > 4) throw new Error(`Expected the panel 100px taller, went from ${heightBefore} to ${heightAfter}`);
        const stored = await page.evaluate(() => localStorage.getItem('questviva-debugger-height'));
        if (Math.abs(Number(stored) - heightAfter) > 4) throw new Error(`Expected the height remembered, got ${stored}`);
        await page.click('.preview-pane button[title="Debugger"]');
        await panel.waitFor({ state: 'detached', timeout: 10000 });
        console.log('PASS: the panel\'s height can be dragged and is remembered, and the button closes it');

        // 7: narrow window
        await page.setViewportSize({ width: 600, height: 900 });
        await page.locator('.preview-pane').waitFor({ timeout: 10000 }).catch(() => {});
        frame = await openPreview(page);
        await waitForStarted(frame);
        await page.click('.preview-pane button[title="Debugger"]');
        await frame.waitForSelector('#questVivaDebugger[open]', { timeout: 10000 });
        if (await panel.count()) throw new Error('The editor\'s panel opened on a narrow window');
        console.log('PASS: on a narrow window the pane\'s Debugger button opens the player\'s own Debugger');

        if (errors.length) throw new Error(`Errors: ${errors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
