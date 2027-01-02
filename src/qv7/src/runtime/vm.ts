// The interpreter: a loop over explicit frames.
//
// A frame is plain data (chunk, instruction index, locals, operand stack,
// `this`), and the VM keeps its own stack of them rather than using the host's
// call stack. So a script suspended mid-turn, waiting for input, is just the
// frame stack as it stands, which can be saved (state.ts) and resumed later,
// in another process if need be (docs/qv7/README.md, Saveable state).
//
// A script calling a script pushes a frame; it never recurses in TypeScript.
// The exception is a standard library function that calls back into a script
// (`list.filter(o => ...)`, `ReadOnly(...)`): those run a nested loop
// (callSync), in which a script can't suspend, since its frames would then sit
// under host code. A native that wants to run a script as an ordinary frame,
// one that can suspend, returns a TailCall instead.
//
// Every change to the world goes through setAttribute or mutating(), which log
// it for undo, and refuse it in read-only mode, which the parser runs in while
// it matches, resolves and scores (docs/qv7/parser.md, The pipeline).

import type { Chunk, Instr } from "./compiler.ts";
import {
  Closure, Decimal, Dictionary, GrammarLine, List, Native, RecordValue, RichText, deepCopy, equals,
  isNumber, isText, numberValue, plainText, setOwner, typeName,
} from "./values.ts";
import type { Container, TextSegment, Value } from "./values.ts";
import { Element, World } from "./world.ts";
import type { AttrSlot, Change, Origin, TurnLog } from "./world.ts";
import { grammarAlternatives } from "./grammar.ts";

/** Returned by attribute reads that pushed a frame to compute the value. */
const PUSHED: unique symbol = Symbol("pushed");

/** A local slot that hasn't been assigned yet. */
export const UNSET = { unset: true } as const;
export type Iteration = { iterate: Value[]; index: number };
export type Slot = Value | typeof UNSET | Iteration;

export interface Frame {
  chunk: Chunk;
  pc: number;
  locals: Slot[];
  stack: Value[];
  self: Value;
  /** What happens to the return value: given to the frame below, dropped, or handed to the host. */
  onReturn: "push" | "discard" | "host";
}

export class ScriptError extends Error {
  where: string;
  detail: string;
  constructor(where: string, detail: string) {
    super(where ? `${where}: ${detail}` : detail);
    this.where = where;
    this.detail = detail;
  }
}

/** Returned by a native function to suspend the script, e.g. to wait for input. */
export const SUSPEND = { suspend: true } as const;

/** Returned by a native function to run a script as an ordinary frame, whose result is the native's. */
export class TailCall {
  callee: Value;
  args: Value[];
  named: Map<string, Value>;
  /** Missing arguments are null and extra ones dropped, as for the engine's own calls. */
  lenient: boolean;
  constructor(callee: Value, args: Value[], named: Map<string, Value>, lenient = false) {
    this.callee = callee;
    this.args = args;
    this.named = named;
    this.lenient = lenient;
  }
}

export type NativeResult = Value | typeof SUSPEND | TailCall;

/** How many turns undo keeps (gap 11). */
export const UNDO_TURNS = 20;
export type NativeFunction = (vm: VM, args: Value[], named: Map<string, Value>, receiver: Value) => NativeResult;

export interface Output {
  /** One msg: a paragraph of text. */
  paragraph(text: string | RichText): void;
  /** The command the player typed, echoed: a host shows it its own way. */
  command(text: string): void;
  /** Data for the interface rather than the transcript: "panes", "location" or "status". */
  ui(kind: "panes" | "location" | "status", data: unknown): void;
  error(message: string): void;
}

/** A seeded random number generator (mulberry32), whose state is one number. */
export class Random {
  state: number;
  constructor(seed: number) {
    this.state = seed >>> 0;
  }
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
}

/** A script waiting for input, set aside. */
export interface Suspended {
  frames: Frame[];
  waiting: VM["waiting"];
}

export type Status = "idle" | "running" | "waiting" | "finished";

export class VM {
  world: World;
  output: Output;
  random: Random;
  frames: Frame[] = [];
  status: Status = "idle";
  /** What a suspended script is waiting for. */
  waiting: { kind: string; prompt?: Value } | null = null;
  natives: Map<string, NativeFunction>;
  methods: Map<string, Map<string, NativeFunction>>;
  /** Compiled chunks by id, so saved frames can point at them. */
  chunks = new Map<string, Chunk>();
  private hostResult: Value = null;
  private nested = 0;
  /** Whether a script is running while another waits for input (runAside). */
  private aside = false;
  /** Above 0 while the parser resolves a command: changing the world or printing is an error. */
  readOnly = 0;

