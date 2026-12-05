// Runs the TypeScript directly, so needs Node 22.18 or later (or 23.6+).
import { test } from "node:test";
import assert from "node:assert/strict";
import { isPlayerNavigationAllowed } from "../src/player-navigation.ts";

const ORIGIN = "http://127.0.0.1:51234";

test("allows the player's own pages", () => {
    for (const url of [
        `${ORIGIN}/player/`,
        `${ORIGIN}/player/?id=abc`,
        `${ORIGIN}/player/?source=local`,
        `${ORIGIN}/player/TranscriptViewer/index.html`,
    ]) {
        assert.equal(isPlayerNavigationAllowed(url, ORIGIN), true, url);
    }
});

test("refuses other sites, other paths and other schemes", () => {
    for (const url of [
        "https://example.org/x",
        "http://127.0.0.1:51235/player/",
        "http://localhost:51234/player/",
        `${ORIGIN}/`,
        `${ORIGIN}/edit`,
        `${ORIGIN}/playerx/`,
        "file:///etc/passwd",
        "about:blank",
        "javascript:alert(1)",
        "not a url",
        "",
    ]) {
        assert.equal(isPlayerNavigationAllowed(url, ORIGIN), false, url);
    }
});
