// Loading a game into a world, and playing it turn by turn. This module runs
// anywhere: node.ts reads game folders from disk, and package.ts reads .qvg
// packages, in Node or the browser.
//
// A game is a folder with a qv.json at its root (docs/qv7/syntax.md, Files).
// Every .qv file under it is read after Core, its libraries' (libraries/<name>/)
// before its own, each in path order by code point (language decision 7). Loading is two passes: the first creates every
// element, the second fills in attributes and compiles scripts, so names can
// refer to elements in any file. Every global name a script uses is checked
// at the end, so a typo is a load error with a line and column, not a
// surprise in the middle of play.

import { EDITOR_ELEMENTS } from "./syntax/ast.ts";
import type { AttributeNode, Block, ElementNode, Expr, Param, ParsedFile } from "./syntax/ast.ts";
import { SourceFile, SyntaxError } from "./syntax/lexer.ts";
import { parseExpression, parseFile } from "./syntax/parser.ts";
import { compile } from "./runtime/compiler.ts";
import type { Chunk } from "./runtime/compiler.ts";
import { natives, methods } from "./runtime/stdlib.ts";
import { Closure, Decimal, Dictionary, GrammarLine, List, RecordType, RichText, equals, isText, plainText, setOwner, toPlain } from "./runtime/values.ts";
import type { TextSegment, Value } from "./runtime/values.ts";
import { ScriptError, VM } from "./runtime/vm.ts";
import type { Output, Suspended } from "./runtime/vm.ts";
import { Element, World, isCommandKind, loadsBefore } from "./runtime/world.ts";
import type { AttrSlot, Origin, RuntimeKind } from "./runtime/world.ts";
import { parsePattern } from "./runtime/grammar.ts";
import type { Pattern } from "./runtime/grammar.ts";

/** Compares paths by code point, so the order doesn't depend on the machine (decision 7). */
export function byCodePoint(a: string, b: string): number {
  const x = [...a].map((c) => c.codePointAt(0)!);
  const y = [...b].map((c) => c.codePointAt(0)!);
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i];
  return x.length - y.length;
}

export interface SourceText {
  path: string;
  text: string;
}

export class LoadError extends Error {
  errors: string[];
  constructor(errors: string[]) {
    super(errors.join("\n"));
    this.errors = errors;
  }
}

// --- Loading ---

/**
 * An unnamed command's key: `command:` and its pattern, normalised (spaces
 * collapsed, and lowercased, since patterns match without regard to case),
 * with the room or object it's in first if it has one. A pattern that refers
 * to a strings entry is keyed by the reference. Null if it has no pattern.
 */
export function commandKey(node: ElementNode): string | null {
  const attr = node.body.find((a) => a.kind === "value" && a.name === "pattern");
  if (!attr || attr.kind !== "value") return null;
  const v = attr.value;
  let text: string;
  if (v.kind === "pattern") text = v.text.trim().replace(/\s+/g, " ").toLowerCase();
  else if (v.kind === "member" && v.object.kind === "name") text = `${v.object.name}.${v.name}`;
  else return null;
  return `command:${node.parent ? node.parent + ":" : ""}${text}`;
}

interface Pending {
  element: Element;
  node: ElementNode | { exit: true; body: AttributeNode[] };
  file: ParsedFile;
  source: SourceFile;
}

class Loader {
  world = new World();
  errors: string[] = [];
  chunks: Chunk[] = [];
  patterns = new Map<Element, Pattern>();
  private pending: Pending[] = [];
  private later: (() => void)[] = [];
  private fixups: (() => void)[] = [];
  private unnamed = new Map<string, number>();
  /** `name += [...]` and `name -= [...]`, by element and attribute, in the order they're written. */
  private extensions = new Map<Element, Map<string, { op: "+=" | "-="; change: List }[]>>();

  error(source: SourceFile, offset: number, detail: string): void {
    this.errors.push(new SyntaxError(source, offset, detail).message);
  }

