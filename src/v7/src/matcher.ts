// TEMPORARY command matcher, for the vertical slice only.
//
// The real command parser is #2852's, written in ASL 700 as part of Core
// (asl-700.md, Command parser). This stands in for it with the least that
// plays Cloak of Darkness: it matches the input against every command's
// grammar line (#3004: words, [optional] parts, | alternatives and {slots}),
// resolves object slots by exact name or alt against Core's scope functions,
// and picks a reading by a fixed score. There are no noun phrases, pronouns,
// lists, disambiguation questions or hooks. Delete it when the parser lands.

import type { Value } from "./runtime/values.ts";
import { GrammarLine, List, isText, plainText } from "./runtime/values.ts";
import type { VM } from "./runtime/vm.ts";
import { Element } from "./runtime/world.ts";

type PatternItem =
  | { kind: "word"; word: string }
  | { kind: "optional"; alternatives: PatternItem[][] }
  | { kind: "slot"; name: string; slotKind: string };

export interface Pattern {
  alternatives: PatternItem[][];
  /** Slot names in order of first appearance: the command script's locals. */
  slots: { name: string; kind: string }[];
}

const SLOT_KINDS = new Set(["object", "exit", "direction", "text"]);

/** Parse a grammar line: `hang [up] {object} | put {object} on {container}`. */
export function parsePattern(text: string): Pattern {
  let pos = 0;
  const slots: { name: string; kind: string }[] = [];
  const fail = (detail: string): never => {
    throw new Error(`In the grammar line "${text}": ${detail}`);
  };
  const skip = () => {
    while (text[pos] === " " || text[pos] === "\t") pos++;
  };
  const sequence = (closers: string): PatternItem[] => {
    const items: PatternItem[] = [];
    for (;;) {
      skip();
      const c = text[pos];
      if (c === undefined || c === "|" || closers.includes(c)) return items;
      if (c === "[") {
        pos++;
        items.push({ kind: "optional", alternatives: alternatives("]") });
        if (text[pos] !== "]") fail("a [ has no matching ]");
        pos++;
      } else if (c === "{") {
        const end = text.indexOf("}", pos);
        if (end < 0) fail("a { has no matching }");
        const [name, kind = "object"] = text.slice(pos + 1, end).split(":").map((s) => s.trim());
        if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(name)) fail(`'${name}' isn't a slot name`);
        if (!SLOT_KINDS.has(kind)) fail(`'${kind}' isn't a slot kind (the slice knows ${[...SLOT_KINDS].join(", ")})`);
        if (!slots.some((s) => s.name === name)) slots.push({ name, kind });
        items.push({ kind: "slot", name, slotKind: kind });
        pos = end + 1;
      } else {
        const start = pos;
        while (pos < text.length && !" \t|[]{}".includes(text[pos])) pos++;
        if (closers.includes(text[pos] ?? "") && pos === start) return items;
        items.push({ kind: "word", word: text.slice(start, pos).toLowerCase() });
      }
    }
  };
  const alternatives = (closer: string): PatternItem[][] => {
    const alts = [sequence(closer)];
    while (text[pos] === "|") {
      pos++;
      alts.push(sequence(closer));
    }
    return alts;
  };
  const result = alternatives("");
  if (pos < text.length) fail(`unexpected '${text[pos]}'`);
  if (result.some((alt) => alt.length === 0)) fail("an alternative is empty");
  return { alternatives: result, slots };
}

interface Reading {
  /** Words for each slot, and the kind it has in this alternative. */
  slots: Map<string, { words: string[]; kind: string }>;
  literals: number;
}

function* matchSequence(items: PatternItem[], words: string[], i: number, reading: Reading): Generator<{ end: number; reading: Reading }> {
  if (items.length === 0) {
    yield { end: i, reading };
    return;
  }
  const [item, ...rest] = items;
  if (item.kind === "word") {
    if (words[i] === item.word) {
      yield* matchSequence(rest, words, i + 1, { ...reading, literals: reading.literals + 1 });
    }
  } else if (item.kind === "optional") {
    for (const alt of item.alternatives) yield* matchSequence([...alt, ...rest], words, i, reading);
    yield* matchSequence(rest, words, i, reading);
  } else {
    for (let end = i + 1; end <= words.length; end++) {
      const slots = new Map(reading.slots);
      slots.set(item.name, { words: words.slice(i, end), kind: item.slotKind });
      yield* matchSequence(rest, words, end, { ...reading, slots });
    }
  }
}

export type MatchResult =
  | { kind: "command"; command: Element; args: Value[] }
  | { kind: "unresolved"; command: Element; slotKind: string; words: string[]; slotCount: number }
  | { kind: "none" };

export class Matcher {
  private vm: VM;
  private commands: { element: Element; pattern: Pattern }[];

  constructor(vm: VM, commands: { element: Element; pattern: Pattern }[]) {
    this.vm = vm;
    this.commands = commands;
  }