  constructor(world: World, output: Output, natives: Map<string, NativeFunction>, methods: Map<string, Map<string, NativeFunction>>, seed: number) {
    this.world = world;
    this.output = output;
    this.natives = natives;
    this.methods = methods;
    this.random = new Random(seed);
  }

  register(chunk: Chunk): void {
    this.chunks.set(chunk.id, chunk);
    for (const inner of chunk.chunks) this.register(inner);
  }

  // --- Errors ---

  where(frame: Frame | undefined): string {
    if (!frame) return "";
    const offset = frame.chunk.offsets[Math.max(0, frame.pc - 1)] ?? 0;
    const { line, column } = frame.chunk.file.position(offset);
    return `${frame.chunk.file.path}:${line}:${column}`;
  }

  fail(detail: string): never {
    throw new ScriptError(this.where(this.frames[this.frames.length - 1]), detail);
  }

  // --- Running ---

  /**
   * Push a script to run when run() is next called, above whatever is already
   * waiting. The host builds a turn this way: Core's EndTurn first, then the
   * command's script on top of it, so the turn's continuation is frames too.
   */
  schedule(callee: Value, args: Value[], self?: Value): void {
    if (callee instanceof Native) {
      this.invokeNative(callee, args, new Map());
      return;
    }
    if (!(callee instanceof Closure)) this.fail(`${describe(callee)} isn't a script`);
    this.pushFrame(callee, args, new Map(), "discard", true, self);
  }

  /** Run until every scheduled frame has finished, or a script suspends or ends the game. */
  run(): void {
    if (this.status === "finished") return;
    this.status = "running";
    try {
      this.execute(0);
      if (this.status === "running") this.status = "idle";
    } catch (e) {
      if (!(e instanceof ScriptError)) throw e;
      // An error stops the script for this turn and leaves the game playable (language decision 9).
      this.output.error(e.message);
      this.frames = [];
      this.status = "idle";
    }
  }

  /** Give a suspended script the value it was waiting for, and carry on. */
  resume(value: Value): void {
    if (this.status !== "waiting") throw new Error("Nothing is waiting for input");
    this.waiting = null;
    this.frames[this.frames.length - 1].stack.push(value);
    this.run();
  }

  /**
   * Run a script to one side of the one that's waiting for input, which stays
   * as it was. If this one comes to wait for input too, it's returned, to
   * reopen() once the first has finished.
   */
  runAside(callee: Value, args: Value[]): Suspended | null {
    if (this.status !== "waiting") throw new Error("Nothing is waiting for input");
    const open: Suspended = { frames: this.frames, waiting: this.waiting };
    this.frames = [];
    this.waiting = null;
    this.status = "idle";
    this.aside = true;
    try {
      this.schedule(callee, args);
      this.run();
    } finally {
      this.aside = false;
    }
    // It ended the game, and the waiting script with it.
    if (this.finishedGame()) return null;
    const asked = this.waiting ? { frames: this.frames, waiting: this.waiting } : null;
    this.reopen(open);
    return asked;
  }

  private finishedGame(): boolean {
    return this.status === "finished";
  }

  /** Go back to waiting for a question that was set aside. */
  reopen(question: Suspended): void {
    this.frames = question.frames;
    this.waiting = question.waiting;
    this.status = "waiting";
  }

  /** Call a script from host code and return its result. It can't suspend. */
  callSync(callee: Value, args: Value[], self?: Value): Value {
    if (callee instanceof Native) {
      const result = this.invokeNative(callee, args, new Map());
      if (result === SUSPEND) this.fail(`${callee.name} can't wait for input here`);
      if (result instanceof TailCall) return this.callSync(result.callee, result.args);
      return result as Value;
    }
    if (!(callee instanceof Closure)) this.fail(`${describe(callee)} isn't a script`);
    const base = this.frames.length;
    this.pushFrame(callee, args, new Map(), "host", false, self);
    return this.runNested(base);
  }

  /** Read an attribute from host code, running it if it's computed text. */
  readSync(element: Element, name: string): Value {
    const base = this.frames.length;
    const value = this.readAttribute(element, name, "host");
    if (value !== PUSHED) return value;
    return this.runNested(base);
  }

