// Tests for ../src/lib/walkthrough-steps.ts. Run with `npm test` in src/AppShell.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isWalkthroughStep, readReplayRecord, walkthroughLines } from '../src/lib/walkthrough-steps.ts';

const cmd = (text, elapsedTime = 0) => ({ text, command: true, elapsedTime });
const step = (text) => ({ text, command: false, elapsedTime: 0 });

test('commands and steps become lines in order', () => {
    const { lines, unsaveable } = walkthroughLines({ seed: 1, walkthrough: null, steps: [cmd('look'), step('tick:10'), step('wait:'), step('menu:r'), cmd('x me')] });
    assert.deepEqual(lines, ['look', 'tick:10', 'wait:', 'menu:r', 'x me']);
    assert.equal(unsaveable, null);
});

test("a command's elapsed time is a tick before it", () => {
    assert.deepEqual(walkthroughLines({ seed: 1, walkthrough: null, steps: [cmd('look', 3)] }).lines, ['tick:3', 'look']);
});

test('an empty command is left out', () => {
    assert.deepEqual(walkthroughLines({ seed: 1, walkthrough: null, steps: [cmd('  '), cmd('look')] }).lines, ['look']);
});

test('a command that reads as a step is unsaveable', () => {
    assert.deepEqual(walkthroughLines({ seed: 1, walkthrough: null, steps: [cmd('look'), cmd('label: me')] }), { lines: [], unsaveable: 'label: me' });
});

test('the record from the player is checked', () => {
    assert.equal(readReplayRecord(null), null);
    assert.equal(readReplayRecord({ seed: 1.5, steps: [] }), null);
    assert.equal(readReplayRecord({ seed: 1, steps: [{ text: 3 }] }), null);
    assert.deepEqual(readReplayRecord({ seed: 4, walkthrough: 'win', steps: [{ text: 'look', command: 1, elapsedTime: -2, metadata: {} }] }),
        { seed: 4, walkthrough: 'win', steps: [{ text: 'look', command: true, elapsedTime: 0 }] });
    assert.equal(readReplayRecord({ seed: 4, walkthrough: '', steps: [] }).walkthrough, null);
});

test('what reads as a step and what reads as a command', () => {
    for (const line of ['tick:5', 'wait:', 'pause:', 'cancel:', 'assert:x', 'label: a', 'menu:r']) assert.equal(isWalkthroughStep(line), true, line);
    for (const line of ['look', 'waiting', 'wait', 'labels']) assert.equal(isWalkthroughStep(line), false, line);
});
