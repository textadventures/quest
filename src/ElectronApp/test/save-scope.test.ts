// Runs the TypeScript directly, so needs Node 22.18 or later (or 23.6+).
import { test } from "node:test";
import assert from "node:assert/strict";
import { SaveScopes } from "../src/save-scope.ts";

test("refuses every game before the page claims", () => {
    const scopes = new SaveScopes<object>();
    assert.throws(() => scopes.check({}, "game.quest"));
});

test("allows only the games the page claimed", () => {
    const scopes = new SaveScopes<object>();
    const page = {};
    scopes.claim(page, ["ifid:abc", "game.aslx"]);
    assert.equal(scopes.check(page, "ifid:abc"), "ifid:abc");
    assert.equal(scopes.check(page, "game.aslx"), "game.aslx");
    for (const other of ["other.quest", "", "..", null, undefined, 0, ["game.aslx"]]) {
        assert.throws(() => scopes.check(page, other), String(other));
    }
});

test("a claim of no games refuses everything", () => {
    const scopes = new SaveScopes<object>();
    const page = {};
    scopes.claim(page, []);
    assert.throws(() => scopes.check(page, "game.quest"));
});

test("refuses a second claim, so a game can't widen its page's", () => {
    const scopes = new SaveScopes<object>();
    const page = {};
    scopes.claim(page, ["a.quest"]);
    assert.throws(() => scopes.claim(page, ["b.quest"]));
    assert.throws(() => scopes.check(page, "b.quest"));
    // An empty claim (a Preview) can't be widened either.
    const preview = {};
    scopes.claim(preview, []);
    assert.throws(() => scopes.claim(preview, ["b.quest"]));
});

test("refuses a claim that isn't a list of strings", () => {
    const scopes = new SaveScopes<object>();
    for (const bad of ["a.quest", null, undefined, [1], [null], { 0: "a.quest" }]) {
        const page = {};
        assert.throws(() => scopes.claim(page, bad), String(bad));
        // A refused claim leaves the page free to claim properly.
        scopes.claim(page, ["a.quest"]);
    }
});

test("each page has its own claim", () => {
    const scopes = new SaveScopes<object>();
    const pageA = {};
    const pageB = {};
    scopes.claim(pageA, ["a.quest"]);
    scopes.claim(pageB, ["b.quest"]);
    assert.throws(() => scopes.check(pageA, "b.quest"));
    assert.throws(() => scopes.check(pageB, "a.quest"));
});

test("a new page claims again", () => {
    const scopes = new SaveScopes<object>();
    const page = {};
    scopes.claim(page, ["a.quest"]);
    scopes.reset(page);
    assert.throws(() => scopes.check(page, "a.quest"));
    scopes.claim(page, ["b.quest"]);
    assert.equal(scopes.check(page, "b.quest"), "b.quest");
    assert.throws(() => scopes.check(page, "a.quest"));
});

test("a locked page can neither claim nor use any game's saves", () => {
    const scopes = new SaveScopes<object>();
    const page = {};
    scopes.claim(page, ["a.quest"]);
    scopes.reset(page);
    scopes.lock(page);
    assert.throws(() => scopes.claim(page, ["a.quest"]));
    assert.throws(() => scopes.check(page, "a.quest"));
});

test("a later page can claim the first page's games again, and no others", () => {
    const scopes = new SaveScopes<object>();
    const page = {};
    scopes.claim(page, ["ifid:abc", "a.quest"]);
    for (let reload = 0; reload < 2; reload++) {
        scopes.nextPage(page);
        assert.throws(() => scopes.check(page, "a.quest"), "before it claims");
        assert.throws(() => scopes.claim(page, ["b.quest"]));
        assert.throws(() => scopes.claim(page, ["a.quest", "b.quest"]));
        scopes.claim(page, ["a.quest"]);
        assert.equal(scopes.check(page, "a.quest"), "a.quest");
        assert.throws(() => scopes.check(page, "b.quest"));
    }
    // Claiming less on one page doesn't narrow the next one's.
    scopes.nextPage(page);
    scopes.claim(page, ["ifid:abc", "a.quest"]);
});

test("a later page can claim nothing when the first page claimed nothing", () => {
    const scopes = new SaveScopes<object>();
    const page = {};
    scopes.reset(page);
    scopes.nextPage(page);
    assert.throws(() => scopes.claim(page, ["a.quest"]));
});
