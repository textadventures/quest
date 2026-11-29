// Cloak of Darkness, end to end: the game's own walkthrough, and three
// longer runs that between them use every command the game and the slice's
// Core have.
//
// The expected transcripts are this engine's output. When they were made
// (November 2026), each was compared line by line with the C# engine's for
// site/public/examples/cloak_of_darkness.aslx (`qv walkthrough`, and
// `qv play --seed 1234` with the same commands). They matched except where
// {random: ...} picked differently, since the engines' generators differ.
// Regenerate with UPDATE_TRANSCRIPTS=1 node --test test/cloak.test.ts, and
// compare with the C# engine again if anything but the random lines changes.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadGameFolder } from "../src/game.ts";
import { runWalkthrough } from "../src/cli.ts";

const GAME = fileURLToPath(new URL("../examples/cloak-of-darkness/", import.meta.url));
const TRANSCRIPTS = fileURLToPath(new URL("./transcripts/", import.meta.url));

function checkTranscript(name: string, actual: string): void {
  const path = TRANSCRIPTS + name + ".expected";
  if (process.env.UPDATE_TRANSCRIPTS || !existsSync(path)) writeFileSync(path, actual);
  assert.equal(actual, readFileSync(path, "utf8"));
}

test("the game's walkthrough passes, with the expected transcript", () => {
  const result = runWalkthrough(loadGameFolder(GAME));
  assert.equal(result.failure, undefined);
  assert.ok(result.passed);
  checkTranscript("walkthrough", result.transcript.join("\n") + "\n");
});

for (const name of ["explore", "hook", "lose"]) {
  test(`playing '${name}' gives the expected transcript`, () => {
    const game = loadGameFolder(GAME, { seed: 1234 });
    game.start();
    const out = game.takeOutput().map((l) => l.text);
    const commands = readFileSync(TRANSCRIPTS + name + ".commands", "utf8").split("\n").filter(Boolean);
    for (const command of commands) {
      assert.ok(!game.finished, `the game ended before '${command}'`);
      game.input(command);
      const lines = game.takeOutput();
      assert.deepEqual(lines.filter((l) => l.kind === "error"), [], `'${command}' raised an error`);
      out.push(`> ${command}`, ...lines.map((l) => l.text));
    }
    if (game.finished) out.push("", "The game has ended.");
    checkTranscript(name, out.join("\n") + "\n");
  });
}

test("the same seed gives the same game", () => {
  const run = () => {
    const game = loadGameFolder(GAME, { seed: 99 });
    game.start();
    for (const c of ["s", "smell", "look", "look", "look", "look"]) game.input(c);
    return game.takeOutput().map((l) => l.text);
  };
  assert.deepEqual(run(), run());
});
