// The language's semantics (docs/qv7/language.md), checked on small games.

import { test } from "node:test";
import assert from "node:assert/strict";
import { LoadError } from "../src/game.ts";
import { loadGame } from "../src/node.ts";
import type { Game } from "../src/game.ts";
import { Decimal, List } from "../src/runtime/values.ts";
import type { Value } from "../src/runtime/values.ts";
import { saveState, loadState } from "../src/state.ts";

const META = { qv: 700, title: "Test" };

function game(source: string): Game {
  const g = loadGame(META, [{ path: "game.qv", text: `game\nroom hall\nobject player in hall\n${source}` }]);
  g.start();
  g.takeOutput();
  return g;
}

function value(g: Game, expression: string): Value {
  return g.evaluate(expression);
}

test("two ints divide to an int, and a decimal makes a decimal (decision 2)", () => {
  const g = game("");
  assert.equal(value(g, "5 / 2"), 2);
  assert.ok(value(g, "5 / 2.0") instanceof Decimal);
  assert.equal(value(g, "5 / 2.0 == 2.5"), true);
  assert.equal(value(g, "2 == 2.0"), true);
});

test("values of different types are unequal, with no conversion (decision 4)", () => {
  const g = game("");
  assert.equal(value(g, '"2" == 2'), false);
  assert.equal(value(g, "[1, [2]] == [1, [2]]"), true);
  assert.equal(value(g, '"a" + 1 + 2'), "a12");
  assert.equal(value(g, '"é😀".length'), 2);
});

test("a condition must be true, false or null (decision 3)", () => {
  const g = game("function F(x) {\n  if (x) {\n    return 1\n  }\n  return 2\n}\n");
  assert.equal(value(g, "F(null)"), 2);
  assert.throws(() => value(g, "F(0)"), /A condition must be true, false or null, but this is int 0/);
  assert.equal(value(g, "player.nothing ?? 3"), 3);
});

test("a list stored in an attribute is a copy, and locals share (decision 5)", () => {
  const g = game(`
object box in hall
  things: []

type bag
  items: ["a"]

object sack in hall is bag

function Share() {
  l = [1]
  box.things = l
  l.add(2)
  m = l
  m.add(3)
  return [box.things.count, l.count]
}

function Inherit() {
  sack.items.add("b")
  return bag.items.count
}
`);
  assert.deepEqual((value(g, "Share()") as List).items, [1, 3]);
  assert.equal(value(g, "Inherit()"), 1);
  assert.equal(value(g, "sack.items.count"), 2);
});

test("a lambda captures values when it's created (decision 6)", () => {
  const g = game(`
function Capture() {
  n = 1
  f = () => n * 10
  n = 2
  return f()
}

function Total() {
  total = 0
  for (i in 1..4) {
    total += i
  }
  return total
}
`);
  assert.equal(value(g, "Capture()"), 10);
  assert.equal(value(g, "Total()"), 10);
  assert.deepEqual((value(g, "[1, 2, 3].filter(x => x != 2).map(x => x * 2)") as List).items, [2, 6]);
  assert.throws(
    () => game("function Bad() {\n  n = 1\n  f = () => {\n    n = 2\n  }\n}\n"),
    (e: unknown) => e instanceof LoadError && /A lambda can't assign to 'n'/.test(e.message),
  );
});

test("unknown names are load errors with a line and column", () => {
  assert.throws(
    () => game("function F() {\n  msg(Missing)\n}\n"),
    (e: unknown) => e instanceof LoadError && e.errors[0] === "game.qv:5:7: Unknown name 'Missing'",
  );
});

test("defining an element Core has needs override", () => {
  assert.throws(
    () => game("function CapFirst(s) {\n  return s\n}\n"),
    (e: unknown) => e instanceof LoadError && /'CapFirst' is already defined by Core/.test(e.message),
  );
  const g = game("override function CapFirst(s) {\n  return \"!\" + s\n}\n");
  assert.equal(value(g, 'CapFirst("x")'), "!x");
});

test("an error stops the script for this turn and leaves the game playable (decision 9)", () => {
  const g = game("command\n  pattern: p\"boom\"\n  script {\n    msg(\"before\")\n    error(\"bang\")\n    msg(\"after\")\n  }\n");
  g.input("boom");
  const out = g.takeOutput().map((l) => l.text);
  assert.deepEqual(out, ["before", "Error: game.qv:8:5: bang"]);
  g.input("look");
  assert.equal(g.takeOutput()[0].text, "You are in a hall.");
});

test("a script suspended mid-turn saves as data and resumes in a new engine", () => {
  const source = `
turnscript
  enabled
  script {
    msg("The clock ticks.")
  }

command
  pattern: p"ask"
  script {
    msg("What's your name?")
    answer = Greet("Hello")
    msg("Done, {answer}.")
  }

function Greet(greeting: string): string {
  for (i in 1..2) {
    reply = GetInput()
    msg("{greeting} {reply} ({i})")
  }
  return reply
}
`;
  const first = game(source);
  first.input("ask");
  first.input("Ada");
  assert.ok(first.waiting);
  assert.deepEqual(first.takeOutput().map((l) => l.text), ["What's your name?", "Hello Ada (1)"]);

  // The whole turn is waiting, as frames: Core's parser (HandleInput, Proceed and
  // RunReading, which runs EndTurn once the command is done), the command's
  // script, and Greet, inside its loop.
  assert.deepEqual(first.vm.frames.map((f) => f.chunk.id), ["HandleInput", "Proceed", "RunReading", "command:ask.script", "Greet"]);
  const json = JSON.stringify(saveState(first));

  const second = game(source);
  loadState(second, JSON.parse(json));
  assert.ok(second.waiting);
  second.input("Grace");
  assert.ok(!second.waiting);
  assert.deepEqual(second.takeOutput().map((l) => l.text), ["Hello Grace (2)", "Done, Grace.", "The clock ticks."]);
});
