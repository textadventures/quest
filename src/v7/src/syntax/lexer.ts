// Lexer for the ASL 700 format and script language.
//
// One lexer serves both: the format is line-based (an element starts at the
// margin, its attributes are indented), and scripts are free-form inside
// braces. Rather than emitting NEWLINE/INDENT tokens, every token records
// whether a newline came before it and, if so, how far its line is indented.
// The parser uses that for element structure and to end statements.
//
// Whitespace, newlines and comments are kept as trivia attached to the token
// that follows them (Roslyn-style), and the end-of-file token holds whatever
// trails the last token, so concatenating every token's trivia and text
// reproduces the file exactly (see print.ts).
//
// A string literal is one token. Its contents are lexed into parts: plain
// text, interpolated expressions (themselves lexed into tokens) and text
// commands, whose alternatives are text again.

export type TriviaKind = "whitespace" | "newline" | "comment";

export interface Trivia {
  kind: TriviaKind;
  text: string;
}

export type TokenKind = "name" | "number" | "string" | "punct" | "rest" | "eof";

export interface Token {
  kind: TokenKind;
  /** The token's source text, exactly as written. */
  text: string;
  /** Offsets into the file's source. */
  start: number;
  end: number;
  leading: Trivia[];
  /** True if a newline (or the start of the file) comes before this token. */
  newlineBefore: boolean;
  /** When newlineBefore: the line's indentation, as written. */
  indent: string;
  /** For string tokens: the parsed contents. */
  string?: StringLiteral;
}

export interface StringLiteral {
  raw: boolean;
  triple: boolean;
  parts: TextPart[];
}

export type TextPart =
  | { kind: "text"; text: string }
  | { kind: "expr"; tokens: Token[]; start: number; end: number }
  | {
      kind: "command";
      name: string;
      /** Tokens of the expression between the name and the colon, if any. */
      expr: Token[] | null;
      /** The text alternatives after the colon, or null if there's no colon. */
      alternatives: TextPart[][] | null;
      start: number;
      end: number;
    };

export class SyntaxError extends Error {
  file: string;
  offset: number;
  line: number;
  column: number;
  detail: string;

  constructor(file: SourceFile, offset: number, detail: string) {
    const { line, column } = file.position(offset);
    super(`${file.path}:${line}:${column}: ${detail}`);
    this.name = "SyntaxError";
    this.file = file.path;
    this.offset = offset;
    this.line = line;
    this.column = column;
    this.detail = detail;
  }
}

export class SourceFile {
  path: string;
  text: string;
  private lineStarts: number[];

  constructor(path: string, text: string) {
    this.path = path;
    this.text = text;
    this.lineStarts = [0];
    for (let i = 0; i < text.length; i++) {
      if (text[i] === "\n") this.lineStarts.push(i + 1);
    }
  }

  /** 1-based line and column (in UTF-16 units) of an offset. */
  position(offset: number): { line: number; column: number } {
    let lo = 0;
    let hi = this.lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.lineStarts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return { line: lo + 1, column: offset - this.lineStarts[lo] + 1 };
  }
}

// Longest first, so "==" wins over "=".
const PUNCTUATION = [
  "...", "..", "?.", "??", "==", "!=", "<=", ">=", "+=", "-=", "=>",
  "(", ")", "[", "]", "{", "}", ",", ".", ":", "=", "<", ">", "+", "-", "*", "/", "%", "|", "?",
];

/** Words that are operators or literals, so they can't start a text command. */
const EXPRESSION_WORDS = new Set(["and", "or", "not", "is", "true", "false", "null", "this"]);

/** Tokens that continue an expression after a name: `{a + b}` is an expression, `{a b}` a text command. */
const CONTINUES_EXPRESSION = new Set([
  "or", "and", "is", "==", "!=", "<", "<=", ">", ">=", "??", "..", "+", "-", "*", "/", "%", ".", "?.", ")", "]", ",", "}",
]);

function isNameStart(c: string): boolean {
  return /[\p{L}_]/u.test(c);
}

function isNameChar(c: string): boolean {
  return /[\p{L}\p{N}_]/u.test(c);
}

function isDigit(c: string): boolean {
  return c >= "0" && c <= "9";
}

