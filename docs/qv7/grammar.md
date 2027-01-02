# QV7 format grammar: a sketch

Status: sketch, being tested by the vertical slice's parser (`src/qv7/src/syntax/`). Its four decisions are settled, and so are the points the slice settled (see [Settled by the vertical slice](#settled-by-the-vertical-slice)). Part of the [Quest Viva 7 plan](README.md) (tracking issue #2997). It writes down the data part of the format that [syntax.md](syntax.md) and [tutorial-game.md](tutorial-game.md) use in prose, to find where the drafts are ambiguous or inconsistent. Expressions and statements belong to the language spec, and appear here only where data refers to them (`EXPR`, `BLOCK`). The full grammar grows here as the slice's parser settles each part against real files.

The notation is EBNF: `{ x }` is zero or more, `[ x ]` is optional, `|` separates alternatives, and quoted text is literal.

## Lexical rules

```
name        = letter { letter | digit | "_" }        (* letter: any Unicode letter, or "_" *)
number      = [ "-" ] digit { digit } [ "." digit { digit } ]
string      = '"' { textchar | escape | interp } '"'
            | '"""' newline { line } indent '"""'
            | 'r"' { rawchar } '"'  |  'r"""' newline { line } indent '"""'
            | 'p"' { patternchar } '"'                (* a grammar line *)
escape      = '\"' | '\\' | '\n' | '{{' | '}}'
interp      = "{" ( EXPR | textcommand ) "}"
textcommand = name [ ws EXPR ] [ ":" text { "|" text } ]
comment     = "//" { anychar } newline
```

