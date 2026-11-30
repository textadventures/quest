// Compiles syntax trees to chunks of instructions for the VM (vm.ts).
//
// Scripts are compiled rather than walked as trees so that a running script's
// whole state is a few plain fields: which chunk, the instruction index, the
// local slots and the operand stack (docs/qv7/README.md, Interpreter). Names are
// resolved here: a name assigned anywhere in a script is a local slot for the
// whole script (as in 6.x), and any other name is a global, looked up once
// and checked when the game loads.

import type { Block, Expr, Param, Stmt, TextNode } from "../syntax/ast.ts";
import { SourceFile, SyntaxError } from "../syntax/lexer.ts";
import { Decimal, GrammarLine } from "./values.ts";
import type { Value } from "./values.ts";

export type Op =
  | "CONST" | "LOAD" | "STORE" | "GLOBAL" | "THIS" | "GET" | "SGET" | "SET" | "INDEX" | "SETINDEX"
  | "CALL" | "METHOD" | "POP" | "DUP" | "DUP2" | "JUMP" | "JF" | "JT" | "JNN" | "TOBOOL" | "NOT" | "NEG"
  | "BIN" | "IS" | "LIST" | "DICT" | "CLOSURE" | "RET" | "FINISH" | "ITER" | "NEXT" | "DEFAULT"
  | "FIRST" | "ONCE" | "NOTFIRST" | "RANDOM" | "SWITCHJ" | "TEXT" | "STYLE" | "LINK";

/** An instruction: the op and up to two operands. Operands are plain data. */
export type Instr = [Op, unknown?, unknown?];

export interface Chunk {
  /** A stable name: the element and attribute it came from, plus `/lambdaN` for lambdas. */
  id: string;
  params: { name: string; hasDefault: boolean }[];
  /** Local slot names, params first. Slots starting `#` are the compiler's own. */
  locals: string[];
  /** For a lambda, the local slots its captured values go in. */
  captureSlots: number[];
  code: Instr[];
  /** Source offset of each instruction, for error messages. */
  offsets: number[];
  file: SourceFile;
  /** Lambdas defined inside this chunk, by index (the CLOSURE operand). */
  chunks: Chunk[];
  /** Global names the chunk reads, checked when the game loads. */
  globals: { name: string; offset: number }[];
}

/** Text commands the slice knows. Games will be able to add their own (game.textprocessorcommands in 6.x). */
const TEXT_STYLES = new Set(["i", "b", "u"]);

interface RootContext {
  id: string;
  counters: Map<string, number>;
  lambdas: number;
}

class Scope {
  locals = new Map<string, number>();
  names: string[] = [];
  captureSlots: number[] = [];
  /** For each capture: where the enclosing scope keeps the value. */
  captureSources: number[] = [];
  parent: Scope | null;
  isLambda: boolean;

  constructor(parent: Scope | null, isLambda: boolean) {
    this.parent = parent;
    this.isLambda = isLambda;
  }

  declare(name: string): number {
    let slot = this.locals.get(name);
    if (slot === undefined) {
      slot = this.names.length;
      this.names.push(name);
      this.locals.set(name, slot);
    }
    return slot;
  }

  /** A slot of the compiler's own, never visible to scripts. */
  hidden(): number {
    const slot = this.names.length;
    this.names.push(`#${slot}`);
    return slot;
  }

  /** The local slot for a name, capturing it from enclosing scopes if this is a lambda. */
  resolve(name: string): number | null {
    const slot = this.locals.get(name);
    if (slot !== undefined) return slot;
    if (!this.isLambda || !this.parent) return null;
    const outer = this.parent.resolve(name);
    if (outer === null) return null;
    const captured = this.declare(name);
    this.captureSlots.push(captured);
    this.captureSources.push(outer);
    return captured;
  }

  hasInChain(name: string): boolean {
    return this.locals.has(name) || (this.parent !== null && this.parent.hasInChain(name));
  }
}

