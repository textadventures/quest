// Hand-written recursive-descent parser for the QV7 format and language.
//
// The format part follows docs/qv7/grammar.md: an element starts at the
// margin, its body lines are indented, and only exits nest a second level.
// Scripts, expressions and interpolated text are parsed by the same parser.
//
// Tokens are pulled from the lexer as needed, with as much lookahead as the
// parser asks for.

import { Lexer, SourceFile, SyntaxError } from "./lexer.ts";
import type { StringLiteral, TextPart, Token } from "./lexer.ts";
import { EDITOR_ELEMENTS } from "./ast.ts";
import type {
  AttributeNode, BinaryOp, Block, BodyNode, ElementKind, ElementNode, ExitNode, Expr, Param,
  ParsedFile, Stmt, TextNode,
} from "./ast.ts";

const ELEMENT_KEYWORDS = new Set<string>([
  "game", "interface", "object", "room", "type", "command", "turnscript", "timer", "verb",
  "walkthrough", "function", "strings", "record", ...EDITOR_ELEMENTS,
]);

/** What a tab or feature can be added to: every kind of element an author edits, and exits. */
const EDITED_KINDS = new Set<string>([...ELEMENT_KEYWORDS].filter((k) => !EDITOR_ELEMENTS.has(k as ElementKind)).concat("exit"));

const STATEMENT_KEYWORDS = new Set([
  "if", "else", "switch", "case", "default", "for", "while", "firsttime", "otherwise", "return", "finish",
]);

const RESERVED_WORDS = new Set([
  ...STATEMENT_KEYWORDS, "and", "or", "not", "is", "in", "true", "false", "null", "this",
]);

const COMPARISON = new Set(["==", "!=", "<", "<=", ">", ">="]);

export function parseFile(path: string, source: string): ParsedFile {
  const file = new SourceFile(path, source);
  const parser = new Parser(file, new Lexer(file), null);
  const elements = parser.parseElements();
  return { path, source, tokens: parser.consumed, elements };
}

/** Parse one expression from source text (for tests and walkthrough asserts). */
export function parseExpression(source: string, path = "<expression>"): Expr {
  const file = new SourceFile(path, source);
  const parser = new Parser(file, new Lexer(file), null);
  const expr = parser.parseExpr();
  parser.expectEof();
  return expr;
}

class Parser {
  private file: SourceFile;
  private lexer: Lexer | null;
  private buffer: Token[];
  private first = true;
  /** Tokens taken from the lexer, in order: the file's token list. */
  consumed: Token[] = [];
  /** True inside a script block, where a newline ends an expression. */
  private newlineEnds: boolean[] = [false];

  constructor(file: SourceFile, lexer: Lexer | null, tokens: Token[] | null) {
    this.file = file;
    this.lexer = lexer;
    this.buffer = tokens ? [...tokens] : [];
  }

  // --- Token handling ---

  private fill(n: number): void {
    while (this.buffer.length <= n) {
      if (this.lexer) {
        this.buffer.push(this.lexer.next(this.first));
        this.first = false;
      } else {
        const last = this.buffer[this.buffer.length - 1];
        const at = last ? last.end : 0;
        this.buffer.push({ kind: "eof", text: "", start: at, end: at, leading: [], newlineBefore: true, indent: "" });
      }
    }
  }

  private peek(n = 0): Token {
    this.fill(n);
    return this.buffer[n];
  }

  private advance(): Token {
    this.fill(0);
    const token = this.buffer.shift()!;
    if (this.lexer) this.consumed.push(token);
    return token;
  }

  error(token: Token, detail: string): SyntaxError {
    return new SyntaxError(this.file, token.start, detail);
  }

  private is(text: string, n = 0): boolean {
    const t = this.peek(n);
    return (t.kind === "punct" || t.kind === "name") && t.text === text;
  }

  private accept(text: string): Token | null {
    return this.is(text) ? this.advance() : null;
  }

  private expect(text: string): Token {
    const t = this.peek();
    if (!this.is(text)) throw this.error(t, `Expected '${text}' but found ${describe(t)}`);
    return this.advance();
  }

  private expectName(what = "a name"): Token {
    const t = this.peek();
    if (t.kind !== "name") throw this.error(t, `Expected ${what} but found ${describe(t)}`);
    return this.advance();
  }