  private runNested(base: number): Value {
    const before = this.status;
    if (before === "idle" || before === "waiting") this.status = "running";
    this.nested++;
    let ok = false;
    try {
      this.execute(base);
      ok = true;
    } finally {
      this.nested--;
      if (!ok) this.frames.length = Math.min(this.frames.length, base);
      if (this.status === "running") this.status = before;
    }
    if (this.status === "finished") return null;
    return this.hostResult;
  }

  private pushFrame(closure: Closure, args: Value[], named: Map<string, Value>, onReturn: Frame["onReturn"], lenient: boolean, self?: Value): void {
    const chunk = closure.chunk;
    const locals: Slot[] = new Array(chunk.locals.length).fill(UNSET);
    const params = chunk.params;
    if (args.length > params.length && !lenient) {
      this.fail(`${chunk.id} takes ${params.length} argument${params.length === 1 ? "" : "s"}, but was given ${args.length}`);
    }
    for (let i = 0; i < params.length && i < args.length; i++) locals[i] = args[i];
    for (const [name, value] of named) {
      const index = params.findIndex((p) => p.name === name);
      if (index < 0) this.fail(`${chunk.id} has no parameter called '${name}'`);
      locals[index] = value;
    }
    params.forEach((p, i) => {
      if (locals[i] === UNSET && !p.hasDefault) {
        if (lenient) locals[i] = null;
        else this.fail(`${chunk.id} is missing its '${p.name}' argument`);
      }
    });
    chunk.captureSlots.forEach((slot, i) => (locals[slot] = closure.captures[i]));
    if (this.frames.length > 2000) this.fail("Scripts are calling each other too deeply (more than 2000 at once)");
    this.frames.push({ chunk, pc: 0, locals, stack: [], self: self ?? closure.self, onReturn });
  }

  private invokeNative(native: Native, args: Value[], named: Map<string, Value>): NativeResult {
    let fn: NativeFunction | undefined;
    if (native.receiver === null) fn = this.natives.get(native.name);
    else fn = this.methods.get(typeName(native.receiver))?.get(native.name);
    if (!fn) this.fail(`Unknown function '${native.name}'`);
    const result = fn(this, args, named, native.receiver);
    if (result === SUSPEND && this.nested > 0) this.fail(`${native.name} can't wait for input here`);
    return result;
  }

  /** Call any callable value with its arguments on the current frame's behalf. */
  private call(callee: Value, args: Value[], named: Map<string, Value>, frame: Frame): void {
    if (callee instanceof Closure) {
      this.pushFrame(callee, args, named, "push", false);
    } else if (callee instanceof Native) {
      const result = this.invokeNative(callee, args, named);
      if (result === SUSPEND) {
        this.status = "waiting";
        return;
      }
      if (result instanceof TailCall) {
        if (result.callee instanceof Closure) this.pushFrame(result.callee, result.args, result.named, "push", result.lenient);
        else this.call(result.callee, result.args, result.named, frame);
        return;
      }
      frame.stack.push(result as Value);
    } else if (callee instanceof Element && callee.recordType) {
      frame.stack.push(this.makeRecord(callee, args, named));
    } else {
      this.fail(`${describe(callee)} isn't a script, so it can't be called`);
    }
  }

  private execute(base: number): void {
    while (this.frames.length > base && this.status === "running") {
      const frame = this.frames[this.frames.length - 1];
      const instr = frame.chunk.code[frame.pc++];
      this.step(frame, instr);
    }
  }

