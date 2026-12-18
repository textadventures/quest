// Issue #2335: in the Editor's play-test, a script error is followed by where it happened (the
// element, attribute and failing statement) and a "Show in editor" link, which selects that
// element in the Editor and highlights the attribute's control, as clicking a Check game problem
// does. A command calls a function that fails, so the error belongs to the function, not the
// command that called it; a line for the command follows it, with a Show in editor of its own.
//
// Requires both dev servers running (./dev.sh): AppShell on 5174 (proxies /player to WasmPlayer
// on 5175, so BroadcastChannel — same-origin only — works between the two tabs).
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openPreview } from '../lib/open-preview.mjs';

test('play-test-error-location', async ({ baseURL }) => {
    const baseUrl = baseURL;
    const browser = await chromium.launch();

    // CodeMirror doesn't take fill(): paste instead, as check-game.spec.mjs does.
    const selectAllKey = process.platform === 'darwin' ? 'Meta+A' : 'Control+A';
    const pasteKey = process.platform === 'darwin' ? 'Meta+V' : 'Control+V';

    try {
        const ctx = await browser.newContext({
            viewport: { width: 1280, height: 800 },
            permissions: ['clipboard-read', 'clipboard-write'],
        });
        const page = await ctx.newPage();
        page.on('pageerror', err => console.log('[pageerror]', err.message));

        await page.goto(`${baseUrl}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Play-test error ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Preview game"]', { timeout: 60000 });

        // --- Add a command that calls a broken function, in Raw XML code view ---
        await page.click('button[title="Raw XML code view"]');
        await page.waitForSelector('.cm-editor', { timeout: 5000 });
        const xml = await page.locator('.cm-content').first().innerText();
        const changed = xml.replace('</asl>', [
            '  <command name="explode">',
            '    <pattern>explode</pattern>',
            '    <script>Broken</script>',
            '  </command>',
            '  <function name="Broken">',
            '    x = 1',
            '    msg (nosuchthing.alias)',
            '  </function>',
            '</asl>',
        ].join('\n'));
        if (changed === xml) throw new Error('Could not find </asl> in the code view');
        await page.locator('.cm-editor .cm-content').first().click();
        await page.keyboard.press(selectAllKey);
        await page.evaluate(t => navigator.clipboard.writeText(t), changed);
        await page.keyboard.press(pasteKey);
        // The panel learns about edits when the editor loses focus.
        await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
        await page.waitForSelector('[data-testid="code-view-not-applied"]', { timeout: 5000 });

        // --- Play-test it, and run the command ---
        // Preview applies the pending edits first, then opens the player (clicking it straight
        // after Apply can land while the game is still reloading, and do nothing).
        const preview = await openPreview(page);
        // Preview keeps the code view open: close it, so Show in editor can show the properties.
        await page.click('button:has-text("Cancel")');
        await page.waitForSelector('.cm-editor', { state: 'detached', timeout: 5000 });
        const input = preview.locator('qv-command-bar input, #txtCommand').first();
        await input.waitFor({ state: 'visible', timeout: 30000 });
        await input.fill('explode');
        await input.press('Enter');

        const location = preview.locator('.qv-error-location').first();
        await location.waitFor({ timeout: 15000 });
        const text = (await location.innerText()).replace(/\s+/g, ' ');
        // Then a line for the command that called it (#3477), with a Show in editor of its own
        for (const part of ['Broken › script', 'msg (nosuchthing.alias)', 'Show in editor', 'called from explode › script']) {
            if (!text.includes(part)) throw new Error(`Expected the error's location to include "${part}", got "${text}"`);
        }
        console.log('PASS: the play-test says the error is in Broken › script, at the failing statement');

        // --- Show in editor selects the function and highlights its script ---
        // The first link is the failing statement's; the next is the caller's
        await location.locator('a.qv-show-in-editor').first().click();
        await page.locator('.control-highlight').first().waitFor({ timeout: 10000 });
        const nameValue = await page.locator('label').filter({ hasText: /^Name:/ })
            .locator('xpath=(.//input | following::input)[1]').inputValue();
        if (nameValue !== 'Broken') throw new Error(`Expected the Broken function to be shown, got "${nameValue}"`);
        console.log('PASS: Show in editor selects the function and highlights its script');

        await page.click('.preview-pane button[title="Close the Preview"]');
    } finally {
        await browser.close();
    }
});
