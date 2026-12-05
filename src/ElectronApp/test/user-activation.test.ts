// Runs the TypeScript directly, so needs Node 22.18 or later (or 23.6+).
import { test } from "node:test";
import assert from "node:assert/strict";
import { UserActivation, ACTIVATION_MS } from "../src/user-activation.ts";

test("no gesture, no open", () => {
    assert.equal(new UserActivation().take(1000), false);
});

test("a click, a key or a tap allows one open, shortly after", () => {
    for (const type of ["mouseDown", "mouseUp", "rawKeyDown", "keyDown", "touchEnd", "gestureTap"]) {
        const activation = new UserActivation();
        activation.note(type, 1000);
        assert.equal(activation.take(1000 + ACTIVATION_MS), true, type);
        // Used up: a game can't open again on the same gesture.
        assert.equal(activation.take(1000 + ACTIVATION_MS), false, type);
    }
});

test("a gesture runs out", () => {
    const activation = new UserActivation();
    activation.note("mouseUp", 1000);
    assert.equal(activation.take(1000 + ACTIVATION_MS + 1), false);
});

test("moving the mouse or scrolling isn't a gesture", () => {
    const activation = new UserActivation();
    for (const type of ["mouseMove", "mouseEnter", "mouseLeave", "mouseWheel", "keyUp", "char", "gestureScrollUpdate"]) {
        activation.note(type, 1000);
    }
    assert.equal(activation.take(1000), false);
});
