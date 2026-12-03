// Tests for telling a touchpad's scroll from a mouse wheel over the map (../src/map/wheel.ts).
// Run with `npm run test:v2` in src/WasmPlayer. The macOS numbers are from Chrome on a MacBook,
// where a mouse wheel and a touchpad both report 3 old units per pixel.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WheelGestures, looksLikeTouchpad } from '../src/map/wheel.ts';

const wheel = (extra = {}) => ({ ctrlKey: false, deltaMode: 0, deltaX: 0, deltaY: 0, timeStamp: 0, ...extra });
const px = (deltaY, deltaX = 0, timeStamp = 0) => wheel({ deltaX, deltaY, wheelDeltaY: -3 * deltaY, timeStamp });

test('a mouse wheel notch is not a touchpad', () => {
    assert.equal(looksLikeTouchpad(wheel({ deltaY: 100, wheelDeltaY: -120 })), false); // Chrome on Windows
    assert.equal(looksLikeTouchpad(wheel({ deltaY: 4, wheelDeltaY: -120 })), false);
    assert.equal(looksLikeTouchpad(wheel({ deltaY: 133.33, wheelDeltaY: -120 })), false); // 125% display scaling
    assert.equal(looksLikeTouchpad(px(-12)), false); // Chrome on macOS
    assert.equal(looksLikeTouchpad(px(13)), false);
    assert.equal(looksLikeTouchpad(wheel({ deltaMode: 1, deltaY: 3 })), false); // Firefox, in lines
    assert.equal(looksLikeTouchpad(wheel({ deltaY: 96 })), false); // Firefox, in pixels
});

test('the start of a touchpad scroll is a touchpad', () => {
    assert.equal(looksLikeTouchpad(px(1, -1)), true); // Chrome on macOS
    assert.equal(looksLikeTouchpad(px(1)), true);
    assert.equal(looksLikeTouchpad(px(-6)), true);
    assert.equal(looksLikeTouchpad(wheel({ deltaX: 3, deltaY: 0 })), true);
    assert.equal(looksLikeTouchpad(wheel({ deltaY: 6 })), true); // Firefox
});

test('a pinch is a pinch, and a scroll after it is decided afresh', () => {
    const g = new WheelGestures();
    assert.equal(g.action(wheel({ ctrlKey: true, deltaY: 3, timeStamp: 0 })), 'pinch');
    assert.equal(g.action(px(-12, 0, 30)), 'zoom');
});

test('a macOS mouse wheel zooms all the way through a spin', () => {
    const g = new WheelGestures();
    const spin = [13, 116, 205, 206, 205, 103, 206, 205, 411, 103];
    spin.forEach((dy, i) => assert.equal(g.action(px(dy, 0, i * 15)), 'zoom'));
});

test('a macOS touchpad scroll pans all the way through, big events and all', () => {
    const g = new WheelGestures();
    const scroll = [[1, -1], [9, -8], [24, -28], [33, -48], [15, -8], [9, 0], [1, 0], [0, 1], [-13, 37], [-1, 1]];
    scroll.forEach(([dy, dx], i) => assert.equal(g.action(px(dy, dx, i * 16)), 'pan'));
});

test('a straight touchpad scroll that starts briskly pans once it moves sideways', () => {
    const g = new WheelGestures();
    assert.equal(g.action(px(14, 0, 0)), 'zoom');
    assert.equal(g.action(px(20, 2, 16)), 'pan');
    assert.equal(g.action(px(20, 0, 32)), 'pan');
});

test('a gesture keeps its action until a pause', () => {
    const g = new WheelGestures();
    assert.equal(g.action(px(2, 0, 0)), 'pan');
    assert.equal(g.action(px(40, 0, 16)), 'pan');
    assert.equal(g.action(px(-12, 0, 1000)), 'zoom');
    assert.equal(g.action(px(-48, 0, 1030)), 'zoom');
});
