// Saving and loading (docs/qv7/language.md, decision 1; docs/qv7/README.md, Saveable
// state).
//
// A save holds the game's state, not the game: the attributes that changed
// since the game started, `firsttime` and `once` state by stable key, the
// random number state, the undo history for the last turns (gap 11), and the
// interpreter's frames, which are empty at the prompt and hold a script
// suspended mid-turn otherwise. Code isn't saved: frames and closures refer
// to compiled chunks by their stable ids.
//
// So a save made at the prompt loads into a newer version of the game by
// name: elements and attributes are matched by name, ones the new version
// adds keep its values, and ones it removes are dropped. A save made with a
// question open (the parser's, or a script waiting for input) points into
// code, so it loads only into the same version, which the code fingerprint
// (Game.codeHash) decides, whatever qv.json's version says.
//
// On disk a save is a .qvsave file: UTF-8 JSON (SaveFile below).

import type { Game, OutputLine } from "./game.ts";
import { Closure, Decimal, Dictionary, GrammarLine, List, Native, RecordValue, RichText, isText, plainText, setOwner } from "./runtime/values.ts";
import type { RecordType, Value } from "./runtime/values.ts";
import { GRAMMAR_PART } from "./runtime/grammar.ts";
import type { Chunk } from "./runtime/compiler.ts";
import type { AttrSlot, Change, TurnLog } from "./runtime/world.ts";
import { UNSET } from "./runtime/vm.ts";
import type { Frame, Iteration, Slot, Suspended } from "./runtime/vm.ts";
import { Element } from "./runtime/world.ts";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

export interface GameState {
  /** Changed attributes, by element id (Element.id) and attribute name. `{absent: true}` is one that was removed. */
  attributes: Record<string, Record<string, Json>>;
  /** When each object that has changed parent last did (Element.moved). */
  moved?: Record<string, number>;
  seen: string[];
  random: number;
  /** Scripts waiting behind the one that's waiting for an answer (Game.queued). */
  queued?: Json[];
  status: string;
  waiting: Json;
  frames: Json[];
  turns: Json[];
}

/** What's in a .qvsave file. */
export interface SaveFile {
  format: "qvsave";
  /** This file layout's version, not the game's. */
  formatVersion: 1;
  game: {
    /** qv.json's id, which a save must match to load at all. */
    id: string;
    title: string;
    /** qv.json's version, for telling the player which version a save needs. */
    version: string;
    /** Game.codeHash: the same version, for a save with a question open. */
    code: string;
  };
  /** Whether a question was open: the parser's, or a script waiting for input. */
  question: boolean;
  /** The transcript as the host showed it, to show again after loading. */
  output: string;
  state: GameState;
}

/** The names of the locals a lambda captured, in the order of its captures. */
function captureNames(chunk: Chunk): string[] {
  return chunk.captureSlots.map((slot) => chunk.locals[slot]);
}

function encode(v: Slot): Json {
  if (v === UNSET) return { $unset: true };
  if (v === null || typeof v === "boolean" || typeof v === "number" || typeof v === "string") return v;
  if (v instanceof Decimal) return { $decimal: v.value };
  if (v instanceof RichText) {
    return { $text: v.segments.map((s): Json => (s.link ? { text: s.text, styles: s.styles, link: { kind: s.link.kind, target: s.link.target } } : { text: s.text, styles: s.styles })) };
  }
  if (v instanceof GrammarLine) return { $pattern: v.text };
  if (v instanceof List) return { $list: v.items.map(encode) };
  if (v instanceof Dictionary) return { $dictionary: [...v.map].map(([k, x]) => [k, encode(x)]) };
  if (v instanceof RecordValue) return { $record: v.type.name, fields: [...v.fields].map(([k, x]) => [k, encode(x)]) };
  if (v instanceof Element) return { $element: v.id };
  if (v instanceof Closure) return { $closure: v.chunk.id, self: encode(v.self), captures: v.captures.map((c, i) => [captureNames(v.chunk)[i], encode(c)]) };
  if (v instanceof Native) return { $native: v.name, receiver: encode(v.receiver) };
  const it = v as Iteration;
  return { $iteration: it.iterate.map(encode), index: it.index };
}