export interface CompileInput {
  id: string;
  file: SourceFile;
  params: Param[];
  /** Locals that exist without being declared: a command's slots. */
  implicitParams?: string[];
  body: Block | Expr;
}

export function compile(input: CompileInput): Chunk {
  const root: RootContext = { id: input.id, counters: new Map(), lambdas: 0 };
  const params = [...input.params];
  for (const name of input.implicitParams ?? []) {
    if (!params.some((p) => p.name === name)) params.push({ name, type: null, default: null });
  }
  return new ChunkCompiler(root, input.id, input.file, null).compileBody(params, input.body);
}

class ChunkCompiler {
  private root: RootContext;
  private id: string;
  private file: SourceFile;
  private scope: Scope;
  private code: Instr[] = [];
  private offsets: number[] = [];
  private chunks: Chunk[] = [];
  private globals: { name: string; offset: number }[] = [];
  private at = 0;

  constructor(root: RootContext, id: string, file: SourceFile, parent: Scope | null) {
    this.root = root;
    this.id = id;
    this.file = file;
    this.scope = new Scope(parent, parent !== null);
  }

  private error(offset: number, detail: string): SyntaxError {
    return new SyntaxError(this.file, offset, detail);
  }

  private emit(op: Op, a?: unknown, b?: unknown): number {
    const instr: Instr = [op];
    if (a !== undefined) instr.push(a);
    if (b !== undefined) instr.push(b);
    this.code.push(instr);
    this.offsets.push(this.at);
    return this.code.length - 1;
  }

  private label(): number {
    return this.code.length;
  }

  private patch(index: number, target: number): void {
    const instr = this.code[index];
    if (instr[0] === "NEXT") instr[2] = { ...(instr[2] as object), target };
    else if (instr[0] === "DEFAULT") instr[2] = target;
    else instr[1] = target;
  }

  private key(kind: string): string {
    const n = this.root.counters.get(kind) ?? 0;
    this.root.counters.set(kind, n + 1);
    return `${this.root.id}#${kind}${n}`;
  }

  compileBody(params: Param[], body: Block | Expr): Chunk {
    for (const p of params) {
      if (this.scope.locals.has(p.name)) throw this.error(body.start, `Parameter '${p.name}' is declared twice`);
      this.scope.declare(p.name);
    }
    // Every name assigned anywhere in the script is a local for all of it.
    if (body.kind === "block") {
      for (const name of assignedNames(body)) {
        if (this.scope.isLambda && !this.scope.locals.has(name) && this.scope.parent!.hasInChain(name)) {
          throw this.error(body.start, `A lambda can't assign to '${name}': it captured the value when it was created`);
        }
        this.scope.declare(name);
      }
    }
    params.forEach((p, i) => {
      if (p.default) {
        this.at = p.default.start;
        const jump = this.emit("DEFAULT", i, -1);
        this.expr(p.default);
        this.emit("STORE", i);
        this.patch(jump, this.label());
      }
    });
    if (body.kind === "block") {
      this.block(body);
      this.at = body.end - 1;
      this.emit("CONST", null);
    } else {
      this.expr(body);
    }
    this.emit("RET");
    return {
      id: this.id,
      params: params.map((p) => ({ name: p.name, hasDefault: p.default !== null })),
      locals: this.scope.names,
      captureSlots: this.scope.captureSlots,
      code: this.code,
      offsets: this.offsets,
      file: this.file,
      chunks: this.chunks,
      globals: this.globals,
    };
  }

  // --- Statements ---

  private block(block: Block): void {
    for (const stmt of block.statements) this.stmt(stmt);
  }

