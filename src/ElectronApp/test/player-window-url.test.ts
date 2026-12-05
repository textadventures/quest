// Runs the TypeScript directly, so needs Node 22.18 or later (or 23.6+).
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { playerWindowUrl } from "../src/player-window-url.ts";

const ORIGIN = "http://127.0.0.1:51234";

test("opens a catalog game by id", () => {
    assert.equal(playerWindowUrl(ORIGIN, { id: "abc def" }), `${ORIGIN}/player/?id=abc%20def`);
});

test("opens a local game", () => {
    assert.equal(playerWindowUrl(ORIGIN, { local: { dirPath: path.resolve("/games/mine"), filename: "game.aslx" } }), `${ORIGIN}/player/?source=local`);
});

test("refuses a request that names no game, or a bad local one", () => {
    for (const request of [
        undefined,
        null,
        {},
        { id: "" },
        { handoff: "0123456789abcdef0123456789abcdef" },
        { local: { dirPath: "relative", filename: "game.aslx" } },
        { local: { dirPath: path.resolve("/games/mine"), filename: "../game.aslx" } },
    ]) {
        assert.equal(playerWindowUrl(ORIGIN, request), null, JSON.stringify(request));
    }
});