function encodeSlot(slot: AttrSlot | undefined): Json {
  if (slot === undefined) return { absent: true };
  if (slot.kind === "value") return { value: encode(slot.value) };
  if (slot.kind === "code") return { code: slot.chunk.id, mode: slot.mode };
  return { alias: slot.element.id, attribute: slot.attribute };
}

function encodeTurn(t: TurnLog): Json {
  const changes = t.changes.map((c: Change): Json =>
    c.kind === "seen" ? { seen: c.key } : c.kind === "moved" ? { moved: c.element.id, old: c.old } : { element: c.element.id, name: c.name, old: encodeSlot(c.old) });
  return { input: t.input, random: t.random, start: !!t.start, discard: !!t.discard, changes };
}

function encodeSuspended(s: Suspended): { waiting: Json; frames: Json[] } {
  return {
    waiting: s.waiting ? { kind: s.waiting.kind, prompt: encode(s.waiting.prompt ?? null) } : null,
    frames: s.frames.map((f) => ({
      chunk: f.chunk.id, pc: f.pc, locals: f.locals.map(encode), stack: f.stack.map(encode),
      self: encode(f.self), onReturn: f.onReturn,
    })),
  };
}

export function saveState(game: Game): GameState {
  const vm = game.vm;
  const attributes: GameState["attributes"] = {};
  for (const [element, names] of game.world.changed) {
    const attrs: Record<string, Json> = {};
    for (const name of names) {
      const slot = element.attrs.get(name);
      // Undone back to the game's own code, which needs no saving.
      if (slot?.kind === "code" || slot?.kind === "alias") continue;
      attrs[name] = slot ? encode(slot.value) : { $absent: true };
    }
    attributes[element.id] = attrs;
  }
  return {
    attributes,
    moved: Object.fromEntries(game.world.elements.filter((e) => e.moved > 0).map((e) => [e.id, e.moved])),
    seen: [...game.world.seen], random: vm.random.state, status: vm.status,
    ...encodeSuspended(vm),
    queued: game.queued.map((q) => ({ ...encodeSuspended(q), lines: q.lines as unknown as Json })),
    turns: game.world.turns.map(encodeTurn),
  };
}

/** A saved value that can't be loaded into this version of the game. */
class Missing extends Error {}

/**
 * Load state into a freshly loaded, not yet started game. With sameVersion
 * false, it's a newer version: what the save refers to is matched by name,
 * and what's gone is dropped. Frames are only ever loaded into the same
 * version (loadSave refuses otherwise).
 */
