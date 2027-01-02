// A walkthrough remembers its output (#3320, part 2): its Play compares each step's output with the
// output of the run the author last accepted, and the walkthrough's list of steps shows the first
// that changed, with a button to accept the new output.
//   1. A walkthrough with no recorded output offers to keep its Play's output, which Accept saves
//      in the game file.
//   2. Its next Play says every step's output is the same.
//   3. After an edit that changes what a step prints, Play marks that step, in the list and in the
//      Preview's output, and Accept keeps the new output.
//
// Requires both dev servers running (./dev.sh): AppShell on 5174, proxying /player to WasmPlayer.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openPreview } from '../lib/open-preview.mjs';

test('walkthrough-output', async ({ baseURL }) => {
    test.setTimeout(180000);
    const browser = await chromium.launch();

    // Paste rather than fill()/type(): see code-view.spec.mjs for why neither works on CodeMirror.
    const selectAllKey = process.platform === 'darwin' ? 'Meta+A' : 'Control+A';
    const pasteKey = process.platform === 'darwin' ? 'Meta+V' : 'Control+V';

    try {
        const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
        await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', err => errors.push(`[editor] ${err.message}`));
        const consoleLines = [];
        page.on('console', msg => consoleLines.push(`[${msg.type()}] ${msg.text()}`));

        await page.goto(`${baseURL}/open`);
        await page.click('button:has-text("New game")', { timeout: 30000 });
        await page.fill('input[placeholder="Game name"]', `Walkthrough Output Test ${Date.now()}`);
        await page.waitForSelector('text=Text adventure', { timeout: 10000 });
        await page.click('[role="dialog"] button:has-text("Create")');
        await page.waitForSelector('button[title="Preview game"]', { timeout: 30000 });

        const codeViewButton = 'button[title="Raw XML code view"]';
        const codeViewOpen = async () => await page.locator('.cm-editor').count() > 0;
        const readXml = async () => {
            if (!await codeViewOpen()) await page.click(codeViewButton);
            await page.waitForSelector('.cm-editor', { timeout: 5000 });
            return page.locator('.cm-content').first().innerText();
        };
        const closeCodeView = async () => {
            if (await codeViewOpen()) await page.click(codeViewButton);
            await page.waitForSelector('.cm-editor', { state: 'detached', timeout: 5000 });
        };
        // Pastes the game into Code View, and applies it with Preview, which applies Code View's edits
        const pasteGame = async (xml) => {
            await readXml();
            const cm = page.locator('.cm-editor .cm-content').first();
            await cm.click();
            await page.keyboard.press(selectAllKey);
            await page.evaluate(t => navigator.clipboard.writeText(t), xml);
            await page.keyboard.press(pasteKey);
            await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
            await page.waitForSelector('[data-testid="code-view-not-applied"]', { timeout: 5000 });
            // From a closed pane, so the game it waits for is the one this Preview starts
            if (await page.locator('.preview-pane').count() > 0) {
                await page.click('.preview-pane button[title="Close the Preview"]');
                await page.waitForSelector('.preview-pane', { state: 'detached' });
            }
            const pane = await openPreview(page);
            // The editor loads the game again with the edit
            await page.getByText(/Applying changes/).waitFor({ state: 'detached', timeout: 30000 });
            await pane.waitForSelector('qv-command-bar input', { state: 'visible', timeout: 60000 });
            await closeCodeView();
            // Closed, so a walkthrough's Play starts afresh rather than in a frame still restarting
            await page.click('.preview-pane button[title="Close the Preview"]');
            await page.waitForSelector('.preview-pane', { state: 'detached' });
        };

        const xml = await readXml();
        if (!xml.includes('<object name="room">') || !xml.includes('</asl>')) throw new Error(`Unexpected new game XML: ${xml}`);
        await pasteGame(xml.replace('<object name="room">', '<object name="room">\n<description>A plain room.</description>'));

        const tree = page.locator('.overflow-y-auto.p-1.text-xs');
        await tree.getByText('Advanced', { exact: true }).click();
        await page.getByRole('button', { name: '+ Add Walkthrough', exact: true }).click();
        await page.fill('#element-name', 'route');
        await page.getByRole('button', { name: 'Add Walkthrough', exact: true }).click();
        const route = tree.getByText('route', { exact: true });
        await route.waitFor({ state: 'visible', timeout: 5000 });
        const stepInput = page.locator('input[data-staging]').last();
        for (const step of ['look', 'x me']) {
            await stepInput.fill(step);
            await stepInput.press('Enter');
            await page.getByText(step, { exact: true }).first().waitFor({ state: 'visible', timeout: 5000 });
        }
        const play = page.locator('button[title="Play the game and run these steps"]:not([disabled])');
        await play.waitFor({ state: 'visible', timeout: 5000 });

        const panel = page.locator('[data-walkthrough-output]');
        const accept = panel.getByRole('button', { name: 'Accept new output', exact: true });
        // Plays the walkthrough, and returns its Preview frame once the editor shows how its output compared
        const playRoute = async () => {
            const frame = await openPreview(page, { clickPreview: () => play.click() });
            // Play clears the last result (playWalkthrough), so the panel shows only once this
            // Play has reported. It gets the whole time the game takes to boot and Play: the
            // banner is hidden in the frame's markup until the walkthrough starts, so waiting
            // for it to be hidden first would pass at once.
            await panel.waitFor({ state: 'visible', timeout: 60000 })
                .catch(() => { throw new Error(`The walkthrough's list shows nothing about its output after Play. Console: ${consoleLines.slice(-10).join('\n')}`); });
            await frame.waitForFunction(() => document.getElementById('qv-recording')?.classList.contains('hidden'), null, { timeout: 10000 });
            return frame;
        };

        // 1: no recorded output yet
        await playRoute();
        const first = await panel.innerText();
        if (!first.includes('no recorded output')) throw new Error(`Play of a walkthrough with no recorded output said: ${first}`);
        await accept.click();
        await panel.waitFor({ state: 'detached', timeout: 5000 })
            .catch(() => { throw new Error('Accept left the result showing'); });
        const kept = await readXml();
        await closeCodeView();
        if (!kept.includes('<recordedoutput type="stringlist">') || !kept.includes('A plain room.</value>') && !kept.includes('A plain room.]]>')) {
            throw new Error(`Accept didn't keep the output in the game: ${kept.slice(kept.indexOf('<walkthrough'))}`);
        }
        console.log('PASS: Accept keeps a Play\'s output in the game file');

        // 2: the same output
        await playRoute();
        const same = await panel.innerText();
        if (!same.includes('Every step’s output is the same')) throw new Error(`Play with the recorded output said: ${same}`);
        if (await accept.count() > 0) throw new Error('Accept is offered when nothing changed');
        console.log('PASS: Play says when every step\'s output is the same');

        // 3: an edit changes what look prints
        const before = await readXml();
        if (!before.includes('<description>A plain room.</description>')) throw new Error(`The room's description isn't in Code View: ${before}`);
        await pasteGame(before.replace('<description>A plain room.</description>', '<description>A grand room.</description>'));
        if (!await route.isVisible()) await tree.getByText('Advanced', { exact: true }).click();
        await route.click({ timeout: 10000 });
        const changedFrame = await playRoute();
        const changed = await panel.innerText();
        if (!changed.includes('The output of step 1, “look”, is different')) throw new Error(`Play after the edit said: ${changed}`);
        await panel.getByText('Compare the output').click();
        const recorded = await panel.locator('[data-output-recorded]').innerText();
        const now = await panel.locator('[data-output-now]').innerText();
        if (!recorded.includes('A plain room.') || !now.includes('A grand room.')) throw new Error(`The comparison shows recorded "${recorded}", now "${now}"`);
        const marked = await page.locator('[data-output-changed]').innerText();
        if (!marked.includes('look')) throw new Error(`The marked step isn't "look": ${marked}`);
        const notice = await changedFrame.locator('.qv-replay-notice').last().innerText().catch(() => '');
        if (!notice.includes('Changed: the output for step 1 of the walkthrough “route”')) throw new Error(`The Preview's notice says: ${notice}`);
        console.log('PASS: Play marks the step whose output changed, in the list and in the Preview');

        await accept.click();
        await panel.waitFor({ state: 'detached', timeout: 5000 });
        await playRoute();
        const accepted = await panel.innerText();
        if (!accepted.includes('Every step’s output is the same')) throw new Error(`Play after accepting the new output said: ${accepted}`);
        console.log('PASS: the accepted output is what the next Play compares with');

        if (errors.length) throw new Error(`Errors: ${errors.join('\n')}`);
        console.log('PASS: all checks passed');
    } catch (err) {
        console.error('FAIL:', err.message);
        throw err;
    } finally {
        await browser.close();
    }
});
