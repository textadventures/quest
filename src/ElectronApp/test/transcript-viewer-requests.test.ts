// Runs the TypeScript directly, so needs Node 22.18 or later (or 23.6+).
import { test } from "node:test";
import assert from "node:assert/strict";
import { TranscriptViewerRequests, GESTURE_MS, UNASKED_OPEN_MS, RELOAD_MS } from "../src/transcript-viewer-requests.ts";

test("a viewer opens once, then not again without a click for a while", () => {
    const requests = new TranscriptViewerRequests();
    assert.equal(requests.decide(false, 1000), "open");
    // Closed, and asked for again by a game's timer
    assert.equal(requests.decide(false, 1100), "ignore");
    assert.equal(requests.decide(false, 1000 + UNASKED_OPEN_MS - 1), "ignore");
    assert.equal(requests.decide(false, 1000 + UNASKED_OPEN_MS), "open");
});

test("a click or tap of the player's opens it whenever it comes, once each", () => {
    for (const type of ["mouseDown", "mouseUp", "touchEnd", "gestureTap"]) {
        const requests = new TranscriptViewerRequests();
        assert.equal(requests.decide(false, 1000), "open");
        requests.noteInput(type, 1100);
        assert.equal(requests.decide(false, 1100 + GESTURE_MS), "open", type);
        // Used up: the next request is one without a click.
        assert.equal(requests.decide(false, 1100 + GESTURE_MS), "ignore", type);
    }
});

test("keys, moving the mouse and scrolling aren't clicks", () => {
    const requests = new TranscriptViewerRequests();
    assert.equal(requests.decide(false, 1000), "open");
    for (const type of ["rawKeyDown", "keyDown", "keyUp", "char", "mouseMove", "mouseWheel", "gestureScrollUpdate"]) {
        requests.noteInput(type, 1100);
    }
    assert.equal(requests.decide(false, 1200), "ignore");
});

test("a click runs out, and doesn't count before it happened or across a new page", () => {
    const requests = new TranscriptViewerRequests();
    assert.equal(requests.decide(false, 0), "open");
    requests.noteInput("mouseUp", 1000);
    assert.equal(requests.decide(false, 1000 + GESTURE_MS + 1), "ignore");
    requests.noteInput("mouseUp", 5000);
    assert.equal(requests.decide(false, 4000), "ignore");
    requests.noteInput("mouseUp", 6000);
    requests.reset();
    assert.equal(requests.decide(false, 6001), "ignore");
});

test("an open viewer is only reloaded, and not more often than RELOAD_MS", () => {
    const requests = new TranscriptViewerRequests();
    assert.equal(requests.decide(true, 1000), "reload");
    assert.equal(requests.decide(true, 1100), "ignore");
    requests.noteInput("mouseUp", 1200);
    assert.equal(requests.decide(true, 1300), "ignore");
    assert.equal(requests.decide(true, 1000 + RELOAD_MS), "reload");
});

test("only the main mouse button's click counts", () => {
    const requests = new TranscriptViewerRequests();
    assert.equal(requests.decide(false, 1000), "open");
    requests.noteInput("mouseUp", 1100, "right");
    assert.equal(requests.decide(false, 1200), "ignore");
    requests.noteInput("mouseUp", 1300, "left");
    assert.equal(requests.decide(false, 1400), "open");
});
