// How long a turn takes, with the parser written in ASL 700 (asl-700-parser.md, Speed).
//
//   node src/bench.ts
//
// Times Cloak of Darkness's walkthrough, a generated game with 100 rooms of
// 10 objects each, whose names share nouns and adjectives so resolution has
// real work to do, with a 20-object backdrop added by extendscope, and the
// same objects crowded into one room.
// Each figure is the mean over several runs after a warm-up, so V8 has
// compiled the interpreter by then.

import { fileURLToPath } from "node:url";
import { loadGame, loadGameFolder } from "./node.ts";
import type { Game } from "./game.ts";

const ADJECTIVES = ["red", "blue", "green", "small", "large", "old", "new", "brass", "wooden", "silver"];
const NOUNS = ["key", "box", "book", "lamp", "coin", "cup", "rope", "map", "knife", "ring"];

/** A game with `rooms` rooms in a row, each with `objects` objects. */
export function generatedGame(rooms: number, objects: number): { source: string; commands: string[] } {
  const lines = [
    "game",
    "  extendscope(items, command, slot) {",
    "    for (o in GetDirectChildren(backdrop)) {",
    "      items.add(o)",
    "    }",
    "  }",
    "",
    "room backdrop",
  ];
  for (let i = 0; i < 20; i++) lines.push(`object scenery${i} in backdrop`, `  alias: "${ADJECTIVES[i % 10]} wall ${i}"`, "  scenery");
  const commands: string[] = [];
  for (let r = 0; r < rooms; r++) {
    lines.push("", `room room${r}`, `  description: "Room ${r}."`);
    if (r > 0) lines.push(`  exit south to room${r - 1}`);
    if (r < rooms - 1) lines.push(`  exit north to room${r + 1}`);
    for (let o = 0; o < objects; o++) {
      const adjective = ADJECTIVES[(r + o) % 10];
      const noun = NOUNS[(r * 3 + o) % 10];
      lines.push(`object thing${r}_${o} in room${r}`, `  alias: "${adjective} ${noun}"`, "  take", `  look: "A ${adjective} ${noun}."`);
    }
    if (r < 10) {
      const noun = NOUNS[(r * 3) % 10];
      commands.push(`x ${ADJECTIVES[r % 10]} ${noun}`, `take ${noun}`, "i", "look", "n");
    }
  }
  lines.push("", "object player in room0");
  return { source: lines.join("\n") + "\n", commands };
}

function time(make: () => Game, commands: string[], runs: number): { perTurn: number; turns: number } {
  let total = 0;
  let turns = 0;
  for (let run = -1; run < runs; run++) {
    const game = make();
    game.start();
    game.takeOutput();
    const start = performance.now();
    for (const c of commands) {
      game.input(c);
      const errors = game.takeOutput().filter((l) => l.kind === "error");
      if (errors.length > 0) throw new Error(`'${c}': ${errors[0].text}`);
    }
    // The first run warms up the JIT and isn't counted.
    if (run >= 0) {
      total += performance.now() - start;
      turns += commands.length;
    }
  }
  return { perTurn: total / turns, turns: commands.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cloak = fileURLToPath(new URL("../examples/cloak-of-darkness/", import.meta.url));
  const steps = ["l", "west", "west", "i", "x hook", "put cloak on hook", "east", "south", "x message"];
  const c = time(() => loadGameFolder(cloak), steps, 20);
  console.log(`Cloak of Darkness: ${c.perTurn.toFixed(2)} ms a turn (${c.turns} turns, mean of 20 runs)`);

  const { source, commands } = generatedGame(100, 10);
  const g = time(() => loadGame({ qv: 700, title: "Generated" }, [{ path: "game.qv", text: source }]), commands, 5);
  console.log(`Generated, 100 rooms of 10 objects and a 20-object backdrop: ${g.perTurn.toFixed(2)} ms a turn (${g.turns} turns, mean of 5 runs)`);

  // The harsh case: everything in one room, so every noun phrase is compared with 200 objects.
  const crowded = generatedGame(1, 200);
  const many = ["x red key", "take red key", "x blue box", "take blue box", "i", "look", "x green book", "drop red key"];
  const m = time(() => loadGame({ qv: 700, title: "Crowded" }, [{ path: "game.qv", text: crowded.source }]), many, 5);
  console.log(`Generated, one room of 200 objects and the backdrop: ${m.perTurn.toFixed(2)} ms a turn (${m.turns} turns, mean of 5 runs)`);
}