  private step(frame: Frame, instr: Instr): void {
    const stack = frame.stack;
    const [op, a, b] = instr;
    switch (op) {
      case "CONST":
        stack.push(a as Value);
        return;
      case "LOAD": {
        const value = frame.locals[a as number];
        if (value === UNSET) this.fail(`'${frame.chunk.locals[a as number]}' has no value yet`);
        stack.push(value as Value);
        return;
      }
      case "STORE":
        frame.locals[a as number] = stack.pop()!;
        return;
      case "GLOBAL":
        stack.push(this.global(a as string, frame.chunk.file.origin));
        return;
      case "THIS":
        stack.push(frame.self);
        return;
      case "GET":
      case "SGET": {
        const target = stack.pop()!;
        if (target === null && op === "SGET") {
          stack.push(null);
          return;
        }
        const value = this.get(target, a as string, "push");
        if (value !== PUSHED) stack.push(value);
        return;
      }
      case "SET": {
        const value = stack.pop()!;
        const target = stack.pop()!;
        if (target instanceof RecordValue) {
          this.setField(target, a as string, value);
          return;
        }
        if (!(target instanceof Element)) this.fail(`Can't set .${a} on ${describe(target)}`);
        this.setAttribute(target, a as string, value);
        return;
      }
      case "INDEX": {
        const index = stack.pop()!;
        const target = stack.pop()!;
        const value = this.index(target, index);
        if (value !== PUSHED) stack.push(value);
        return;
      }
      case "SETINDEX": {
        const value = stack.pop()!;
        const index = stack.pop()!;
        const target = stack.pop()!;
        this.setIndex(target, index, value);
        return;
      }
      case "CALL":
      case "METHOD": {
        const { argc, named: names } = (op === "CALL" ? a : b) as { argc: number; named: string[] };
        const namedValues = stack.splice(stack.length - names.length, names.length);
        const args = stack.splice(stack.length - argc, argc);
        const named = new Map(names.map((n, i) => [n, namedValues[i]]));
        const callee = stack.pop()!;
        if (op === "CALL") this.call(callee, args, named, frame);
        else this.callMethod(callee, a as string, args, named, frame);
        return;
      }
      case "POP":
        stack.pop();
        return;
      case "DUP":
        stack.push(stack[stack.length - 1]);
        return;
      case "DUP2":
        stack.push(stack[stack.length - 2], stack[stack.length - 1]);
        return;
      case "JUMP":
        frame.pc = a as number;
        return;
      case "JF":
        if (!this.condition(stack.pop()!)) frame.pc = a as number;
        return;
      case "JT":
        if (this.condition(stack.pop()!)) frame.pc = a as number;
        return;
      case "JNN":
        if (stack[stack.length - 1] !== null) frame.pc = a as number;
        else stack.pop();
        return;
      case "TOBOOL":
        stack.push(this.condition(stack.pop()!));
        return;
      case "NOT":
        stack.push(!this.condition(stack.pop()!));
        return;
      case "NEG": {
        const v = stack.pop()!;
        if (typeof v === "number") stack.push(-v);
        else if (v instanceof Decimal) stack.push(new Decimal(-v.value));
        else this.fail(`Can't negate ${describe(v)}`);
        return;
      }
      case "BIN": {
        const right = stack.pop()!;
        const left = stack.pop()!;
        stack.push(this.binary(a as string, left, right));
        return;
      }
      case "IS": {
        const v = stack.pop()!;
        const type = this.world.get(a as string, frame.chunk.file.origin);
        if (type?.recordType) {
          stack.push(v instanceof RecordValue && v.type === type.recordType);
          return;
        }
        if (!type || type.kind !== "type") this.fail(`'${a}' isn't a type`);
        stack.push(v instanceof Element && v.inherits(type));
        return;
      }
      case "LIST":
        stack.push(new List(stack.splice(stack.length - (a as number), a as number)));
        return;
      case "DICT": {
        const keys = a as string[];
        const values = stack.splice(stack.length - keys.length, keys.length);
        stack.push(new Dictionary(new Map(keys.map((k, i) => [k, values[i]]))));
        return;
      }
      case "CLOSURE": {
        const chunk = frame.chunk.chunks[a as number];
        const captures = (b as number[]).map((slot) => {
          const v = frame.locals[slot];
          if (v === UNSET) this.fail(`'${frame.chunk.locals[slot]}' has no value yet`);
          return v as Value;
        });
        stack.push(new Closure(chunk, frame.self, captures));
        return;
      }
      case "RET": {
        const value = stack.pop() ?? null;
        this.frames.pop();
        if (frame.onReturn === "push") this.frames[this.frames.length - 1].stack.push(value);
        else if (frame.onReturn === "host") this.hostResult = value;
        return;
      }
      case "FINISH":
        this.status = "finished";
        this.frames = [];
        return;
      case "ITER": {
        const v = stack.pop()!;
        let items: Value[];
        if (v instanceof List) items = [...v.items];
        else if (v instanceof Dictionary) items = [...v.map.keys()];
        else this.fail(`Can't loop over ${describe(v)}`);
        frame.locals[a as number] = { iterate: items, index: 0 };
        return;
      }
      case "NEXT": {
        const it = frame.locals[a as number] as Iteration;
        const { variable, target } = b as { variable: number; target: number };
        if (it.index >= it.iterate.length) frame.pc = target;
        else frame.locals[variable] = it.iterate[it.index++];
        return;
      }
      case "DEFAULT":
        if (frame.locals[a as number] !== UNSET) frame.pc = b as number;
        return;
      case "FIRST":
      case "ONCE": {
        const key = a as string;
        const first = !this.world.seen.has(key);
        this.markSeen(key);
        stack.push(first);
        return;
      }
      case "NOTFIRST": {
        const key = a as string;
        stack.push(this.world.seen.has(key));
        this.markSeen(key);
        return;
      }
      case "RANDOM":
        this.guardWrite("Choosing at random");
        stack.push(this.random.int(a as number));
        return;
      case "SWITCHJ":
        frame.pc = (a as number[])[stack.pop() as number];
        return;
      case "TEXT": {
        const parts = stack.splice(stack.length - (a as number), a as number);
        stack.push(joinText(parts.map((p) => this.toText(p))));
        return;
      }
      case "LINK": {
        // {object o} or {object o: text}, {command: text} or {command c: text}: text that's a link.
        const text = b ? stack.pop()! : null;
        const target = stack.pop()!;
        let link: { kind: "object" | "command"; target: string };
        if (a === "object") {
          if (!(target instanceof Element)) this.fail(`{object ...} needs an object, not ${describe(target)}`);
          link = { kind: "object", target: target.name };
        } else {
          if (!isText(target)) this.fail(`{command ...} needs the command as text, not ${describe(target)}`);
          link = { kind: "command", target: plainText(target) };
        }
        const shown = this.toText(text ?? target);
        const segments = typeof shown === "string" ? [{ text: shown, styles: [] as string[] }] : shown.segments;
        stack.push(new RichText(segments.map((s) => ({ ...s, link }))));
        return;
      }
      case "STYLE": {
        const v = stack.pop() as string | RichText;
        const segments = typeof v === "string" ? [{ text: v, styles: [] }] : v.segments;
        stack.push(new RichText(segments.map((s) => ({ ...s, styles: [a as string, ...s.styles] }))));
        return;
      }
    }
  }

