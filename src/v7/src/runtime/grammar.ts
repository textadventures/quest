// Grammar lines (#3004): words, [optional] parts, | between alternatives, and
// {slots}. The engine parses a p"..." literal once, and Core's parser
// (core/parser.qv) matches against the parts, which it reads as GrammarPart
// records: `line.alternatives` is a list of alternatives, each a list of parts.

import { List, RecordType, RecordValue, setOwner } from "./values.ts";
import type { GrammarLine, Value } from "./values.ts";

export type PatternItem =
  | { kind: "word"; word: string }
  | { kind: "optional"; alternatives: PatternItem[][] }
  | { kind: "slot"; name: string; slotKind: string };

export interface Pattern {
  alternatives: PatternItem[][];
  /** Slot names in order of first appearance: the command script's locals. */
  slots: { name: string; kind: string }[];
}

// `object` is a noun phrase; the parser in core/parser.qv handles each kind.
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

/** The engine's own record type for a part of a grammar line. */
export const GRAMMAR_PART = new RecordType("GrammarPart", new Map<string, Value>([
  ["kind", "word"],         // "word", "optional" or "slot"
  ["word", null],           // for a word
  ["alternatives", null],   // for an optional part: a list of lists of parts
  ["name", null],           // for a slot
  ["slotkind", null],       // for a slot: "object", "text", "direction" or "exit"
]));

function toRecords(items: PatternItem[][]): List {
  return new List(items.map((alt) => new List(alt.map((item) => {
    const fields = new Map(GRAMMAR_PART.defaults);
    fields.set("kind", item.kind);
    if (item.kind === "word") fields.set("word", item.word);
    else if (item.kind === "optional") fields.set("alternatives", toRecords(item.alternatives));
    else {
      fields.set("name", item.name);
      fields.set("slotkind", item.slotKind);
    }
    return new RecordValue(GRAMMAR_PART, fields);
  }))));
}

/** A grammar line's alternatives as records, parsed once and shared, so frozen. */
export function grammarAlternatives(line: GrammarLine): List {
  if (!line.parsed) {
    line.parsed = toRecords(parsePattern(line.text).alternatives);
    setOwner(line.parsed, "frozen");
  }
  return line.parsed;
}
