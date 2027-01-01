// Tests for ../src/lib/expression-line-breaks.ts. Run with `npm test` in src/AppShell.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flattenLineBreaks, joinPastedLines } from '../src/lib/expression-line-breaks.ts';

test('a line break outside a string becomes a space', () => {
    assert.equal(flattenLineBreaks('"a" +\r\n    "b"'), '"a" + "b"');
    assert.equal(flattenLineBreaks('a  \n\n  + b'), 'a + b');
});

test('a line break inside a string stays', () => {
    assert.equal(flattenLineBreaks('"a\n  b" +\n"c"'), '"a\n  b" + "c"');
    assert.equal(flattenLineBreaks('"say \\"hi\\"\nthere"\n+ x'), '"say \\"hi\\"\nthere" + x');
});

test('an expression with no line breaks is unchanged', () => {
    assert.equal(flattenLineBreaks('GetBoolean(game,  "flag")'), 'GetBoolean(game,  "flag")');
});

test('pasted lines are joined, without the last line break', () => {
    assert.equal(joinPastedLines('"a" +\n    "b"\r\n'), '"a" + "b"');
    assert.equal(joinPastedLines('"a\nb"'), '"a b"');
    assert.equal(joinPastedLines('player\n'), 'player');
});