  expectEof(): void {
    const t = this.peek();
    if (t.kind !== "eof") throw this.error(t, `Unexpected ${describe(t)}`);
    this.advance();
  }

  /** At the margin: the start of a new element (or the end of the file). */
  private atMargin(): boolean {
    const t = this.peek();
    return t.kind === "eof" || (t.newlineBefore && t.indent === "");
  }

  private withNewlines<T>(ends: boolean, f: () => T): T {
    this.newlineEnds.push(ends);
    try {
      return f();
    } finally {
      this.newlineEnds.pop();
    }
  }

  /** Whether the next token continues the current expression. */
  private continues(): boolean {
    const t = this.peek();
    return !(t.newlineBefore && this.newlineEnds[this.newlineEnds.length - 1]);
  }

  // --- Elements ---

  parseElements(): ElementNode[] {
    const elements: ElementNode[] = [];
    while (this.peek().kind !== "eof") {
      const t = this.peek();
      if (!this.atMargin()) throw this.error(t, "Expected an element at the start of the line; this line is indented but no element is open");
      elements.push(this.parseElement());
    }
    this.advance(); // eof, which holds the file's trailing trivia
    return elements;
  }

  private parseElement(): ElementNode {
    const startToken = this.peek();
    const override = !!this.accept("override");
    const keyword = this.expectName("an element keyword");
    if (!ELEMENT_KEYWORDS.has(keyword.text)) {
      throw this.error(keyword, `Unknown element '${keyword.text}'. Elements start with one of: ${[...ELEMENT_KEYWORDS].join(", ")}`);
    }
    const kind = keyword.text as ElementKind;
    const element: ElementNode = {
      kind, name: null, override, parent: null, on: null, types: [], language: null, body: [], func: null,
      start: startToken.start, end: keyword.end,
    };

    const sameLine = () => !this.peek().newlineBefore;
    switch (kind) {
      case "game":
      case "interface":
        break;
      case "object":
      case "room":
      case "type":
        element.name = this.expectName().text;
        if (kind !== "type" && sameLine() && this.accept("in")) element.parent = this.expectName().text;
        if (sameLine() && this.accept("is")) element.types = this.parseTypeList();
        break;
      case "command":
      case "turnscript":
        if (sameLine() && this.peek().kind === "name" && !this.is("in")) element.name = this.advance().text;
        if (sameLine() && this.accept("in")) element.parent = this.expectName().text;
        break;
      case "timer":
      case "verb":
      case "walkthrough":
      case "record":
        element.name = this.expectName().text;
        break;
      case "feature":
      case "tab": {
        element.name = this.expectName().text;
        this.expectOnLine("on", `${kind} ${element.name} on object`);
        const on = this.expectName("a kind of element");
        if (!EDITED_KINDS.has(on.text)) {
          throw this.error(on, `'${on.text}' isn't a kind of element. A ${kind} goes on one of: ${[...EDITED_KINDS].join(", ")}`);
        }
        element.on = on.text;
        break;
      }
      case "statement":
        element.name = this.expectName().text;
        break;
      case "control":
        // The name is optional: `control in setup`, or `control objecttype in setup`.
        if (sameLine() && !this.is("in")) element.name = this.expectName().text;
        this.expectOnLine("in", "control in setup");
        element.parent = this.expectName("a tab or statement").text;
        break;
      case "choice":
        element.name = this.expectName().text;
        this.expectOnLine("in", `choice ${element.name} in objecttype`);
        element.parent = this.expectName("a control").text;
        break;
      case "strings":
        element.name = this.expectName().text;
        if (sameLine() && this.accept("for")) element.language = this.parseLanguageTag();
        break;
      case "function": {
        element.name = this.expectName().text;
        const params = this.parseParams();
        let returnType: string | null = null;
        if (this.accept(":")) returnType = this.expectName("a type").text;
        const body = this.parseBlock();
        element.func = { params, returnType, body };
        element.end = body.end;
        return element;
      }
    }
    if (override && !element.name) throw this.error(startToken, "override only goes before an element that has a name");
    if (sameLine() && this.peek().kind !== "eof") throw this.error(this.peek(), `Unexpected ${describe(this.peek())} after the element's header`);

    while (!this.atMargin()) {
      const node = this.parseBodyLine(element, null);
      element.body.push(node);
      element.end = node.end;
    }
    return element;
  }