  // --- Names and attributes ---

  /** What a name means in a script of the game's, a library's or Core's. */
  global(name: string, from: Origin = "game"): Value {
    const element = this.world.get(name, from);
    if (element) {
      if (element.kind === "function") {
        const slot = element.attrs.get("script")!;
        return new Closure((slot as Extract<AttrSlot, { kind: "code" }>).chunk, null);
      }
      return element;
    }
    if (this.natives.has(name)) return new Native(name);
    this.fail(`Unknown name '${name}'`);
  }

  /** Read `.name` from any value. Returns PUSHED if a frame was pushed to compute it. */
  private get(target: Value, name: string, onReturn: Frame["onReturn"]): Value | typeof PUSHED {
    if (target instanceof Element) return this.readAttribute(target, name, onReturn);
    if (target instanceof RecordValue) {
      if (!target.fields.has(name)) this.fail(`A ${target.type.name} has no field '${name}'`);
      return target.fields.get(name)!;
    }
    if (target instanceof GrammarLine && name === "alternatives") return grammarAlternatives(target);
    if (target instanceof GrammarLine && name === "text") return target.text;
    if (target instanceof List && name === "count") return target.items.length;
    if (target instanceof Dictionary && name === "count") return target.map.size;
    if (isText(target) && name === "length") return [...plainText(target)].length;
    if (target === null) this.fail(`Can't read '.${name}' of null`);
    const method = this.methods.get(typeName(target))?.get(name);
    if (method) return new Native(name, target);
    this.fail(`${describe(target)} has no '${name}'`);
  }

  private readAttribute(element: Element, name: string, onReturn: Frame["onReturn"]): Value | typeof PUSHED {
    if (name === "name") return element.name;
    const found = element.lookup(name);
    if (!found) return null;
    const { slot, own } = found;
    if (slot.kind === "alias") return this.readAttribute(slot.element, slot.attribute, onReturn);
    if (slot.kind === "value") {
      // An inherited list or dictionary is copied on first use, so changing it changes only this element's (decision 5).
      // An inherited list, dictionary or record reads as a copy, which becomes the element's own
      // the first time it's changed (mutating), so changing it changes only this element's
      // (decision 5) and reading it changes nothing. In read-only mode the inherited value
      // itself is returned, and changing it is an error.
      if (!own && this.readOnly === 0 && (slot.value instanceof List || slot.value instanceof Dictionary || slot.value instanceof RecordValue)) {
        const copy = deepCopy(slot.value);
        const owner = { element, attribute: name, inherited: true };
        copyRoots.set(owner, copy);
        setOwner(copy, owner);
        return copy;
      }
      return slot.value;
    }
    if (slot.mode === "callable") return new Closure(slot.chunk, element);
    // Text with {} in it, or a deferred value: run it now, with `this` as the element.
    this.pushFrame(new Closure(slot.chunk, element), [], new Map(), onReturn, false);
    return PUSHED;
  }

