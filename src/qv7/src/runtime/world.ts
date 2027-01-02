// The world model: flat elements with attributes, as in 6.x's WorldModel.
//
// An attribute slot holds a plain value, or code:
// - "eval": text with {} in it, or a deferred value with no parameters, run
//   each time the attribute is read, with `this` as the element read from;
// - "callable": a script, or a deferred value that takes parameters, which
//   reads as a script value to call;
// - "alias": a dotted reference to a strings entry (`pattern: patterns.take`),
//   which reads as that entry does.

import type { Chunk } from "./compiler.ts";
import type { RecordType, Value } from "./values.ts";
import type { ElementKind } from "../syntax/ast.ts";

export type AttrSlot =
  | { kind: "value"; value: Value }
  | { kind: "code"; mode: "eval" | "callable"; chunk: Chunk }
  | { kind: "alias"; element: Element; attribute: string };

export type RuntimeKind = ElementKind | "exit";

/** Core, a library in the game's libraries/ folder, or the game's own files. */
export type Origin = "core" | "library" | "game";

/** The order they load in. */
const LOAD_ORDER: Record<Origin, number> = { core: 0, library: 1, game: 2 };

/** Whether one origin loads before another, so the other can replace or share its names. */
export function loadsBefore(a: Origin, b: Origin): boolean {
  return LOAD_ORDER[a] < LOAD_ORDER[b];
}

/** Commands and verbs, which are one kind as far as names go: verbs are commands too. */
export function isCommandKind(kind: RuntimeKind): boolean {
  return kind === "command" || kind === "verb";
}

/** One change to the world, with what it replaced, so undo can put it back. */
export type Change =
  | { kind: "attr"; element: Element; name: string; old: AttrSlot | undefined }
  | { kind: "moved"; element: Element; old: number }
  | { kind: "seen"; key: string };

/**
 * A turn's change log (gap 11): from one input to the next prompt. Undo plays
 * the last turn's changes back in reverse, and restores the random number
 * state the turn started with.
 */
export interface TurnLog {
  input: string;
  random: number;
  changes: Change[];
  /** The game's start, which can't be undone. */
  start?: boolean;
  /** An UNDO's own turn, dropped rather than kept as a turn to undo. */
  discard?: boolean;
}

export class Element {
  name: string;
  kind: RuntimeKind;
  /** Types in the order the header lists them, then the implicit default type. */
  types: Element[] = [];
  attrs = new Map<string, AttrSlot>();
  /** For a `record` element: the record type it defines. */
  recordType?: RecordType;
  /** Where it was defined. Redefining an element of Core's or a library's needs `override`. */
  origin: Origin;
  /**
   * When it last changed parent, as a count of moves in the whole game, or 0
   * if it hasn't moved. What has moved is listed after what hasn't, in the
   * order it moved, so a dropped object goes to the end of the room's list,
   * as in 6.x.
   */
  moved = 0;
  /** Where it's written, as file:line:column, for checks that report it. */
  where = "";

  constructor(name: string, kind: RuntimeKind, origin: Origin) {
    this.name = name;
    this.kind = kind;
    this.origin = origin;
  }

  /**
   * What saves and compiled code know it by, which is unique. Core's command
   * `look` can share its name with a game's object (World.get), so a named
   * command's id says it's a command, whether or not anything shares its name:
   * a later version of the game might. An unnamed one's name already does.
   */
  get id(): string {
    return isCommandKind(this.kind) && /^\w+$/.test(this.name) ? `command ${this.name}` : this.name;
  }

  /** The slot for an attribute, from the element itself or the first type that has it. */
  lookup(name: string): { slot: AttrSlot; own: boolean } | null {
    const own = this.attrs.get(name);
    if (own) return { slot: own, own: true };
    for (const type of this.types) {
      const found = type.lookup(name);
      if (found) return { slot: found.slot, own: false };
    }
    return null;
  }

  inherits(type: Element): boolean {
    return this.types.some((t) => t === type || t.inherits(type));
  }

  toString(): string {
    return this.name;
  }
}

export class World {
  /** Every element, in load order (docs/qv7/language.md, decision 7). */
  elements: Element[] = [];
  private byId = new Map<string, Element>();
  /** The elements with each name: one, or a command and something else that loaded after it. */
  private byName = new Map<string, Element[]>();
  /** `firsttime`, `once` and `notfirst` state, by stable key. */
  seen = new Set<string>();
  /** The undo history: the last turns' change logs, newest last. */
  turns: TurnLog[] = [];
  /**
   * Attributes changed since the game started, by element. A save holds only
   * these, so loading it into a newer version of the game keeps that version's
   * own values for everything the player hasn't changed (language decision 1).
   */
  changed = new Map<Element, Set<string>>();

  markChanged(element: Element, name: string): void {
    let names = this.changed.get(element);
    if (!names) this.changed.set(element, (names = new Set()));
    names.add(name);
  }

  add(element: Element): void {
    this.elements.push(element);
    this.byId.set(element.id, element);
    this.byName.set(element.name, [...this.named(element.name), element]);
  }

  remove(element: Element): void {
    this.elements = this.elements.filter((e) => e !== element);
    this.byId.delete(element.id);
    this.byName.set(element.name, this.named(element.name).filter((e) => e !== element));
  }

  /** Every element with this name, in load order. */
  named(name: string): Element[] {
    return this.byName.get(name) ?? [];
  }

  /**
   * The element a name means, in a script of the game's, a library's or
   * Core's. A command of Core's can share its name with an object of the
   * game's: `look` is then the object in the game's scripts, and still the
   * command in Core's own (docs/qv7/language.md, Names of commands and verbs).
   */
  get(name: string, from: Origin = "game"): Element | undefined {
    const all = this.byName.get(name);
    if (!all || all.length < 2) return all?.[0];
    return all.findLast((e) => !loadsBefore(from, e.origin)) ?? all[0];
  }

  /** The element with this id (Element.id), for loading a save. */
  withId(id: string): Element | undefined {
    return this.byId.get(id);
  }

  ofKind(...kinds: RuntimeKind[]): Element[] {
    return this.elements.filter((e) => kinds.includes(e.kind));
  }

  /** How many times anything has changed parent (Element.moved). */
  moves = 0;

  /**
   * Objects (or exits, when asked) whose parent is this element: first those
   * that haven't moved, in load order, then the others in the order they moved.
   */
  children(parent: Element, kind: RuntimeKind = "object"): Element[] {
    const found = this.elements.filter((e) => {
      if (e.kind !== kind) return false;
      const slot = e.attrs.get("parent");
      return slot?.kind === "value" && slot.value === parent;
    });
    return found.sort((a, b) => a.moved - b.moved);
  }
}