  /** A word the header needs, on the same line as the rest of it. */
  private expectOnLine(word: string, example: string): void {
    const t = this.peek();
    if (t.newlineBefore || !this.accept(word)) {
      const found = t.newlineBefore ? "the end of the line" : describe(t);
      throw this.error(t, `Expected '${word}' but found ${found}. For example: ${example}`);
    }
  }

  private parseTypeList(): string[] {
    const types = [this.expectName("a type").text];
    while (this.accept(",")) types.push(this.expectName("a type").text);
    return types;
  }

  private parseLanguageTag(): string {
    let tag = this.expectName("a language tag").text;
    while (this.is("-") && !this.peek().newlineBefore) {
      this.advance();
      tag += "-" + this.expectName("a language tag").text;
    }
    return tag;
  }

  /** One indented line of an element (or of an exit, when exitIndent is set). */
  private parseBodyLine(element: ElementNode, exitIndent: string | null): BodyNode {
    const first = this.peek();
    if (!first.newlineBefore) throw this.error(first, `Expected a new line but found ${describe(first)}`);
    if (first.kind !== "name") throw this.error(first, `Expected an attribute name but found ${describe(first)}`);

    // No attribute names are reserved. An exit is told apart by its shape:
    // `exit`, whitespace and another word (`exit north to bar`). No attribute
    // form has a name, a space and another word, so `exit: 1`, `exit { ... }`
    // or a bare `exit` flag is an attribute called exit.
    const next = this.peek(1);
    if (first.text === "exit" && next.kind === "name" && !next.newlineBefore && next.leading.length > 0) {
      if (exitIndent !== null) throw this.error(first, "Exits can't be nested inside exits");
      return this.parseExit(element);
    }
    const name = this.advance();
    const span = { start: name.start };
    const done = <T extends object>(node: T) => ({ ...node, ...span, end: this.lastEnd() });
    const sameLine = !this.peek().newlineBefore;

    if (!sameLine || this.peek().kind === "eof") {
      return done({ kind: "flag", name: name.text }) as AttributeNode;
    }
    if (this.accept(":")) {
      const value = this.parseValue();
      const after = this.peek();
      if (!after.newlineBefore && after.kind !== "eof") {
        const hint = name.text === "pattern" ? `. A grammar line is written p"...": pattern: p"take {object}"` : "";
        throw this.error(after, `Unexpected ${describe(after)} after the value of '${name.text}'${hint}`);
      }
      return done({ kind: "value", name: name.text, value }) as AttributeNode;
    }
    if (this.is("+=") || this.is("-=")) {
      const op = this.advance().text as "+=" | "-=";
      return done({ kind: "extend", name: name.text, op, value: this.parseValue() }) as AttributeNode;
    }
    if (this.is("{")) {
      return done({ kind: "script", name: name.text, params: [], returnType: null, body: this.parseBlock() }) as AttributeNode;
    }
    if (this.is("[")) {
      this.advance();
      const keyToken = this.advance();
      let key: string;
      if (keyToken.kind === "name") key = keyToken.text;
      else if (keyToken.kind === "string" && keyToken.string) key = plainString(this, keyToken, keyToken.string);
      else throw this.error(keyToken, `Expected a dictionary key but found ${describe(keyToken)}`);
      this.expect("]");
      if (this.is("{")) {
        return done({ kind: "entry", name: name.text, key, script: this.parseBlock(), value: null }) as AttributeNode;
      }
      this.expect(":");
      return done({ kind: "entry", name: name.text, key, script: null, value: this.parseValue() }) as AttributeNode;
    }
    if (this.is("(")) {
      const params = this.parseParams();
      if (this.is("{")) {
        return done({ kind: "script", name: name.text, params, returnType: null, body: this.parseBlock() }) as AttributeNode;
      }
      this.expect(":");
      // `name(): int { ... }` is a script with a return type; anything else is a deferred value.
      if (this.peek().kind === "name" && this.is("{", 1) && !this.peek(1).newlineBefore) {
        const returnType = this.advance().text;
        return done({ kind: "script", name: name.text, params, returnType, body: this.parseBlock() }) as AttributeNode;
      }
      const expr = this.withNewlines(true, () => this.parseExpr());
      return done({ kind: "deferred", name: name.text, params, expr }) as AttributeNode;
    }
    throw this.error(this.peek(), `Expected ':', '{', '(' or the end of the line after '${name.text}', but found ${describe(this.peek())}`);
  }

