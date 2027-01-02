// Tests for ../src/lib/textadventures-game-url.ts. Run with `npm test` in src/AppShell.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { textAdventuresGame } from '../src/lib/textadventures-game-url.ts';

const API = 'https://textadventures.co.uk/api/forumattachment';

test('a forum attachment is labelled as one', () => {
    assert.equal(textAdventuresGame(`${API}/69/koww2.zip`).kind, 'forum');
});

test('a game or a zip attached to a forum post is accepted, with its own name', () => {
    assert.equal(textAdventuresGame(`${API}/69/koww2.zip`).filename, 'koww2.zip');
    assert.equal(textAdventuresGame(`${API}/72/My%20game%20(v2).ASLX`).filename, 'My game (v2).ASLX');
    assert.equal(textAdventuresGame(`${API}/69/koww2.zip?key=CfDJ8_a-b`).url.href, `${API}/69/koww2.zip?key=CfDJ8_a-b`);
});

test('a game in someone\'s account is accepted only with its key, and only as a zip', () => {
    const ACCOUNT = 'https://textadventures.co.uk/api/editorgame';
    const game = textAdventuresGame(`${ACCOUNT}/12/My%20game.zip?key=CfDJ8_a-b`);
    assert.equal(game.kind, 'account');
    assert.equal(game.filename, 'My game.zip');
    assert.equal(game.url.href, `${ACCOUNT}/12/My%20game.zip?key=CfDJ8_a-b`);
    for (const rest of ['12/My%20game.zip', '12/My%20game.zip?key=', '12/My%20game.zip?key=a&next=1', '12/game.aslx?key=a', 'x/game.zip?key=a']) {
        assert.equal(textAdventuresGame(`${ACCOUNT}/${rest}`), null, rest);
    }
});

test('a name can\'t hold characters that aren\'t safe in a file name', () => {
    assert.equal(textAdventuresGame(`${API}/1/..%2F..%2Fgame.aslx`).filename, '.._.._game.aslx');
    assert.equal(textAdventuresGame(`${API}/1/a%5Cb%00c.zip`).filename, 'a_b_c.zip');
});

test('anything else is refused', () => {
    for (const raw of [
        null, '', 'not a url',
        `${API}/1/game.quest`,
        `${API}/1/game.html`,
        `${API}/x/game.aslx`,
        `${API}/1/game.aslx?next=1`,
        `${API}/1/game.aslx?key=a&next=1`,
        `${API}/1/%E0%A4%A.aslx`,
        `${API}/../game/1/game.aslx`,
        'http://textadventures.co.uk/api/forumattachment/1/game.aslx',
        'https://textadventures.co.uk:8443/api/forumattachment/1/game.aslx',
        'https://user@textadventures.co.uk/api/forumattachment/1/game.aslx',
        'https://textadventures.co.uk.example.com/api/forumattachment/1/game.aslx',
        'https://textadventures.co.uk/forum/attachment/1/game.aslx',
    ]) {
        assert.equal(textAdventuresGame(raw), null, String(raw));
    }
});
