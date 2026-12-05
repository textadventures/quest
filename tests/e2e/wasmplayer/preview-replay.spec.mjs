// A Preview's Replay to here (docs/preview-pane-and-replay.md, step 6), with this spec as the
// editor (as preview-restart-protocol.spec.mjs):
//   1. A replay reaches the same room and state, on a game with random numbers, a wait, and a
//      timer whose ticks came between commands, and marks nothing as changed.
//   2. The record carries on after a replay: a second replay works, and so does one after
//      playing on.
//   3. After an edit, the first step whose output differs is marked with a notice, and reported.
//   4. The same notice on the legacy UI.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const FILENAME = 'preview-replay-test.aslx';

test('preview-replay', async ({ baseURL }) => {
    test.setTimeout(240000);
    const browser = await chromium.launch();

    try {
        // One context, so the BroadcastChannel reaches between the pages.
        const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
        const editorPage = await context.newPage();
        await editorPage.goto(baseURL);

        // The stand-in editor, with the link id 'ed1'. It answers 'ready' and 'game-request' with
        // the fixture, its "Version one" replaced by window.__version.
        await editorPage.evaluate(async ({ url, filename }) => {
            const text = await (await fetch(url)).text();
            const bytesFor = (version) => new TextEncoder().encode(text.replace('Version one.', `Version ${version}.`));
            // Every Preview page here has the same handoff token in its URL (#3359).
            const bc = new BroadcastChannel('quest-preview:0123456789abcdef0123456789abcdef');
            window.__version = 'one';
            window.__readyCount = 0;
            bc.onmessage = ({ data }) => {
                if (data.type === 'ready') {
                    bc.postMessage({ type: 'game', editor: 'ed1', bytes: bytesFor(window.__version), filename });
                    window.__readyCount++;
                } else if (data.type === 'game-request') {
                    bc.postMessage({ type: 'game', editor: 'ed1', requestId: data.id, bytes: bytesFor(window.__version), filename });
                }
            };
        }, { url: `${baseURL}/e2e-fixtures/${FILENAME}`, filename: FILENAME });
        const setVersion = (version) => editorPage.evaluate((v) => { window.__version = v; }, version);

        async function openPreview(query = '') {
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', err => errors.push(err.message));
            page.on('console', msg => {
                if (msg.type() === 'error') errors.push(msg.text());
            });
            const readyBefore = await editorPage.evaluate(() => window.__readyCount);
            await page.goto(`${baseURL}/?source=editor&handoff=0123456789abcdef0123456789abcdef${query}`);
            await editorPage.waitForFunction((n) => window.__readyCount > n, readyBefore, { timeout: 30000 })
                .catch(() => { throw new Error("no 'ready' from the player"); });
            const outputSelector = '[data-qv-part="output"], #divOutput';
            const output = () => page.evaluate((sel) => document.querySelector(sel)?.textContent ?? '', outputSelector);
            const waitForOutput = async (text, what) => {
                try {
                    await page.waitForFunction(({ sel, t }) => document.querySelector(sel)?.textContent.includes(t),
                        { sel: outputSelector, t: text }, { timeout: 20000 });
                } catch {
                    throw new Error(`${what}: no "${text}" in the output: ${JSON.stringify(await output())}`);
                }
            };
            const commandInput = page.locator('#txtCommand:visible, qv-command-bar input:visible').first();
            const inputCount = () => page.evaluate(() => window.QuestVivaTest.replayState().steps.filter(s => !s.startsWith('tick:')).length);
            const send = async (command, expect) => {
                const before = await inputCount();
                await commandInput.fill(command);
                await commandInput.press('Enter');
                await page.waitForFunction((n) => window.QuestVivaTest.replayState().steps.filter(s => !s.startsWith('tick:')).length > n,
                    before, { timeout: 10000 });
                await page.evaluate(() => window.WebPlayer.whenTurnOver());
                await waitForOutput(expect, `"${command}"`);
            };
            const evaluate = (expression) => page.evaluate((e) => window.QuestVivaTest.evaluate(e), expression);
            const state = async () => ({
                room: await evaluate('game.pov.parent.name'),
                rolled: await evaluate('game.rolled'),
                rings: await evaluate('game.rings'),
            });
            const replayState = () => page.evaluate(() => window.QuestVivaTest.replayState());
            const notices = () => page.evaluate(() => [...document.querySelectorAll('.qv-replay-notice')].map(n => n.textContent));
            const replay = async () => {
                await page.locator('#cmdReplay').click();
                await page.waitForFunction(() => {
                    const s = window.QuestVivaTest.replayState();
                    return !s.replaying && s.canReplay;
                }, null, { timeout: 60000 });
            };
            await waitForOutput('The first room.', 'The game didn\'t start');
            return { page, errors, output, waitForOutput, send, state, replayState, notices, replay };
        }

        // ── v2 ──
        const preview = await openPreview();
        await preview.page.evaluate(() => { window.__marker = true; });
        if (!(await preview.page.locator('#cmdReplay').isDisabled())) throw new Error('Replay to here was enabled before any step');

        await preview.send('roll', 'You rolled');
        await preview.send('roll', 'You rolled');
        // A wait, ended by the player: a wait: step.
        await preview.page.locator('qv-command-bar input:visible').fill('ponder');
        await preview.page.locator('qv-command-bar input:visible').press('Enter');
        await preview.waitForOutput('You ponder.', '"ponder"');
        await preview.page.locator('.qv-continue').click();
        await preview.waitForOutput('An idea comes.', 'The wait didn\'t end');
        await preview.page.evaluate(() => window.WebPlayer.whenTurnOver());
        await preview.send('wind', 'You wind the clock.');
        // The bell rings twice on the real-time clock, between commands.
        await preview.waitForOutput('The bell rings (2).', 'The timer didn\'t ring');
        await preview.send('north', 'Version one.');
        await preview.send('look', 'Version one.');

        const played = await preview.state();
        if (played.room !== 'hall' || played.rings !== '2' || !(Number(played.rolled) > 0)) {
            throw new Error(`Unexpected state before replaying: ${JSON.stringify(played)}`);
        }
        const recorded = (await preview.replayState()).steps;
        if (!recorded.some(step => /^tick:\d+$/.test(step))) throw new Error(`No tick steps recorded: ${JSON.stringify(recorded)}`);
        if (!recorded.includes('wait:')) throw new Error(`No wait: step recorded: ${JSON.stringify(recorded)}`);
        const playedOutput = await preview.output();

        // 1: replay.
        await preview.replay();
        const replayed = await preview.state();
        if (JSON.stringify(replayed) !== JSON.stringify(played)) {
            throw new Error(`Replay reached ${JSON.stringify(replayed)}, not ${JSON.stringify(played)}`);
        }
        const afterReplay = await preview.replayState();
        if (afterReplay.changedStep !== null) {
            throw new Error(`An unedited replay marked step ${afterReplay.changedStep} (${recorded[afterReplay.changedStep]}) as changed`);
        }
        if ((await preview.notices()).length) throw new Error(`An unedited replay showed a notice: ${JSON.stringify(await preview.notices())}`);
        const replayedOutput = await preview.output();
        for (const text of ['You rolled ' + played.rolled + '.', 'An idea comes.', 'The bell rings (2).', 'Version one.']) {
            if (!replayedOutput.includes(text)) throw new Error(`No "${text}" in the replay's output: ${JSON.stringify(replayedOutput)}`);
        }
        if (!playedOutput.includes('You rolled ' + played.rolled + '.')) throw new Error('The roll wasn\'t in the played output');
        if (!(await preview.page.evaluate(() => window.__marker === true))) throw new Error('The Preview reloaded instead of replaying in place');
        console.log('PASS: replay reaches the same room and state, with random numbers and a timer');

        // 2: the record carries on. A second replay, then playing on and replaying again.
        if (JSON.stringify(afterReplay.steps) !== JSON.stringify(recorded)) {
            throw new Error(`The record after a replay is ${JSON.stringify(afterReplay.steps)}, not ${JSON.stringify(recorded)}`);
        }
        await preview.replay();
        if (JSON.stringify(await preview.state()) !== JSON.stringify(played)) throw new Error('A second replay didn\'t reach the same state');
        await preview.send('south', 'The first room.');
        await preview.replay();
        const playedOn = await preview.state();
        if (playedOn.room !== 'room' || playedOn.rolled !== played.rolled || playedOn.rings !== '2') {
            throw new Error(`A replay after playing on reached ${JSON.stringify(playedOn)}`);
        }
        if ((await preview.replayState()).changedStep !== null) throw new Error('A replay after playing on marked a change');
        console.log('PASS: the record carries on, so a second replay and one after playing on work');

        // 3: an edit to the hall's description. The first changed step is "north", which shows it.
        await setVersion('two');
        await preview.replay();
        const edited = await preview.replayState();
        const steps = edited.steps;
        if (edited.changedStep !== steps.indexOf('north')) {
            throw new Error(`Expected step ${steps.indexOf('north')} ("north") marked as changed, got ${edited.changedStep} (${steps[edited.changedStep]})`);
        }
        const editedNotices = await preview.notices();
        if (editedNotices.length !== 1 || !editedNotices[0].includes('“north”')) {
            throw new Error(`Expected one notice about "north", got ${JSON.stringify(editedNotices)}`);
        }
        const editedOutput = await preview.output();
        if (!editedOutput.includes('Version two.')) throw new Error('The replay didn\'t play the edited game');
        if (editedOutput.indexOf('Version two.') > editedOutput.indexOf(editedNotices[0])) {
            throw new Error('The notice isn\'t after the changed turn\'s output');
        }
        // Replayed again with no further edit, nothing is different from the last replay.
        await preview.replay();
        if ((await preview.replayState()).changedStep !== null) throw new Error('A replay after the edited replay marked a change');
        if (preview.errors.length) throw new Error(`Preview errors: ${JSON.stringify(preview.errors)}`);
        await preview.page.close();
        console.log('PASS: after an edit, the first changed turn is marked');

        // 4: legacy.
        await setVersion('one');
        const legacy = await openPreview('&ui=legacy');
        if (!(await legacy.page.locator('#divOutput').count())) throw new Error('?ui=legacy didn\'t give the legacy UI');
        await legacy.send('roll', 'You rolled');
        await legacy.send('north', 'Version one.');
        const legacyPlayed = await legacy.state();
        await setVersion('three');
        await legacy.replay();
        const legacyReplayed = await legacy.state();
        if (JSON.stringify(legacyReplayed) !== JSON.stringify(legacyPlayed)) {
            throw new Error(`Legacy replay reached ${JSON.stringify(legacyReplayed)}, not ${JSON.stringify(legacyPlayed)}`);
        }
        const legacyState = await legacy.replayState();
        if (legacyState.changedStep !== legacyState.steps.indexOf('north')) {
            throw new Error(`Legacy: expected "north" marked as changed, got ${legacyState.changedStep}`);
        }
        const legacyNotices = await legacy.notices();
        if (legacyNotices.length !== 1 || !legacyNotices[0].includes('“north”')) {
            throw new Error(`Legacy: expected one notice about "north", got ${JSON.stringify(legacyNotices)}`);
        }
        if (legacy.errors.length) throw new Error(`Legacy preview errors: ${JSON.stringify(legacy.errors)}`);
        console.log('PASS: the legacy UI marks the changed turn too');
    } finally {
        await browser.close();
    }
});