  private lastEnd(): number {
    const last = this.consumed[this.consumed.length - 1];
    return last ? last.end : 0;
  }

  private parseExit(element: ElementNode): ExitNode {
    const keyword = this.advance();
    const exitIndent = keyword.indent;
    const direction = this.expectName("a direction").text;
    const node: ExitNode = {
      kind: "exit", direction, to: null, as: null, oneway: false, body: [], start: keyword.start, end: this.lastEnd(),
    };
    const sameLine = () => !this.peek().newlineBefore && this.peek().kind !== "eof";
    if (sameLine() && this.accept("to")) node.to = this.expectName("a room").text;
    if (sameLine() && this.accept("as")) node.as = this.expectName().text;
    if (sameLine() && this.accept("oneway")) node.oneway = true;
    if (sameLine()) throw this.error(this.peek(), `Unexpected ${describe(this.peek())} in the exit`);
    while (!this.atMargin() && this.indentedMoreThan(exitIndent)) {
      const line = this.parseBodyLine(element, exitIndent) as AttributeNode;
      node.body.push(line);
    }
    node.end = this.lastEnd();
    return node;
  }

  private indentedMoreThan(indent: string): boolean {
    const t = this.peek();
    if (!t.indent.startsWith(indent) && !indent.startsWith(t.indent)) {
      throw this.error(t, "Tabs and spaces are mixed in this element's indentation");
    }
    return t.indent.length > indent.length;
  }

  // --- Values (data) ---

  /** `name: value` takes a value, not an expression (grammar sketch, decision 1). */
  private parseValue(): Expr {
    return this.withNewlines(false, () => {
      const t = this.peek();
      if (t.kind === "string") return this.parsePrimary();
      if (t.kind === "number") return this.parsePrimary();
      if (this.is("-") && this.peek(1).kind === "number") return this.parseUnary();
      if (this.is("true") || this.is("false") || this.is("null")) return this.parsePrimary();
      if (this.is("[")) {
        const start = this.advance();
        const items: Expr[] = [];
        while (!this.is("]")) {
          items.push(this.parseValue());
          if (!this.accept(",")) break;
        }
        const end = this.expect("]");
        return { kind: "list", items, start: start.start, end: end.end };
      }
      if (this.is("{")) return this.parseDict(() => this.parseValue());
      if (t.kind === "name") {
        let expr: Expr = { kind: "name", name: this.advance().text, start: t.start, end: t.end };
        while (this.is(".") && !this.peek().newlineBefore) {
          this.advance();
          const n = this.expectName();
          expr = { kind: "member", object: expr, name: n.text, safe: false, start: t.start, end: n.end };
        }
        return expr;
      }
      throw this.error(t, `Expected a value but found ${describe(t)}. A computed value is written name(): expression`);
    });
  }

  // --- Scripts ---

  private parseParams(): Param[] {
    this.expect("(");
    const params: Param[] = [];
    this.withNewlines(false, () => {
      while (!this.is(")")) {
        const name = this.expectName("a parameter name").text;
        let type: string | null = null;
        let def: Expr | null = null;
        if (this.accept(":")) type = this.expectName("a type").text;
        if (this.accept("=")) def = this.parseExpr();
        params.push({ name, type, default: def });
        if (!this.accept(",")) break;
      }
    });
    this.expect(")");
    return params;
  }

  private parseBlock(): Block {
    const open = this.expect("{");
    return this.withNewlines(true, () => {
      const statements: Stmt[] = [];
      while (!this.is("}")) {
        if (this.peek().kind === "eof") throw this.error(open, "This { has no matching }");
        const t = this.peek();
        if (statements.length > 0 && !t.newlineBefore) {
          throw this.error(t, `Expected a new line before ${describe(t)}: each statement goes on its own line`);
        }
        statements.push(this.parseStatement());
      }
      const close = this.advance();
      return { kind: "block", statements, start: open.start, end: close.end };
    });
  }

