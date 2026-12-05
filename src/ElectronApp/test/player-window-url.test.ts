// Runs the TypeScript directly, so needs Node 22.18 or later (or 23.6+).
import { test } from "node:test";
import assert from "node:assert/strict";
import { playerWindowUrl } from "../src/player-window-url.ts";

const ORIGIN = "http://127.0.0.1:51234";

test("opens a catalog game by id", () => {
    assert.equal(playerWindowUrl(ORIGIN, { id: "abc def" }), `${ORIGIN}/player/?id=abc%20def`);
});

test("opens a local game on its own handoff channel", () => {
    const token = "0123456789abcdef0123456789abcdef";
    assert.equal(playerWindowUrl(ORIGIN, { handoff: token }), `${ORIGIN}/player/?source=local&handoff=${token}`);
});

test("refuses a local game with no token, or a bad one", () => {
    for (const request of [
        undefined,
        null,
        {},
        { id: "" },
        { handoff: "" },
        { handoff: "short" },
        { handoff: "0123456789abcdef0123456789abcdef&url=https://evil.example/x.quest" },
        { handoff: "../../../0123456789abcdef" },
        { handoff: 12345678901234567890 },
        { handoff: "x".repeat(65) },
    ]) {
        assert.equal(playerWindowUrl(ORIGIN, request), null, JSON.stringify(request));
    }
});