  match(input: string): MatchResult {
    const words = input.trim().toLowerCase().split(/\s+/).filter((w) => w !== "");
    if (words.length === 0) return { kind: "none" };
    let best: { score: number[]; result: MatchResult } | null = null;
    for (const { element, pattern } of this.commands) {
      if (!this.active(element)) continue;
      for (const alt of pattern.alternatives) {
        for (const { end, reading } of matchSequence(alt, words, 0, { slots: new Map(), literals: 0 })) {
          if (end !== words.length) continue;
          const result = this.resolve(element, pattern, reading);
          if (result.kind === "none") continue;
          // Readings whose slots all resolve beat ones that don't, the game's own
          // commands beat Core's, and more literal words beat fewer.
          const score = [result.kind === "command" ? 1 : 0, element.origin === "game" ? 1 : 0, reading.literals];
          if (!best || compareScores(score, best.score) > 0) best = { score, result };
        }
      }
    }
    return best?.result ?? { kind: "none" };
  }

  /** A command `in` a room only works there; one `in` an object, while it's in scope (gap 6). */
  private active(command: Element): boolean {
    const slot = command.attrs.get("parent");
    if (slot?.kind !== "value" || slot.value === null) return true;
    const place = slot.value as Element;
    const pov = this.vm.readSync(this.vm.world.get("game")!, "pov") as Element;
    if (place.kind === "object" && this.vm.readSync(place, "isroom") === true) return this.vm.readSync(pov, "parent") === place;
    return this.scope("ScopeVisible").includes(place);
  }

  private resolve(command: Element, pattern: Pattern, reading: Reading): MatchResult {
    const args: Value[] = [];
    let unresolved: MatchResult | null = null;
    const objectSlots = pattern.slots.filter((s) => s.kind === "object").length;
    for (const slot of pattern.slots) {
      const matched = reading.slots.get(slot.name);
      if (!matched) {
        args.push(null); // an optional slot left out
        continue;
      }
      const { words, kind } = matched;
      if (kind === "direction" && this.direction(words.join(" ")) === null) return { kind: "none" };
      const value = this.resolveSlot(command, kind, words);
      if (value === undefined) {
        unresolved ??= { kind: "unresolved", command, slotKind: kind, words, slotCount: objectSlots };
        args.push(null);
      } else {
        args.push(value);
      }
    }
    return unresolved ?? { kind: "command", command, args };
  }

  private resolveSlot(command: Element, kind: string, words: string[]): Value | undefined {
    const phrase = (words[0] === "the" && words.length > 1 ? words.slice(1) : words).join(" ");
    if (kind === "text") return words.join(" ");
    if (kind === "exit" || kind === "direction") {
      const game = this.vm.world.get("game")!;
      const room = this.vm.readSync(this.vm.readSync(game, "pov") as Element, "parent") as Element;
      const direction = kind === "direction" ? this.direction(phrase) : null;
      for (const exit of this.vm.world.children(room, "exit")) {
        const alias = this.vm.readSync(exit, "alias");
        if (!isText(alias)) continue;
        if (direction !== null ? plainText(alias) === direction : this.directionWords(plainText(alias)).includes(phrase)) return exit;
      }
      return undefined;
    }
    // Objects: the command's preferred scope first (scope: inventory), then everything visible.
    const preferred = this.vm.readSync(command, "scope");
    const scopes = preferred === "inventory" ? ["ScopeInventory", "ScopeVisible"] : ["ScopeVisible"];
    for (const fn of scopes) {
      for (const o of this.scope(fn)) {
        if (this.names(o).includes(phrase)) return o;
      }
    }
    return undefined;
  }

  private scope(fn: string): Element[] {
    const list = this.vm.callSync(this.vm.global(fn), []);
    return list instanceof List ? (list.items.filter((x) => x instanceof Element) as Element[]) : [];
  }

  private names(o: Element): string[] {
    const alias = this.vm.readSync(o, "alias");
    const names = [isText(alias) ? plainText(alias) : o.name];
    const alt = this.vm.readSync(o, "alt");
    if (alt instanceof List) for (const a of alt.items) if (isText(a)) names.push(plainText(a));
    return names.map((n) => n.toLowerCase());
  }

  /**
   * A direction slot only matches one of Core's directions (game.directions),
   * by the language's grammar line for it (`patterns.north` is `north | n`).
   */
  private direction(phrase: string): string | null {
    const directions = this.vm.readSync(this.vm.world.get("game")!, "directions");
    if (!(directions instanceof List)) return null;
    for (const d of directions.items) {
      if (isText(d) && this.directionWords(plainText(d)).includes(phrase)) return plainText(d);
    }
    return null;
  }

  private directionWords(direction: string): string[] {
    const patterns = this.vm.world.get("patterns");
    const line = patterns ? this.vm.readSync(patterns, direction) : null;
    if (!(line instanceof GrammarLine)) return [direction.toLowerCase()];
    return parsePattern(line.text).alternatives.map((alt) => alt.map((i) => (i.kind === "word" ? i.word : "")).join(" "));
  }
}

function compareScores(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}
