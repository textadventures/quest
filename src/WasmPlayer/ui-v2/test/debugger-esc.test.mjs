// Tests for the Debugger's escaping and script display (../src/debugger/debugger.ts's esc and
// dedent). Everything the game says (names, values, steps, error messages) goes through esc before
// it's put into the page, which in the editor's Debugger panel is the editor's own window. Run
// with `npm run test:v2` in src/WasmPlayer.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dedent, esc } from '../src/debugger/debugger.ts';

test('markup comes out as text', () => {
    assert.equal(esc('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    assert.equal(esc('</script><script>alert(1)</script>'), '&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
});

test('a value can\'t break out of an attribute, quoted either way', () => {
    assert.equal(esc('" onmouseover="alert(1)'), '&quot; onmouseover=&quot;alert(1)');
    assert.equal(esc("' onmouseover='alert(1)"), '&#39; onmouseover=&#39;alert(1)');
});

test('an ampersand is escaped first, so an entity in the game\'s text shows as typed', () => {
    assert.equal(esc('&lt;b&gt;'), '&amp;lt;b&amp;gt;');
});

test('null, undefined and numbers become text', () => {
    assert.equal(esc(null), '');
    assert.equal(esc(undefined), '');
    assert.equal(esc(42), '42');
});

test('a script loses the indentation every line has, and its blank first and last lines', () => {
    assert.equal(dedent('\n      if (x) {\n        y\n      }\n    '), 'if (x) {\n  y\n}');
    assert.equal(dedent('one line'), 'one line');
});