export function loadState(game: Game, state: GameState, sameVersion = true): void {
  const vm = game.vm;
  const chunk = (id: string) => {
    const c = vm.chunks.get(id);
    if (!c) throw new Missing(`The saved state refers to code this game doesn't have (${id})`);
    return c;
  };
  const element = (name: string) => {
    const e = game.world.withId(name);
    if (!e) throw new Missing(`The saved state refers to an element this game doesn't have (${name})`);
    return e;
  };
  const decode = (j: Json): Slot => {
    if (j === null || typeof j !== "object" || Array.isArray(j)) return j as Value;
    if ("$unset" in j) return UNSET;
    if ("$decimal" in j) return new Decimal(j.$decimal as number);
    if ("$text" in j) return new RichText(j.$text as { text: string; styles: string[] }[]);
    if ("$pattern" in j) return new GrammarLine(j.$pattern as string);
    // In a newer version, an item that refers to something it no longer has is dropped, and the
    // rest of the list or dictionary kept (so one turn timeout's script going doesn't lose the others).
    if ("$list" in j) return new List((j.$list as Json[]).flatMap((x) => tolerant(() => [decode(x) as Value], [])));
    if ("$dictionary" in j) {
      return new Dictionary(new Map((j.$dictionary as [string, Json][]).flatMap(([k, x]) => tolerant<[string, Value][]>(() => [[k, decode(x) as Value]], []))));
    }
    if ("$record" in j) {
      const name = j.$record as string;
      const type: RecordType | undefined = name === GRAMMAR_PART.name ? GRAMMAR_PART : game.world.get(name)?.recordType;
      if (!type) throw new Missing(`The saved state refers to a record type this game doesn't have (${name})`);
      // A field the new version added takes its default, and one it removed is dropped.
      const saved = new Map((j.fields as [string, Json][]).map(([k, x]) => [k, decode(x) as Value]));
      return new RecordValue(type, new Map(type.fields.map((f) => [f, saved.has(f) ? saved.get(f)! : type.defaults.get(f)!])));
    }
    if ("$element" in j) return element(j.$element as string);
    if ("$closure" in j) {
      // A newer version's script can capture other locals than the saved one did. Then it can't run.
      const c = chunk(j.$closure as string);
      const saved = new Map(j.captures as [string, Json][]);
      const captures = captureNames(c).map((name) => {
        if (!saved.has(name)) throw new Missing(`The saved state has no value for '${name}' in ${c.id}`);
        return decode(saved.get(name)!) as Value;
      });
      return new Closure(c, decode(j.self) as Value, captures);
    }
    if ("$native" in j) return new Native(j.$native as string, decode(j.receiver) as Value);
    if ("$iteration" in j) return { iterate: (j.$iteration as Json[]).map(decode) as Value[], index: j.index as number };
    throw new Error("Unknown value in saved state");
  };
  // In a newer version, a value that refers to something it no longer has is dropped.
  const tolerant = <T>(f: () => T, fallback: T): T => {
    try {
      return f();
    } catch (e) {
      if (e instanceof Missing && !sameVersion) return fallback;
      throw e;
    }
  };

  for (const [name, attrs] of Object.entries(state.attributes)) {
    const e = game.world.withId(name);
    if (!e) {
      if (sameVersion) throw new Error(`The saved state refers to an element this game doesn't have (${name})`);
      continue;
    }
    for (const [attr, json] of Object.entries(attrs)) {
      // If a newer version has made an attribute code (a script, or text with {} in it), its code wins.
      const current = e.attrs.get(attr);
      if (!sameVersion && current && current.kind !== "value") continue;
      if (json !== null && typeof json === "object" && !Array.isArray(json) && "$absent" in json) {
        e.attrs.delete(attr);
      } else {
        const v = tolerant(() => decode(json) as Value, null);
        setOwner(v, { element: e, attribute: attr });
        e.attrs.set(attr, { kind: "value", value: v });
      }
      game.world.markChanged(e, attr);
    }
  }

  for (const [name, moved] of Object.entries(state.moved ?? {})) {
    const e = game.world.withId(name);
    if (e) e.moved = moved;
    game.world.moves = Math.max(game.world.moves, moved);
  }

  const decodeSlot = (j: { [k: string]: Json }): AttrSlot | undefined => {
    if ("absent" in j) return undefined;
    if ("value" in j) return { kind: "value", value: decode(j.value) as Value };
    if ("code" in j) return { kind: "code", chunk: chunk(j.code as string), mode: j.mode as "eval" | "callable" };
    return { kind: "alias", element: element(j.alias as string), attribute: j.attribute as string };
  };
  // The undo history: a change to something a newer version doesn't have is dropped.
  game.world.turns = (state.turns as { [k: string]: Json }[]).map((t): TurnLog => ({
    input: t.input as string, random: t.random as number, start: t.start as boolean, discard: t.discard as boolean,
    changes: (t.changes as { [k: string]: Json }[]).flatMap((c): Change[] => "seen" in c
      ? [{ kind: "seen", key: c.seen as string }]
      : "moved" in c
      ? tolerant(() => [{ kind: "moved", element: element(c.moved as string), old: c.old as number }], [])
      : tolerant(() => [{ kind: "attr", element: element(c.element as string), name: c.name as string, old: decodeSlot(c.old as { [k: string]: Json }) }], [])),
  }));
  game.world.seen = new Set(state.seen);
  vm.random.state = state.random;
  vm.status = state.status as typeof vm.status;
  const suspended = (j: { waiting: Json; frames: Json[] }): Suspended => {
    const waiting = j.waiting as { kind: string; prompt: Json } | null;
    return {
      waiting: waiting ? { kind: waiting.kind, prompt: decode(waiting.prompt) as Value } : null,
      frames: (j.frames as { [k: string]: Json }[]).map((f): Frame => ({
        chunk: chunk(f.chunk as string), pc: f.pc as number,
        locals: (f.locals as Json[]).map(decode), stack: (f.stack as Json[]).map(decode) as Value[],
        self: decode(f.self) as Value, onReturn: f.onReturn as Frame["onReturn"],
      })),
    };
  };
  Object.assign(vm, suspended(state));
  game.queued = (state.queued ?? []).map((j) => {
    const q = j as { waiting: Json; frames: Json[]; lines: Json };
    return { ...suspended(q), lines: q.lines as unknown as OutputLine[] };
  });
}

