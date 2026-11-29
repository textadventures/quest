// The game's state as JSON: attributes, `firsttime` state, the random number
// generator and the interpreter's frames, including a script suspended in the
// middle of a turn. This isn't the save format (asl-700-language.md, decision
// 1, has what a save must do across game versions); it shows that nothing in
// the interpreter's state lives on the host's stack. The undo history goes
// with it (gap 11), so undo works after loading.
//
// Code isn't saved: frames and closures refer to chunks by their stable ids,
// so state only loads into the same version of the game.

import type { Game } from "./game.ts";
import { Closure, Decimal, Dictionary, GrammarLine, List, Native, RecordValue, RichText, setOwner } from "./runtime/values.ts";
import type { RecordType, Value } from "./runtime/values.ts";
import { GRAMMAR_PART } from "./runtime/grammar.ts";
import type { AttrSlot, Change, TurnLog } from "./runtime/world.ts";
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
  turns: Json[];
}

function encode(v: Slot): Json {
  if (v === UNSET) return { $unset: true };
  if (v === null || typeof v === "boolean" || typeof v === "number" || typeof v === "string") return v;
  if (v instanceof Decimal) return { $decimal: v.value };
  if (v instanceof RichText) return { $text: v.segments.map((s) => ({ text: s.text, styles: s.styles })) };
  if (v instanceof GrammarLine) return { $pattern: v.text };
  if (v instanceof List) return { $list: v.items.map(encode) };
  if (v instanceof Dictionary) return { $dictionary: [...v.map].map(([k, x]) => [k, encode(x)]) };
  if (v instanceof RecordValue) return { $record: v.type.name, fields: [...v.fields].map(([k, x]) => [k, encode(x)]) };
  if (v instanceof Element) return { $element: v.name };
  if (v instanceof Closure) return { $closure: v.chunk.id, self: encode(v.self), captures: v.captures.map(encode) };
  if (v instanceof Native) return { $native: v.name, receiver: encode(v.receiver) };
  const it = v as Iteration;
  return { $iteration: it.iterate.map(encode), index: it.index };
}

function encodeSlot(slot: AttrSlot | undefined): Json {
  if (slot === undefined) return { absent: true };
  if (slot.kind === "value") return { value: encode(slot.value) };
  if (slot.kind === "code") return { code: slot.chunk.id, mode: slot.mode };
  return { alias: slot.element.name, attribute: slot.attribute };
}

function encodeTurn(t: TurnLog): Json {
  const changes = t.changes.map((c: Change): Json =>
    c.kind === "seen" ? { seen: c.key } : { element: c.element.name, name: c.name, old: encodeSlot(c.old) });
  return { input: t.input, random: t.random, start: !!t.start, discard: !!t.discard, changes };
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
    turns: game.world.turns.map(encodeTurn),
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
    if ("$record" in j) {
      const name = j.$record as string;
      const type: RecordType | undefined = name === GRAMMAR_PART.name ? GRAMMAR_PART : game.world.get(name)?.recordType;
      if (!type) throw new Error(`The saved state refers to a record type this game doesn't have (${name})`);
      return new RecordValue(type, new Map((j.fields as [string, Json][]).map(([k, x]) => [k, decode(x) as Value])));
    }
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
  const element = (name: string) => {
    const e = game.world.get(name);
    if (!e) throw new Error(`The saved state refers to an element this game doesn't have (${name})`);
    return e;
  };
  for (const [name, attrs] of Object.entries(state.attributes)) {
    const e = game.world.get(name);
    if (!e) continue;
    for (const [attr, slot] of [...e.attrs]) if (slot.kind === "value" && !(attr in attrs)) e.attrs.delete(attr);
    for (const [attr, value] of Object.entries(attrs)) {
      const v = decode(value) as Value;
      setOwner(v, { element: e, attribute: attr });
      e.attrs.set(attr, { kind: "value", value: v });
    }
  }
  const decodeSlot = (j: { [k: string]: Json }): AttrSlot | undefined => {
    if ("absent" in j) return undefined;
    if ("value" in j) return { kind: "value", value: decode(j.value) as Value };
    if ("code" in j) return { kind: "code", chunk: chunk(j.code as string), mode: j.mode as "eval" | "callable" };
    return { kind: "alias", element: element(j.alias as string), attribute: j.attribute as string };
  };
  game.world.turns = (state.turns as { [k: string]: Json }[]).map((t): TurnLog => ({
    input: t.input as string, random: t.random as number, start: t.start as boolean, discard: t.discard as boolean,
    changes: (t.changes as { [k: string]: Json }[]).map((c): Change => "seen" in c
      ? { kind: "seen", key: c.seen as string }
      : { kind: "attr", element: element(c.element as string), name: c.name as string, old: decodeSlot(c.old as { [k: string]: Json }) }),
  }));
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