- **A line's indentation is its leading spaces or tabs**, counted only outside brackets, braces and strings. A line inside an open `{`, `[`, `(` or string never starts or ends an element, so a script can be laid out however the author likes, and a list or dictionary can span lines.
- **A `"""` string drops the newline after its opening quotes**, and removes the indentation of its closing `"""` from every line. A line indented less than the closing quotes is an error.
- **Inside a string, `{` starts an interpolation** unless it's doubled. The lexer reads an expression up to the matching `}`, counting nested brackets and strings, so `{FormatList(worn, ",", "and", "nothing")}` and a dictionary literal inside braces both work. A text command switches back to text after its `:`, and its `|`s split alternatives only at its own level, so `{either a: x | {once: y}}` nests. The command's text follows the rules of the string it's in, so in a `"""` string it can run over several lines and contain `"`.
- **`{name: ...}` and `{name EXPR ...}` are text commands, and anything else is an expression** ([Text](syntax.md#text)). A name followed by whitespace and more can't start an expression, so the lexer needs no list of command names. Precisely: the brace is a text command when its first token is a name that isn't `and`, `or`, `not`, `is`, `true`, `false`, `null` or `this`, and the next token is `:`, or comes after whitespace and isn't one that continues an expression (a binary operator, `.`, `?.`, `)`, `]`, `,` or `}`). So `{a + b}` and `{x is recipe}` are expressions, and `{either (a or b): ...}` is a command. A command's expression ends at the first `:` or `}` outside brackets.
- **Whitespace right after a text command's colon, either side of each `|` and before its closing brace isn't part of the text**: `{either CloakHere(): dark | dingy}` chooses between `dark` and `dingy`. Text that needs a leading or trailing space puts it outside the braces.
- **A raw string has no escapes and no interpolation.**
- **A grammar line is `p"..."`**, a literal of its own, read by the command parser (#3004). Inside it, `{` starts a slot (`{object}`, `{text: text}`), not an interpolation, and nothing else is special: no escapes, and `|`, `[` and `]` are the grammar's own. It's one line, and can't contain `"`. It's a value like any other, so it can go in an attribute, a list, a local or an argument, and the editor, highlighter and `qv check` know it's a grammar line wherever it appears.
- **Comments run to the end of the line**, and can go anywhere a line can, including at the margin inside an element. Blank lines and comment lines never end an element. For round-tripping, a comment at the margin belongs to the element after it, and an indented one to the element it's in.
- **Tabs and spaces can't be mixed** in the indentation of one element's lines.

## Files

```
file     = { blank | comment | element }
element  = [ "override" ] header newline body
body     = { indented ( attribute | exit | comment ) newline }
```

- **An element ends at the next line that starts at the margin** and isn't blank or a comment, as [Elements](syntax.md#elements) decided. How far its lines are indented doesn't matter.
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
       | "record" name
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

- **`on` says which kind of element's editor** a tab or feature is added to (`editorkind`): any element keyword above except the five editor ones, or `exit`.
- **`in` means "belongs to"**: the room or object an object, command or turn script is in, or the tab, statement or control that a control or choice is added to. They're different kinds of target, so they can't be confused, and the parser checks each one.
- **`function` takes a block, not a body.** It's the only element whose content is code.
- **Exits are the one header that doesn't start with a name**: the direction comes first, `to` is optional (an exit without it leads nowhere), `as` names it, and `oneway` says it has no way back on purpose ([Elements](syntax.md#elements)).
- **No attribute names are reserved.** An exit is told apart by its shape: a body line that's `exit`, whitespace and another word (`exit north`, `exit north to bar`) is an exit. Every other form of `exit` (`exit` alone, `exit:`, `exit {`, `exit(`, `exit[`, `exit +=`) is an attribute called `exit`, since no attribute form has a name, a space and another word. So no list of reserved words is needed, exits still nest in rooms, and an element keyword indented under an element is an attribute, since an element always starts at the margin. The sketch first reserved every keyword, to keep a flag apart from a nested turn script, but turn scripts don't nest (decision 3), and the parser's records need fields called `command` and `object` ([Settled by the vertical slice](#settled-by-the-vertical-slice)).
- **`record` declares a record type**: its body lines are the fields, each with its default value ([language.md](language.md#settled-by-the-vertical-slice)).

## Attributes

```
attribute = name                                      (* true *)
          | name ":" value
          | name ( "+=" | "-=" ) value                (* extend or reduce an inherited list *)
          | name [ "(" [ params ] ")" ] [ ":" type ] BLOCK    (* a script *)
          | name "(" [ params ] ")" ":" EXPR          (* a deferred value *)
          | name "[" key "]" ( BLOCK | ":" value )    (* one dictionary entry *)
value     = string | pattern | number | "true" | "false" | "null"
          | name { "." name }                         (* an element, or a strings entry *)
          | "[" [ value { "," value } [ "," ] ] "]"
          | "{" [ key ":" value { "," key ":" value } [ "," ] ] "}"
key       = name | string | keyword
```

The forms are told apart by what follows the name: nothing, `:`, `+=` or `-=`, `{`, `(` or `[`. `name {` is always a script, since a dictionary value needs a colon first (`name: {...}`). After `name(params):`, a type name followed by `{` on the same line is a script's return type (`price(): int { ... }`); anything else is a deferred value's expression.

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

## Settled by the vertical slice

Writing the parser for Cloak of Darkness (`src/qv7/src/syntax/parser.ts`) settled these, which the sketch left open or got wrong (November 2026).

- **Grammar lines are `p"..."` literals.** Both drafts wrote `pattern:` unquoted (`pattern: hang [up] {object}`), which the sketch's `value` didn't allow, and an ordinary string wouldn't work, since `{object}` would be interpolation. Reading the rest of the line as a grammar line because the attribute is called `pattern` was tried first and rejected: values carry their type in their syntax, which is why 6.x's implied types went (coverage gap 2 in [syntax.md](syntax.md#the-gaps)), and a type decided by an attribute's name would bring them back. So a grammar line is a literal of its own, `p"..."`, alongside `r"..."` (see Lexical rules), and `pattern: patterns.take` stays an ordinary reference. The drafts are updated.
- **Text command whitespace** is trimmed as above, and the rule for telling a command from an expression is the precise one under Lexical rules.
- **Statements end at a newline** that isn't inside brackets, braces of a dictionary, or a string, so an operator at the start of the next line doesn't continue the expression above. Each statement starts on its own line. `else` and `otherwise` can start the line after a `}`, as the drafts write them. A trailing block (`SetTurnTimeout(3) { ... }`) has to start on the call's own line, and only a call that's a statement takes one.
- **A text value with `{}` in it is code**, run each time it's read with `this` as the element it's read from (an inherited one too). Plain text, numbers, lists and dictionaries are data. Text with `{}` in it can't be an item in a list or dictionary value, since those are fixed when the game loads.
- **Elements without names get ones that aren't identifiers**, so they can't clash with an author's: an exit is `foyer/north` (or its `as` name), an unnamed command is `command:` and its pattern (`command:hang [up] {object}`, or `command:bar:listen` for one `in` the bar), and an unnamed turn script is `turnscript#1`, `turnscript#2` and so on, numbered in load order. Saves refer to elements by these names, which [the plan](README.md#saveable-state) explains.
- **Element keywords as names.** No attribute name is reserved, and an exit is told apart from an attribute called `exit` by its shape (under Headers), so the parser's `Reading` record can have a `command` field and `Candidate` an `object` field. This changes the sketch's rule, which reserved every keyword. In scripts no keyword of the format is reserved, so a local can be called `exit` (Core's `go` command has one) or `object`.

## Not covered here

- Expressions and statements: operators and their precedence, lambdas, `for`, `firsttime ... otherwise`, trailing script blocks, `is`, ranges, `obj[name]`. Those are the language spec's.
- Types in parameters and return values (`items: list`, `: int`): which type names exist is the language spec's too.
- Language tags (`for de`): BCP 47, as in `qv.json`.
- What's inside a grammar line: a `p"..."` literal holds a line in the #3004 grammar, parsed by the command parser, not here.
