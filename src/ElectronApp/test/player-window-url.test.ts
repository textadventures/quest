// Runs the TypeScript directly, so needs Node 22.18 or later (or 23.6+).
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { playerWindowUrl, parseLocalGame } from "../src/player-window-url.ts";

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

test("a game at the root of a Windows drive opens from the drive's root", () => {
    assert.deepEqual(parseLocalGame({ dirPath: "E:", filename: "game.quest" }, path.win32), { dirPath: "E:\\", filename: "game.quest" });
    assert.deepEqual(parseLocalGame({ dirPath: "E:\\games", filename: "game.quest" }, path.win32), { dirPath: "E:\\games", filename: "game.quest" });
    assert.equal(parseLocalGame({ dirPath: "E:", filename: "game.quest" }, path.posix), null);
});
