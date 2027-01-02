// The syntax tree for QV7 files.
//
// Every node has the source span it came from. The tokens themselves, with
// their trivia (whitespace and comments), are kept on the ParsedFile, so the
// file can be printed back exactly (print.ts) and, later, an editor can
// replace one node's span without reformatting the rest.

import type { Token } from "./lexer.ts";

export interface Span {
  start: number;
  end: number;
}

export interface ParsedFile {
  path: string;
  source: string;
  /** Every token in source order, including the final "eof" token. */
  tokens: Token[];
  elements: ElementNode[];
}

export type ElementKind =
  | "game" | "interface" | "object" | "room" | "type" | "command" | "turnscript"
  | "timer" | "verb" | "walkthrough" | "function" | "strings" | "record" | EditorElementKind;

/**
 * The elements of an editor definition (docs/qv7/tutorial-game.md). They tell the editor what to
 * show, and mean nothing to a running game.
 */
export type EditorElementKind = "feature" | "tab" | "statement" | "control" | "choice";

export const EDITOR_ELEMENTS: ReadonlySet<ElementKind> = new Set(["feature", "tab", "statement", "control", "choice"]);

export interface ElementNode extends Span {
  kind: ElementKind;
  name: string | null;
  override: boolean;
  /** `in NAME`: where the element is, or what a control or choice is added to. */
  parent: string | null;
  /** `tab NAME on KIND`: the kind of element whose editor a tab or feature is added to. */
  on: string | null;
  /** `is A, B`: the types it inherits. */
  types: string[];
  /** `strings NAME for TAG`. */
  language: string | null;
  body: BodyNode[];
  /** A function's parameters, return type and block. */
  func: { params: Param[]; returnType: string | null; body: Block } | null;
}

export interface Param {
  name: string;
  type: string | null;
  default: Expr | null;
}

export type BodyNode = AttributeNode | ExitNode;

export type AttributeNode = Span & { name: string } & (
  | { kind: "flag" }
  | { kind: "value"; value: Expr }
  | { kind: "extend"; op: "+=" | "-="; value: Expr }
  | { kind: "script"; params: Param[]; returnType: string | null; body: Block }
  | { kind: "deferred"; params: Param[]; expr: Expr }
  | { kind: "entry"; key: string; script: Block | null; value: Expr | null }
);

export interface ExitNode extends Span {
  kind: "exit";
  direction: string;
  to: string | null;
  as: string | null;
  oneway: boolean;
  body: AttributeNode[];
}

// --- Expressions ---

export type TextNode =
  | { kind: "text"; text: string }
  | { kind: "expr"; expr: Expr }
  | { kind: "command"; name: string; arg: Expr | null; alternatives: TextNode[][] | null } & Span;

export type Expr = Span & (
  | { kind: "number"; value: number; decimal: boolean }
  | { kind: "string"; parts: TextNode[]; raw: boolean }
  /** A grammar line (#3004), parsed by the command parser: p"hang [up] {object}". */
  | { kind: "pattern"; text: string }
  | { kind: "boolean"; value: boolean }
  | { kind: "null" }
  | { kind: "this" }
  | { kind: "name"; name: string }
  | { kind: "member"; object: Expr; name: string; safe: boolean }
  | { kind: "index"; object: Expr; index: Expr }
  | { kind: "call"; callee: Expr; args: Expr[]; named: { name: string; value: Expr }[] }
  | { kind: "unary"; op: "not" | "-"; operand: Expr }
  | { kind: "binary"; op: BinaryOp; left: Expr; right: Expr }
  | { kind: "is"; value: Expr; type: string }
  | { kind: "list"; items: Expr[] }
  | { kind: "dict"; entries: { key: string; value: Expr }[] }
  | { kind: "lambda"; params: Param[]; body: Expr | Block }
);

export type BinaryOp =
  | "or" | "and" | "==" | "!=" | "<" | "<=" | ">" | ">=" | "??" | ".." | "+" | "-" | "*" | "/" | "%";

// --- Statements ---

export interface Block extends Span {
  kind: "block";
  statements: Stmt[];
}

export type Stmt = Span & (
  | { kind: "expr"; expr: Expr }
  | { kind: "assign"; target: Expr; op: "=" | "+=" | "-="; value: Expr }
  | { kind: "if"; cond: Expr; then: Block; else: Block | Stmt | null }
  | { kind: "switch"; subject: Expr; cases: { values: Expr[]; body: Block }[]; default: Block | null }
  | { kind: "for"; variable: string; iterable: Expr; body: Block }
  | { kind: "while"; cond: Expr; body: Block }
  | { kind: "firsttime"; body: Block; otherwise: Block | null }
  | { kind: "return"; value: Expr | null }
  | { kind: "finish" }
);
