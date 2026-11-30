// Runtime values (docs/qv7/language.md, Values).
//
// Every value is plain data or a reference to an element or compiled code by
// name, so the whole interpreter state (frames included) can be written out
// as JSON (see state.ts).

import type { Chunk } from "./compiler.ts";
import type { Element } from "./world.ts";

/** A decimal number. Plain JS numbers are ints, so `2` and `2.0` stay distinct types. */
export class Decimal {
  value: number;
  constructor(value: number) {
    this.value = value;
  }
}

export interface TextSegment {
  text: string;
  /** Text effects, outermost first: "i", "b". */
  styles: string[];
  /** A hyperlink ({object ...} or {command ...}): an object's name, or the command to send. */
  link?: TextLink;
}

export interface TextLink {
  kind: "object" | "command";
  target: string;
}

/**
 * Marked-up text: what `{i: ...}` and the other text effects produce. It's a
 * string as far as scripts are concerned (it joins, compares and converts
 * like one, on its plain text); the styles only reach the output.
 */
export class RichText {
  segments: TextSegment[];
  constructor(segments: TextSegment[]) {
    this.segments = segments;
  }
  get plain(): string {
    return this.segments.map((s) => s.text).join("");
  }
}

/** A grammar line (#3004), written p"...": the command parser reads it. */
export class GrammarLine {
  text: string;
  /** Its parts, parsed once (grammar.ts). Shared, so frozen. */
  parsed: List | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

/**
 * Who a list, dictionary or record belongs to. One stored in an attribute
 * belongs to that attribute, so changing it in place is a change to the world:
 * it's undoable, and an error while the parser is resolving (read-only mode).
 * "frozen" is for values the engine shares, which can't be changed at all.
 */
export type Owner = {
  element: Element;
  attribute: string;
  /**
   * A copy of an inherited value, not yet the element's own: it becomes its
   * own the first time it's changed (language decision 5), so reading one
   * changes nothing.
   */
  inherited?: boolean;
} | "frozen" | null;

export class List {
  items: Value[];
  owner: Owner = null;
  constructor(items: Value[] = []) {
    this.items = items;
  }
}

/** Keys are strings, and iterate in the order they were added. */
export class Dictionary {
  map: Map<string, Value>;
  owner: Owner = null;
  constructor(map = new Map<string, Value>()) {
    this.map = map;
  }
}

/** A record type: a `record` element's fields and their defaults, or one the engine defines. */
export class RecordType {
  name: string;
  fields: string[];
  defaults: Map<string, Value>;
  constructor(name: string, defaults: Map<string, Value>) {
    this.name = name;
    this.fields = [...defaults.keys()];
    this.defaults = defaults;
  }
}

/** A value of a record type: fixed fields, read and set with a dot. */
export class RecordValue {
  type: RecordType;
  fields: Map<string, Value>;
  owner: Owner = null;
  constructor(type: RecordType, fields: Map<string, Value>) {
    this.type = type;
    this.fields = fields;
  }
}

export type Container = List | Dictionary | RecordValue;

/** Mark a value and everything inside it as belonging to an owner. */
export function setOwner(v: Value, owner: Owner): void {
  if (v instanceof List) {
    v.owner = owner;
    for (const x of v.items) setOwner(x, owner);
  } else if (v instanceof Dictionary || v instanceof RecordValue) {
    v.owner = owner;
    for (const x of (v instanceof RecordValue ? v.fields : v.map).values()) setOwner(x, owner);
  }
}

/** A script value: compiled code, the `this` it runs with, and the values a lambda captured. */
export class Closure {
  chunk: Chunk;
  self: Value;
  captures: Value[];
  constructor(chunk: Chunk, self: Value, captures: Value[] = []) {
    this.chunk = chunk;
    this.self = self;
    this.captures = captures;
  }
}

/** A standard library function, or a method bound to the value before the dot. */
export class Native {
  name: string;
  receiver: Value;
  constructor(name: string, receiver: Value = null) {
    this.name = name;
    this.receiver = receiver;
  }
}

export type Value =
  | null | boolean | number | string
  | Decimal | RichText | GrammarLine | List | Dictionary | RecordValue | Element | Closure | Native;

export function isText(v: Value): v is string | RichText {
  return typeof v === "string" || v instanceof RichText;
}

export function plainText(v: string | RichText): string {
  return typeof v === "string" ? v : v.plain;
}

export function isNumber(v: Value): v is number | Decimal {
  return typeof v === "number" || v instanceof Decimal;
}

export function numberValue(v: number | Decimal): number {
  return typeof v === "number" ? v : v.value;
}

export function isCallable(v: Value): v is Closure | Native {
  return v instanceof Closure || v instanceof Native;
}

/** The language's name for a value's type, as TypeOf returns it. */
export function typeName(v: Value): string {
  if (v === null) return "null";
  if (typeof v === "boolean") return "boolean";
  if (typeof v === "number") return "int";
  if (typeof v === "string" || v instanceof RichText) return "string";
  if (v instanceof Decimal) return "decimal";
  if (v instanceof GrammarLine) return "pattern";
  if (v instanceof List) return "list";
  if (v instanceof Dictionary) return "dictionary";
  if (v instanceof RecordValue) return "record";
  if (v instanceof Closure || v instanceof Native) return "script";
  return "object";
}

/** `==`: numbers by value, strings exactly, objects by identity, lists and dictionaries by contents. */
export function equals(a: Value, b: Value): boolean {
  if (isNumber(a) && isNumber(b)) return numberValue(a) === numberValue(b);
  if (isText(a) && isText(b)) return plainText(a) === plainText(b);
  if (a instanceof GrammarLine && b instanceof GrammarLine) return a.text === b.text;
  if (a instanceof List && b instanceof List) {
    return a.items.length === b.items.length && a.items.every((x, i) => equals(x, b.items[i]));
  }
  if (a instanceof Dictionary && b instanceof Dictionary) {
    if (a.map.size !== b.map.size) return false;
    for (const [k, v] of a.map) {
      if (!b.map.has(k) || !equals(v, b.map.get(k)!)) return false;
    }
    return true;
  }
  if (a instanceof RecordValue && b instanceof RecordValue) {
    return a.type === b.type && a.type.fields.every((f) => equals(a.fields.get(f)!, b.fields.get(f)!));
  }
  return a === b;
}

/** A copy of a list or dictionary, all the way down: storing one in an attribute stores a copy. */
export function deepCopy(v: Value): Value {
  if (v instanceof List) return new List(v.items.map(deepCopy));
  if (v instanceof Dictionary) return new Dictionary(new Map([...v.map].map(([k, x]) => [k, deepCopy(x)])));
  if (v instanceof RecordValue) return new RecordValue(v.type, new Map([...v.fields].map(([k, x]) => [k, deepCopy(x)])));
  return v;
}

/**
 * A value as plain JSON-like data, for output that carries data to the host
 * (the panes, status and interface settings): text as plain text, lists as
 * arrays, dictionaries and records as objects, and elements by name. Scripts
 * are left out.
 */
export function toPlain(v: Value): unknown {
  if (v === null || typeof v === "boolean" || typeof v === "number" || typeof v === "string") return v;
  if (v instanceof RichText) return v.plain;
  if (v instanceof Decimal) return v.value;
  if (v instanceof GrammarLine) return v.text;
  if (v instanceof List) return v.items.map(toPlain);
  if (v instanceof Dictionary) return Object.fromEntries([...v.map].map(([k, x]) => [k, toPlain(x)]));
  if (v instanceof RecordValue) return Object.fromEntries([...v.fields].map(([k, x]) => [k, toPlain(x)]));
  if (v instanceof Closure || v instanceof Native) return undefined;
  return v.name;
}
