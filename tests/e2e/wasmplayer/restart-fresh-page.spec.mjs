// A game with its own JavaScript restarts in a fresh page (wasm-player.js's restartInFreshPage), as
// its timers, listeners and top-level const, let and class can't be cleared from the old one:
//   1. After each restart its script runs again, and only the new run's timer and listener are
//      there, on both UIs. Nothing asks whether to leave the page.
//   2. Loading a save does the same, with the save's state.
//   3. A game from the file picker, which the page's address doesn't name, restarts too, and a
//      refresh afterwards goes back to the start screen.
//   4. A Preview, in a tab and in the editor's pane, restarts with the game as the editor has it
//      now, and Replay to here replays what was played.
//   5. A game without a script restarts in the same page, and so does one whose browser can't
//      store it.
//      So does one whose page can't be loaded again, and a Preview about to record a walkthrough.
//   6. In the pane, a restart that fails can be tried again, and a slow answer is waited for.
//   7. Nothing is left in the database.
//
// Requires the WasmPlayer dev server running locally:
//   node ../../src/WasmPlayer/dev-server.mjs
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const fixturesDir = join(import.meta.dirname, '..', 'fixtures');
const GAME = 'restart-fresh-page-test.aslx';
const gameText = readFileSync(join(fixturesDir, GAME), 'utf-8');
const scriptText = readFileSync(join(fixturesDir, 'restart-fresh-page-test.js'), 'utf-8');

const started = target => target.waitForFunction(() => window.testKeyPresses !== undefined
    && !document.getElementById('qv-start')
    && getComputedStyle(document.getElementById('qv-restarting')).display === 'none', null, { timeout: 60000 });
const evaluate = (target, expression) => target.evaluate(e => window.QuestVivaTest.evaluate(e), expression);
const commandInput = target => target.locator('#txtCommand:visible, qv-command-bar input:visible').first();
const send = async (target, command, expected) => {
    await commandInput(target).fill(command);
    await commandInput(target).press('Enter');
    await expect(target.locator('[data-qv-part="output"], #divOutput').first()).toContainText(expected);
    await target.evaluate(() => window.WebPlayer.whenTurnOver());
};

// Does something that restarts the game, and waits for it to start in a fresh page.
async function expectFreshPage(target, restart) {
    await target.evaluate(() => { window.testOldPage = true; });
    await restart();
    await expect(async () => expect(await target.evaluate(() => window.testOldPage ?? null)).toBeNull()).toPass({ timeout: 30000 });
    await started(target);
}

// One run of the script, whose timer is the only one calling the game.
async function expectOneRun(target) {
    const runs = await target.evaluate(async () => {
        const seen = new Set();
        const before = Number(await window.QuestVivaTest.evaluate('game.ticks'));
        const began = performance.now();
        while (performance.now() - began < 2000) {
            await new Promise(resolve => setTimeout(resolve, 50));
            seen.add(await window.QuestVivaTest.evaluate('game.lastrun'));
        }
        return { seen: [...seen].filter(Boolean).length, ticks: Number(await window.QuestVivaTest.evaluate('game.ticks')) - before };
    });
    expect(runs.seen).toBeLessThanOrEqual(2); // a save has the last one's too
    expect(runs.ticks).toBeGreaterThan(0);
    expect(runs.ticks).toBeLessThanOrEqual(9); // two timers would make 16
}

const storedRestarts = target => target.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('quest-restart', 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
    const count = await new Promise(resolve => {
        db.transaction('restarts').objectStore('restarts').count().onsuccess = e => resolve(e.target.result);
    });
    db.close();
    return count;
});

function watch(page) {
    const problems = [];
    page.on('pageerror', err => problems.push(err.message));
    page.on('dialog', dialog => { problems.push(`dialog: ${dialog.type()} ${dialog.message()}`); dialog.accept(); });
    return problems;
}

