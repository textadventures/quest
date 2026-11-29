// The game's state as JSON: attributes, `firsttime` state, the random number
// generator and the interpreter's frames, including a script suspended in the
// middle of a turn. This isn't the save format (asl-700-language.md, decision
// 1, has what a save must do across game versions); it shows that nothing in
// the interpreter's state lives on the host's stack.
//
// Code isn't saved: frames and closures refer to chunks by their stable ids,
// so state only loads into the same version of the game.

import type { Game } from "./game.ts";
import { Closure, Decimal, Dictionary, GrammarLine, List, Native, RichText } from "./runtime/values.ts";
import type { Value } from "./runtime/values.ts";
import { UNSET } from "./runtime/vm.ts";
import type { Frame, Iteration, Slot } from "./runtime/vm.ts";
import { Element } from "./runtime/world.ts";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

export interface GameState {
  attributes: Record<string, Record<string, Json>>;
  seen: string[];
  random: number;
  status: string;
  waiting: Json;
  frames: Json[];
}

function encode(v: Slot): Json {
  if (v === UNSET) return { $unset: true };
  if (v === null || typeof v === "boolean" || typeof v === "number" || typeof v === "string") return v;
  if (v instanceof Decimal) return { $decimal: v.value };
  if (v instanceof RichText) return { $text: v.segments.map((s) => ({ text: s.text, styles: s.styles })) };
  if (v instanceof GrammarLine) return { $pattern: v.text };
  if (v instanceof List) return { $list: v.items.map(encode) };
  if (v instanceof Dictionary) return { $dictionary: [...v.map].map(([k, x]) => [k, encode(x)]) };
  if (v instanceof Element) return { $element: v.name };
  if (v instanceof Closure) return { $closure: v.chunk.id, self: encode(v.self), captures: v.captures.map(encode) };
  if (v instanceof Native) return { $native: v.name, receiver: encode(v.receiver) };
  const it = v as Iteration;
  return { $iteration: it.iterate.map(encode), index: it.index };
}

export function saveState(game: Game): GameState {
  const vm = game.vm;
  const attributes: GameState["attributes"] = {};
  for (const element of game.world.elements) {
    const attrs: Record<string, Json> = {};
    for (const [name, slot] of element.attrs) if (slot.kind === "value") attrs[name] = encode(slot.value);
    attributes[element.name] = attrs;
  }
  const frames = vm.frames.map((f) => ({
    chunk: f.chunk.id, pc: f.pc, locals: f.locals.map(encode), stack: f.stack.map(encode),
    self: encode(f.self), onReturn: f.onReturn,
  }));
  return {
    attributes, seen: [...game.world.seen], random: vm.random.state, status: vm.status,
    waiting: vm.waiting ? { kind: vm.waiting.kind, prompt: encode(vm.waiting.prompt ?? null) } : null,
    frames,
  };
}

/** Load state into a freshly loaded copy of the same game. */
export function loadState(game: Game, state: GameState): void {
  const vm = game.vm;
  const chunk = (id: string) => {
    const c = vm.chunks.get(id);
    if (!c) throw new Error(`The saved state refers to code this game doesn't have (${id})`);
    return c;
  };
  const decode = (j: Json): Slot => {
    if (j === null || typeof j !== "object" || Array.isArray(j)) return j as Value;
    if ("$unset" in j) return UNSET;
    if ("$decimal" in j) return new Decimal(j.$decimal as number);
    if ("$text" in j) return new RichText(j.$text as { text: string; styles: string[] }[]);
    if ("$pattern" in j) return new GrammarLine(j.$pattern as string);
    if ("$list" in j) return new List((j.$list as Json[]).map(decode) as Value[]);
    if ("$dictionary" in j) return new Dictionary(new Map((j.$dictionary as [string, Json][]).map(([k, x]) => [k, decode(x) as Value])));
    if ("$element" in j) {
      const e = game.world.get(j.$element as string);
      if (!e) throw new Error(`The saved state refers to an element this game doesn't have (${j.$element})`);
      return e;
    }
    if ("$closure" in j) return new Closure(chunk(j.$closure as string), decode(j.self) as Value, (j.captures as Json[]).map(decode) as Value[]);
    if ("$native" in j) return new Native(j.$native as string, decode(j.receiver) as Value);
    if ("$iteration" in j) return { iterate: (j.$iteration as Json[]).map(decode) as Value[], index: j.index as number };
    throw new Error("Unknown value in saved state");
  };
  for (const [name, attrs] of Object.entries(state.attributes)) {
    const element = game.world.get(name);
    if (!element) continue;
    for (const [attr, value] of Object.entries(attrs)) element.attrs.set(attr, { kind: "value", value: decode(value) as Value });
  }
  game.world.seen = new Set(state.seen);
  vm.random.state = state.random;
  vm.status = state.status as typeof vm.status;
  const waiting = state.waiting as { kind: string; prompt: Json } | null;
  vm.waiting = waiting ? { kind: waiting.kind, prompt: decode(waiting.prompt) as Value } : null;
  vm.frames = (state.frames as { [k: string]: Json }[]).map((f): Frame => ({
    chunk: chunk(f.chunk as string), pc: f.pc as number,
    locals: (f.locals as Json[]).map(decode), stack: (f.stack as Json[]).map(decode) as Value[],
    self: decode(f.self) as Value, onReturn: f.onReturn as Frame["onReturn"],
  }));
}
