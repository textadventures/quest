// Saving, loading and restarting a QV7 game in the browser, through the host's own Saves
// dialog and IndexedDB slots, as for a 6.x game (docs/qv7/README.md, Engine in TypeScript).
//
// Plays the two-keys example (src/qv7/examples/two-keys), which the dev server packages as
// /qv7-examples/two-keys.qvg. Saves at the prompt and again with the parser's question open,
// reloads the page, continues from the mid-question save and answers the question, undoes,
// loads the other save from the dialog, and starts again from the beginning. The parser's
// question is an attribute, not a waiting script, so the save holds it like any other state.
//
// Run against the WasmPlayer dev server:
//   node src/WasmPlayer/dev-server.mjs
//   (cd tests/e2e && npx playwright test --project=wasmplayer qv7-save-load)
import { test } from '@playwright/test';
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const QUESTION = 'Which do you mean, the red key or the blue key?';

test('qv7-save-load', async ({ baseURL }) => {
    const browser = await chromium.launch();
    const context = await browser.newContext();
    const page = await context.newPage();
    const pageErrors = [];
    const framework = [];
    page.on('pageerror', err => pageErrors.push(err.message));
    page.on('request', r => { if (r.url().includes('/_framework/')) framework.push(r.url()); });

    const output = () => page.locator('qv-output').innerText();
    const evaluate = (expression) => page.evaluate((e) => window.QuestVivaTest.session.game.evaluate(e), expression);
    const input = page.locator('qv-command-bar input:visible').first();

    async function send(command) {
        await page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 10000 });
        await input.fill(command);
        await input.press('Enter');
        await page.waitForFunction(() => window.canSendCommand === true, null, { timeout: 10000 });
    }

    async function saveAs(name) {
        // Through the Save button, as a player does: it starts disabled until the engine says a
        // turn is over, so this checks a QV7 session says so too.
        await page.locator('#cmdSave:enabled').click({ timeout: 5000 });
        await page.locator('#qv-saves[open]').waitFor({ timeout: 5000 });
        const before = await page.locator('#qv-saves-list [data-row-slot]').count();
        await page.fill('#qv-saves-name-input', name);
        await page.press('#qv-saves-name-input', 'Enter');
        await page.waitForFunction(n => document.querySelectorAll('#qv-saves-list [data-row-slot]').length === n, before + 1, { timeout: 5000 });
        await page.click('#qv-saves-close');
    }

    async function waitForGame() {
        await page.waitForFunction(() => window.QuestVivaTest?.engine === 'qv' && !document.getElementById('qv-start')
            && !document.querySelector('#qv-saves[open]') && window.canSendCommand === true, null, { timeout: 30000 });
    }

    try {
        await page.goto(`${baseURL}/?url=/qv7-examples/two-keys.qvg`);
        await waitForGame();

        // ── Save at the prompt, then again with the parser's question open ──────────────
        await send('take red key');
        await saveAs('At the prompt');
        // Examining the door first means neither key is IT, so X KEY asks.
        await send('x door');
        await send('x key');
        if (!(await output()).trimEnd().endsWith(QUESTION)) throw new Error(`X KEY didn't ask which key:\n${await output()}`);
        await saveAs('Mid-question');

        // Copy for a bug report has the engine's seed and game ID, and the commands so far.
        const report = await page.evaluate(() => buildBugReport());
        const { seed, gameId } = await page.evaluate(() => ({ seed: window.QuestVivaTest.session.seed, gameId: window.QuestVivaTest.session.gameId }));
        for (const line of [`Game ID: ${gameId}`, `Random seed: ${seed}`, 'take red key\nx door\nx key']) {
            if (!report.includes(line)) throw new Error(`the bug report doesn't have "${line}":\n${report}`);
        }

        // ── Reload, and continue from the mid-question save ──────────────────────────────
        await page.reload();
        await page.locator('#qv-saves[open][data-mode="boot"]').waitFor({ timeout: 30000 });
        const detail = await page.locator('#qv-saves-continue-detail').textContent();
        if (!detail.startsWith('Mid-question')) throw new Error(`Continue should offer the newest save, "Mid-question", but says "${detail}"`);
        await page.click('#qv-saves-continue');
        await waitForGame();
        if (!(await output()).trimEnd().endsWith(QUESTION)) throw new Error(`the save's transcript, ending with the question, wasn't shown:\n${await output()}`);
        if (await evaluate('player.parserquestion != null') !== true) throw new Error('the question isn\'t open after loading');

        // The answer is taken: the question was saved as state, and the turn runs.
        await send('blue');
        let text = await output();
        if (!text.trimEnd().endsWith('A small key, painted blue.')) throw new Error(`the answer wasn't taken:\n${text}`);
        if (await evaluate('red_key.parent == player and player.parserquestion == null') !== true) {
            throw new Error('after the answer, the red key should still be held (from before the save) and no question open');
        }

        // Undo works after loading: it takes back the answer, and the question is open again.
        await send('undo');
        text = await output();
        if (!text.trimEnd().endsWith('Undo: blue')) throw new Error(`UNDO didn't say what it undid:\n${text}`);
        if (await evaluate('player.parserquestion != null') !== true) throw new Error('undoing the answer should open the question again');

        // ── Load the other save from the dialog ──────────────────────────────────────────
        await page.evaluate(() => openSavesDialog('manage'));
        await page.locator('#qv-saves[open]').waitFor({ timeout: 5000 });
        const slot = await page.$$eval('#qv-saves-list [data-row-slot]', rows =>
            rows.find(r => r.querySelector('.qv-save-title')?.textContent === 'At the prompt')?.dataset.rowSlot);
        if (slot === undefined) throw new Error('the "At the prompt" save isn\'t in the list');
        await page.locator(`#qv-saves-list [data-row-slot="${slot}"] [data-slot]`).click();
        // Having played since loading, Load asks first.
        await page.click('#qv-saves-confirm-yes');
        await waitForGame();
        text = await output();
        if (text.includes(QUESTION) || !text.trimEnd().endsWith('You pick it up.')) throw new Error(`the earlier save's transcript wasn't shown:\n${text}`);
        if (await evaluate('red_key.parent == player and player.parserquestion == null') !== true) throw new Error('the earlier save\'s state wasn\'t loaded');

        // ── Save to a file, and load it back: a .qvsave ──────────────────────────────────
        await page.evaluate(() => openSavesDialog('manage'));
        await page.locator('#qv-saves[open]').waitFor({ timeout: 5000 });
        const [download] = await Promise.all([page.waitForEvent('download'), page.click('#qv-saves-download')]);
        if (!download.suggestedFilename().endsWith('.qvsave')) throw new Error(`a save file should be a .qvsave, not "${download.suggestedFilename()}"`);
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qvsave-'));
        const savePath = path.join(dir, download.suggestedFilename());
        await download.saveAs(savePath);
        const save = JSON.parse(fs.readFileSync(savePath, 'utf8'));
        if (save.format !== 'qvsave' || save.game.title !== 'Two Keys' || save.question !== false) {
            throw new Error(`unexpected save file: ${JSON.stringify({ format: save.format, game: save.game, question: save.question })}`);
        }
        await page.click('#qv-saves-close');

        await send('drop red key');
        await page.evaluate(() => openSavesDialog('manage'));
        await page.locator('#qv-saves[open]').waitFor({ timeout: 5000 });
        await page.setInputFiles('#qv-saves-file-input', savePath);
        await waitForGame();
        if (await evaluate('red_key.parent == player') !== true) throw new Error('loading the .qvsave didn\'t bring back the held red key');

        // A save for another game is refused, and the dialog stays open to say why.
        const otherPath = path.join(dir, 'other.qvsave');
        fs.writeFileSync(otherPath, JSON.stringify({ ...save, game: { ...save.game, id: 'another-game', title: 'Another Game' } }));
        await page.evaluate(() => openSavesDialog('manage'));
        await page.locator('#qv-saves[open]').waitFor({ timeout: 5000 });
        await page.setInputFiles('#qv-saves-file-input', otherPath);
        await page.waitForFunction(() => document.getElementById('qv-saves-error')?.style.display === 'block', null, { timeout: 5000 });
        const error = await page.locator('#qv-saves-error').textContent();
        if (error !== 'That save is for a different game (Another Game).') throw new Error(`unexpected refusal: "${error}"`);
        if (!(await page.locator('#qv-saves[open]').isVisible())) throw new Error('the Saves dialog closed although the save wasn\'t loaded');
        await page.click('#qv-saves-close');

        // ── Start from the beginning: nothing of the earlier game is left ────────────────
        const before = await page.evaluate(() => window.QuestVivaTest.session);
        await page.evaluate(() => openSavesDialog('manage'));
        await page.locator('#qv-saves[open]').waitFor({ timeout: 5000 });
        await page.click('#qv-saves-restart');
        if (await page.locator('#qv-saves-confirm-yes').count()) await page.click('#qv-saves-confirm-yes');
        await waitForGame();
        text = await output();
        if (text.includes('pick it up') || text.includes(QUESTION)) throw new Error(`the earlier game's transcript is still showing:\n${text}`);
        if (!text.includes('A bare hall. A door leads north.')) throw new Error(`the game didn't start again:\n${text}`);
        if (await evaluate('red_key.parent == hall and player.turns == 0') !== true) throw new Error('the restarted game has state from the earlier one');
        if (await page.evaluate((old) => window.QuestVivaTest.session === old, before)) throw new Error('restarting kept the same engine session');
        await send('undo');
        if (!(await output()).trimEnd().endsWith('Nothing to undo!')) throw new Error('the restarted game still has the earlier game\'s undo history');

        if (framework.length) throw new Error(`a QV7 game downloaded .NET runtime files: ${framework.slice(0, 3).join(', ')}`);
        if (pageErrors.length) throw new Error(`page errors: ${pageErrors.join('; ')}`);
    } finally {
        await browser.close();
    }
});