export class Lexer {
  private file: SourceFile;
  private src: string;
  private pos: number;

  constructor(file: SourceFile) {
    this.file = file;
    this.src = file.text;
    this.pos = 0;
  }

  error(offset: number, detail: string): SyntaxError {
    return new SyntaxError(this.file, offset, detail);
  }

  /** Lex the whole file. The last token is always "eof". */
  tokenize(): Token[] {
    const tokens: Token[] = [];
    for (;;) {
      const token = this.next(tokens.length === 0);
      tokens.push(token);
      if (token.kind === "eof") return tokens;
    }
  }

  /** The current offset, for the parser's rest-of-line reads. */
  get offset(): number {
    return this.pos;
  }

  /**
   * Read the rest of the current line as one "rest" token: used for grammar
   * lines (`pattern: hang [up] {object}`), which aren't values. A trailing
   * `//` comment is left for the next token's trivia.
   */
  restOfLine(): Token {
    const leading = this.readInlineTrivia();
    const start = this.pos;
    let end = this.src.indexOf("\n", start);
    if (end < 0) end = this.src.length;
    const comment = this.src.indexOf(" //", start);
    if (comment >= 0 && comment < end) end = comment;
    let textEnd = end;
    while (textEnd > start && /[ \t\r]/.test(this.src[textEnd - 1])) textEnd--;
    this.pos = textEnd;
    return {
      kind: "rest", text: this.src.slice(start, textEnd), start, end: textEnd,
      leading, newlineBefore: false, indent: "",
    };
  }

  private readInlineTrivia(): Trivia[] {
    const trivia: Trivia[] = [];
    const start = this.pos;
    while (this.pos < this.src.length && (this.src[this.pos] === " " || this.src[this.pos] === "\t")) this.pos++;
    if (this.pos > start) trivia.push({ kind: "whitespace", text: this.src.slice(start, this.pos) });
    return trivia;
  }

  private readTrivia(atFileStart: boolean): { trivia: Trivia[]; newlineBefore: boolean; indent: string } {
    const trivia: Trivia[] = [];
    let newlineBefore = atFileStart;
    let indent = "";
    while (this.pos < this.src.length) {
      const c = this.src[this.pos];
      if (c === " " || c === "\t") {
        const start = this.pos;
        while (this.pos < this.src.length && (this.src[this.pos] === " " || this.src[this.pos] === "\t")) this.pos++;
        const text = this.src.slice(start, this.pos);
        trivia.push({ kind: "whitespace", text });
        if (newlineBefore) indent = text;
      } else if (c === "\n" || c === "\r") {
        const start = this.pos;
        if (c === "\r" && this.src[this.pos + 1] === "\n") this.pos += 2;
        else this.pos++;
        trivia.push({ kind: "newline", text: this.src.slice(start, this.pos) });
        newlineBefore = true;
        indent = "";
      } else if (c === "/" && this.src[this.pos + 1] === "/") {
        const start = this.pos;
        while (this.pos < this.src.length && this.src[this.pos] !== "\n" && this.src[this.pos] !== "\r") this.pos++;
        trivia.push({ kind: "comment", text: this.src.slice(start, this.pos) });
      } else {
        break;
      }
    }
    return { trivia, newlineBefore, indent };
  }

  /** Lex one token (with its leading trivia). */
  next(atFileStart = false): Token {
    const { trivia, newlineBefore, indent } = this.readTrivia(atFileStart);
    const start = this.pos;
    const make = (kind: TokenKind, extra?: Partial<Token>): Token => ({
      kind, text: this.src.slice(start, this.pos), start, end: this.pos,
      leading: trivia, newlineBefore, indent: newlineBefore ? indent : "", ...extra,
    });

    if (this.pos >= this.src.length) return make("eof");
    const c = this.src[this.pos];

    if (c === "r" && this.src[this.pos + 1] === '"') {
      this.pos++;
      const string = this.readString(start, true);
      return make("string", { string });
    }
    if (c === '"') {
      const string = this.readString(start, false);
      return make("string", { string });
    }
    if (isNameStart(c)) {
      while (this.pos < this.src.length && isNameChar(this.src[this.pos])) this.pos++;
      return make("name");
    }
    if (isDigit(c)) {
      while (isDigit(this.src[this.pos] ?? "")) this.pos++;
      if (this.src[this.pos] === "." && isDigit(this.src[this.pos + 1] ?? "")) {
        this.pos++;
        while (isDigit(this.src[this.pos] ?? "")) this.pos++;
      }
      return make("number");
    }
    for (const p of PUNCTUATION) {
      if (this.src.startsWith(p, this.pos)) {
        this.pos += p.length;
        return make("punct");
      }
    }
    throw this.error(start, `Unexpected character '${c}'`);
  }

