// Command line for the slice: play a game, or run its walkthrough.
//
//   node src/cli.ts play <game-folder> [--seed N]
//   node src/cli.ts walkthrough <game-folder> [name] [--seed N]
//   node src/cli.ts check <game-folder>
//   node src/cli.ts publish <game-folder> [out.qvg]
//
// Output is plain text. A walkthrough prints a transcript in the same shape
// as `qv walkthrough` (docs/qv.md), so the two engines' transcripts can be
// compared line by line.

import { createInterface } from "node:readline";
import { Game, LoadError } from "./game.ts";
import { writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { loadGameFolder, packageGame } from "./node.ts";
import { checkGame } from "./check.ts";
import type { OutputLine } from "./game.ts";
import { Element } from "./runtime/world.ts";
import { List, isText, plainText } from "./runtime/values.ts";

// The transcript and summary follow `qv walkthrough` (src/Cli/WalkthroughCommand.cs and
// src/PlayerCore/HeadlessWalkthrough.cs) line for line, so the two engines' output can be
// compared directly: the corpus conformance checks rely on it.

export interface WalkthroughResult {
  name: string;
  transcript: string[];
  passed: boolean;
  /** Every step, labels and asserts included, as qv counts them. */
  stepCount: number;
  /** The 1-based step it failed at, when the failure belongs to one. */
  failedStep?: number;
  failure?: string;
}

/** A line as text: several spaces show as one, as they do in a browser, and none at the end. */
function plainLine(line: OutputLine): string {
  return line.text.replace(/[ \t]+/g, " ").trimEnd();
}

/** One step's output, tidied as qv's is: no blank lines at its start or end, and never two together. */
function print(lines: OutputLine[], into: string[]): void {
  const text = lines.map(plainLine).filter((t, i, all) => t !== "" || (i > 0 && all[i - 1] !== ""));
  while (text.length > 0 && text[text.length - 1] === "") text.pop();
  into.push(...text);
}

/** Steps with a prefix that aren't commands. `label:` and `runtime:` do nothing. */
const NOT_COMMANDS = ["menu:", "answer:", "assert:", "label:", "delay:", "tick:", "event:", "runtime:"];

/** A step's number: `tick:20` is seconds, `delay:500` is milliseconds. */
function stepNumber(step: string): number | null {
  const text = step.slice(step.indexOf(":") + 1).trim();
  return /^\d+$/.test(text) ? Number(text) : null;
}

/** Run a walkthrough element's steps on a fresh game (gap 13: `assert:` is an expression). */
export function runWalkthrough(game: Game, name?: string): WalkthroughResult {
  const walkthroughs = game.world.ofKind("walkthrough");
  const walkthrough = name ? walkthroughs.find((w) => w.name === name) : walkthroughs[0];
  if (!walkthrough) throw new Error(name ? `There's no walkthrough called '${name}'` : "The game has no walkthrough");
  const steps = game.vm.readSync(walkthrough, "steps");
  if (!(steps instanceof List)) throw new Error(`${walkthrough.name} has no steps`);

  const transcript: string[] = [];
  const stepCount = steps.items.length;
  const result = (extra: Partial<WalkthroughResult> = {}): WalkthroughResult => ({
    name: walkthrough.name, transcript, passed: extra.failure === undefined, stepCount, ...extra,
  });
  game.start();
  print(game.takeOutput(), transcript);
  // delay: is real time in the player after every step from then on. Here it's game time.
  let delay = 0;
  let elapsed = 0;
  for (let i = 0; i < stepCount; i++) {
    const step = steps.items[i];
    const number = i + 1;
    if (!isText(step)) return result({ failedStep: number, failure: "The step isn't a string." });
    const text = plainText(step);
    if (game.finished) {
      const left = stepCount - i;
      return result({ failure: `The game ended after step ${i}, with ${left} ${left === 1 ? "step" : "steps"} left.` });
    }
    if (text.startsWith("assert:")) {
      let value;
      try {
        value = game.evaluate(text.slice("assert:".length).trim());
      } catch (e) {
        transcript.push(`[${text}]`);
        return result({ failedStep: number, failure: `The assert couldn't be evaluated: ${(e as Error).message}` });
      }
      transcript.push(`[${text}: ${value === true ? "passed" : "FAILED"}]`);
      if (value !== true) return result({ failedStep: number, failure: `Assert failed: ${text.slice(7)}` });
      continue;
    }
    const prefix = NOT_COMMANDS.find((p) => text.startsWith(p));
    transcript.push(prefix ? `[${text}]` : `> ${text}`);
    switch (prefix) {
      case "label:":
      case "runtime:":
        break;
      case "event:":
        return result({ failedStep: number, failure: "'event:' steps don't run yet." });
      case "tick:": {
        const seconds = stepNumber(text);
        if (seconds === null) return result({ failedStep: number, failure: "A tick must be a whole number of seconds." });
        game.tick(seconds);
        break;
      }
      case "delay:": {
        const ms = stepNumber(text);
        if (ms === null) return result({ failedStep: number, failure: "A delay must be a whole number of milliseconds." });
        delay = ms;
        break;
      }
      case "menu:":
      case "answer:":
        if (!game.waiting) return result({ failedStep: number, failure: `Nothing is waiting for an answer, but the step is ${prefix}.` });
        game.input(text.slice(prefix.length).trim());
        break;
      default:
        game.input(text);
    }
    if (delay > 0 && !game.finished) {
      elapsed += delay;
      if (elapsed >= 1000) game.tick(Math.floor(elapsed / 1000));
      elapsed %= 1000;
    }
    const output = game.takeOutput();
    print(output, transcript);
    const error = output.find((l) => l.kind === "error");
    if (error) return result({ failedStep: number, failure: `Script error: ${error.text.replace(/^Error: /, "")}` });
  }
  return result();
}

export function walkthroughSummary(r: WalkthroughResult): string {
  if (r.passed) return `PASS ${r.name} (${r.stepCount} steps)`;
  if (r.failedStep !== undefined) return `FAIL ${r.name} at step ${r.failedStep} of ${r.stepCount}: ${r.failure}`;
  return `FAIL ${r.name}: ${r.failure}`;
}

/** What `walkthrough` prints for one walkthrough, as `qv walkthrough` does. */
export function formatWalkthrough(r: WalkthroughResult): string {
  return [`=== ${r.name} ===`, "", ...r.transcript, "", walkthroughSummary(r)].join("\n") + "\n";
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
    for (const line of lines) console.log(plainLine(line));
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
  if (command === "publish" && positional[0]) {
    const out = positional[1] ?? `${basename(resolve(positional[0]))}.qvg`;
    writeFileSync(out, packageGame(positional[0]));
    console.log(`Wrote ${out}`);
    return 0;
  }
  if (!command || !positional[0] || !["play", "walkthrough", "check"].includes(command)) {
    console.error("Usage: node src/cli.ts play|walkthrough|check|publish <game-folder> [walkthrough | out.qvg] [--seed N]");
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
  if (command === "check") {
    const warnings = checkGame(game);
    for (const w of warnings) console.log(w);
    if (warnings.length === 0) console.log("No problems found.");
    return warnings.length === 0 ? 0 : 1;
  }
  if (command === "play") {
    await play(game);
    return 0;
  }
  const name = positional[1] ?? (game.world.ofKind("walkthrough")[0] as Element | undefined)?.name;
  const result = runWalkthrough(game, name);
  process.stdout.write(formatWalkthrough(result));
  return result.passed ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = await main();
}
