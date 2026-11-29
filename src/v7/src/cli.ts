// Command line for the slice: play a game, or run its walkthrough.
//
//   node src/cli.ts play <game-folder> [--seed N]
//   node src/cli.ts walkthrough <game-folder> [name] [--seed N]
//
// Output is plain text. A walkthrough prints a transcript in the same shape
// as `qv walkthrough` (docs/qv.md), so the two engines' transcripts can be
// compared line by line.

import { createInterface } from "node:readline";
import { Game, LoadError, loadGameFolder } from "./game.ts";
import type { OutputLine } from "./game.ts";
import { Element } from "./runtime/world.ts";
import { List, isText, plainText } from "./runtime/values.ts";

export interface WalkthroughResult {
  transcript: string[];
  passed: boolean;
  failure?: string;
}

function print(lines: OutputLine[], into: string[]): void {
  for (const line of lines) into.push(line.text);
}

/** Run a walkthrough element's steps on a fresh game (gap 13: `assert:` is an expression). */
export function runWalkthrough(game: Game, name?: string): WalkthroughResult {
  const walkthroughs = game.world.ofKind("walkthrough");
  const walkthrough = name ? walkthroughs.find((w) => w.name === name) : walkthroughs[0];
  if (!walkthrough) throw new Error(name ? `There's no walkthrough called '${name}'` : "The game has no walkthrough");
  const steps = game.vm.readSync(walkthrough, "steps");
  if (!(steps instanceof List)) throw new Error(`${walkthrough.name} has no steps`);

  const transcript: string[] = [];
  const fail = (failure: string): WalkthroughResult => ({ transcript, passed: false, failure });
  game.start();
  print(game.takeOutput(), transcript);
  for (const step of steps.items) {
    if (!isText(step)) return fail(`A step isn't a string`);
    const text = plainText(step);
    if (game.finished) return fail(`The game ended before the step "${text}"`);
    if (text.startsWith("label:")) continue;
    if (text.startsWith("assert:")) {
      const result = game.evaluate(text.slice("assert:".length).trim());
      if (result !== true) return fail(`Assert failed: ${text}`);
      continue;
    }
    transcript.push(`> ${text}`);
    game.input(text);
    const output = game.takeOutput();
    print(output, transcript);
    const error = output.find((l) => l.kind === "error");
    if (error) return fail(error.text);
  }
  if (game.finished) transcript.push("", "The game has ended.");
  return { transcript, passed: true };
}

function parseArgs(argv: string[]): { positional: string[]; seed?: number } {
  const positional: string[] = [];
  let seed: number | undefined;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--seed") seed = Number(argv[++i]);
    else positional.push(argv[i]);
  }
  return { positional, seed };
}

async function play(game: Game): Promise<void> {
  const out = (lines: OutputLine[]) => {
    for (const line of lines) console.log(line.text);
  };
  game.start();
  out(game.takeOutput());
  const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: "> " });
  rl.prompt();
  for await (const line of rl) {
    game.input(line);
    out(game.takeOutput());
    if (game.finished) {
      console.log("\nThe game has ended.");
      break;
    }
    rl.prompt();
  }
  rl.close();
}

async function main(): Promise<number> {
  const [command, ...rest] = process.argv.slice(2);
  const { positional, seed } = parseArgs(rest);
  if (!command || !positional[0] || !["play", "walkthrough"].includes(command)) {
    console.error("Usage: node src/cli.ts play|walkthrough <game-folder> [walkthrough] [--seed N]");
    return 2;
  }
  let game: Game;
  try {
    game = loadGameFolder(positional[0], { seed });
  } catch (e) {
    if (e instanceof LoadError) {
      for (const error of e.errors) console.error(error);
      return 1;
    }
    throw e;
  }
  if (command === "play") {
    await play(game);
    return 0;
  }
  const name = positional[1] ?? (game.world.ofKind("walkthrough")[0] as Element | undefined)?.name;
  const result = runWalkthrough(game, name);
  console.log(`=== ${name} ===\n`);
  for (const line of result.transcript) console.log(line);
  console.log("");
  console.log(result.passed ? `PASS ${name}` : `FAIL ${name}: ${result.failure}`);
  return result.passed ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = await main();
}
