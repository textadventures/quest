// Runs the TypeScript directly, so needs Node 22.18 or later (or 23.6+).
import { test } from "node:test";
import assert from "node:assert/strict";
import { TranscriptViewerRequests, GESTURE_MS, UNASKED_OPEN_MS, RELOAD_MS, RAISE_MS } from "../src/transcript-viewer-requests.ts";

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
        // Within GESTURE_MS it opens; only within RAISE_MS would it open in front.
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

test("without a click, an open viewer is only reloaded, and not more often than RELOAD_MS", () => {
    const requests = new TranscriptViewerRequests();
    assert.equal(requests.decide(true, 1000), "reload");
    assert.equal(requests.decide(true, 1100), "ignore");
    assert.equal(requests.decide(true, 1000 + RELOAD_MS), "reload");
});

test("the player's click in the game brings an open viewer forward, whenever it comes (#3382)", () => {
    const requests = new TranscriptViewerRequests();
    assert.equal(requests.decide(true, 1000), "reload");
    requests.noteInput("mouseDown", 1100);
    requests.noteInput("mouseUp", 1150);
    assert.equal(requests.decide(true, 1200), "reload-in-front");
    // Used up
    assert.equal(requests.decide(true, 1300), "ignore");
});

test("the click that brought the player window forward doesn't bring the viewer forward", () => {
    // Focus first, then the click
    let requests = new TranscriptViewerRequests();
    requests.noteFocus(1000);
    requests.noteInput("mouseDown", 1050);
    requests.noteInput("mouseUp", 1800);
    assert.equal(requests.decide(true, 1900), "reload");
    // The click first, then focus
    requests = new TranscriptViewerRequests();
    requests.noteInput("mouseDown", 1000);
    requests.noteFocus(1100);
    requests.noteInput("mouseUp", 1150);
    assert.equal(requests.decide(true, 1200), "reload");
    // A new viewer opens, but without focus
    requests = new TranscriptViewerRequests();
    assert.equal(requests.decide(false, 0), "open");
    requests.noteFocus(1000);
    requests.noteInput("mouseDown", 1010);
    requests.noteInput("mouseUp", 1050);
    assert.equal(requests.decide(false, 1100), "open");
    // A later click in the focused window does
    requests.noteInput("mouseDown", 3000);
    requests.noteInput("mouseUp", 3050);
    assert.equal(requests.decide(true, 3100), "reload-in-front");
});

test("only the main mouse button's click counts", () => {
    const requests = new TranscriptViewerRequests();
    assert.equal(requests.decide(false, 1000), "open");
    requests.noteInput("mouseUp", 1100, "right");
    assert.equal(requests.decide(false, 1200), "ignore");
    requests.noteInput("mouseUp", 1300, "left");
    assert.equal(requests.decide(false, 1400), "open-in-front");
});

test("a press in a window without focus doesn't bring the viewer forward, even before the focus event", () => {
    const requests = new TranscriptViewerRequests();
    requests.noteInput("mouseDown", 1000, "left", false);
    // A game's timer asks before the window's focus event arrives
    assert.equal(requests.decide(true, 1010), "reload");
    requests.noteFocus(1020);
    requests.noteInput("mouseUp", 1050, "left", true);
    assert.equal(requests.decide(true, 1000 + RELOAD_MS + 100), "reload");
});

test("the focus event marks the press as activating even after a request used it", () => {
    const requests = new TranscriptViewerRequests();
    requests.noteInput("mouseDown", 1000, "left", true);
    assert.equal(requests.decide(true, 1010), "reload-in-front");
    requests.noteFocus(1100);
    requests.noteInput("mouseUp", 1150, "left", true);
    assert.equal(requests.decide(true, 1000 + RELOAD_MS + 100), "reload");
});

test("bringing it forward needs the request within RAISE_MS of the click", () => {
    const requests = new TranscriptViewerRequests();
    requests.noteInput("mouseUp", 1000);
    assert.equal(requests.decide(true, 1000 + RAISE_MS + 1), "reload");
    requests.noteInput("mouseUp", 5000);
    assert.equal(requests.decide(false, 5000 + RAISE_MS + 1), "open");
});