  /**
   * Names for elements without one. They aren't identifiers, so they can't
   * clash with an author's. A save refers to elements by name, and `firsttime`
   * state is keyed by it, so a name should stay the same when the game changes.
   * An unnamed command is named by its pattern (and where it is, if it's `in`
   * a room or object), which other commands being added doesn't change. Two
   * with the same pattern fall back to their order among themselves, which
   * `check` warns about. Anything else unnamed has nothing better to go on
   * than its order.
   */
  private generatedName(node: ElementNode): string {
    const key = node.kind === "command" ? commandKey(node) : null;
    if (key === null) {
      const n = (this.unnamed.get(node.kind) ?? 0) + 1;
      this.unnamed.set(node.kind, n);
      return `${node.kind}#${n}`;
    }
    if (!this.world.get(key)) return key;
    const n = (this.unnamed.get(key) ?? 1) + 1;
    this.unnamed.set(key, n);
    return `${key}#${n}`;
  }

  /**
   * Make sure an element can have this name, and report it if not. Core,
   * then libraries, then the game load: a later one can replace an earlier
   * one's element with `override`. An earlier one's command or verb only
   * clashes with another command or verb, and anything else can share its name.
   */
  private claimName(name: string, kind: RuntimeKind, override: boolean, source: SourceFile, start: number): boolean {
    const shares = (e: Element) => isCommandKind(e.kind) && !isCommandKind(kind) && loadsBefore(e.origin, source.origin);
    const all = this.world.named(name);
    const existing = all.filter((e) => !shares(e)).pop();
    const owner = (e: Element) => (e.origin === "core" ? "Core" : `a library (${e.where})`);
    if (!existing) {
      if (!override) return true;
      const shared = all[0];
      this.error(source, start, shared
        ? `'override' isn't needed: '${name}' is a ${shared.kind} in ${owner(shared)}, and ${kind} ${name} doesn't replace it`
        : `'override' but neither Core nor a library has an element called '${name}'`);
      return false;
    }
    if (!loadsBefore(existing.origin, source.origin)) {
      this.error(source, start, `'${name}' is defined twice`);
      return false;
    }
    if (!override) {
      this.error(source, start, `'${name}' is already defined by ${owner(existing)}. To replace it, write 'override ${kind} ${name}'`);
      return false;
    }
    this.world.remove(existing);
    this.pending = this.pending.filter((p) => p.element !== existing);
    return true;
  }

  addFile(file: ParsedFile, origin: Origin): void {
    const source = new SourceFile(file.path, file.source);
    source.origin = origin;
    for (const node of file.elements) {
      if (EDITOR_ELEMENTS.has(node.kind)) continue; // only the editor reads these
      let name = node.name;
      if (node.kind === "game" || node.kind === "interface") name = node.kind;
      if (name === null) name = this.generatedName(node);

      if (node.kind === "strings") {
        // Strings merge entry by entry, with no override (tutorial draft, translated text).
        const existing = this.world.named(name).find((e) => e.kind === "strings");
        if (existing) {
          this.pending.push({ element: existing, node, file, source });
          continue;
        }
      }
      if (!this.claimName(name, node.kind, !!node.override, source, node.start)) continue;

      const element = new Element(name, node.kind === "room" ? "object" : node.kind, origin);
      const at = source.position(node.start);
      element.where = `${source.path}:${at.line}:${at.column}`;
      this.world.add(element);
      this.pending.push({ element, node, file, source });
      if (node.kind === "room") element.attrs.set("isroom", { kind: "value", value: true });

      for (const exit of node.body) {
        if (exit.kind !== "exit") continue;
        const exitElement = new Element(exit.as ?? `${name}/${exit.direction}`, "exit", origin);
        const at = source.position(exit.start);
        exitElement.where = `${source.path}:${at.line}:${at.column}`;
        if (!this.claimName(exitElement.name, "exit", false, source, exit.start)) continue;
        this.world.add(exitElement);
        exitElement.attrs.set("alias", { kind: "value", value: exit.direction });
        exitElement.attrs.set("parent", { kind: "value", value: element });
        if (exit.oneway) exitElement.attrs.set("oneway", { kind: "value", value: true });
        this.pending.push({ element: exitElement, node: { exit: true, body: exit.body }, file, source });
        if (exit.to) this.later.push(() => this.link(exitElement, "to", exit.to!, source, exit.start));
      }
    }
  }

