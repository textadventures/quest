// Checks of a game that don't need it to be played: what `qv check` will do
// for ASL 700. The slice has one, the exits rule in asl-700-syntax.md: an exit
// with no way back is the commonest map mistake, so one is reported unless
// it's marked `oneway`.

import type { Game } from "./game.ts";
import { Element } from "./runtime/world.ts";

function value(e: Element, name: string): unknown {
  const slot = e.lookup(name)?.slot;
  return slot?.kind === "value" ? slot.value : undefined;
}

/**
 * Exits that lead somewhere with no exit leading back. Skipped: exits marked
 * `oneway`, look-only exits (`lookonly`), and exits with no `to`, which are
 * usually there to run a script.
 */
export function checkExits(game: Game): string[] {
  const world = game.world;
  const warnings: string[] = [];
  for (const exit of world.ofKind("exit")) {
    if (exit.origin !== "game") continue;
    const to = value(exit, "to");
    const from = value(exit, "parent");
    if (!(to instanceof Element) || !(from instanceof Element)) continue;
    if (value(exit, "oneway") === true || value(exit, "lookonly") === true) continue;
    const back = world.children(to, "exit").some((e) => value(e, "to") === from);
    if (!back) {
      warnings.push(`${exit.where}: no exit leads back from ${to.name} to ${from.name}. If that's intended, mark this exit oneway`);
    }
  }
  return warnings;
}

/**
 * Unnamed commands with the same pattern: a save tells them apart only by
 * their order, so adding one before the other would mix up their state.
 */
export function checkCommandKeys(game: Game): string[] {
  return game.world.ofKind("command")
    .filter((c) => c.origin === "game" && /^command:.*#\d+$/.test(c.name))
    .map((c) => `${c.where}: this unnamed command has the same pattern as another, so a saved game can tell them apart only by their order. Give one of them a name`);
}

export function checkGame(game: Game): string[] {
  return [...checkExits(game), ...checkCommandKeys(game)];
}
