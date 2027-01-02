// Tests for ../src/lib/forum-snippet.ts. Run with `npm test` in src/AppShell.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forumSnippet, scriptSource } from '../src/lib/forum-snippet.ts';

test('an attribute is named after its element', () => {
    assert.equal(scriptSource('shopkeeper', 'buy'), 'shopkeeper.buy');
});

test("an element's own script is named by the element alone", () => {
    assert.equal(scriptSource('DoSomething', 'script'), 'DoSomething');
});

test('an item of a script dictionary is named with its key', () => {
    assert.equal(scriptSource('npc', 'ask[dragon]'), 'npc.ask["dragon"]');
});

test('the code goes in a fence, with where it is from', () => {
    assert.equal(
        forumSnippet('msg ("Hi")', 'player.look', '6.2.0-beta.6'),
        '```\nmsg ("Hi")\n```\nFrom `player.look` in Quest Viva 6.2.0-beta.6\n',
    );
});

test('the version is left out when there is none', () => {
    assert.equal(forumSnippet('x = 1', 'game.start', null), '```\nx = 1\n```\nFrom `game.start` in Quest Viva\n');
});

test('a fence in the code does not end the block', () => {
    const snippet = forumSnippet('msg ("```")', 'game.start', null);
    assert.ok(snippet.startsWith('````\nmsg ("```")\n````\n'));
});