  private stmt(s: Stmt): void {
    this.at = s.start;
    switch (s.kind) {
      case "expr":
        this.expr(s.expr);
        this.emit("POP");
        return;
      case "assign":
        return this.assign(s.target, s.op, s.value);
      case "if": {
        this.expr(s.cond);
        const toElse = this.emit("JF", -1);
        this.block(s.then);
        if (s.else) {
          const toEnd = this.emit("JUMP", -1);
          this.patch(toElse, this.label());
          if (s.else.kind === "block") this.block(s.else);
          else this.stmt(s.else);
          this.patch(toEnd, this.label());
        } else {
          this.patch(toElse, this.label());
        }
        return;
      }
      case "switch": {
        const subject = this.scope.hidden();
        this.expr(s.subject);
        this.emit("STORE", subject);
        const toEnd: number[] = [];
        for (const c of s.cases) {
          const toBody: number[] = [];
          for (const value of c.values) {
            this.emit("LOAD", subject);
            this.expr(value);
            this.emit("BIN", "==");
            toBody.push(this.emit("JT", -1));
          }
          const toNext = this.emit("JUMP", -1);
          for (const j of toBody) this.patch(j, this.label());
          this.block(c.body);
          toEnd.push(this.emit("JUMP", -1));
          this.patch(toNext, this.label());
        }
        if (s.default) this.block(s.default);
        for (const j of toEnd) this.patch(j, this.label());
        return;
      }
      case "for": {
        const iterator = this.scope.hidden();
        const variable = this.scope.declare(s.variable);
        this.expr(s.iterable);
        this.emit("ITER", iterator);
        const top = this.label();
        const next = this.emit("NEXT", iterator, { variable, target: -1 });
        this.block(s.body);
        this.emit("JUMP", top);
        this.patch(next, this.label());
        return;
      }
      case "while": {
        const top = this.label();
        this.expr(s.cond);
        const toEnd = this.emit("JF", -1);
        this.block(s.body);
        this.emit("JUMP", top);
        this.patch(toEnd, this.label());
        return;
      }
      case "firsttime": {
        this.emit("FIRST", this.key("firsttime"));
        const toOtherwise = this.emit("JF", -1);
        this.block(s.body);
        const toEnd = this.emit("JUMP", -1);
        this.patch(toOtherwise, this.label());
        if (s.otherwise) this.block(s.otherwise);
        this.patch(toEnd, this.label());
        return;
      }
      case "return":
        if (s.value) this.expr(s.value);
        else this.emit("CONST", null);
        this.emit("RET");
        return;
      case "finish":
        this.emit("FINISH");
        return;
    }
  }

  private assign(target: Expr, op: "=" | "+=" | "-=", value: Expr): void {
    const binop = op === "+=" ? "+" : "-";
    if (target.kind === "name") {
      const slot = this.scope.resolve(target.name)!;
      if (op !== "=") this.emit("LOAD", slot);
      this.expr(value);
      if (op !== "=") this.emit("BIN", binop);
      this.emit("STORE", slot);
    } else if (target.kind === "member") {
      this.expr(target.object);
      if (op !== "=") {
        this.emit("DUP");
        this.emit("GET", target.name);
      }
      this.expr(value);
      if (op !== "=") this.emit("BIN", binop);
      this.at = target.start;
      this.emit("SET", target.name);
    } else if (target.kind === "index") {
      this.expr(target.object);
      this.expr(target.index);
      if (op !== "=") {
        this.emit("DUP2");
        this.emit("INDEX");
      }
      this.expr(value);
      if (op !== "=") this.emit("BIN", binop);
      this.at = target.start;
      this.emit("SETINDEX");
    }
  }

  // --- Expressions ---

  private expr(e: Expr): void {
    const saved = this.at;
    this.at = e.start;
    this.exprInner(e);
    this.at = saved;
  }