// --- .qvsave files ---

function metaString(game: Game, key: string): string {
  const v = game.meta[key];
  return typeof v === "string" ? v : typeof v === "number" ? String(v) : "";
}

/**
 * Whether a question is open: a script waiting for input, or whatever Core's
 * IsWaitingForAnswer() says (the parser's question).
 */
export function questionOpen(game: Game): boolean {
  if (game.vm.frames.length > 0 || game.vm.status === "waiting") return true;
  if (!game.world.get("IsWaitingForAnswer")) return false;
  return game.vm.callSync(game.vm.global("IsWaitingForAnswer"), []) === true;
}

/** The game as it is now, as a .qvsave file's bytes. output is the transcript the host shows. */
export function makeSave(game: Game, output: string): Uint8Array {
  const save: SaveFile = {
    format: "qvsave",
    formatVersion: 1,
    game: { id: metaString(game, "id"), title: metaString(game, "title"), version: metaString(game, "version"), code: game.codeHash },
    question: questionOpen(game),
    output,
    state: saveState(game),
  };
  return new TextEncoder().encode(JSON.stringify(save));
}

export type LoadSaveResult =
  | { ok: true; output: string }
  | { ok: false; reason: "not-a-save" | "other-game" | "question-other-version"; message: string };

/** A gametext entry for a message the player sees, with a fallback if the game has none. */
function gametext(game: Game, entry: string, args: string[], fallback: string): string {
  const table = game.world.get("gametext");
  const slot = table?.lookup(entry)?.slot;
  if (!table || !slot) return fallback;
  const v = slot.kind === "code" && slot.mode === "callable"
    ? game.vm.callSync(new Closure(slot.chunk, table), args)
    : game.vm.readSync(table, entry);
  return isText(v) ? plainText(v) : fallback;
}

/**
 * Load a .qvsave into a freshly loaded, not yet started game, following
 * decision 1. On refusal the game is left as it was, so the host can start it
 * from the beginning or carry on with the one it had.
 */
export function loadSave(game: Game, bytes: Uint8Array): LoadSaveResult {
  let save: SaveFile;
  try {
    save = JSON.parse(new TextDecoder().decode(bytes)) as SaveFile;
    if (save.format !== "qvsave" || save.formatVersion !== 1 || !save.state) throw new Error();
  } catch {
    return { ok: false, reason: "not-a-save", message: gametext(game, "SaveNotASave", [], "That isn't a saved game.") };
  }
  if (save.game.id !== metaString(game, "id")) {
    return { ok: false, reason: "other-game", message: gametext(game, "SaveForOtherGame", [save.game.title], `That save is for a different game (${save.game.title}).`) };
  }
  const sameVersion = save.game.code === game.codeHash;
  if (save.question && !sameVersion) {
    const version = save.game.version || "an earlier one";
    return {
      ok: false, reason: "question-other-version",
      message: gametext(game, "SaveNeedsSameVersion", [version],
        `That game was saved while a question was waiting for an answer, so it can only be loaded into the version of the game it was saved with (${version}).`),
    };
  }
  loadState(game, save.state, sameVersion);
  return { ok: true, output: save.output };
}
