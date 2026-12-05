// Runs the TypeScript directly, so needs Node 22.18 or later (or 23.6+).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { resolveInGameFolder, readLocalGame, readGameResource, guessMimeType } from "../src/local-game-files.ts";
import { parseLocalGame } from "../src/player-window-url.ts";

test("parses a local game request: an absolute folder and a bare file name", () => {
    const dir = path.resolve("/games/mine");
    assert.deepEqual(parseLocalGame({ dirPath: dir, filename: "game.aslx" }), { dirPath: dir, filename: "game.aslx" });
    for (const bad of [null, undefined, {}, { dirPath: dir }, { dirPath: "games", filename: "game.aslx" },
        { dirPath: dir, filename: "" }, { dirPath: dir, filename: "../game.aslx" }, { dirPath: dir, filename: "sub/game.aslx" },
        { dirPath: dir, filename: ".." }, { dirPath: dir, filename: 1 }]) {
        assert.equal(parseLocalGame(bad), null, JSON.stringify(bad));
    }
});

test("resolves a name inside the game's folder, and refuses one that leaves it", () => {
    const dir = path.resolve("/games/mine");
    assert.equal(resolveInGameFolder(dir, "pic.png"), path.join(dir, "pic.png"));
    assert.equal(resolveInGameFolder(dir, "images/pic.png"), path.join(dir, "images", "pic.png"));
    assert.equal(resolveInGameFolder(dir, "images\\pic.png"), path.join(dir, "images", "pic.png"));
    assert.equal(resolveInGameFolder(dir, "images/../pic.png"), path.join(dir, "pic.png"));
    for (const bad of ["../secret.txt", "images/../../secret.txt", "/etc/passwd", "\\\\server\\share\\x", "C:/Windows/x", "c:x",
        "", ".", "pic.png\0.txt", null, 7, ["pic.png"]]) {
        assert.equal(resolveInGameFolder(dir, bad), null, JSON.stringify(bad));
    }
});

test("guesses the types a data: URL needs", () => {
    assert.equal(guessMimeType("a.MP3"), "audio/mpeg");
    assert.equal(guessMimeType("a.css"), "text/css");
    assert.equal(guessMimeType("a.unknown"), "");
});

test("reads the game, the libraries beside it, and its files", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "local-game-files-"));
    try {
        const dirPath = path.join(root, "game");
        mkdirSync(path.join(dirPath, "images"), { recursive: true });
        writeFileSync(path.join(dirPath, "game.aslx"), "<asl/>");
        writeFileSync(path.join(dirPath, "lib.aslx"), "<library/>");
        writeFileSync(path.join(dirPath, "notes.txt"), "not a library");
        writeFileSync(path.join(dirPath, "images", "pic.png"), "png");
        writeFileSync(path.join(root, "secret.txt"), "secret");
        const game = { dirPath, filename: "game.aslx" };

        const loaded = await readLocalGame(game);
        assert.equal(new TextDecoder().decode(loaded.bytes), "<asl/>");
        assert.equal(loaded.filename, "game.aslx");
        assert.deepEqual(Object.keys(loaded.adjacentFiles), ["lib.aslx"]);

        const pic = await readGameResource(game, "images/pic.png");
        assert.equal(pic && new TextDecoder().decode(pic.bytes), "png");
        assert.equal(pic?.type, "image/png");
        assert.equal(await readGameResource(game, "missing.png"), null);
        assert.equal(await readGameResource(game, "../secret.txt"), null);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
});