  private link(element: Element, attribute: string, target: string, source: SourceFile, offset: number): void {
    const found = this.world.get(target, source.origin);
    if (!found) this.error(source, offset, `There's no element called '${target}'`);
    else element.attrs.set(attribute, { kind: "value", value: found });
  }

  finish(meta: Record<string, unknown>): void {
    for (const f of this.later) f();
    // Types and places first, since attributes extending inherited lists need them.
    for (const { element, node, source } of this.pending) {
      if ("exit" in node) {
        this.addDefaultType(element, "defaultexit");
        continue;
      }
      for (const typeName of node.types) {
        const type = this.world.get(typeName, source.origin);
        if (!type || type.kind !== "type") this.error(source, node.start, `'${typeName}' isn't a type`);
        else element.types.push(type);
      }
      if (node.kind === "object" || node.kind === "room") this.addDefaultType(element, "defaultobject");
      if (node.kind === "game") this.addDefaultType(element, "defaultgame");
      if (node.kind === "interface") this.addDefaultType(element, "defaultinterface");
      if (node.kind === "verb") this.addDefaultType(element, "defaultverb");
      if (node.kind === "timer") this.addDefaultType(element, "defaulttimer");
      if (node.parent) this.link(element, "parent", node.parent, source, node.start);
      else if (node.kind === "object" || node.kind === "room") element.attrs.set("parent", { kind: "value", value: null });
    }
    // qv.json's metadata is readable as game.title, game.author and so on.
    const game = this.world.get("game");
    if (game) {
      for (const [key, value] of Object.entries(meta)) {
        if (typeof value === "string" || typeof value === "number") game.attrs.set(key, { kind: "value", value });
      }
    }
    // Data before scripts, since a command's grammar line says what its script's
    // slot locals are.
    const isData = (a: AttributeNode | { kind: "exit" }) => a.kind === "flag" || a.kind === "value" || a.kind === "extend";
    for (const p of this.pending) {
      for (const attr of p.node.body) if (attr.kind !== "exit" && isData(attr)) this.attribute(p, attr);
    }
    for (const fixup of this.fixups) fixup();
    this.extendLists();
    for (const command of this.world.ofKind("command", "verb")) this.addPattern(command);
    for (const p of this.pending) {
      if (!("exit" in p.node) && p.node.kind === "function" && p.node.func) {
        const chunk = this.compile(p, p.element.name, { params: p.node.func.params, body: p.node.func.body });
        if (chunk) p.element.attrs.set("script", { kind: "code", mode: "callable", chunk });
      }
      for (const attr of p.node.body) if (attr.kind !== "exit" && !isData(attr)) this.attribute(p, attr);
    }
    for (const element of this.world.ofKind("record")) this.addRecordType(element);
    this.checkGlobals();
    // Lists, dictionaries and records in attributes belong to them (see values.ts, Owner).
    for (const element of this.world.elements) {
      for (const [name, slot] of element.attrs) if (slot.kind === "value") setOwner(slot.value, { element, attribute: name });
    }
  }

  /** A `record` element's attributes are its fields, with their defaults. */
  private addRecordType(element: Element): void {
    const p = this.pending.find((x) => x.element === element)!;
    const defaults = new Map<string, Value>();
    for (const [name, slot] of element.attrs) {
      if (slot.kind !== "value") {
        this.error(p.source, (p.node as ElementNode).start, `A record's fields have plain values, but ${element.name}.${name} doesn't`);
        continue;
      }
      defaults.set(name, slot.value);
    }
    element.recordType = new RecordType(element.name, defaults);
  }

  private addDefaultType(element: Element, name: string): void {
    const type = this.world.get(name);
    if (type && type.kind === "type" && element !== type) element.types.push(type);
  }

