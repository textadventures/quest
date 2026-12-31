// Tests for ../src/lib/forum-attachment-url.ts. Run with `npm test` in src/AppShell.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forumAttachment } from '../src/lib/forum-attachment-url.ts';

const API = 'https://textadventures.co.uk/api/forumattachment';

test('a game or a zip attached to a forum post is accepted, with its own name', () => {
    assert.equal(forumAttachment(`${API}/69/koww2.zip`).filename, 'koww2.zip');
    assert.equal(forumAttachment(`${API}/72/My%20game%20(v2).ASLX`).filename, 'My game (v2).ASLX');
    assert.equal(forumAttachment(`${API}/69/koww2.zip?key=CfDJ8_a-b`).url.href, `${API}/69/koww2.zip?key=CfDJ8_a-b`);
});

test('a name can\'t hold characters that aren\'t safe in a file name', () => {
    assert.equal(forumAttachment(`${API}/1/..%2F..%2Fgame.aslx`).filename, '.._.._game.aslx');
    assert.equal(forumAttachment(`${API}/1/a%5Cb%00c.zip`).filename, 'a_b_c.zip');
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
        assert.equal(forumAttachment(raw), null, String(raw));
    }
});
