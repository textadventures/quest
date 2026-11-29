// The syntax tree for ASL 700 files.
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
  | "timer" | "verb" | "walkthrough" | "function" | "strings";

export interface ElementNode extends Span {
  kind: ElementKind;
  name: string | null;
  override: boolean;
  /** `in NAME`: where the element is. */
  parent: string | null;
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
  /** A command grammar line, or a reference to a `strings patterns` entry. */
  | { kind: "pattern"; text: string; ref: string[] | null }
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
