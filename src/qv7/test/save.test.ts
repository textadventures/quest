// Saves across versions of a game (docs/qv7/language.md, decision 1): a save
// made at the prompt loads into a newer version by name, and one made with a
// question open loads only into the version it was saved with.

import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { loadGame, readGameFolder } from "../src/node.ts";
import type { Game, SourceText } from "../src/game.ts";
import { loadSave, makeSave } from "../src/state.ts";
import type { SaveFile } from "../src/state.ts";

const META = { qv: 700, id: "c0ffee00-0000-4000-8000-000000000001", title: "Saves", version: "1.0" };

const VERSION_1 = `
game
room hall
  description: "A hall."
object player in hall
object ball in hall
  take
object cup in hall
  take
command jump
  pattern: p"jump"
  script {
    msg("You jump.")
  }
command wave
  pattern: p"wave"
  script {
    firsttime {
      msg("You wave for the first time.")
    }
    otherwise {
      msg("You wave again.")
    }
  }
`;

// 1.1: the description is edited, the cup is gone, the ball has a weight, there's a vase,
// and the command next to wave is renamed.
const VERSION_2 = VERSION_1
  .replace(`description: "A hall."`, `description: "A grand hall."`)
  .replace("object cup in hall\n  take\n", "object vase in hall\n")
  .replace("object ball in hall\n  take\n", "object ball in hall\n  take\n  weight: 2\n")
  .replace("command jump", "command leap");

function start(source: string, version = "1.0"): Game {
  const game = loadGame({ ...META, version }, [{ path: "game.qv", text: source }]);
  game.start();
  game.takeOutput();
  return game;
}

function fresh(source: string, version = "1.0", files?: SourceText[], meta = META): Game {
  return loadGame({ ...meta, version }, files ?? [{ path: "game.qv", text: source }]);
}

function play(game: Game, command: string): string[] {
  game.input(command);
  return game.takeOutput().map((l) => l.text);
}

test("a save made at the prompt loads into a newer version by name", () => {
  const first = start(VERSION_1);
  play(first, "take ball");
  play(first, "take cup");
  assert.deepEqual(play(first, "wave"), ["You wave for the first time."]);
  const bytes = makeSave(first, "<p>transcript</p>");
  const save = JSON.parse(new TextDecoder().decode(bytes)) as SaveFile;
  assert.equal(save.question, false);
  assert.equal(save.game.version, "1.0");
  // Only what changed is saved: the ball's own source attributes aren't in it.
  assert.deepEqual(Object.keys(save.state.attributes.ball), ["parent"]);

  const second = fresh(VERSION_2, "1.1");
  assert.notEqual(second.codeHash, first.codeHash);
  const result = loadSave(second, bytes);
  assert.deepEqual(result, { ok: true, output: "<p>transcript</p>" });
  // The player's changes carry over, matched by name.
  assert.equal(second.evaluate("ball.parent == player"), true);
  // What 1.1 adds takes 1.1's values, and what it changed but the player didn't shows 1.1's.
  assert.equal(second.evaluate("ball.weight"), 2);
  assert.equal(second.evaluate("vase.parent == hall"), true);
  assert.deepEqual(play(second, "look").slice(-1), ["A grand hall."]);
  // The cup is gone, and so is what the save said about it.
  assert.equal(second.world.get("cup"), undefined);
  // firsttime keeps its state by key (element, attribute, which firsttime), so renaming the
  // command next to it doesn't reset it.
  assert.deepEqual(play(second, "wave"), ["You wave again."]);
  // Undo still works, back past the load into the turns saved with the game: the second wave,
  // the look, then the first wave, from before the save.
  assert.deepEqual(play(second, "undo"), ["Undo: wave"]);
  assert.deepEqual(play(second, "undo"), ["Undo: look"]);
  assert.deepEqual(play(second, "undo"), ["Undo: wave"]);
  assert.deepEqual(play(second, "wave"), ["You wave for the first time."]);
});