  setAttribute(element: Element, name: string, value: Value): void {
    if (name === "name") this.fail("An element's name can't be changed");
    this.guardWrite(`Setting ${element.name}.${name}`);
    const old = element.lookup(name);
    const oldValue = old?.slot.kind === "value" ? old.slot.value : null;
    this.log({ kind: "attr", element, name, old: element.attrs.get(name) });
    const copy = deepCopy(value);
    setOwner(copy, { element, attribute: name });
    element.attrs.set(name, { kind: "value", value: copy });
    if (name === "parent" && oldValue !== value && (element.kind === "object" || element.kind === "exit")) {
      this.log({ kind: "moved", element, old: element.moved });
      element.moved = ++this.world.moves;
    }
    // As in 6.x, a script attribute called changed<name> runs after the change, given the old value.
    const changed = element.lookup("changed" + name);
    if (changed?.slot.kind === "code" && changed.slot.mode === "callable") {
      this.pushFrame(new Closure(changed.slot.chunk, element), [oldValue], new Map(), "discard", true);
    }
  }

  private callMethod(target: Value, name: string, args: Value[], named: Map<string, Value>, frame: Frame): void {
    if (target instanceof Element) {
      const found = target.lookup(name);
      let slot = found?.slot;
      while (slot?.kind === "alias") slot = slot.element.lookup(slot.attribute)?.slot;
      if (slot?.kind === "code" && slot.mode === "callable") {
        this.pushFrame(new Closure(slot.chunk, target), args, named, "push", false);
        return;
      }
      if (slot?.kind === "value" && (slot.value instanceof Closure || slot.value instanceof Native)) {
        this.call(slot.value, args, named, frame);
        return;
      }
      if (!slot) this.fail(`${target.name} has no script called '${name}'`);
      this.fail(`${target.name}.${name} isn't a script, so it can't be called`);
    }
    if (target === null) this.fail(`Can't call '${name}' on null`);
    const method = this.methods.get(typeName(target))?.get(name);
    if (!method) this.fail(`${describe(target)} has no method '${name}'`);
    this.call(new Native(name, target), args, named, frame);
  }

  private index(target: Value, index: Value): Value | typeof PUSHED {
    if (target instanceof List) {
      if (typeof index !== "number") this.fail(`A list index must be an int, not ${describe(index)}`);
      if (index < 0 || index >= target.items.length) this.fail(`Index ${index} is outside the list (it has ${target.items.length} items)`);
      return target.items[index];
    }
    if (target instanceof Dictionary) {
      if (!isText(index)) this.fail(`A dictionary key must be a string, not ${describe(index)}`);
      return target.map.get(plainText(index)) ?? null;
    }
    if (target instanceof Element) {
      if (!isText(index)) this.fail(`An attribute name must be a string, not ${describe(index)}`);
      return this.readAttribute(target, plainText(index), "push");
    }
    this.fail(`Can't index ${describe(target)}`);
  }

  private setIndex(target: Value, index: Value, value: Value): void {
    if (target instanceof List) {
      if (typeof index !== "number" || index < 0 || index >= target.items.length) this.fail(`Index ${describe(index)} is outside the list`);
      this.mutating(target);
      target.items[index] = this.stored(target, value);
    } else if (target instanceof Dictionary) {
      if (!isText(index)) this.fail(`A dictionary key must be a string, not ${describe(index)}`);
      this.mutating(target);
      target.map.set(plainText(index), this.stored(target, value));
    } else if (target instanceof Element) {
      if (!isText(index)) this.fail(`An attribute name must be a string, not ${describe(index)}`);
      this.setAttribute(target, plainText(index), value);
    } else {
      this.fail(`Can't index ${describe(target)}`);
    }
  }

  // --- Records ---

  /** `Candidate(object: key, rank: 1)`: a record type's name, called, makes a record. */
  private makeRecord(element: Element, args: Value[], named: Map<string, Value>): RecordValue {
    const type = element.recordType!;
    if (args.length > type.fields.length) this.fail(`A ${type.name} has ${type.fields.length} fields, but was given ${args.length} values`);
    const fields = new Map<string, Value>();
    type.fields.forEach((f, i) => fields.set(f, i < args.length ? args[i] : deepCopy(type.defaults.get(f)!)));
    for (const [name, value] of named) {
      if (!fields.has(name)) this.fail(`A ${type.name} has no field '${name}'`);
      fields.set(name, value);
    }
    return new RecordValue(type, fields);
  }

