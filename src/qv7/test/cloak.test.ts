// Cloak of Darkness, end to end: the game's own walkthrough, checked against
// the 6.x engine's output, and three longer runs that between them use every
// command the game and the slice's Core have.
//
// The longer runs' expected transcripts are this engine's output. When they were made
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
import { loadGameFolder } from "../src/node.ts";
import { formatWalkthrough, runWalkthrough } from "../src/cli.ts";

const GAME = fileURLToPath(new URL("../examples/cloak-of-darkness/", import.meta.url));
const TRANSCRIPTS = fileURLToPath(new URL("./transcripts/", import.meta.url));

function checkTranscript(name: string, actual: string): void {
  const path = TRANSCRIPTS + name + ".expected";
  if (process.env.UPDATE_TRANSCRIPTS || !existsSync(path)) writeFileSync(path, actual);
  assert.equal(actual, readFileSync(path, "utf8"));
}

test("the walkthrough's output is the same as the 6.x engine's for the original game", () => {
  // walkthrough.6x.txt is `qv walkthrough src/qv7/test/original/cloak_of_darkness.aslx` on
  // the C# engine. That file is the original as it was when this game was ported from it: the
  // docs sample (site/public/examples) has been edited since. The game has no {random: ...} in its walkthrough's path, so the two
  // engines agree exactly, down to the runner's summary line.
  const result = runWalkthrough(loadGameFolder(GAME));
  assert.ok(result.passed, result.failure);
  assert.equal(formatWalkthrough(result), readFileSync(TRANSCRIPTS + "walkthrough.6x.txt", "utf8"));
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

test("walkthrough failures are summarised as qv summarises them", async () => {
  const { loadGame } = await import("../src/node.ts");
  const { walkthroughSummary } = await import("../src/cli.ts");
  const run = (steps: string) => {
    const game = loadGame({ qv: 700, title: "T" }, [{
      path: "game.qv",
      text: `game\nroom hall\nobject player in hall\ncommand\n  pattern: p"end"\n  script {\n    finish\n  }\nwalkthrough w\n  steps: [${steps}]\n`,
    }]);
    return walkthroughSummary(runWalkthrough(game));
  };
  assert.equal(run(`"label: start", "look", "assert:player.parent == hall"`), "PASS w (3 steps)");
  assert.equal(run(`"look", "assert:player.parent == null"`), "FAIL w at step 2 of 2: Assert failed: player.parent == null");
  assert.equal(run(`"end", "look", "look"`), "FAIL w: The game ended after step 1, with 2 steps left.");
});

test("a published .qvg package plays the same, with Core frozen into it", async () => {
  const { packageGame } = await import("../src/node.ts");
  const { loadPackage, readZip } = await import("../src/package.ts");
  const bytes = packageGame(GAME);
  const paths = (await readZip(bytes)).map((e) => e.path);
  assert.equal(paths[0], "qv.json");
  assert.ok(paths.includes("foyer.qv") && paths.includes(".qv/core/parser.qv") && paths.includes(".qv/core/en/english.qv"));
  const result = runWalkthrough(await loadPackage(bytes));
  assert.equal(formatWalkthrough(result), readFileSync(TRANSCRIPTS + "walkthrough.6x.txt", "utf8"));
});