const TWO_KEYS = readGameFolder(fileURLToPath(new URL("../examples/two-keys/", import.meta.url)));

test("a save made with the parser's question open loads only into the same version", () => {
  const meta = TWO_KEYS.meta;
  const asked = loadGame(meta, TWO_KEYS.files);
  asked.start();
  asked.takeOutput();
  assert.deepEqual(play(asked, "x key"), ["Which do you mean, the red key or the blue key?"]);
  const bytes = makeSave(asked, "");
  assert.equal((JSON.parse(new TextDecoder().decode(bytes)) as SaveFile).question, true);

  // Into a version with one small change, it's refused, and the player is told why.
  const changed = TWO_KEYS.files.map((f) => (f.path === "game.qv" ? { ...f, text: f.text.replace('look: "A small key, painted red."', 'look: "A small key, painted bright red."') } : f));
  const newer = loadGame({ ...meta, version: "1.1" }, changed);
  const refused = loadSave(newer, bytes);
  assert.equal(refused.ok, false);
  assert.equal(refused.ok ? "" : refused.reason, "question-other-version");
  assert.equal(refused.ok ? "" : refused.message,
    "That game was saved while a question was waiting for an answer, so it can only be loaded into the version of the game it was saved with (1.0).");

  // Into the same version, the answer is taken.
  const same = loadGame(meta, TWO_KEYS.files);
  assert.equal(loadSave(same, bytes).ok, true);
  assert.deepEqual(play(same, "red"), ["A small key, painted red."]);
});

test("a save for another game, or one that isn't a save, is refused", () => {
  const game = start(VERSION_1);
  const bytes = makeSave(game, "");
  const other = fresh(VERSION_1, "1.0", undefined, { ...META, id: "another", title: "Another" });
  const result = loadSave(other, bytes);
  assert.equal(result.ok ? "" : result.reason, "other-game");
  assert.equal(result.ok ? "" : result.message, "That save is for a different game (Saves).");
  const junk = loadSave(fresh(VERSION_1), new TextEncoder().encode("<save/>"));
  assert.equal(junk.ok ? "" : junk.reason, "not-a-save");
});

test("an unnamed command is known by its pattern, so adding another before it keeps its firsttime state", () => {
  const before = `
game
room hall
object player in hall
command
  pattern: p"sing"
  script {
    firsttime {
      msg("You sing for the first time.")
    }
    otherwise {
      msg("You sing again.")
    }
  }
`;
  // 1.1 adds an unnamed command earlier in the file.
  const after = before.replace("command\n  pattern: p\"sing\"", "command\n  pattern: p\"hum\"\n  script {\n    msg(\"You hum.\")\n  }\ncommand\n  pattern:   p\"SING\"");
  const first = start(before);
  assert.deepEqual(play(first, "sing"), ["You sing for the first time."]);
  const bytes = makeSave(first, "");

  const second = fresh(after, "1.1");
  assert.ok(second.world.get("command:sing"), "the command's key is its pattern, normalised");
  assert.equal(loadSave(second, bytes).ok, true);
  assert.deepEqual(play(second, "hum"), ["You hum."]);
  assert.deepEqual(play(second, "sing"), ["You sing again."]);
});

test("check warns about unnamed commands with the same pattern", async () => {
  const { checkGame } = await import("../src/check.ts");
  const game = fresh(`
game
room hall
object player in hall
command
  pattern: p"sing"
  script {
    msg("One.")
  }
command
  pattern: p"sing"
  script {
    msg("Two.")
  }
command in hall
  pattern: p"sing"
  script {
    msg("Three.")
  }
`);
  // The one in the hall has a key of its own (command:hall:sing), so only the second warns.
  assert.deepEqual(checkGame(game), [
    "game.qv:10:1: this unnamed command has the same pattern as another, so a saved game can tell them apart only by their order. Give one of them a name",
  ]);
});