  private compile(p: Pending, id: string, input: { params: Param[]; body: Block | Expr; implicit?: string[] }): Chunk | null {
    try {
      const chunk = compile({ id, file: p.source, params: input.params, body: input.body, implicitParams: input.implicit });
      this.chunks.push(chunk);
      return chunk;
    } catch (e) {
      if (e instanceof SyntaxError) {
        this.errors.push(e.message);
        return null;
      }
      throw e;
    }
  }

  private attribute(p: Pending, attr: AttributeNode): void {
    const { element, source } = p;
    const id = `${element.id}.${attr.name}`;
    const set = (slot: AttrSlot) => element.attrs.set(attr.name, slot);
    switch (attr.kind) {
      case "flag":
        set({ kind: "value", value: true });
        return;
      case "value": {
        const slot = this.value(p, id, attr.value);
        if (slot) set(slot);
        return;
      }
      case "extend": {
        // `name += [...]` extends the inherited list, `-=` takes entries away (gap 5). That waits
        // until every list is complete (extendLists).
        const slot = this.value(p, id, attr.value);
        if (!slot || slot.kind !== "value" || !(slot.value instanceof List)) {
          this.error(source, attr.start, `'${attr.name} ${attr.op}' needs a list`);
          return;
        }
        let byName = this.extensions.get(element);
        if (!byName) this.extensions.set(element, (byName = new Map()));
        byName.set(attr.name, [...(byName.get(attr.name) ?? []), { op: attr.op, change: slot.value }]);
        return;
      }
      case "script": {
        const implicit = attr.name === "script" ? this.patterns.get(element)?.slots.map((s) => s.name) : undefined;
        const chunk = this.compile(p, id, { params: attr.params, body: attr.body, implicit });
        if (chunk) set({ kind: "code", mode: "callable", chunk });
        return;
      }
      case "deferred": {
        const chunk = this.compile(p, id, { params: attr.params, body: attr.expr });
        if (chunk) set({ kind: "code", mode: attr.params.length === 0 ? "eval" : "callable", chunk });
        return;
      }
      case "entry": {
        const existing = element.attrs.get(attr.name);
        const dict = existing?.kind === "value" && existing.value instanceof Dictionary ? existing.value : new Dictionary();
        if (attr.script) {
          const chunk = this.compile(p, `${id}[${attr.key}]`, { params: [], body: attr.script });
          if (chunk) dict.map.set(attr.key, new Closure(chunk, element));
        } else if (attr.value) {
          const slot = this.value(p, `${id}[${attr.key}]`, attr.value);
          if (slot?.kind === "value") dict.map.set(attr.key, slot.value);
          else this.error(source, attr.start, "A dictionary entry's value can't be computed text");
        }
        set({ kind: "value", value: dict });
        return;
      }
    }
  }

  /**
   * Work out every list written with `+=` or `-=`. A type's extends whatever
   * list the element would have without it, which can come from another of its
   * types: an `openable` object's displayverbs are defaultobject's and then
   * Open and Close, as 6.x's listextend makes them.
   */
  private extendLists(): void {
    const names = new Set([...this.extensions.values()].flatMap((m) => [...m.keys()]));
    if (names.size === 0) return;
    const results: [Element, string, List][] = [];
    for (const element of this.world.elements) {
      // The element, then its types in the order lookup() tries them.
      const line: Element[] = [];
      const walk = (e: Element) => {
        if (line.includes(e)) return;
        line.push(e);
        e.types.forEach(walk);
      };
      walk(element);
      for (const name of names) {
        const steps: { op: "+=" | "-="; change: List }[] = [];
        let base: Value[] = [];
        for (const e of line) {
          const own = this.extensions.get(e)?.get(name);
          if (own) steps.unshift(...own);
          const slot = e.attrs.get(name);
          if (!slot) continue;
          if (slot.kind === "value" && slot.value instanceof List) base = slot.value.items;
          break;
        }
        if (steps.length === 0) continue;
        let items = [...base];
        for (const { op, change } of steps) {
          items = op === "+=" ? [...items, ...change.items] : items.filter((x) => !change.items.some((y) => equals(x, y)));
        }
        results.push([element, name, new List(items)]);
      }
    }
    for (const [element, name, list] of results) element.attrs.set(name, { kind: "value", value: list });
  }