for (const ui of ['v2', 'legacy']) {
    test(`restart and load (${ui})`, async ({ page }) => {
        const problems = watch(page);
        await page.goto(`/?ui=${ui}&url=/e2e-fixtures/${GAME}`);
        await started(page);
        const title = await page.title();
        await send(page, 'coin', 'Coins: 1');
        await page.evaluate(() => GameSaver.save('One coin'));
        await send(page, 'coin', 'Coins: 2');

        for (let i = 0; i < 2; i++) {
            await expectFreshPage(page, () => page.evaluate(() => window.RestartGame()));
            expect(await evaluate(page, 'game.coins')).toBe('0');
            expect(await page.evaluate(() => window.testScriptStarts)).toBe(1);
            await expectOneRun(page);
            await page.evaluate(() => { window.testKeyPresses = 0; });
            await page.keyboard.press('Shift');
            expect(await page.evaluate(() => window.testKeyPresses)).toBe(1);
            await send(page, 'coin', 'Coins: 1');
        }
        expect(await page.title()).toBe(title);

        // From the Save dialog, as a player would
        await send(page, 'coin', 'Coins: 2');
        await send(page, 'coin', 'Coins: 3');
        await expectFreshPage(page, async () => {
            await page.evaluate(() => WebPlayer.onSaveClick());
            await page.locator('#qv-saves-list [data-slot]').first().click();
            await page.click('#qv-saves-confirm-yes');
        });
        expect(await evaluate(page, 'game.coins')).toBe('1');
        await expectOneRun(page);
        await send(page, 'coin', 'Coins: 2');

        expect(await storedRestarts(page)).toBe(0);
        expect(problems).toEqual([]);
    });
}

test('a picked file', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/');
    // The picked game brings no script file, so it comes from a full address.
    await page.route('**/picked-game.js', route => route.fulfill({ body: scriptText, contentType: 'text/javascript' }));
    await page.setInputFiles('#qv-file-input', {
        name: 'picked.aslx', mimeType: 'application/xml',
        buffer: Buffer.from(gameText.replace('restart-fresh-page-test.js', 'picked-game.js')),
    });
    await started(page);
    await send(page, 'coin', 'Coins: 1');
    await expectFreshPage(page, () => page.evaluate(() => window.RestartGame()));
    expect(await evaluate(page, 'game.coins')).toBe('0');
    await expectOneRun(page);

    expect(problems).toEqual([]);

    await page.reload();
    await expect(page.locator('#qv-file-btn')).toBeVisible();
    await expect(page.locator('#qv-restarting')).toBeHidden();
});

// A stand-in editor, as preview-replay.spec.mjs: it sends the game with "Version one" replaced by
// window.version.
async function standInEditor(editor) {
    await editor.evaluate(({ gameText, scriptText }) => {
        window.version = 'one';
        window.start = {};
        window.answerDelay = 0;
        // Not a file the dev server has, so it has to come from here.
        gameText = gameText.replace('restart-fresh-page-test.js', 'only-the-editor-has-this.js');
        const answer = (link, data) => {
            const game = extra => link.postMessage({ type: 'game', editor: 'ed1', filename: 'game.aslx',
                bytes: new TextEncoder().encode(window.version === 'broken' ? '<asl version="610"><nonsense' : gameText.replace('Version one', `Version ${window.version}`)), ...extra });
            if (data.type === 'ready') setTimeout(() => game(window.start), window.answerDelay);
            else if (data.type === 'game-request') game({ requestId: data.id });
            else if (data.type === 'resource-request') link.postMessage({ type: 'resource-response', id: data.id, dataUrl: `data:text/javascript;base64,${btoa(scriptText)}` });
            else if (data.type === 'state') window.lastState = data;
        };
        window.openTab = handoff => {
            const channel = new BroadcastChannel(`quest-preview:${handoff}`);
            channel.onmessage = ({ data }) => answer(channel, data);
        };
        window.openPane = () => {
            document.body.innerHTML = '<iframe id="pane" style="width:900px;height:700px" src="/?source=editor&embed=1"></iframe>';
            window.addEventListener('message', event => {
                if (event.data?.type !== 'ready') return;
                const { port1, port2 } = new MessageChannel();
                port1.onmessage = ({ data }) => answer(port1, data);
                window.port = port1;
                document.getElementById('pane').contentWindow.postMessage({ type: 'preview-port' }, '*', [port2]);
                answer(port1, { type: 'ready' });
            });
        };
    }, { gameText, scriptText });
}

const output = target => target.locator('[data-qv-part="output"], #divOutput').first();

