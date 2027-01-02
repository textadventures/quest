import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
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

test('a text command in a """ string can hold line breaks and quotes', () => {
  const source = 'room r\n  description: """\n    An old {object carpet: carpet that\n    has seen "better" days}.\n\n    {either a:\n      one\n      | two}{once: {b: x\n    y}}\n    """\n';
  const file = parseFile("t.qv", source);
  const value = (file.elements[0].body[0] as { value: Expr }).value as Extract<Expr, { kind: "string" }>;
  const commands = value.parts.filter((p) => p.kind === "command") as Extract<TextNode, { kind: "command" }>[];
  // The lines inside lose the closing quotes' indentation, as the lines outside do.
  assert.deepEqual(commands[0].alternatives, [[{ kind: "text", text: 'carpet that\nhas seen "better" days' }]]);
  assert.deepEqual(commands[1].alternatives, [[{ kind: "text", text: "one" }], [{ kind: "text", text: "two" }]]);
  const nested = commands[2].alternatives![0][0] as Extract<TextNode, { kind: "command" }>;
  assert.deepEqual(nested.alternatives, [[{ kind: "text", text: "x\ny" }]]);
  assert.deepEqual(value.parts.filter((p) => p.kind === "text"), [
    { kind: "text", text: "An old " }, { kind: "text", text: ".\n\n" },
  ]);
  assert.equal(printTokens(file), source);
  // In a "..." string, neither is allowed.
  assert.throws(() => parseFile("t.qv", 'room r\n  look: "{once: a\n  b}"\n'), /t\.qv:2:9: Unterminated string/);
  assert.throws(() => parseFile("t.qv", 'room r\n  look: "{once: a"\n'), /missing its closing \}/);
});

test("editor definitions: features, tabs, statements, controls and choices", () => {
  const source = [
    "feature baking on object", "tab baking on exit", "statement firsttime", "control in baking",
    "control objecttype in setup", "  showif(): not this.isroom", "choice neuter in objecttype", "",
  ].join("\n");
  const elements = parseFile("t.qv", source).elements;
  assert.deepEqual(elements.map((e) => [e.kind, e.name, e.on, e.parent]), [
    ["feature", "baking", "object", null], ["tab", "baking", "exit", null], ["statement", "firsttime", null, null],
    ["control", null, null, "baking"], ["control", "objecttype", null, "setup"], ["choice", "neuter", null, "objecttype"],
  ]);
  assert.equal(elements[4].body[0].kind, "deferred");
  assert.throws(() => parseFile("t.qv", "tab baking on objet\n"), /t\.qv:1:15: 'objet' isn't a kind of element\. A tab goes on one of: game, /);
  assert.throws(() => parseFile("t.qv", "tab baking on control\n"), /'control' isn't a kind of element/);
  assert.throws(() => parseFile("t.qv", "tab baking\n  caption: \"x\"\n"), /Expected 'on' but found the end of the line\. For example: tab baking on object/);
  assert.throws(() => parseFile("t.qv", "control objecttype\n"), /Expected 'in'/);
});

/** A doc's code blocks, each with the headings above it. */
function codeBlocks(doc: string): { section: string; heading: string; code: string }[] {
  const text = readFileSync(ROOT + "../../docs/qv7/" + doc, "utf8");
  const blocks: { section: string; heading: string; code: string }[] = [];
  let section = "";
  let heading = "";
  for (const m of text.matchAll(/^## (.+)$|^### (.+)$|^```\w*\n([\s\S]*?)^```$/gm)) {
    if (m[1] !== undefined) [section, heading] = [m[1], ""];
    else if (m[2] !== undefined) heading = m[2];
    else blocks.push({ section, heading, code: m[3] });
  }
  return blocks;
}

for (const [doc, example] of [["syntax.md", "cloak-of-darkness"], ["tutorial-game.md", "tutorial-game"]]) {
  test(`${doc} quotes every file of ${example} exactly`, () => {
    const dir = `${ROOT}examples/${example}/`;
    const quoted = new Map(codeBlocks(doc).filter((b) => /\.(qv|json)$/.test(b.heading)).map((b) => [b.heading, b.code]));
    const files = (readdirSync(dir, { recursive: true }) as string[])
      .map((f) => f.split("\\").join("/")).filter((f) => /\.(qv|json)$/.test(f));
    assert.deepEqual([...quoted.keys()].sort(), files.sort());
    for (const [path, code] of quoted) assert.equal(code, readFileSync(dir + path, "utf8"), path);
  });
}

test("Core's editor definitions converted in tutorial-game.md parse", () => {
  const blocks = codeBlocks("tutorial-game.md").filter((b) => b.section === "Core's editor definitions");
  assert.equal(blocks.length, 3);
  for (const b of blocks) {
    // One line doesn't parse yet: how a statement's display names its parts is an open question
    // (docs/qv7/README.md), since `otherwise` is a reserved word.
    const code = b.code.replace("run: {otherwise}", "run: ...");
    assert.ok(parseFile(b.heading, code).elements.length > 1, b.heading);
  }
});