  // --- Strings ---

  private readString(tokenStart: number, raw: boolean): StringLiteral {
    const triple = this.src.startsWith('"""', this.pos);
    if (triple) {
      this.pos += 3;
      // The newline after the opening quotes isn't part of the text.
      if (this.src[this.pos] === "\r") this.pos++;
      if (this.src[this.pos] !== "\n") throw this.error(this.pos, 'Text after """ must start on the next line');
      this.pos++;
    } else {
      this.pos++;
    }
    const terminator = triple ? '"""' : '"';
    const parts = raw ? this.readRawText(tokenStart, terminator) : this.readText(tokenStart, terminator, false);
    if (triple) dedent(this, parts, tokenStart);
    return { raw, triple, parts: mergeText(parts) };
  }

  private readRawText(tokenStart: number, terminator: string): TextPart[] {
    const start = this.pos;
    const end = this.src.indexOf(terminator, start);
    if (end < 0) throw this.error(tokenStart, "Unterminated string");
    if (terminator === '"' && this.src.slice(start, end).includes("\n")) throw this.error(tokenStart, "Unterminated string");
    this.pos = end + terminator.length;
    return [{ kind: "text", text: this.src.slice(start, end) }];
  }

  /**
   * Read text up to the terminator (consumed). Inside a text command's
   * alternatives, `|` and `}` end the text too, and aren't consumed.
   */
  private readText(tokenStart: number, terminator: string, inAlternative: boolean): TextPart[] {
    const parts: TextPart[] = [];
    let text = "";
    const flush = () => {
      if (text) parts.push({ kind: "text", text });
      text = "";
    };
    for (;;) {
      if (this.pos >= this.src.length) throw this.error(tokenStart, "Unterminated string");
      const c = this.src[this.pos];
      if (inAlternative && (c === "|" || c === "}")) {
        flush();
        return parts;
      }
      if (this.src.startsWith(terminator, this.pos)) {
        if (inAlternative) throw this.error(this.pos, "Text command is missing its closing }");
        this.pos += terminator.length;
        flush();
        return parts;
      }
      if (c === "\n" && terminator === '"') throw this.error(tokenStart, "Unterminated string");
      if (c === "\\") {
        const e = this.src[this.pos + 1];
        if (e === '"' || e === "\\") text += e;
        else if (e === "n") text += "\n";
        else throw this.error(this.pos, `Unknown escape '\\${e}'`);
        this.pos += 2;
      } else if (c === "{" && this.src[this.pos + 1] === "{") {
        text += "{";
        this.pos += 2;
      } else if (c === "}" && this.src[this.pos + 1] === "}") {
        text += "}";
        this.pos += 2;
      } else if (c === "}") {
        throw this.error(this.pos, "A literal } is written }}");
      } else if (c === "{") {
        flush();
        parts.push(this.readInterpolation(tokenStart));
      } else {
        text += c;
        this.pos++;
      }
    }
  }

