// Runs the TypeScript directly, so needs Node 22.18 or later (or 23.6+).
import { test } from "node:test";
import assert from "node:assert/strict";
import { ExternalLinkRequests, GESTURE_MS, UNASKED_MS } from "../src/external-link-requests.ts";

test("without a click, one link goes, then none for a while", () => {
    const links = new ExternalLinkRequests();
    assert.equal(links.allow(1000), true);
    assert.equal(links.allow(1100), false);
    assert.equal(links.allow(1000 + UNASKED_MS - 1), false);
    assert.equal(links.allow(1000 + UNASKED_MS), true);
});

test("a click or tap lets one link through whenever it comes", () => {
    for (const type of ["mouseDown", "mouseUp", "touchEnd", "gestureTap"]) {
        const links = new ExternalLinkRequests();
        assert.equal(links.allow(1000), true);
        links.noteInput(type, 1100);
        assert.equal(links.allow(1100 + GESTURE_MS), true, type);
        assert.equal(links.allow(1100 + GESTURE_MS), false, type);
    }
});

test("keys, moving the mouse and scrolling aren't clicks", () => {
    const links = new ExternalLinkRequests();
    assert.equal(links.allow(1000), true);
    for (const type of ["rawKeyDown", "keyDown", "keyUp", "char", "mouseMove", "mouseWheel"]) links.noteInput(type, 1100);
    assert.equal(links.allow(1200), false);
});

test("a click runs out, doesn't count before it happened, and not across a new page", () => {
    const links = new ExternalLinkRequests();
    assert.equal(links.allow(0), true);
    links.noteInput("mouseUp", 1000);
    assert.equal(links.allow(1000 + GESTURE_MS + 1), false);
    links.noteInput("mouseUp", 5000);
    assert.equal(links.allow(4000), false);
    links.noteInput("mouseUp", 6000);
    links.reset();
    assert.equal(links.allow(6001), false);
});