  private exprInner(e: Expr): void {
    switch (e.kind) {
      case "number":
        this.emit("CONST", e.decimal ? new Decimal(e.value) : e.value);
        return;
      case "string":
        return this.text(e.parts);
      case "pattern":
        this.emit("CONST", new GrammarLine(e.text));
        return;
      case "boolean":
        this.emit("CONST", e.value);
        return;
      case "null":
        this.emit("CONST", null);
        return;
      case "this":
        this.emit("THIS");
        return;
      case "name": {
        const slot = this.scope.resolve(e.name);
        if (slot !== null) {
          this.emit("LOAD", slot);
        } else {
          this.globals.push({ name: e.name, offset: e.start });
          this.emit("GLOBAL", e.name);
        }
        return;
      }
      case "member":
        this.expr(e.object);
        this.at = e.start;
        this.emit(e.safe ? "SGET" : "GET", e.name);
        return;
      case "index":
        this.expr(e.object);
        this.expr(e.index);
        this.emit("INDEX");
        return;
      case "call": {
        const named = e.named.map((n) => n.name);
        if (e.callee.kind === "member" && !e.callee.safe) {
          this.expr(e.callee.object);
          for (const a of e.args) this.expr(a);
          for (const n of e.named) this.expr(n.value);
          this.at = e.start;
          this.emit("METHOD", e.callee.name, { argc: e.args.length, named });
        } else {
          this.expr(e.callee);
          for (const a of e.args) this.expr(a);
          for (const n of e.named) this.expr(n.value);
          this.at = e.start;
          this.emit("CALL", { argc: e.args.length, named });
        }
        return;
      }
      case "unary":
        this.expr(e.operand);
        this.emit(e.op === "not" ? "NOT" : "NEG");
        return;
      case "binary": {
        if (e.op === "and" || e.op === "or") {
          this.expr(e.left);
          const shortCircuit = this.emit(e.op === "and" ? "JF" : "JT", -1);
          this.expr(e.right);
          this.emit("TOBOOL");
          const toEnd = this.emit("JUMP", -1);
          this.patch(shortCircuit, this.label());
          this.emit("CONST", e.op === "or");
          this.patch(toEnd, this.label());
          return;
        }
        if (e.op === "??") {
          this.expr(e.left);
          const toEnd = this.emit("JNN", -1);
          this.expr(e.right);
          this.patch(toEnd, this.label());
          return;
        }
        this.expr(e.left);
        this.expr(e.right);
        this.at = e.start;
        this.emit("BIN", e.op);
        return;
      }
      case "is":
        this.expr(e.value);
        this.globals.push({ name: e.type, offset: e.end - e.type.length });
        this.emit("IS", e.type);
        return;
      case "list":
        for (const item of e.items) this.expr(item);
        this.emit("LIST", e.items.length);
        return;
      case "dict":
        for (const entry of e.entries) this.expr(entry.value);
        this.emit("DICT", e.entries.map((entry) => entry.key));
        return;
      case "lambda": {
        const id = `${this.root.id}/lambda${this.root.lambdas++}`;
        const inner = new ChunkCompiler(this.root, id, this.file, this.scope);
        const chunk = inner.compileBody(e.params, e.body);
        this.globals.push(...chunk.globals);
        this.chunks.push(chunk);
        this.emit("CLOSURE", this.chunks.length - 1, inner.scope.captureSources);
        return;
      }
    }
  }

  // --- Text ---

  private text(parts: TextNode[]): void {
    if (parts.every((p) => p.kind === "text")) {
      this.emit("CONST", parts.map((p) => (p.kind === "text" ? p.text : "")).join(""));
      return;
    }
    for (const part of parts) {
      if (part.kind === "text") this.emit("CONST", part.text);
      else if (part.kind === "expr") this.expr(part.expr);
      else this.textCommand(part);
    }
    this.emit("TEXT", parts.length);
  }