  private parseStatement(): Stmt {
    const t = this.peek();
    const start = t.start;
    const end = () => this.lastEnd();
    if (t.kind === "name") {
      switch (t.text) {
        case "if":
          return this.parseIf();
        case "switch": {
          this.advance();
          const subject = this.parseParenthesised();
          this.expect("{");
          const cases: { values: Expr[]; body: Block }[] = [];
          let def: Block | null = null;
          this.withNewlines(true, () => {
            while (!this.is("}")) {
              if (this.accept("case")) {
                const values = [this.parseExpr()];
                while (this.accept(",")) values.push(this.parseExpr());
                cases.push({ values, body: this.parseBlock() });
              } else if (this.accept("default")) {
                if (def) throw this.error(this.peek(), "A switch has only one default");
                def = this.parseBlock();
              } else {
                throw this.error(this.peek(), `Expected 'case' or 'default' but found ${describe(this.peek())}`);
              }
            }
          });
          this.expect("}");
          return { kind: "switch", subject, cases, default: def, start, end: end() };
        }
        case "for": {
          this.advance();
          this.expect("(");
          const { variable, iterable } = this.withNewlines(false, () => {
            const variable = this.expectName("a loop variable").text;
            this.expect("in");
            return { variable, iterable: this.parseExpr() };
          });
          this.expect(")");
          return { kind: "for", variable, iterable, body: this.parseBlock(), start, end: end() };
        }
        case "while": {
          this.advance();
          const cond = this.parseParenthesised();
          return { kind: "while", cond, body: this.parseBlock(), start, end: end() };
        }
        case "firsttime": {
          this.advance();
          const body = this.parseBlock();
          const otherwise = this.accept("otherwise") ? this.parseBlock() : null;
          return { kind: "firsttime", body, otherwise, start, end: end() };
        }
        case "return": {
          this.advance();
          const value = this.is("}") || this.peek().newlineBefore ? null : this.parseExpr();
          return { kind: "return", value, start, end: end() };
        }
        case "finish":
          this.advance();
          return { kind: "finish", start, end: end() };
        case "else":
        case "otherwise":
        case "case":
        case "default":
          throw this.error(t, `'${t.text}' without the statement it belongs to`);
      }
    }
    const expr = this.parseExpr(true);
    if ((this.is("=") || this.is("+=") || this.is("-=")) && this.continues()) {
      const op = this.advance().text as "=" | "+=" | "-=";
      if (expr.kind !== "name" && expr.kind !== "member" && expr.kind !== "index") {
        throw this.error(t, "Only a variable, an attribute or an index can be assigned to");
      }
      const value = this.parseExpr(true);
      return { kind: "assign", target: expr, op, value, start, end: end() };
    }
    return { kind: "expr", expr, start, end: end() };
  }

  private parseIf(): Stmt {
    const start = this.advance().start; // if
    const cond = this.parseParenthesised();
    const then = this.parseBlock();
    let otherwise: Block | Stmt | null = null;
    if (this.accept("else")) {
      otherwise = this.is("if") ? this.parseIf() : this.parseBlock();
    }
    return { kind: "if", cond, then, else: otherwise, start, end: this.lastEnd() };
  }

  private parseParenthesised(): Expr {
    this.expect("(");
    const expr = this.withNewlines(false, () => this.parseExpr());
    this.expect(")");
    return expr;
  }

  // --- Expressions, loosest first (docs/qv7/language.md, Operators) ---

  parseExpr(statement = false): Expr {
    return this.parseOr(statement);
  }

  private binary(left: Expr, op: BinaryOp, right: Expr): Expr {
    return { kind: "binary", op, left, right, start: left.start, end: right.end };
  }

  private parseOr(s: boolean): Expr {
    let left = this.parseAnd(s);
    while (this.continues() && this.is("or")) {
      this.advance();
      left = this.binary(left, "or", this.parseAnd(s));
    }
    return left;
  }

  private parseAnd(s: boolean): Expr {
    let left = this.parseNot(s);
    while (this.continues() && this.is("and")) {
      this.advance();
      left = this.binary(left, "and", this.parseNot(s));
    }
    return left;
  }

  /** `not` is looser than comparison: `not object is recipe` is `not (object is recipe)`. */
  private parseNot(s: boolean): Expr {
    if (this.is("not")) {
      const t = this.advance();
      const operand = this.parseNot(s);
      return { kind: "unary", op: "not", operand, start: t.start, end: operand.end };
    }
    return this.parseComparison(s);
  }

  private parseComparison(s: boolean): Expr {
    let left = this.parseCoalesce(s);
    while (this.continues()) {
      const t = this.peek();
      if (t.kind === "punct" && COMPARISON.has(t.text)) {
        this.advance();
        left = this.binary(left, t.text as BinaryOp, this.parseCoalesce(s));
      } else if (this.is("is")) {
        this.advance();
        const type = this.expectName("a type");
        left = { kind: "is", value: left, type: type.text, start: left.start, end: type.end };
      } else {
        break;
      }
    }
    return left;
  }