  /** A command's grammar line: p"..." or a reference to one (`pattern: patterns.take`). */
  private addPattern(command: Element): void {
    const p = this.pending.find((x) => x.element === command)!;
    const node = "exit" in p.node ? null : p.node.body.find((a) => a.kind !== "exit" && a.name === "pattern");
    const offset = node?.start ?? (p.node as ElementNode).start;
    let slot = command.lookup("pattern")?.slot;
    if (!slot && command.kind === "verb") {
      // A verb with no pattern is its name and an object: `verb watch` is p"watch {object}".
      slot = { kind: "value", value: new GrammarLine(`${command.name.replace(/_/g, " ").toLowerCase()} {object}`) };
      command.attrs.set("pattern", slot);
    }
    while (slot?.kind === "alias") slot = slot.element.lookup(slot.attribute)?.slot;
    if (slot?.kind !== "value" || !(slot.value instanceof GrammarLine)) {
      this.error(p.source, offset, `The command needs a pattern, written p"..." or a reference to one`);
      return;
    }
    try {
      const pattern = parsePattern(slot.value.text);
      if (command.kind === "verb" && (pattern.slots.length !== 1 || pattern.slots[0].name !== "object" || pattern.slots[0].kind !== "object")) {
        this.error(p.source, offset, "A verb's pattern needs {object} and no other slot");
      }
      this.patterns.set(command, pattern);
    } catch (e) {
      this.error(p.source, offset, (e as Error).message);
    }
  }

  /** A `name: value` (grammar sketch, decision 1): data, except text with {} in it, which is read as code. */
  /** A strings entry's plain value, for a reference to one in a list. */
  private entryValue(p: Pending, ref: Extract<Expr, { kind: "member" }>): Value {
    const tableName = ref.object.kind === "name" ? ref.object.name : "";
    const slot = this.world.get(tableName, p.source.origin)?.attrs.get(ref.name);
    if (slot?.kind === "value") return slot.value;
    this.error(p.source, ref.start, slot
      ? `${tableName}.${ref.name} is computed, so it can't go in a list value`
      : `There's no ${tableName}.${ref.name}`);
    return null;
  }

  private value(p: Pending, id: string, expr: Expr): AttrSlot | null {
    const data = (e: Expr): Value | undefined => {
      switch (e.kind) {
        case "number":
          return e.decimal ? new Decimal(e.value) : e.value;
        case "boolean":
          return e.value;
        case "null":
          return null;
        case "pattern":
          return new GrammarLine(e.text);
        case "string":
          if (e.parts.every((x) => x.kind === "text")) return e.parts.map((x) => (x.kind === "text" ? x.text : "")).join("");
          return undefined;
        case "name": {
          const found = this.world.get(e.name, p.source.origin);
          if (!found) {
            this.error(p.source, e.start, `There's no element called '${e.name}'`);
            return null;
          }
          return found;
        }
        case "list": {
          // An item can be a reference to a strings entry (`[gametext.LookAt, gametext.Take]`, as
          // 6.x's [LookAt];[Take]). It's filled in once every strings entry has loaded.
          const refs: { index: number; ref: Extract<Expr, { kind: "member" }> }[] = [];
          const items = e.items.map((item, index) => {
            if (item.kind === "member" && item.object.kind === "name") {
              refs.push({ index, ref: item });
              return null;
            }
            return data(item);
          });
          if (items.some((x) => x === undefined)) {
            this.error(p.source, e.start, "Text with {} in it can't go in a list value");
            return null;
          }
          const list = new List(items as Value[]);
          for (const { index, ref } of refs) this.fixups.push(() => { list.items[index] = this.entryValue(p, ref); });
          return list;
        }
        case "dict": {
          const map = new Map<string, Value>();
          for (const entry of e.entries) {
            const v = data(entry.value);
            if (v === undefined) {
              this.error(p.source, e.start, "Text with {} in it can't go in a dictionary value");
              return null;
            }
            map.set(entry.key, v);
          }
          return new Dictionary(map);
        }
        default:
          return undefined;
      }
    };
    if (expr.kind === "member") {
      // A dotted reference to a strings entry: reads as the entry does.
      if (expr.object.kind !== "name") {
        this.error(p.source, expr.start, "Only one dot is allowed in a reference");
        return null;
      }
      const target = this.world.get(expr.object.name, p.source.origin);
      if (!target) {
        this.error(p.source, expr.start, `There's no element called '${expr.object.name}'`);
        return null;
      }
      return { kind: "alias", element: target, attribute: expr.name };
    }
    const value = data(expr);
    if (value !== undefined) return { kind: "value", value };
    // Text with {} in it is evaluated when it's read, with `this` as the element.
    const chunk = this.compile(p, id, { params: [], body: expr });
    return chunk ? { kind: "code", mode: "eval", chunk } : null;
  }

