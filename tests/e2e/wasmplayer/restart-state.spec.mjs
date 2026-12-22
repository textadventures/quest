// Restarting in the same page leaves nothing of the last game behind in the player UI (#3504).
// Legacy keeps its state in globals (playercore.js), which outlive the markup a restart replaces:
//
// - A transcript went on recording, although the restarted game has it off.
// - Restarting during a wait lost the first command typed afterwards.
// - Restarting a finished game lost the command bar for good at the next pause.
// - A pause's timer from before the restart ended a pause in the new game early.
// - A sound the turn was waiting for played on, and ended a wait in the new game when it finished.
// - Restarting with a menu or question dialog open (games before 600, so legacy only) lost every
//   command typed afterwards.
//
// The rest play fixtures/restart-state-test.aslx on both UIs.
//
// Requires the WasmPlayer dev server running locally:
//   node src/WasmPlayer/dev-server.mjs
import { test } from '@playwright/test';
import { chromium } from 'playwright';

const uis = {
    v2: { input: 'qv-command-bar input', output: 'qv-output' },
    legacy: { input: '#txtCommand', output: '#divOutput' },
};

// Commands that leave the UI waiting, or the game over, and what they print first.
const states = {
    finishit: 'All over.',
    waitit: 'Waiting now.',
    pauseit: 'Pausing now.',
    menuit: 'Menu now.',
    askit: 'Asking now.',
};

const playOn = {};

for (const [ui, sel] of Object.entries(uis)) {
    async function play(baseURL, body, fixture = 'restart-state-test') {
        const browser = await chromium.launch();
        try {
            const page = await browser.newPage();
            const errors = [];
            page.on('pageerror', (err) => errors.push(String(err)));
            page.on('console', (msg) => {
                if (msg.type() === 'error') errors.push(msg.text());
            });
            const game = {
                page,
                printed: (text) => page.waitForFunction(([s, t]) => !document.getElementById('qv-start')
                    && document.querySelector(s)?.textContent.includes(t), [sel.output, text], { timeout: 30000 })
                    .catch(() => { throw new Error(`[${ui}] never printed "${text}"`); }),
                async send(command, expect) {
                    await page.waitForFunction(() => window.canSendCommand, null, { timeout: 15000 });
                    await page.fill(sel.input, command);
                    await page.press(sel.input, 'Enter');
                    await game.printed(expect);
                },
                async restart() {
                    await page.evaluate(() => restartGameCore());
                    await game.printed('A starting room.');
                },
            };
            await page.goto(`${baseURL}/?url=/e2e-fixtures/${fixture}.aslx&ui=${ui}`);
            await game.printed('A starting room.');
            await body(game);
            if (errors.length) throw new Error(`[${ui}] page errors:\n  ${errors.join('\n  ')}`);
        } finally {
            await browser.close();
        }
    }

    playOn[ui] = play;

    for (const [command, text] of Object.entries(states)) {
        test(`restart-state on ${ui}: after "${command}"`, async ({ baseURL }) => {
            await play(baseURL, async ({ page, printed, send, restart }) => {
                await send(command, text);
                await restart();
                await send('ping', 'Pong.');

                await send('pauseit', 'Pausing now.');
                await printed('Pause over.');
                await page.waitForSelector(sel.input, { state: 'visible', timeout: 5000 })
                    .catch(() => { throw new Error(`[${ui}] the command bar never came back after a pause`); });
            });
        });
    }

    test(`restart-state on ${ui}: an old pause doesn't end a new one`, async ({ baseURL }) => {
        await play(baseURL, async ({ page, printed, send, restart }) => {
            // Hold the pauses' timers, so the old one can be fired at a chosen moment, unless the
            // UI has cleared it.
            await page.evaluate(() => {
                const { setTimeout: realSet, clearTimeout: realClear } = window;
                window.pauseTimers = [];
                window.setTimeout = (fn, ms, ...args) => {
                    if (ms !== 1500) return realSet(fn, ms, ...args);
                    const id = realSet(() => {}, 0);
                    window.pauseTimers.push({ id, fn });
                    return id;
                };
                window.clearTimeout = (id) => {
                    const timer = window.pauseTimers.find((t) => t.id === id);
                    if (timer) timer.fn = () => {};
                    realClear(id);
                };
            });
            await send('pauseit', 'Pausing now.');
            await restart();
            await send('pauseit', 'Pausing now.');
            const timers = await page.evaluate(() => window.pauseTimers.length);
            if (timers !== 2) throw new Error(`[${ui}] expected two pause timers, got ${timers}`);
            await page.evaluate(() => window.pauseTimers[0].fn());
            await page.waitForTimeout(500);
            if ((await page.textContent(sel.output)).includes('Pause over.')) {
                throw new Error(`[${ui}] the old game's pause timer ended the new game's pause`);
            }
            await page.evaluate(() => window.pauseTimers[1].fn());
            await printed('Pause over.');
        });
    });

    test(`restart-state on ${ui}: an old sound doesn't end a new wait`, async ({ baseURL }) => {
        await play(baseURL, async ({ page, send, restart }) => {
            // A sound that ends when told to, unless it has been stopped.
            await page.evaluate(() => {
                window.sounds = [];
                window.Audio = class extends EventTarget {
                    constructor() { super(); this.playing = false; window.sounds.push(this); }
                    play() { this.playing = true; return Promise.resolve(); }
                    pause() { this.playing = false; }
                    finish() { if (this.playing) this.dispatchEvent(new Event('ended')); }
                };
            });
            await send('soundit', 'Sound now.');
            await page.waitForFunction(() => window.sounds[0]?.playing, null, { timeout: 5000 });
            await restart();
            await send('waitit', 'Waiting now.');
            await page.evaluate(() => window.sounds[0].finish());
            await page.waitForTimeout(1000);
            if ((await page.textContent(sel.output)).includes('Wait over.')) {
                throw new Error(`[${ui}] the old game's sound ended the new game's wait`);
            }
        });
    });

    test(`restart-state on ${ui}: the transcript stops`, async ({ baseURL }) => {
        await play(baseURL, async ({ page, send, restart }) => {
            const stored = () => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)
                .filter(([key]) => key.startsWith('questtranscript-'))));
            await send('transcript on', 'name');
            await send('My run', 'DATE AND TIME');
            await send('ping', 'Pong.');
            const before = JSON.stringify(await stored());
            if (!before.includes('Pong.')) throw new Error(`[${ui}] the transcript didn't record: ${before}`);

            await restart();
            await send('ping', 'Pong.');
            const after = JSON.stringify(await stored());
            if (after !== before) throw new Error(`[${ui}] the transcript went on after a restart: ${after}`);

            // The new game's own transcript starts from the game's name again.
            await send('transcript on', 'name');
            const offered = await page.inputValue(sel.input);
            if (offered !== 'RestartStateTest') throw new Error(`[${ui}] "transcript on" offered "${offered}"`);
        });
    });
}

for (const [command, dialog] of [['menuit', '#dialog'], ['askit', '#msgbox']]) {
    test(`restart-state on legacy: after "${command}"'s dialog`, async ({ baseURL }) => {
        await playOn.legacy(baseURL, async ({ page, send, restart }) => {
            await send(command, command === 'menuit' ? 'Menu now.' : 'Asking now.');
            await page.waitForSelector(dialog, { state: 'visible', timeout: 5000 });
            await restart();
            await send('ping', 'Pong.');
        }, 'restart-dialog-test');
    });
}