  private parseCoalesce(s: boolean): Expr {
    let left = this.parseRange(s);
    while (this.continues() && this.is("??")) {
      this.advance();
      left = this.binary(left, "??", this.parseRange(s));
    }
    return left;
  }

  private parseRange(s: boolean): Expr {
    const left = this.parseAdditive(s);
    if (this.continues() && this.is("..")) {
      this.advance();
      return this.binary(left, "..", this.parseAdditive(s));
    }
    return left;
  }

  private parseAdditive(s: boolean): Expr {
    let left = this.parseMultiplicative(s);
    while (this.continues() && (this.is("+") || this.is("-"))) {
      const op = this.advance().text as BinaryOp;
      left = this.binary(left, op, this.parseMultiplicative(s));
    }
    return left;
  }

  private parseMultiplicative(s: boolean): Expr {
    let left = this.parseUnary(s);
    while (this.continues() && (this.is("*") || this.is("/") || this.is("%"))) {
      const op = this.advance().text as BinaryOp;
      left = this.binary(left, op, this.parseUnary(s));
    }
    return left;
  }

  private parseUnary(s = false): Expr {
    if (this.is("-")) {
      const t = this.advance();
      const operand = this.parseUnary(s);
      if (operand.kind === "number") return { ...operand, value: -operand.value, start: t.start };
      return { kind: "unary", op: "-", operand, start: t.start, end: operand.end };
    }
    return this.parsePostfix(s);
  }

  private parsePostfix(statement: boolean): Expr {
    let expr = this.parsePrimary();
    for (;;) {
      if (!this.continues()) break;
      if (this.is(".") || this.is("?.")) {
        const safe = this.advance().text === "?.";
        const name = this.expectName("an attribute or method name");
        expr = { kind: "member", object: expr, name: name.text, safe, start: expr.start, end: name.end };
      } else if (this.is("[")) {
        this.advance();
        const index = this.withNewlines(false, () => this.parseExpr());
        const close = this.expect("]");
        expr = { kind: "index", object: expr, index, start: expr.start, end: close.end };
      } else if (this.is("(")) {
        expr = this.parseCall(expr, statement);
      } else {
        break;
      }
    }
    return expr;
  }

  private parseCall(callee: Expr, statement: boolean): Expr {
    this.advance(); // (
    const args: Expr[] = [];
    const named: { name: string; value: Expr }[] = [];
    this.withNewlines(false, () => {
      while (!this.is(")")) {
        if (this.peek().kind === "name" && this.is(":", 1)) {
          const name = this.advance().text;
          this.advance();
          named.push({ name, value: this.parseExpr() });
        } else {
          if (named.length > 0) throw this.error(this.peek(), "Positional arguments go before named ones");
          args.push(this.parseExpr());
        }
        if (!this.accept(",")) break;
      }
    });
    let end = this.expect(")").end;
    // A block after a call, on the same line, is its last argument: SetTurnTimeout(3) { ... }
    if (statement && this.is("{") && !this.peek().newlineBefore) {
      const body = this.parseBlock();
      args.push({ kind: "lambda", params: [], body, start: body.start, end: body.end });
      end = body.end;
    }
    return { kind: "call", callee, args, named, start: callee.start, end };
  }

  private parseDict(value: () => Expr): Expr {
    const open = this.expect("{");
    const entries: { key: string; value: Expr }[] = [];
    this.withNewlines(false, () => {
      while (!this.is("}")) {
        const k = this.advance();
        let key: string;
        if (k.kind === "name") key = k.text;
        else if (k.kind === "string" && k.string) key = plainString(this, k, k.string);
        else throw this.error(k, `Expected a dictionary key but found ${describe(k)}`);
        this.expect(":");
        entries.push({ key, value: value() });
        if (!this.accept(",")) break;
      }
    });
    const close = this.expect("}");
    return { kind: "dict", entries, start: open.start, end: close.end };
  }