test('a Preview in a tab', async ({ context }) => {
    const editor = await context.newPage();
    await editor.goto('/');
    await standInEditor(editor);
    const handoff = '0123456789abcdef0123456789abcdef';
    await editor.evaluate(h => window.openTab(h), handoff);
    const page = await context.newPage();
    const problems = watch(page);
    await page.goto(`/?source=editor&handoff=${handoff}`);
    await started(page);
    await send(page, 'coin', 'Coins: 1');

    await editor.evaluate(() => { window.version = 'two'; });
    await expectFreshPage(page, () => page.click('#cmdReplay'));
    await expect(output(page)).toContainText('Version two');
    await expect(output(page)).toContainText('Coins: 1');
    await page.waitForFunction(() => window.QuestVivaTest.replayState().canReplay, null, { timeout: 20000 });
    expect(await evaluate(page, 'game.coins')).toBe('1');
    await send(page, 'coin', 'Coins: 2');

    // An open Debugger opens again.
    await page.click('#cmdDebug');
    await expect(page.locator('#questVivaDebugger')).toBeVisible();
    await editor.evaluate(() => { window.version = 'three'; });
    await expectFreshPage(page, () => page.evaluate(() => document.getElementById('cmdRestart').click()));
    await expect(output(page)).toContainText('Version three');
    expect(await evaluate(page, 'game.coins')).toBe('0');
    await expect(page.locator('#questVivaDebugger')).toBeVisible();
    await expectOneRun(page);

    // The editor has gone: it restarts the game it has.
    await editor.close();
    await expectFreshPage(page, () => page.evaluate(() => document.getElementById('cmdRestart').click()));
    await expect(output(page)).toContainText('Version three');
    await expectOneRun(page); // with its script, which the page kept
    // and again, when it knows the editor has gone
    await expectFreshPage(page, () => page.evaluate(() => document.getElementById('cmdRestart').click()));
    await expectOneRun(page);
    expect(problems).toEqual([]);
});

test('Restart during a replay starts the game from the beginning', async ({ context }) => {
    const editor = await context.newPage();
    await editor.goto('/');
    await standInEditor(editor);
    const handoff = 'fedcba9876543210fedcba9876543210';
    await editor.evaluate(h => window.openTab(h), handoff);
    const page = await context.newPage();
    const problems = watch(page);
    // Once told to, restarts as soon as the fresh page is replaying, and counts the page's loads.
    await page.addInitScript(() => {
        sessionStorage.loads = Number(sessionStorage.loads ?? 0) + 1;
        const timer = setInterval(() => {
            if (!sessionStorage.restartReplay || sessionStorage.loads !== '2' || !document.getElementById('cmdReplay') || document.getElementById('qv-start')
                || !window.QuestVivaTest?.replayState().replaying) return;
            clearInterval(timer);
            delete sessionStorage.restartReplay;
            window.RestartGame();
        }, 1);
    });
    await page.goto(`/?source=editor&handoff=${handoff}`);
    await started(page);
    for (let i = 1; i <= 5; i++) await send(page, 'coin', `Coins: ${i}`);
    await page.evaluate(() => { sessionStorage.restartReplay = 'yes'; });
    await page.click('#cmdReplay');
    await expect(async () => expect(await page.evaluate(() => sessionStorage.loads)).toBe('3')).toPass({ timeout: 60000 });
    await started(page);
    await expectOneRun(page);
    expect(await evaluate(page, 'game.coins')).toBe('0');
    expect(problems).toEqual([]);
});

test('a Preview that Record started keeps recording', async ({ context }) => {
    const editor = await context.newPage();
    await editor.goto('/');
    await standInEditor(editor);
    const handoff = '00112233445566778899aabbccddeeff';
    await editor.evaluate(h => { window.start = { recordWalkthrough: 'walk' }; window.openTab(h); }, handoff);
    const page = await context.newPage();
    await page.addInitScript(() => { sessionStorage.loads = Number(sessionStorage.loads ?? 0) + 1; });
    await page.goto(`/?source=editor&handoff=${handoff}`);
    await started(page);
    // The walkthrough's own last step restarts the game, while it's still playing.
    await expect(page.locator('#qv-recording')).toContainText('Recording', { timeout: 30000 });
    await page.waitForTimeout(3000);
    await expect(page.locator('#qv-restarting')).toBeHidden({ timeout: 30000 });
    await expect(page.locator('#qv-recording')).toContainText('Recording');
    expect(await page.evaluate(() => sessionStorage.loads)).toBe('1');
});