  private setField(target: RecordValue, name: string, value: Value): void {
    if (!target.fields.has(name)) this.fail(`A ${target.type.name} has no field '${name}'`);
    this.mutating(target);
    target.fields.set(name, this.stored(target, value));
  }

  // --- Changes, read-only mode and undo ---

  guardWrite(what: string): void {
    if (this.readOnly > 0) this.fail(`${what} isn't allowed while the parser is resolving a command`);
  }

  private log(change: Change): void {
    this.world.turns[this.world.turns.length - 1]?.changes.push(change);
    if (change.kind === "attr") this.world.markChanged(change.element, change.name);
  }

  private markSeen(key: string): void {
    // Reading text in read-only mode doesn't use up a {once: ...}.
    if (this.readOnly > 0 || this.world.seen.has(key)) return;
    this.world.seen.add(key);
    this.log({ kind: "seen", key });
  }

  /**
   * Called before a list, dictionary or record is changed in place. One that
   * belongs to an attribute is part of the world, so its old value is logged.
   */
  mutating(container: Container): void {
    const owner = container.owner;
    if (owner === null) return;
    if (owner === "frozen") this.fail(`This ${typeName(container)} belongs to the engine and can't be changed`);
    this.guardWrite(`Changing ${owner.element.name}.${owner.attribute}`);
    if (owner.inherited) {
      // The first change to an inherited value's copy: it becomes the element's own. (The whole
      // copy shares one owner, so this happens once, whichever part of it changes first.)
      this.log({ kind: "attr", element: owner.element, name: owner.attribute, old: owner.element.attrs.get(owner.attribute) });
      owner.inherited = false;
      owner.element.attrs.set(owner.attribute, { kind: "value", value: rootOf(container, owner) });
      return;
    }
    const slot = owner.element.attrs.get(owner.attribute);
    if (slot?.kind === "value") {
      this.log({ kind: "attr", element: owner.element, name: owner.attribute, old: { kind: "value", value: deepCopy(slot.value) } });
    }
  }

  /**
   * A value about to go into a container. Putting one into an attribute's list
   * (or dictionary, or record) copies it, as assigning it to an attribute does
   * (decision 5), and the copy belongs to the attribute, so a change to it is
   * a change to the world. Call mutating(container) first.
   */
  stored(container: Container, value: Value): Value {
    if (container.owner === null) return value;
    const copy = deepCopy(value);
    setOwner(copy, container.owner);
    return copy;
  }

  /** Start a turn's change log. The host calls it for each line of input. */
  beginTurn(input: string, start = false): void {
    const turns = this.world.turns;
    if (turns[turns.length - 1]?.discard) {
      // What has changed since an UNDO (a timer that ran, say) belongs to the turn before it, so
      // undoing that one takes it back too.
      const discarded = turns.pop()!;
      turns[turns.length - 1]?.changes.push(...discarded.changes);
    }
    turns.push({ input, random: this.random.state, changes: [], start });
    // Keep the start (which can't be undone) out of the count.
    while (turns.length > UNDO_TURNS + 1) turns.splice(turns[0].start ? 1 : 0, 1);
  }

  private revert(turn: TurnLog): void {
    for (const change of [...turn.changes].reverse()) {
      if (change.kind === "seen") {
        this.world.seen.delete(change.key);
      } else if (change.kind === "moved") {
        change.element.moved = change.old;
      } else if (change.old === undefined) {
        change.element.attrs.delete(change.name);
      } else {
        change.element.attrs.set(change.name, change.old);
        if (change.old.kind === "value") setOwner(change.old.value, { element: change.element, attribute: change.name });
      }
    }
  }

  /**
   * Undo the turn before this one, returning its input, or null if there's
   * nothing to undo. This turn (the UNDO itself) is undone too, and dropped.
   */
  undo(): string | null {
    this.guardWrite("Undo");
    // The waiting script is in the middle of the turn that would be undone.
    if (this.aside) this.fail("Undo isn't allowed while another script is waiting for an answer");
    const turns = this.world.turns;
    const previous = turns[turns.length - 2];
    if (!previous || previous.start) {
      // Even with nothing to undo, an UNDO isn't a turn to undo later.
      const current = turns[turns.length - 1];
      if (current && !current.start) current.discard = true;
      return null;
    }
    const current = turns.pop()!;
    this.revert(current);
    turns.pop();
    this.revert(previous);
    this.random.state = previous.random;
    turns.push({ input: current.input, random: this.random.state, changes: [], discard: true });
    return previous.input;
  }