  private checkGlobals(): void {
    const known = natives();
    for (const chunk of this.chunks) {
      for (const g of chunk.globals) {
        if (!this.world.get(g.name, chunk.file.origin) && !known.has(g.name)) {
          this.errors.push(new SyntaxError(chunk.file, g.offset, `Unknown name '${g.name}'`).message);
        }
      }
    }
  }
}

// --- Output ---

/** One line of output: plain text, with the styles kept for hosts that show them. */
export interface OutputLine {
  /**
   * Text, an error, or an echoed command; or, for the interface rather than
   * the transcript, what the panes, location bar, status and interface
   * settings should show (docs/qv7/README.md, Semantic output). Those carry data.
   */
  kind: "text" | "error" | "command" | "panes" | "location" | "status" | "interface";
  text: string;
  segments?: TextSegment[];
  data?: unknown;
}

/**
 * Line breaks in output work like Markdown (docs/qv7/syntax.md, Text): a
 * single line break reads as a space, and a blank line starts a new paragraph.
 */
export function paragraphs(text: string | RichText): OutputLine[] {
  const segments = typeof text === "string" ? [{ text, styles: [] as string[] }] : text.segments;
  const lines: OutputLine[] = [];
  let current: TextSegment[] = [];
  const flush = () => {
    const merged = current.filter((s) => s.text !== "");
    lines.push({ kind: "text", text: merged.map((s) => s.text).join(""), segments: merged });
    current = [];
  };
  for (const s of segments) {
    const parts = s.text.split(/\n[ \t]*\n\s*/);
    parts.forEach((part, i) => {
      if (i > 0) flush();
      current.push({ ...s, text: part.replace(/[ \t]*\n[ \t]*/g, " ") });
    });
  }
  flush();
  return lines;
}

// --- Playing ---

export interface GameOptions {
  seed?: number;
}

/** A script that's waiting behind another to ask the player something. */
export interface QueuedQuestion extends Suspended {
  lines: OutputLine[];
}

export class Game {
  world: World;
  vm: VM;
  lines: OutputLine[] = [];
  /** qv.json's contents. */
  meta: Record<string, unknown>;
  /**
   * A fingerprint of all the game's code, Core included: what "the same
   * version" means for a save made mid-question, whatever qv.json's version says.
   */
  codeHash: string;

  constructor(world: World, chunks: Chunk[], options: GameOptions = {}, meta: Record<string, unknown> = {}, codeHash = "") {
    this.world = world;
    this.meta = meta;
    this.codeHash = codeHash;
    const output: Output = {
      paragraph: (text) => this.lines.push(...paragraphs(text)),
      command: (text) => this.lines.push({ kind: "command", text }),
      ui: (kind, data) => this.lines.push({ kind, text: "", data }),
      error: (message) => this.lines.push({ kind: "error", text: `Error: ${message}` }),
    };
    this.vm = new VM(world, output, natives(), methods(), options.seed ?? 1234);
    for (const chunk of chunks) this.vm.register(chunk);
  }

  /**
   * Timers' scripts that asked the player something while another script was
   * already waiting for an answer. Each has its turn once the open question is
   * answered, and what it has printed is held until then, so the player only
   * ever sees one question at a time.
   */
  queued: QueuedQuestion[] = [];