  private parsePrimary(): Expr {
    const t = this.peek();
    if (t.kind === "number") {
      this.advance();
      return { kind: "number", value: Number(t.text), decimal: t.text.includes("."), start: t.start, end: t.end };
    }
    if (t.kind === "string") {
      this.advance();
      if (t.string!.pattern) {
        const text = t.string!.parts.map((p) => (p.kind === "text" ? p.text : "")).join("");
        return { kind: "pattern", text, start: t.start, end: t.end };
      }
      return { kind: "string", parts: this.convertText(t.string!.parts), raw: t.string!.raw, start: t.start, end: t.end };
    }
    if (t.kind === "name") {
      // A lambda with one parameter: o => o.worn
      if (this.is("=>", 1) && !RESERVED_WORDS.has(t.text)) {
        this.advance();
        this.advance();
        return this.lambdaBody([{ name: t.text, type: null, default: null }], t.start);
      }
      switch (t.text) {
        case "true":
        case "false":
          this.advance();
          return { kind: "boolean", value: t.text === "true", start: t.start, end: t.end };
        case "null":
          this.advance();
          return { kind: "null", start: t.start, end: t.end };
        case "this":
          this.advance();
          return { kind: "this", start: t.start, end: t.end };
      }
      if (RESERVED_WORDS.has(t.text)) throw this.error(t, `Unexpected '${t.text}'`);
      this.advance();
      return { kind: "name", name: t.text, start: t.start, end: t.end };
    }
    if (this.is("(")) {
      if (this.isLambdaParams()) {
        const params = this.parseParams();
        this.expect("=>");
        return this.lambdaBody(params, t.start);
      }
      this.advance();
      const inner = this.withNewlines(false, () => this.parseExpr());
      const close = this.expect(")");
      return { ...inner, start: t.start, end: close.end };
    }
    if (this.is("[")) {
      this.advance();
      const items: Expr[] = [];
      this.withNewlines(false, () => {
        while (!this.is("]")) {
          items.push(this.parseExpr());
          if (!this.accept(",")) break;
        }
      });
      const close = this.expect("]");
      return { kind: "list", items, start: t.start, end: close.end };
    }
    if (this.is("{")) return this.parseDict(() => this.parseExpr());
    throw this.error(t, `Expected an expression but found ${describe(t)}`);
  }

  /** At `(`: is this a lambda's parameter list? Looks ahead to the matching `)` and a `=>`. */
  private isLambdaParams(): boolean {
    let depth = 0;
    for (let i = 0; ; i++) {
      const t = this.peek(i);
      if (t.kind === "eof") return false;
      if (t.kind === "punct" && "([{".includes(t.text)) depth++;
      if (t.kind === "punct" && ")]}".includes(t.text)) {
        depth--;
        if (depth === 0) return this.is("=>", i + 1);
      }
    }
  }

  private lambdaBody(params: Param[], start: number): Expr {
    if (this.is("{")) {
      const body = this.parseBlock();
      return { kind: "lambda", params, body, start, end: body.end };
    }
    const body = this.parseExpr();
    return { kind: "lambda", params, body, start, end: body.end };
  }

  // --- Text ---

  private convertText(parts: TextPart[]): TextNode[] {
    return parts.map((part): TextNode => {
      switch (part.kind) {
        case "text":
          return { kind: "text", text: part.text };
        case "expr":
          return { kind: "expr", expr: this.subExpression(part.tokens, part.start) };
        case "command":
          return {
            kind: "command", name: part.name,
            arg: part.expr ? this.subExpression(part.expr, part.start) : null,
            alternatives: part.alternatives ? part.alternatives.map((alt) => this.convertText(alt)) : null,
            start: part.start, end: part.end,
          };
      }
    });
  }

  private subExpression(tokens: Token[], at: number): Expr {
    if (tokens.length === 0) throw new SyntaxError(this.file, at, "Empty {} in text. A literal brace is written {{");
    const sub = new Parser(this.file, null, tokens);
    const expr = sub.parseExpr();
    const rest = sub.peek();
    if (rest.kind !== "eof") throw sub.error(rest, `Unexpected ${describe(rest)} in text`);
    return expr;
  }
}

function plainString(parser: { error(t: Token, d: string): SyntaxError }, token: Token, s: StringLiteral): string {
  if (s.parts.some((p) => p.kind !== "text")) throw parser.error(token, "A dictionary key can't contain {}");
  return s.parts.map((p) => (p.kind === "text" ? p.text : "")).join("");
}

function describe(t: Token): string {
  if (t.kind === "eof") return "the end of the file";
  if (t.kind === "string") return "a string";
  return `'${t.text}'`;
}