  // --- Operators (docs/qv7/language.md) ---

  /** A condition is true, false or null, which counts as false. Anything else is an error (decision 3). */
  condition(v: Value): boolean {
    if (v === true) return true;
    if (v === false || v === null) return false;
    this.fail(`A condition must be true, false or null, but this is ${describe(v)}`);
  }

  private binary(op: string, left: Value, right: Value): Value {
    switch (op) {
      case "==":
        return equals(left, right);
      case "!=":
        return !equals(left, right);
      case "<":
      case "<=":
      case ">":
      case ">=": {
        let c: number;
        if (isNumber(left) && isNumber(right)) c = numberValue(left) - numberValue(right);
        else if (isText(left) && isText(right)) c = this.collator.compare(plainText(left), plainText(right));
        else this.fail(`Can't compare ${describe(left)} with ${describe(right)}`);
        return op === "<" ? c < 0 : op === "<=" ? c <= 0 : op === ">" ? c > 0 : c >= 0;
      }
      case "..": {
        if (typeof left !== "number" || typeof right !== "number") this.fail("A range needs two ints");
        const items: Value[] = [];
        for (let i = left; i <= right; i++) items.push(i);
        return new List(items);
      }
      case "+":
        if (isText(left) || isText(right)) return joinText([this.toText(left), this.toText(right)]);
        if (left instanceof List && right instanceof List) return new List([...left.items, ...right.items]);
        return this.arithmetic(op, left, right);
      case "-":
        if (left instanceof List && right instanceof List) return new List(left.items.filter((x) => !right.items.some((y) => equals(x, y))));
        return this.arithmetic(op, left, right);
      default:
        return this.arithmetic(op, left, right);
    }
  }

  /** Strings are ordered by the game's language, not the player's machine (decision 4). */
  collator = new Intl.Collator("en");

  private arithmetic(op: string, left: Value, right: Value): Value {
    if (!isNumber(left) || !isNumber(right)) this.fail(`Can't use '${op}' on ${describe(left)} and ${describe(right)}`);
    const l = numberValue(left);
    const r = numberValue(right);
    const decimal = left instanceof Decimal || right instanceof Decimal;
    let result: number;
    switch (op) {
      case "+": result = l + r; break;
      case "-": result = l - r; break;
      case "*": result = l * r; break;
      case "/":
        if (r === 0) this.fail("Division by zero");
        // Two ints divide to an int, as in 6.x (decision 2).
        result = decimal ? l / r : Math.trunc(l / r);
        break;
      case "%":
        if (r === 0) this.fail("Division by zero");
        result = l % r;
        break;
      default:
        this.fail(`Unknown operator '${op}'`);
    }
    if (decimal) return new Decimal(result);
    if (!Number.isSafeInteger(result)) this.fail("An int went beyond 2^53");
    return result;
  }

  /** Convert a value for inserting into text. */
  toText(v: Value): string | RichText {
    if (typeof v === "string" || v instanceof RichText) return v;
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    if (v instanceof Decimal) return String(v.value);
    if (v instanceof Element) {
      const alias = this.readSync(v, "alias");
      return alias === null ? v.name : this.toText(alias);
    }
    if (v === null) this.fail("Can't put null into text");
    this.fail(`Can't put ${describe(v)} into text`);
  }
}

function joinText(parts: (string | RichText)[]): string | RichText {
  if (parts.every((p) => typeof p === "string")) return (parts as string[]).join("");
  const segments: TextSegment[] = [];
  for (const p of parts) {
    if (typeof p === "string") {
      if (p) segments.push({ text: p, styles: [] });
    } else {
      segments.push(...p.segments);
    }
  }
  return new RichText(segments);
}

/** The copy an owner was given: the container itself, unless it's nested inside the copy. */
const copyRoots = new WeakMap<object, Value>();
function rootOf(container: Container, owner: object): Value {
  return copyRoots.get(owner) ?? container;
}

export function describe(v: Value): string {
  if (v === null) return "null";
  if (v instanceof Element) return `the ${v.kind} '${v.name}'`;
  if (typeof v === "string") return `the string "${v.length > 30 ? v.slice(0, 30) + "..." : v}"`;
  if (typeof v === "number" || typeof v === "boolean") return `${typeName(v)} ${v}`;
  return `a ${typeName(v)}`;
}
