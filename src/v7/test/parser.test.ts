// Core's command parser (core/parser.qv, docs/asl-700-parser.md), mostly
// through the two-keys game, plus the engine's support for it: records,
// read-only mode and undo.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { LoadError } from "../src/game.ts";
import { loadGame, loadGameFolder } from "../src/node.ts";
import type { Game } from "../src/game.ts";
import { formatWalkthrough, runWalkthrough } from "../src/cli.ts";
import { loadState, saveState } from "../src/state.ts";

const TWO_KEYS = fileURLToPath(new URL("../examples/two-keys/", import.meta.url));
const TRANSCRIPTS = fileURLToPath(new URL("./transcripts/", import.meta.url));

function play(game: Game, command: string): string[] {
  game.input(command);
  return game.takeOutput().map((l) => l.text);
}

function started(dir = TWO_KEYS): Game {
  const game = loadGameFolder(dir);
  game.start();
  game.takeOutput();
  return game;
}

test("the two-keys walkthrough: asking, answering, ignoring a question, and hooks that answer for the player", () => {
  const result = runWalkthrough(loadGameFolder(TWO_KEYS));
  assert.ok(result.passed, result.failure);
  const path = TRANSCRIPTS + "two-keys.expected";
  const actual = formatWalkthrough(result);
  if (process.env.UPDATE_TRANSCRIPTS || !existsSync(path)) writeFileSync(path, actual);
  assert.equal(actual, readFileSync(path, "utf8"));
});

test("an open question saves and loads as an ordinary attribute", () => {
  const first = started();
  assert.deepEqual(play(first, "x key"), ["Which do you mean, the red key or the blue key?"]);
  const json = JSON.stringify(saveState(first));
  // No script is suspended: the question is state, not a waiting frame.
  assert.equal(first.vm.frames.length, 0);
  assert.ok(!first.waiting);

  const second = started();
  loadState(second, JSON.parse(json));
  assert.deepEqual(play(second, "the blue one"), ["A small key, painted blue."]);
  assert.equal(second.evaluate("player.turns"), 1);
});

test("undo takes back a turn, an open question, and works after loading", () => {
  const game = started();
  assert.deepEqual(play(game, "undo"), ["Nothing to undo!"]);
  play(game, "take blue key");
  play(game, "unlock door with key");
  assert.equal(game.evaluate("door.locked"), false);
  play(game, "drop blue key");
  // So that neither key is IT, and X KEY asks.
  play(game, "x door");
  play(game, "x key");
  assert.equal(game.evaluate("player.parserquestion != null"), true);

  const loaded = started();
  loadState(loaded, JSON.parse(JSON.stringify(saveState(game))));
  assert.deepEqual(play(loaded, "undo"), ["Undo: x key"]);
  assert.equal(loaded.evaluate("player.parserquestion == null"), true);
  assert.deepEqual(play(loaded, "undo"), ["Undo: x door"]);
  assert.deepEqual(play(loaded, "undo"), ["Undo: drop blue key"]);
  assert.equal(loaded.evaluate("blue_key.parent == player"), true);
  assert.deepEqual(play(loaded, "undo"), ["Undo: unlock door with key"]);
  assert.equal(loaded.evaluate("door.locked and hall_door.locked"), true);
  // An UNDO isn't itself a turn to undo, and turn scripts don't run for it.
  assert.deepEqual(play(loaded, "undo"), ["Undo: take blue key"]);
  assert.equal(loaded.evaluate("player.turns"), 0);
  assert.deepEqual(play(loaded, "undo"), ["Nothing to undo!"]);
});

const META = { qv: 700, title: "Test" };

function small(source: string): Game {
  const game = loadGame(META, [{ path: "game.qv", text: `game\nroom hall\nobject player in hall\nobject ball in hall\n  take\n${source}` }]);
  game.start();
  game.takeOutput();
  return game;
}

test("hooks the parser runs can't change the world or print (read-only mode)", () => {
  const writes = small("object lamp in hall\n  extendscope(items, command, slot) {\n    this.used = true\n  }\n");
  const out = play(writes, "take ball");
  assert.equal(out.length, 1);
  assert.match(out[0], /^Error: game\.qv:8:5: Setting lamp\.used isn't allowed while the parser is resolving a command$/);
  assert.equal(writes.evaluate("lamp.used"), null);
  // The game stays playable.
  assert.equal(writes.evaluate("ball.parent == hall"), true);

  const prints = small("object lamp in hall\n  disambiguate(candidates, command, slot, reading) {\n    msg(\"hello\")\n  }\n");
  assert.match(play(prints, "take lamp")[0], /Printing isn't allowed while the parser is resolving a command/);

  const lists = small("object lamp in hall\n  seen: []\n  extendscope(items, command, slot) {\n    this.seen.add(command)\n  }\n");
  assert.match(play(lists, "take ball")[0], /Changing lamp\.seen isn't allowed while the parser is resolving a command/);
});

test("a command's scope is where the parser looks first, then everything visible", () => {
  const game = small("command\n  pattern: p\"wave {object}\"\n  scope: inventory\n  script {\n    msg(\"You wave {GetDisplayName(object)}.\")\n  }\n");
  assert.deepEqual(play(game, "wave ball"), ["You wave a ball."]);
});

test("records have fixed fields, defaults, copies in attributes and `is`", () => {
  const game = small(`
record Point
  x: 0
  y: 0
  tags: []

object marker in hall
  at: null

function Make() {
  p = Point(1, y: 2)
  marker.at = p
  p.x = 10
  return [p.x, p.y, marker.at.x, p is Point, Point() == Point(0, 0)]
}
`);
  const result = game.evaluate("Make()");
  assert.deepEqual((result as { items: unknown[] }).items, [10, 2, 1, true, true]);
  assert.throws(() => game.evaluate("Point().z"), /A Point has no field 'z'/);
  assert.throws(() => game.evaluate("Point(w: 1)"), /A Point has no field 'w'/);
  assert.throws(
    () => small("record Bad\n  f() {\n    return 1\n  }\n"),
    (e: unknown) => e instanceof LoadError && /A record's fields have plain values/.test(e.message),
  );
});

test("the exit check reports an exit with no way back, unless it's oneway, look-only or leads nowhere", async () => {
  const { checkGame } = await import("../src/check.ts");
  const game = loadGame(META, [{
    path: "game.qv",
    text: [
      "game", "room hall", "  exit north to cellar", "  exit down to cellar oneway", "  exit east to garden",
      "    lookonly", "  exit west", "room cellar", "room garden", "object player in hall", "",
    ].join("\n"),
  }]);
  assert.deepEqual(checkGame(game), ["game.qv:3:3: no exit leads back from cellar to hall. If that's intended, mark this exit oneway"]);
  assert.deepEqual(checkGame(loadGameFolder(TWO_KEYS)), []);
  assert.deepEqual(checkGame(loadGameFolder(fileURLToPath(new URL("../examples/cloak-of-darkness/", import.meta.url)))), []);
});
