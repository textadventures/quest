// Runs the TypeScript directly, so needs Node 22.18 or later (or 23.6+).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, chmodSync } from "node:fs";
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
    // As the editor's ElectronFileAdapter.resolve reads them: from the game's folder.
    assert.equal(resolveInGameFolder(dir, "/images/pic.png"), path.join(dir, "images", "pic.png"));
    assert.equal(resolveInGameFolder(dir, "/etc/passwd"), path.join(dir, "etc", "passwd"));
    for (const bad of ["../secret.txt", "images/../../secret.txt", "/../secret.txt", "C:/Windows/x", "c:x",
        "", "/", ".", "pic.png\0.txt", null, 7, ["pic.png"]]) {
        assert.equal(resolveInGameFolder(dir, bad), null, JSON.stringify(bad));
    }
});

test("resolves names for a game at the root of a filesystem or a Windows drive", () => {
    assert.equal(resolveInGameFolder(path.posix.sep, "pic.png", path.posix), "/pic.png");
    assert.equal(resolveInGameFolder("E:\\", "images\\pic.png", path.win32), "E:\\images\\pic.png");
    assert.equal(resolveInGameFolder("E:\\", "..\\x.png", path.win32), null);
    assert.equal(resolveInGameFolder("E:\\games", "pic.png", path.win32), "E:\\games\\pic.png");
    assert.equal(resolveInGameFolder("E:\\games", "D:\\pic.png", path.win32), null);
    assert.equal(resolveInGameFolder("E:\\games", "..\\gamesx\\pic.png", path.win32), null);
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
        // A Quest 4 game's own library, for its !include
        writeFileSync(path.join(dirPath, "own.lib"), "!library");
        writeFileSync(path.join(dirPath, "notes.txt"), "not a library");
        writeFileSync(path.join(dirPath, "images", "pic.png"), "png");
        writeFileSync(path.join(root, "secret.txt"), "secret");
        // A library that can't be read is left out, rather than stopping the game.
        writeFileSync(path.join(dirPath, "locked.aslx"), "<library/>");
        chmodSync(path.join(dirPath, "locked.aslx"), 0o000);
        const game = { dirPath, filename: "game.aslx" };

        const loaded = await readLocalGame(game);
        assert.equal(new TextDecoder().decode(loaded.bytes), "<asl/>");
        assert.equal(loaded.filename, "game.aslx");
        // Root can read a file with no permissions, so only check it's left out where it can't.
        const lockedReadable = process.getuid?.() === 0 || process.platform === "win32";
        assert.deepEqual(Object.keys(loaded.adjacentFiles).sort(), lockedReadable ? ["lib.aslx", "locked.aslx", "own.lib"] : ["lib.aslx", "own.lib"]);

        const pic = await readGameResource(game, "images/pic.png");
        assert.equal(pic && new TextDecoder().decode(pic.bytes), "png");
        assert.equal(pic?.type, "image/png");
        assert.equal(await readGameResource(game, "missing.png"), null);
        assert.equal(await readGameResource(game, "../secret.txt"), null);
    } finally {
        chmodSync(path.join(root, "game", "locked.aslx"), 0o644);
        rmSync(root, { recursive: true, force: true });
    }
});
