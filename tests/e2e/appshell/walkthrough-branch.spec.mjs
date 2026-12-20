// Branch from here (#3320, part 3): a button on a walkthrough's step splits the walkthrough after
// that step. The steps after it move into a new sub-walkthrough, with their recorded output and the
// walkthrough's own sub-walkthroughs, and a second, empty sub-walkthrough is the new branch.
//   1. A walkthrough's Play output is accepted, then it branches after its first step: the editor
//      selects the empty new branch, and the game has the tree it should.
//   2. The walkthrough and the moved steps both Play with every step's output the same as their
//      recorded output, which was split at the same step.
//   3. One Undo puts the game back as it was.
//   4. The last step has no Branch from here.
//   5. A walkthrough that's recording can't branch.
//
// Requires both dev servers running (./dev.sh): AppShell on 5174, proxying /player to WasmPlayer.
import { test } from '@playwright/test';
import { chromium } from '../lib/tracked-chromium.mjs';
import { openPreview } from '../lib/open-preview.mjs';

test('walkthrough-branch', async ({ baseURL }) => {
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
        await page.fill('input[placeholder="Game name"]', `Walkthrough Branch Test ${Date.now()}`);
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
        // The game's text in Code View, closed again after
        const gameXml = async () => {
            const xml = await readXml();
            await closeCodeView();
            return xml;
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
            const pane = await openPreview(page);
            await page.getByText(/Applying changes/).waitFor({ state: 'detached', timeout: 30000 });
            await pane.waitForSelector('qv-command-bar input', { state: 'visible', timeout: 60000 });
            await closeCodeView();
            // Closed, so a walkthrough's Play starts afresh rather than in a frame still restarting
            await page.click('.preview-pane button[title="Close the Preview"]');
            await page.waitForSelector('.preview-pane', { state: 'detached' });
        };

        // A walkthrough "route" with three steps and a sub-walkthrough "ending", seeded so a moved
        // step plays with the same random numbers
        const xml = await readXml();
        if (!xml.includes('<object name="room">') || !xml.includes('</asl>')) throw new Error(`Unexpected new game XML: ${xml}`);
        await pasteGame(xml
            .replace('<object name="room">', '<object name="room">\n<description>A plain room.</description>')
            .replace('</asl>', [
                '<walkthrough name="route">',
                '<seed type="int">5</seed>',
                '<steps type="simplestringlist">',
                'look',
                'x me',
                'i',
                '</steps>',
                '<walkthrough name="ending">',
                '<steps type="simplestringlist">',
                'wait',
                '</steps>',
                '</walkthrough>',
                '</walkthrough>',
                '</asl>',
            ].join('\n')));

        const tree = page.locator('.overflow-y-auto.p-1.text-xs');
        // Expands a tree branch (as add-library-overwrite.spec.mjs does), so its children show
        const expandBranch = async (value) => {
            const content = page.locator(`[data-value="${value}"][data-part="branch-content"]`);
            for (let i = 0; i < 4; i++) {
                if (await content.isVisible()) return;
                await page
                    .locator(`[data-value="${value}"][data-part="branch-control"] [data-tree-toggle="expand"], [data-value="${value}"][data-part="branch-control"] [data-tree-toggle="collapse"]`)
                    .first()
                    .click();
                await page.waitForTimeout(200);
            }
            throw new Error(`Failed to expand tree branch "${value}"`);
        };
        // Selects a walkthrough, expanding the branches above it in the tree
        const openWalkthrough = async (name, parents = []) => {
            for (const branch of ['_advanced', '_walkthrough', ...parents]) await expandBranch(branch);
            await tree.locator(`[data-value="${name}"][data-part="item"], [data-value="${name}"][data-part="branch-control"]`).first().click({ timeout: 10000 });
        };
        await openWalkthrough('route');
        await page.getByText('x me', { exact: true }).first().waitFor({ state: 'visible', timeout: 5000 });

        const play = page.locator('button[title="Play the game and run these steps"]:not([disabled])');
        const panel = page.locator('[data-walkthrough-output]');
        const accept = panel.getByRole('button', { name: 'Accept new output', exact: true });
        const playSelected = async () => {
            await play.waitFor({ state: 'visible', timeout: 5000 });
            const frame = await openPreview(page, { clickPreview: () => play.click() });
            // Play clears the last result (playWalkthrough), so the panel shows only once this
            // Play has reported. It gets the whole time the game takes to boot and Play: the
            // banner is hidden in the frame's markup until the walkthrough starts, so waiting
            // for it to be hidden first would pass at once.
            await panel.waitFor({ state: 'visible', timeout: 60000 })
                .catch(() => { throw new Error(`The walkthrough's list shows nothing about its output after Play. Console: ${consoleLines.slice(-10).join('\n')}`); });
            await frame.waitForFunction(() => document.getElementById('qv-recording')?.classList.contains('hidden'), null, { timeout: 10000 });
            const text = await panel.innerText();
            await page.click('.preview-pane button[title="Close the Preview"]');
            await page.waitForSelector('.preview-pane', { state: 'detached' });
            return text;
        };

        // 1: keep route's output, then branch after "look"
        await playSelected();
        await accept.click();
        await panel.waitFor({ state: 'detached', timeout: 5000 });
        const before = await gameXml();
        if (!before.includes('<recordedoutput type="stringlist">')) throw new Error('Accept didn\'t keep the output');

        const branchButtons = page.locator('button[data-branch-step]');
        // 4: one for each step but the last
        if (await branchButtons.count() !== 2) throw new Error(`Expected Branch from here on 2 of the 3 steps, found ${await branchButtons.count()}`);
        if (await branchButtons.first().getAttribute('aria-label') !== 'Branch from here') throw new Error('The branch button has the wrong label');
        console.log('PASS: Branch from here is on every step but the last');

        await branchButtons.first().click();
        await tree.locator('[data-value="route_2"]').first().waitFor({ state: 'attached', timeout: 5000 });
        await tree.locator('[data-value="route_1"]').first().waitFor({ state: 'attached', timeout: 5000 });
        // The new branch is selected, with no steps, ready to Record into
        await page.locator('button[title^="Play the game"][disabled]').waitFor({ state: 'visible', timeout: 5000 })
            .catch(() => { throw new Error('The new, empty branch isn\'t selected after branching'); });
        if (await page.locator('button[data-branch-step]').count() !== 0) throw new Error('The empty branch has steps');

        const branched = await gameXml();
        const element = (name) => {
            const start = branched.indexOf(`<walkthrough name="${name}">`);
            if (start < 0) throw new Error(`The game has no walkthrough ${name}: ${branched.slice(branched.indexOf('<walkthrough'))}`);
            return branched.slice(start);
        };
        const route = element('route');
        const moved = element('route_1');
        // route_1 is inside route, ending inside route_1, and route_2 inside route after route_1
        if (!(route.indexOf('route_1') < route.indexOf('ending') && route.indexOf('ending') < route.indexOf('route_2'))) {
            throw new Error(`The walkthroughs aren't nested as they should be: ${route}`);
        }
        const routeOwn = route.slice(0, route.indexOf('<walkthrough name="route_1">'));
        if (!routeOwn.includes('look') || routeOwn.includes('x me')) throw new Error(`route kept the wrong steps: ${routeOwn}`);
        const movedOwn = moved.slice(0, moved.indexOf('<walkthrough name="ending">'));
        if (!movedOwn.includes('x me') || !movedOwn.includes('<recordedoutput') || movedOwn.includes('A plain room.')) {
            throw new Error(`route_1 didn't get the steps after "look" with their output: ${movedOwn}`);
        }
        if (movedOwn.includes('<seed')) throw new Error(`route_1 has a seed of its own: ${movedOwn}`);
        console.log('PASS: branching splits the steps and recorded output, and moves the sub-walkthrough');

        // 2: both still match their recorded output
        await openWalkthrough('route_1', ['route']);
        const movedPlay = await playSelected();
        if (!movedPlay.includes('Every step’s output is the same')) throw new Error(`Play of the moved steps said: ${movedPlay}`);
        await openWalkthrough('route');
        const routePlay = await playSelected();
        if (!routePlay.includes('Every step’s output is the same')) throw new Error(`Play of the walkthrough said: ${routePlay}`);
        console.log('PASS: the walkthrough and the moved steps Play with the output they recorded');

        // 3: one Undo
        await page.locator('button[aria-label="Undo"]').click();
        await tree.locator('[data-value="route_1"]').first().waitFor({ state: 'detached', timeout: 5000 })
            .catch(() => { throw new Error('Undo left route_1'); });
        const undone = await gameXml();
        if (undone !== before) throw new Error(`One Undo didn't put the game back:\n${undone.slice(undone.indexOf('<walkthrough'))}`);
        console.log('PASS: one Undo puts the game back');

        // 5: not while the walkthrough is recording, as Stop appends the recorded steps to its own
        const recording = await openPreview(page, { clickPreview: () => page.locator('button[title^="Play the game — replaying these steps first"]').click() });
        await recording.waitForSelector('qv-command-bar input', { state: 'visible', timeout: 60000 });
        await page.locator('button[data-branch-step][disabled]').first().waitFor({ state: 'visible', timeout: 10000 })
            .catch(() => { throw new Error('Branch from here is offered while the walkthrough is recording'); });
        await page.click('.preview-pane button[title="Close the Preview"]');
        await page.waitForSelector('.preview-pane', { state: 'detached' });
        await page.locator('button[data-branch-step]:not([disabled])').first().waitFor({ state: 'visible', timeout: 5000 })
            .catch(() => { throw new Error('Branch from here stays off after the recording Preview closed'); });
        console.log('PASS: Branch from here is off while the walkthrough is recording');

        if (errors.length) throw new Error(`Errors: ${errors.join('\n')}`);
        console.log('PASS: all checks passed');
    } catch (err) {
        console.error('FAIL:', err.message);
        throw err;
    } finally {
        await browser.close();
    }
});
