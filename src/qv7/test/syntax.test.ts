import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readQvFiles } from "../src/node.ts";
import { parseExpression, parseFile } from "../src/syntax/parser.ts";
import { printTokens } from "../src/syntax/print.ts";
import type { Expr, TextNode } from "../src/syntax/ast.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

test("every .qv file prints back exactly as written, comments and whitespace included", () => {
  const files = [...readQvFiles(ROOT + "core"), ...readQvFiles(ROOT + "examples")];
  assert.ok(files.length >= 10);
  for (const f of files) assert.equal(printTokens(parseFile(f.path, f.text)), f.text, f.path);
});

/** A compact form of an expression, for checking precedence. */
function show(e: Expr): string {
  switch (e.kind) {
    case "binary": return `(${show(e.left)} ${e.op} ${show(e.right)})`;
    case "unary": return `(${e.op} ${show(e.operand)})`;
    case "is": return `(${show(e.value)} is ${e.type})`;
    case "name": return e.name;
    case "number": return String(e.value);
    case "member": return `${show(e.object)}${e.safe ? "?." : "."}${e.name}`;
    case "call": return `${show(e.callee)}(${e.args.map(show).join(", ")})`;
    case "lambda": return `(${e.params.map((p) => p.name).join(", ")}) => ${e.body.kind === "block" ? "{...}" : show(e.body)}`;
    case "string": return JSON.stringify(e.parts.map((p) => (p.kind === "text" ? p.text : `{${p.kind}}`)).join(""));
    default: return e.kind;
  }
}

test("operators bind as the language sketch's table says", () => {
  const cases: [string, string][] = [
    ["a or b and c", "(a or (b and c))"],
    ["not object is recipe", "(not (object is recipe))"],
    ["not a == b and c", "((not (a == b)) and c)"],
    ["a ?? b + 1", "(a ?? (b + 1))"],
    ["1..n - 1", "(1 .. (n - 1))"],
    ["-a * b + c % 2", "(((- a) * b) + (c % 2))"],
    ["x?.y.z(1)", "x?.y.z(1)"],
    ["list.filter(o => not o.worn)", "list.filter((o) => (not o.worn))"],
    ["((a, b) => a + b)", "(a, b) => (a + b)"],
  ];
  for (const [source, expected] of cases) assert.equal(show(parseExpression(source)), expected, source);
});

function textOf(source: string): TextNode[] {
  const e = parseExpression(source);
  assert.equal(e.kind, "string");
  return (e as Extract<Expr, { kind: "string" }>).parts;
}

test("text commands and interpolation are told apart by their shape", () => {
  const parts = textOf('"a {either CloakHere(): dark | dingy} {player.alias} {once: {i: How?} you} {f(x, ",")}"');
  const kinds = parts.filter((p) => p.kind !== "text").map((p) => (p.kind === "command" ? `command ${p.name}` : p.kind));
  assert.deepEqual(kinds, ["command either", "expr", "command once", "expr"]);
  const either = parts[1] as Extract<TextNode, { kind: "command" }>;
  // Whitespace after the colon and around | isn't part of the text.
  assert.deepEqual(either.alternatives, [[{ kind: "text", text: "dark" }], [{ kind: "text", text: "dingy" }]]);
  // `{a + b}` is an expression: a name followed by an operator.
  assert.equal(textOf('"{a + b}"')[0].kind, "expr");
  // `{object wallpaper}` is a command with an expression and no text.
  const link = textOf('"{object wallpaper}"')[0] as Extract<TextNode, { kind: "command" }>;
  assert.equal(link.kind, "command");
  assert.equal(link.alternatives, null);
  assert.deepEqual(textOf('"{{literal}}"'), [{ kind: "text", text: "{literal}" }]);
});

test('""" strings lose their closing quotes\' indentation', () => {
  const file = parseFile("t.qv", 'object o\n  d: """\n    one\n      two\n    """\n');
  const attr = file.elements[0].body[0];
  assert.equal(attr.kind, "value");
  const value = (attr as { value: Expr }).value;
  assert.equal(show(value), JSON.stringify("one\n  two"));
});

test("errors give the file, line and column", () => {
  assert.throws(() => parseFile("bad.qv", "room r\n  look {\n    msg(\"x\"\n  }\n"), /^SyntaxError: bad\.qv:4:3: Expected '\)'/);
  assert.throws(() => parseFile("bad.qv", "  look: 1\n"), /bad\.qv:1:3: Expected an element at the start of the line/);

  assert.throws(() => parseFile("bad.qv", "object o\n  look {\n    a = 1 b = 2\n  }\n"), /bad\.qv:3:11: Expected a new line/);
});

test('a grammar line is a p"..." literal, where { is a slot and nothing else is special', () => {
  const source = 'command\n  pattern: p"hang [up] {object} | ?" // a comment\ncommand look\n  pattern: patterns.look\n';
  const file = parseFile("t.qv", source);
  const [a, b] = file.elements.map((e) => e.body[0]);
  assert.equal(a.kind, "value");
  assert.deepEqual((a as { value: Expr }).value.kind, "pattern");
  assert.equal(((a as { value: Expr }).value as Extract<Expr, { kind: "pattern" }>).text, "hang [up] {object} | ?");
  // A reference to a strings entry is an ordinary dotted value.
  assert.equal(show((b as { value: Expr }).value), "patterns.look");
  assert.equal(printTokens(file), source);
  assert.equal(show(parseExpression('p"x {y}"')), "pattern");
  assert.throws(() => parseFile("t.qv", "command\n  pattern: take {object}\n"), /t\.qv:2:17: Unexpected '\{' after the value of 'pattern'\. A grammar line is written p"\.\.\."/);
});

test("an exit is told apart from an attribute called exit by its shape", () => {
  const file = parseFile("t.qv", "room r\n  exit north to r\n    exit: 2\n  exit: 1\n  exit\n  exit {\n    msg(\"x\")\n  }\n");
  const body = file.elements[0].body;
  assert.deepEqual(body.map((b) => b.kind), ["exit", "value", "flag", "script"]);
  const exit = body[0] as Extract<typeof body[number], { kind: "exit" }>;
  assert.deepEqual(exit.body.map((b) => [b.kind, b.name]), [["value", "exit"]]);
});