  private textCommand(c: Extract<TextNode, { kind: "command" }>): void {
    this.at = c.start;
    const alts = c.alternatives ?? [];
    const expect = (arg: boolean, min: number, max: number, shape: string) => {
      if ((c.arg !== null) !== arg || alts.length < min || alts.length > max) {
        throw this.error(c.start, `The text command '${c.name}' is written ${shape}`);
      }
    };
    const choose = (conditionOp: () => void, ifTrue: TextNode[], ifFalse: TextNode[] | null) => {
      conditionOp();
      const toFalse = this.emit("JF", -1);
      this.text(ifTrue);
      const toEnd = this.emit("JUMP", -1);
      this.patch(toFalse, this.label());
      this.text(ifFalse ?? []);
      this.patch(toEnd, this.label());
    };
    switch (c.name) {
      case "either":
        expect(true, 1, 2, "{either condition: text | other text}");
        return choose(() => this.expr(c.arg!), alts[0], alts[1] ?? null);
      case "if":
        expect(true, 1, 1, "{if condition: text}");
        return choose(() => this.expr(c.arg!), alts[0], null);
      case "once":
        expect(false, 1, 1, "{once: text}");
        return choose(() => this.emit("ONCE", this.key("once")), alts[0], null);
      case "notfirst":
        expect(false, 1, 1, "{notfirst: text}");
        return choose(() => this.emit("NOTFIRST", this.key("notfirst")), alts[0], null);
      case "random": {
        expect(false, 1, Infinity, "{random: text | other text | ...}");
        this.emit("RANDOM", alts.length);
        const table = this.emit("SWITCHJ", []);
        const targets: number[] = [];
        const toEnd: number[] = [];
        for (const alt of alts) {
          targets.push(this.label());
          this.text(alt);
          toEnd.push(this.emit("JUMP", -1));
        }
        this.code[table][1] = targets;
        for (const j of toEnd) this.patch(j, this.label());
        return;
      }
    }
    if (c.name === "object") {
      // {object o} shows the object's name as a link to its verbs; {object o: text} shows the text.
      expect(true, 0, 1, "{object expression} or {object expression: text}");
      this.expr(c.arg!);
      if (alts.length) this.text(alts[0]);
      this.emit("LINK", "object", alts.length > 0);
      return;
    }
    if (c.name === "command") {
      // {command: look} is a link that sends LOOK; {command "x hook": the hook} sends X HOOK.
      if (c.arg) {
        expect(true, 0, 1, "{command: text} or {command expression: text}");
        this.expr(c.arg);
        if (alts.length) this.text(alts[0]);
        this.emit("LINK", "command", alts.length > 0);
      } else {
        expect(false, 1, 1, "{command: text} or {command expression: text}");
        this.text(alts[0]);
        this.emit("LINK", "command", false);
      }
      return;
    }
    if (TEXT_STYLES.has(c.name)) {
      expect(false, 1, 1, `{${c.name}: text}`);
      this.text(alts[0]);
      this.emit("STYLE", c.name);
      return;
    }
    throw this.error(c.start, `Unknown text command '${c.name}'`);
  }
}

/** Names assigned anywhere in a block (not inside lambdas), and loop variables. */
function assignedNames(block: Block): string[] {
  const names: string[] = [];
  const visit = (s: Stmt): void => {
    switch (s.kind) {
      case "assign":
        if (s.target.kind === "name") names.push(s.target.name);
        return;
      case "if":
        s.then.statements.forEach(visit);
        if (s.else?.kind === "block") s.else.statements.forEach(visit);
        else if (s.else) visit(s.else);
        return;
      case "switch":
        s.cases.forEach((c) => c.body.statements.forEach(visit));
        s.default?.statements.forEach(visit);
        return;
      case "for":
        names.push(s.variable);
        s.body.statements.forEach(visit);
        return;
      case "while":
        s.body.statements.forEach(visit);
        return;
      case "firsttime":
        s.body.statements.forEach(visit);
        s.otherwise?.statements.forEach(visit);
        return;
    }
  };
  block.statements.forEach(visit);
  return names;
}

export type { Value };