  get finished(): boolean {
    return this.vm.status === "finished";
  }

  get waiting(): boolean {
    return this.vm.status === "waiting";
  }

  /** Output since the last call. */
  /**
   * Output since the last call. The echoed commands are left out unless
   * asked for, since a text transcript shows each command its own way.
   */
  takeOutput(includeAll = false): OutputLine[] {
    const out = this.lines;
    this.lines = [];
    return includeAll ? out : out.filter((l) => l.kind === "text" || l.kind === "error");
  }

  /**
   * The `interface` element's settings, as data: every attribute it has, its
   * defaults from Core's defaultinterface type included. The host turns them
   * into its own UI's styles (docs/qv7/README.md, Semantic output).
   */
  interfaceSettings(): Record<string, unknown> | null {
    const element = this.world.get("interface");
    if (!element) return null;
    const names = new Set<string>();
    const collect = (e: Element) => {
      for (const name of e.attrs.keys()) names.add(name);
      e.types.forEach(collect);
    };
    collect(element);
    const settings: Record<string, unknown> = {};
    for (const name of [...names].sort()) {
      const v = toPlain(this.vm.readSync(element, name));
      if (v !== undefined) settings[name] = v;
    }
    // The UI's labels, in the game's language: the language library's `strings interfacetext`.
    const labels = this.world.get("interfacetext");
    if (labels) {
      settings.strings = Object.fromEntries([...labels.attrs.keys()].sort().map((k) => [k, toPlain(this.vm.readSync(labels, k))]));
    }
    return settings;
  }

  private sentInterface = "";

  /** An `interface` item, at the start and whenever a script has changed a setting. */
  private sendInterface(force = false): void {
    const settings = this.interfaceSettings();
    if (!settings) return;
    const json = JSON.stringify(settings);
    if (!force && json === this.sentInterface) return;
    this.sentInterface = json;
    this.lines.push({ kind: "interface", text: "", data: settings });
  }

  /**
   * Send everything the interface shows again (the settings, panes, location
   * and status): for a fresh copy of the UI, as after loading a save.
   */
  refreshInterface(): void {
    this.sendInterface(true);
    this.updateInterface();
  }

  /** Core's UpdateInterface, which also has to run once the game has finished, when scripts don't. */
  private updateInterface(): void {
    if (!this.world.get("UpdateInterface")) return;
    const status = this.vm.status;
    if (status === "finished") this.vm.status = "idle";
    try {
      this.vm.callSync(this.vm.global("UpdateInterface"), []);
    } finally {
      this.vm.status = status;
    }
  }

  start(): void {
    this.vm.beginTurn("", true);
    this.sendInterface(true);
    this.vm.schedule(this.vm.global("StartGame"), []);
    this.vm.run();
    this.sendInterface();
  }

  /**
   * One line of player input: an answer to a waiting script, or a new turn,
   * which Core's parser (core/parser.qv) handles from start to finish.
   */
  input(text: string): void {
    if (this.finished) return;
    if (this.waiting) {
      this.vm.resume(text);
    } else {
      this.vm.beginTurn(text);
      this.vm.schedule(this.vm.global("HandleInput"), [text]);
      this.vm.run();
    }
    this.afterScripts();
  }

  /**
   * Some seconds of game time have passed: run the timers that are due (Core's
   * TimePasses and RunTimer), even if a script is waiting for input. What they
   * change belongs to the last turn, so undoing it takes them back too.
   */
  tick(seconds: number): void {
    if (this.finished) return;
    const due = this.callCore("TimePasses", [seconds]);
    if (!(due instanceof List)) return;
    for (const timer of due.items) {
      // One whose own question is still open doesn't run again until it's answered.
      if (this.isRunning(timer)) continue;
      const args = [timer];
      if (this.waiting) {
        const from = this.lines.length;
        const asked = this.vm.runAside(this.vm.global("RunTimer"), args);
        if (asked) this.queued.push({ ...asked, lines: this.lines.splice(from) });
      } else {
        this.vm.schedule(this.vm.global("RunTimer"), args);
        this.vm.run();
      }
      if (this.finished) break;
    }
    this.afterScripts();
  }

