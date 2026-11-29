# ASL 700 format grammar: a sketch

Status: sketch. Its four decisions are settled. Part of [asl-700.md](asl-700.md) (tracking issue #2997). It writes down the data part of the format that [asl-700-syntax.md](asl-700-syntax.md) and [asl-700-tutorial-game.md](asl-700-tutorial-game.md) use in prose, to find where the drafts are ambiguous or inconsistent. Expressions and statements belong to the language spec, and appear here only where data refers to them (`EXPR`, `BLOCK`). The full grammar is written alongside the vertical slice's parser, where it's tested against real files.

The notation is EBNF: `{ x }` is zero or more, `[ x ]` is optional, `|` separates alternatives, and quoted text is literal.

## Lexical rules

```
name        = letter { letter | digit | "_" }        (* letter: any Unicode letter, or "_" *)
number      = [ "-" ] digit { digit } [ "." digit { digit } ]
string      = '"' { textchar | escape | interp } '"'
            | '"""' newline { line } indent '"""'
            | 'r"' { rawchar } '"'  |  'r"""' newline { line } indent '"""'
escape      = '\"' | '\\' | '\n' | '{{' | '}}'
interp      = "{" ( EXPR | textcommand ) "}"
textcommand = name [ ws EXPR ] [ ":" text { "|" text } ]
comment     = "//" { anychar } newline
```

- **A line's indentation is its leading spaces or tabs**, counted only outside brackets, braces and strings. A line inside an open `{`, `[`, `(` or string never starts or ends an element, so a script can be laid out however the author likes, and a list or dictionary can span lines.
- **A `"""` string drops the newline after its opening quotes**, and removes the indentation of its closing `"""` from every line. A line indented less than the closing quotes is an error.
- **Inside a string, `{` starts an interpolation** unless it's doubled. The lexer reads an expression up to the matching `}`, counting nested brackets and strings, so `{FormatList(worn, ",", "and", "nothing")}` and a dictionary literal inside braces both work. A text command switches back to text after its `:`, and its `|`s split alternatives only at its own level, so `{either a: x | {once: y}}` nests.
- **`{name: ...}` and `{name EXPR ...}` are text commands, and anything else is an expression** ([Text](asl-700-syntax.md#text)). A name followed by whitespace and more can't start an expression, so the lexer needs no list of command names.
- **A raw string has no escapes and no interpolation.**
- **Comments run to the end of the line**, and can go anywhere a line can, including at the margin inside an element. Blank lines and comment lines never end an element. For round-tripping, a comment at the margin belongs to the element after it, and an indented one to the element it's in.
- **Tabs and spaces can't be mixed** in the indentation of one element's lines.

## Files

```
file     = { blank | comment | element }
element  = [ "override" ] header newline body
body     = { indented ( attribute | exit | comment ) newline }
```

- **An element ends at the next line that starts at the margin** and isn't blank or a comment, as [Elements](asl-700-syntax.md#elements) decided. How far its lines are indented doesn't matter.
- **Only exits nest.** An exit's own attributes are indented further than its `exit` line, and the exit ends at the next line indented no more than that.
- `override` only goes before an element that has a name.

## Headers

```
header = "game"
       | "interface"
       | ( "object" | "room" ) name [ "in" name ] [ "is" types ]
       | "type" name [ "is" types ]
       | "command" [ name ] [ "in" name ]
       | "turnscript" [ name ] [ "in" name ]
       | "timer" name
       | "verb" name
       | "walkthrough" name
       | "function" name "(" [ params ] ")" [ ":" type ] BLOCK
       | "strings" name [ "for" langtag ]
       | ( "tab" | "feature" ) name "on" editorkind
       | "statement" name
       | "control" [ name ] "in" name
       | "choice" name "in" name
exit   = "exit" name [ "to" name ] [ "as" name ] [ "oneway" ]
types  = name { "," name }
params = param { "," param }
param  = name [ ":" type ] [ "=" EXPR ]
```

- **`in` means "belongs to"**: the room or object an object, command or turn script is in, or the tab, statement or control that a control or choice is added to. They're different kinds of target, so they can't be confused, and the parser checks each one.
- **`function` takes a block, not a body.** It's the only element whose content is code.
- **Exits are the one header that doesn't start with a name**: the direction comes first, `to` is optional (an exit without it leads nowhere), `as` names it, and `oneway` says it has no way back on purpose ([Elements](asl-700-syntax.md#elements)).
- **Element keywords can't be attribute names.** A body line that starts with `exit` is an exit, so no attribute can be called `exit`, and the same goes for the other keywords, which keeps `scenery` (a flag) and `turnscript` (a keyword) apart by rule.

## Attributes

```
attribute = name                                      (* true *)
          | name ":" value
          | name ( "+=" | "-=" ) value                (* extend or reduce an inherited list *)
          | name [ "(" [ params ] ")" ] [ ":" type ] BLOCK    (* a script *)
          | name "(" [ params ] ")" ":" EXPR          (* a deferred value *)
          | name "[" key "]" ( BLOCK | ":" value )    (* one dictionary entry *)
value     = string | number | "true" | "false" | "null"
          | name { "." name }                         (* an element, or a strings entry *)
          | "[" [ value { "," value } [ "," ] ] "]"
          | "{" [ key ":" value { "," key ":" value } [ "," ] ] "}"
key       = name | string | keyword
```

The forms are told apart by what follows the name: nothing, `:`, `+=` or `-=`, `{`, `(` or `[`. `name {` is always a script, since a dictionary value needs a colon first (`name: {...}`).

## The decisions it forces

Writing this down turned up four places where the drafts were ambiguous. All four are settled (November 2026), and the drafts are updated to match.

### 1. What an attribute value can be

The drafts write `needs: [flour, eggs]`, which is data, next to `showif: not this.isroom`, which is an expression evaluated whenever the editor draws the tab. Nothing marked which was which.

**Settled:** `name: value` takes a value, not an expression: a literal, a list or dictionary of values, an element's name, or a dotted reference to a strings entry (`gametext.CantWatch`, `editortext.ObjectSetupName`). A value is fixed when the game loads, so the editor can show and edit it as data. Anything computed is a **deferred value**, written with parentheses like a script that takes parameters: `showif(): not this.isroom`, and evaluated each time it's read. That's the same form strings entries already use (`TakeSuccessful(object): "..."`), so one rule covers both. In editor definitions, `this` is the element being edited.

The Core editor conversion's and the baking library's `showif:` lines are now `showif():`.

### 2. What text in an attribute can see

`look: "An ornate brass hook, {either cloak.parent == hook: ...}."` is fine anywhere. But the tutorial's `verb watch` has `default: "You can't watch {object.article}."`, and `object` only exists inside the Core function that prints it. Interpolation was decided to see "the current scope", which in an attribute would mean whatever code happens to read it. That's dynamic scope, which is hard to follow and impossible to check.

**Settled:** scope is lexical. Text in a script sees that script's locals. Text in an attribute sees `this` (the element it's on) and the game's elements, nothing else. Anything more is a parameter: `default(object): "You can't watch {object.article}."`, a deferred value that Core calls with the object. The checker can then report an unknown name in text as it would in code.

The tutorial draft's `verb watch` now says `default(object): ...`.

### 3. Turn scripts in rooms

The drafts nest turn scripts inside their room (`turnscript disturbance` in Cloak of Darkness's bar) but place commands in a room with `in`, a split the gap list (gap 6) made later.

**Settled:** turn scripts use `in` too: `turnscript disturbance in bar`. Only exits nest, because they have no name and only ever belong to one room, which keeps the nesting rule to one case.

Cloak of Darkness's bar is updated.

### 4. Dictionaries one entry at a time

`useon[defibrillator] { ... }` writes one script dictionary entry. The grammar allows `name[key]: value` for any dictionary too, so `statusattributes[turns]: "Turns: !"` is the same as `statusattributes: {turns: "Turns: !"}`.

**Settled:** keep both. Entry by entry suits dictionaries that grow over a file, like `ask` topics. A whole literal suits short ones. A key is a name, a string, or a keyword (`null:` in the Setup tab's `types`).

## Not covered here

- Expressions and statements: operators and their precedence, lambdas, `for`, `firsttime ... otherwise`, trailing script blocks, `is`, ranges, `obj[name]`. Those are the language spec's.
- Types in parameters and return values (`items: list`, `: int`): which type names exist is the language spec's too.
- Language tags (`for de`): BCP 47, as in `qv.json`.
- Command patterns: a `pattern:` value is a string in the #3004 grammar, parsed by the command parser, not here.