test('a Preview in the pane', async ({ page }) => {
    const problems = watch(page);
    await page.goto('/');
    await standInEditor(page);
    await page.evaluate(() => window.openPane());
    const frame = await (await page.waitForSelector('#pane')).contentFrame();
    await started(frame);
    await send(frame, 'coin', 'Coins: 1');

    await page.evaluate(() => { window.version = 'two'; });
    await expectFreshPage(frame, () => page.evaluate(() => window.port.postMessage({ type: 'restart', editor: 'ed1' })));
    await expect(output(frame)).toContainText('Version two');
    await expectOneRun(frame);
    await send(frame, 'coin', 'Coins: 1');
    // The timer's ASLEvent calls are steps too, as well as the command.
    await page.waitForFunction(() => window.lastState?.steps > 1 && window.lastState.canReplay, null, { timeout: 20000 });

    await page.evaluate(() => { window.version = 'three'; });
    await expectFreshPage(frame, () => page.evaluate(() => window.port.postMessage({ type: 'replay', editor: 'ed1' })));
    await expect(output(frame)).toContainText('Version three');
    await expect(output(frame)).toContainText('Coins: 1');
    await page.waitForFunction(() => window.lastState?.steps > 1 && !window.lastState.replaying, null, { timeout: 20000 });
    expect(await evaluate(frame, 'game.coins')).toBe('1');

    // The author's edit stops the game loading: Replay to here fails, and works once it's fixed.
    const post = type => page.evaluate(t => window.port.postMessage({ type: t, editor: 'ed1' }), type);
    const failed = async () => {
        await page.waitForFunction(() => window.lastState?.failed, null, { timeout: 30000 });
        await expect(frame.locator('#qv-error')).toBeVisible();
        await expect(frame.locator('#qv-restarting')).toBeHidden();
    };
    await page.evaluate(() => { window.version = 'broken'; });
    await post('replay');
    await failed();
    expect(await page.evaluate(() => window.lastState.canReplay)).toBe(true);
    await page.evaluate(() => { window.version = 'four'; });
    await expectFreshPage(frame, () => post('replay'));
    await expect(output(frame)).toContainText('Version four');
    await expect(output(frame)).toContainText('Coins: 1');
    // and so does Restart
    await page.waitForFunction(() => window.lastState?.started && !window.lastState.replaying, null, { timeout: 20000 });
    await page.evaluate(() => { window.version = 'broken'; });
    await post('restart');
    await failed();
    await page.evaluate(() => { window.version = 'five'; });
    await expectFreshPage(frame, () => post('restart'));
    await expect(output(frame)).toContainText('Version five');
    expect(await evaluate(frame, 'game.coins')).toBe('0');

    // An editor with a big game takes a while to answer.
    await page.evaluate(() => { window.version = 'six'; window.answerDelay = 7000; });
    await expectFreshPage(frame, () => post('restart'));
    await expect(output(frame)).toContainText('Version six');
    await expectOneRun(frame);
    expect(problems).toEqual([]);
});

// Restarts, and waits for the game to have started again in the same page.
async function expectSamePage(page) {
    await page.evaluate(() => { window.testOldPage = true; window.RestartGame(); });
    await expect(page.locator('#qv-restarting')).toBeVisible();
    await expect(page.locator('#qv-restarting')).toBeHidden({ timeout: 30000 });
    expect(await page.evaluate(() => window.testOldPage)).toBe(true);
}

test('a game without a script restarts in the page', async ({ page }) => {
    await page.route(url => url.pathname.endsWith(`/e2e-fixtures/${GAME}`), route => route.fulfill({
        body: gameText.replace(/\s*<javascript .*\n/, '\n').replace('JS.scriptStarted ()', ''), contentType: 'text/xml',
    }));
    await page.goto(`/?url=/e2e-fixtures/${GAME}`);
    await page.waitForFunction(() => !document.getElementById('qv-start'), null, { timeout: 60000 });
    await send(page, 'coin', 'Coins: 1');
    await expectSamePage(page);
    expect(await evaluate(page, 'game.coins')).toBe('0');
});

test('a browser that stores nothing restarts in the page', async ({ page }) => {
    await page.addInitScript(() => {
        const open = IDBFactory.prototype.open;
        IDBFactory.prototype.open = function (name, ...rest) {
            if (name === 'quest-restart') throw new DOMException('blocked', 'SecurityError');
            return open.call(this, name, ...rest);
        };
    });
    await page.goto(`/?url=/e2e-fixtures/${GAME}`);
    await started(page);
    await send(page, 'coin', 'Coins: 1');
    await expectSamePage(page);
    expect(await evaluate(page, 'game.coins')).toBe('0');
});

test('a page that can\'t be loaded again restarts where it is', async ({ page, context }) => {
    await page.goto(`/?url=/e2e-fixtures/${GAME}`);
    await started(page);
    await send(page, 'coin', 'Coins: 1');
    await context.setOffline(true);
    await expectSamePage(page);
    expect(await evaluate(page, 'game.coins')).toBe('0');
    await context.setOffline(false);
    await expectFreshPage(page, () => page.evaluate(() => window.RestartGame()));
    await expectOneRun(page);
});