  /** Whether a timer's script has started and not finished, since it's waiting for an answer. */
  private isRunning(timer: Value): boolean {
    return [this.vm.frames, ...this.queued.map((q) => q.frames)]
      .some((frames) => frames.some((f) => f.chunk.id === "RunTimer" && f.locals[0] === timer));
  }

  /** Call one of Core's functions, reporting an error in it as a script's. Null if it fails or there isn't one. */
  private callCore(name: string, args: Value[]): Value {
    if (!this.world.get(name)) return null;
    try {
      return this.vm.callSync(this.vm.global(name), args);
    } catch (e) {
      if (!(e instanceof ScriptError)) throw e;
      this.lines.push({ kind: "error", text: `Error: ${e.message}` });
      return null;
    }
  }

  /** How many seconds until a timer is due, or 0 if none is running: when the host should next call tick. */
  nextTick(): number {
    if (this.finished) return 0;
    return (this.callCore("TimeUntilNextTimer", []) as number | null) ?? 0;
  }

  /** Once the scripts have finished: what couldn't happen while one was waiting. */
  private afterScripts(): void {
    this.sendInterface();
    // `finish` stops the turn before its end, so show what the game ended with (the final score, say).
    if (this.finished) {
      this.queued = [];
      this.updateInterface();
      return;
    }
    if (this.waiting) return;
    const question = this.queued.shift();
    if (question) {
      this.vm.reopen(question);
      this.lines.push(...question.lines);
      return;
    }
    // A line that wasn't an answer to a menu the player could cancel is a command (Core's ShowMenu).
    const element = this.world.get("game");
    const next = element ? this.vm.readSync(element, "nextinput") : null;
    if (element && isText(next)) {
      this.vm.setAttribute(element, "nextinput", null);
      this.input(plainText(next));
    }
  }

  /** Evaluate an expression against the world, for walkthrough asserts. */
  evaluate(source: string): Value {
    const expr = parseExpression(source, "<assert>");
    const chunk = compile({ id: "<assert>", file: new SourceFile("<assert>", source), params: [], body: expr });
    this.vm.register(chunk);
    return this.vm.callSync(new Closure(chunk, null), []);
  }
}

/** cyrb53: a fast 53-bit string hash. A fingerprint, not a security measure. */
function hash53(text: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** A fingerprint of every file's path and text, in load order. */
export function codeHash(files: SourceText[]): string {
  return hash53(files.map((f) => `${f.path}\u0000${f.text}`).join("\u0000")).toString(16).padStart(14, "0");
}

/** Whether a file belongs to one of the game's libraries: libraries/<name>/... */
const inLibrary = (path: string) => /^libraries[\\/][^\\/]+[\\/]/.test(path);

/** Load a game from source text: Core first, then its libraries' files, then its own. */
export function loadGameWithCore(meta: Record<string, unknown>, files: SourceText[], core: SourceText[], options: GameOptions = {}): Game {
  const loader = new Loader();
  const libraries = files.filter((f) => inLibrary(f.path));
  const own = files.filter((f) => !inLibrary(f.path));
  for (const [list, origin] of [[core, "core"], [libraries, "library"], [own, "game"]] as const) {
    for (const f of list) {
      try {
        loader.addFile(parseFile(f.path, f.text), origin);
      } catch (e) {
        if (e instanceof SyntaxError) loader.errors.push(e.message);
        else throw e;
      }
    }
  }
  // Every game has interface settings: a game that doesn't write an `interface` element gets
  // Core's defaults.
  if (!loader.world.get("interface")) loader.addFile(parseFile("<interface>", "interface\n"), "game");
  if (loader.errors.length === 0) loader.finish(meta);
  if (loader.errors.length > 0) throw new LoadError(loader.errors);
  return new Game(loader.world, loader.chunks, options, meta, codeHash([...core, ...files]));
}