  /** At a `{` in text: an expression to insert, or a text command. */
  private readInterpolation(tokenStart: number): TextPart {
    const start = this.pos;
    this.pos++; // {
    const save = this.pos;
    const first = this.next();
    let isCommand = false;
    let hasExpr = false;
    if (first.kind === "name" && !EXPRESSION_WORDS.has(first.text)) {
      const afterName = this.pos;
      const following = this.next();
      const spaced = following.leading.length > 0;
      if (following.text === ":") {
        isCommand = true;
      } else if (spaced && following.kind !== "eof" && !CONTINUES_EXPRESSION.has(following.text)) {
        isCommand = true;
        hasExpr = true;
      }
      this.pos = afterName;
    }

    if (!isCommand) {
      this.pos = save;
      const tokens = this.readCodeUntil(tokenStart, ["}"]);
      this.pos++; // }
      return { kind: "expr", tokens, start, end: this.pos };
    }

    let expr: Token[] | null = null;
    if (hasExpr) expr = this.readCodeUntil(tokenStart, [":", "}"]);
    let alternatives: TextPart[][] | null = null;
    // After the name (and expression), skip spaces to the colon or brace.
    while (this.src[this.pos] === " " || this.src[this.pos] === "\t") this.pos++;
    if (this.src[this.pos] === ":") {
      this.pos++;
      alternatives = [];
      for (;;) {
        alternatives.push(trimAlternative(this.readText(tokenStart, '"', true)));
        const c = this.src[this.pos];
        this.pos++;
        if (c === "}") break;
      }
    } else if (this.src[this.pos] === "}") {
      this.pos++;
    } else {
      throw this.error(this.pos, `Expected ':' or '}' in text command '${first.text}'`);
    }
    return { kind: "command", name: first.text, expr, alternatives, start, end: this.pos };
  }

  /** Lex code tokens until one of the stop tokens at bracket depth 0 (not consumed). */
  private readCodeUntil(tokenStart: number, stops: string[]): Token[] {
    const tokens: Token[] = [];
    let depth = 0;
    for (;;) {
      const before = this.pos;
      const token = this.next();
      if (token.kind === "eof") throw this.error(tokenStart, "Unterminated string");
      if (depth === 0 && token.kind === "punct" && stops.includes(token.text)) {
        // Leave the stop token's trivia to be skipped by the caller.
        this.pos = before;
        while (this.src[this.pos] !== token.text) this.pos++;
        return tokens;
      }
      if (token.kind === "punct" && "([{".includes(token.text)) depth++;
      if (token.kind === "punct" && ")]}".includes(token.text)) depth--;
      tokens.push(token);
    }
  }
}

/** Join adjacent text parts (escapes split them). */
function mergeText(parts: TextPart[]): TextPart[] {
  const out: TextPart[] = [];
  for (const part of parts) {
    const last = out[out.length - 1];
    if (part.kind === "text" && last?.kind === "text") last.text += part.text;
    else out.push(part.kind === "text" ? { ...part } : part);
  }
  return out;
}

/**
 * Whitespace right after a text command's colon, either side of a `|` and
 * before the closing brace isn't part of the text: `{either x: dark | dingy}`.
 */
function trimAlternative(parts: TextPart[]): TextPart[] {
  const out = mergeText(parts);
  const first = out[0];
  if (first?.kind === "text") first.text = first.text.replace(/^\s+/, "");
  const last = out[out.length - 1];
  if (last?.kind === "text") last.text = last.text.replace(/\s+$/, "");
  return out.filter((p) => p.kind !== "text" || p.text !== "");
}

/**
 * A `"""` string loses the indentation of its closing quotes from every line,
 * and the line break before them.
 */
function dedent(lexer: Lexer, parts: TextPart[], tokenStart: number): void {
  const last = parts[parts.length - 1];
  const match = last?.kind === "text" ? /\n([ \t]*)$/.exec(last.text) : null;
  if (!last || last.kind !== "text" || !match) {
    throw lexer.error(tokenStart, 'The closing """ must be on a line of its own');
  }
  const indent = match[1];
  last.text = last.text.slice(0, last.text.length - match[0].length);
  // The first line starts right after the opening quotes' newline.
  let atLineStart = true;
  const strip = (list: TextPart[]) => {
    for (const part of list) {
      if (part.kind === "text") {
        const lines = part.text.split("\n");
        part.text = lines
          .map((line, i) => {
            if (i === 0 && !atLineStart) return line;
            if (line.startsWith(indent)) return line.slice(indent.length);
            if (line.trim() === "") return "";
            throw lexer.error(tokenStart, 'A line in a """ string is indented less than its closing quotes');
          })
          .join("\n");
        atLineStart = part.text.endsWith("\n") || (atLineStart && lines.length === 1 && part.text === "");
      } else {
        atLineStart = false;
        if (part.kind === "command" && part.alternatives) part.alternatives.forEach(strip);
      }
    }
  };
  strip(parts);
}
