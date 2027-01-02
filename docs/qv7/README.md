# Quest Viva 7

Status: proposal, with a vertical slice in `src/qv7/` that plays Cloak of Darkness. Tracking issue: #2997.

Quest Viva 7 (QV7) is a new game format, a new script language and a new engine written in TypeScript, with its own player and editor. It's a clean break from Quest Viva 6: QV7 plays and edits QV7 games only. Quest Viva 6 carries on, frozen, for every older game, and a converter brings most text adventures across. This doc collects the decisions made so far in #2997 and the issues around it, and lists what's still open.

The docs in this folder:

- this one: why, how QV7 relates to Quest Viva 6, the plan and the phases
- [syntax.md](syntax.md): the format, written by doing Cloak of Darkness in it, plus what a 21,704-game corpus of Quest 5 uploads shows and a check that every 6.x element, attribute type and statement is covered
- [tutorial-game.md](tutorial-game.md): a larger game and a library, with Core's editor definitions converted
- [grammar.md](grammar.md) and [language.md](language.md): the format's grammar and the language's semantics
- [parser.md](parser.md): the command parser's data, pipeline, scoring and hooks
- [questjs.md](questjs.md): what QuestJS, ThePix's Quest 6, agrees with and ideas to take from it

## Naming

- **Quest Viva 7, or QV7**, is the product and its language, as Inform 7 is both. A game is "a QV7 game", written "in QV7". Quest Viva 6 and its games are "6.x".
- **There's no "ASL" in QV7.** ASL (Adventure Scripting Language) goes back to Quest 1, but a QV7 author only ever sees `.qv` files, `qv.json` and the `qv` tool. Earlier drafts called the project "ASL 700".
- **`"qv": 700` in `qv.json` is the format revision**, the number after 6.x's `<asl version="610">`. It versions the format and language within QV7, and stays a three-digit number (700, 710, ...) so revisions compare simply ([syntax.md](syntax.md#files)). It's not the product version.
- **The player UI** is the one UI QV7 has. It starts as a copy of 6.x's newer player UI, the one 610 games get, which 6.x's code and docs call "UI v2" (`src/WasmPlayer/ui-v2/`). That name only means something next to 6.x's legacy UI, which 6.x calls the classic interface (`classicinterface`) and which QV7 doesn't have, so QV7's docs say "the player UI".
- **Code and branches use `qv7`**: `src/qv7/`, the `qv7` branch, `qv7-*` e2e specs.

### Words authors see

Some of Quest's names have been wrong or ambiguous since Quest 5. In 2012, a year into Quest 5, the blog post [A year of full-time Questing, Part 2](https://archive.textadventures.co.uk/blog/2012/04/04/a-year-of-full-time-questing-part-2-the-appraisal) said they couldn't change until a version that could break things, and #1332 collects them. QV7 is that version, and its format has to be learned afresh anyway, so these get fixed now. Proposed, December 2026. The slice still uses the 6.x names (`article` and `gender` in `src/qv7/core/`), and they change when Core is ported.

- **`article` and `gender` become one pronoun set.** In 6.x, `article` holds the object pronoun ("You can't watch *it*") and `gender` the subject pronoun ("*He* is asleep"). Neither is what it's called: the article itself, "a" or "the", is `prefix` and `usedefaultprefix`. QV7 has one `pronouns` attribute holding a set (subject, object, possessive and reflexive forms) from the language library, which has sets for "it", "they" (plural), "he", "she", nonbinary "they" and so on, and which a game can add to. Text uses its forms (`{object.pronouns.object}`, or text commands for them), and the parser uses the same attribute to decide whether IT, THEM, HIM or HER refers to an object ([questjs.md](questjs.md#4-pronoun-sets)), so a character who uses "they" answers to THEM. The converter turns 6.x's `article` and `gender` into the matching set, or a custom set where an author has set unusual values.
- **"Type" means one thing: a type an element inherits from** (`object TV is switchable`, the `type` element). 6.x used the word four ways: for those, for data types, for "Object", "Room" or "Object/Room", and for "Inanimate object" or "Male character", and the object editor's Setup tab had two different "type" controls on one screen. In QV7:
  - "Object/Room" is the `isroom` checkbox ([syntax.md](syntax.md#elements), [tutorial-game.md](tutorial-game.md#what-this-shows)).
  - The values in [language.md](language.md#values) are **kinds of value**, in docs and in errors. `TypeOf(x)` becomes `KindOf(x)`, or similar, when the standard library is written.
  - The Setup tab's "Inanimate object, Male character, ..." dropdown is labelled for what it chooses, such as **"Is a"** or "Character", not "Type". It still sets types underneath (`kind: types`), and, with pronoun sets, it sets the object's pronouns too.
- **`room` stays `room`**, not "location". "Location" would be more accurate (a field or a forest is a room too), and the 2012 post wished for it, but "room" is what Inform, TADS and every IF tutorial say, and authors already read it that way. `location` is also taken: it's "where the player is", in the location bar and its output item ([Semantic output](#semantic-output)). Rooms are now found by `isroom`, not by an editor-only type, which was #1332's other point about them.

## Why

- **The `.aslx` format is hard to write by hand.** Scripts are escaped text inside XML (CDATA, `&lt;` in conditions, indentation that belongs to neither), type tags like `type="script"` and `type="stringlist"` add noise, and a whole game is one file, which diffs and merges badly. That matters more now that `qv` and AI agents edit games.
- **The script parser is two parsers glued together.** Each statement keyword has its own `ScriptConstructor` (`src/Engine/Scripts/`) that matches the start of a line, and expressions go to NCalcAsync with customisations that emulate Flee, the expression library Quest 5 used. Anything that crosses that boundary (lambdas, collection literals, interpolation) is painful, and errors have no line or column.
- **The text processor is a separate mini-language** with its own quoting rules, which can't see local variables (#2668) and rewrites strings before evaluating them (#2351). #2398 asks for a redesign.
- **The command parser can't do what other IF systems do**: noun phrases, identical objects, typed answers to questions (#2852).
- **A suspended script can't be saved.** Blocking `get input`, `ask`, `ShowMenu` and `wait` suspend on the .NET async stack (`GetInputScript` awaits `_commandInputTcs`), which can't be serialized, so the game can't be saved while one is waiting.
- **.NET in the browser has costs** that a TypeScript engine wouldn't (#2187): about 2.7 MB of runtime on a first visit, a choice between a small download (interpreted) and fast scripts (AOT), the WASM interop layer, and one runtime per iframe.

Each of these could be worked on separately in 6.x, but most of them meet in the same place, and every fix in 6.x has to stay compatible with games that depend on the current behaviour. A new version with its own format and engine is the point where they can all be done properly.

## Quest Viva 6 and 7

Settled in November 2026: a clean break, not one player that runs both.

- **Two lines, side by side, for good.** Quest Viva 6 keeps playing and editing every older game: Quest 1–4 `.asl` and `.cas`, Quest 5 and 6.x `.aslx` and `.quest`, gamebooks included. It's frozen apart from bug fixes, security fixes and .NET upgrades, on its release branch, with its own site. QV7 plays and edits QV7 games (`.qv` source, published as `.qvg`) and nothing else. Neither has to understand the other's games.
- **QV7 doesn't load old games at all.** Its player has no .NET runtime, no classic UI, no adapter between UIs and no frozen 610 UI contract (`docs/ui-v2-contract.md`), and its editor has no EditorCore. All of that stays with 6.x, where it already works.
- **No compatibility inside QV7.** It doesn't accept old syntax, and it doesn't carry over NCalc or Flee quirks, .NET regex syntax or the callback forms of input functions.
- **Published games are unaffected.** A `.quest` file carries its own copy of Core, and it keeps playing on 6.x exactly as it does now.
- **Converting is a choice, and not every game can.** The converter ([below](#8-converter-and-core)) brings most text adventures across. Some games stay on 6.x for good, and that's fine: gamebooks (QV7 has no gamebook mode), games that customise the classic UI with JavaScript, and whatever else running the converter over the corpus shows it can't carry faithfully. The aim is that these are a small minority of text adventures, not that there are none.
- **Authors can keep building in 6.x**, and convert when they want to.

### Where each runs

- **The web.** When 7.0 ships, play.questviva.com becomes QV7's player and editor, and Quest Viva 6's move to a site of their own (v6.questviva.com, say), deployed from the 6.x release branch the way play-beta is deployed from `main` today. Anything that links to a game picks the site by its extension, which it knows before downloading anything: a `.qvg` goes to QV7, anything else to 6.x. textadventures.co.uk's catalog already has each game's file name, and so does the Play tab.
- **The desktop app plays everything, Quest 1 to 7.** It bundles Quest Viva 6's player, the WasmPlayer bundle built from the 6.x release branch, as a "Quest 1–6" runtime alongside QV7's own, and opens each game in the one its extension calls for. The two never share a page, so neither has to know about the other. Whether it bundles the 6.x editor too, for authors whose games stay on 6.x, is open.
- **`qv`** becomes a Node tool for QV7 games (see [Engine in TypeScript](#6-engine-in-typescript)). How it plays older games, by bundling the same Quest 1–6 runtime or by leaving them to 6.x's `qv`, is open.
- **textadventures.co.uk** reads a QV7 game's metadata from its package's `qv.json`, with no engine, and sends players to whichever site the game needs.

### Authors staying on 6.x

The editor keeps local drafts in the browser's storage (OPFS), which belongs to one origin, so drafts don't follow the 6.x editor to a new site by themselves. QV7's editor is on the origin that holds them, play.questviva.com. When it finds 6.x drafts there, it offers each one's author a choice: convert it, or download it to open in the 6.x editor on its new site. Games that live in a folder on disk, or in the desktop app, need no migration. The 6.x editor on its new site says what it is, and links to QV7.

## 1. File format

### Model

The format describes the same world model as today: elements (objects, commands, functions, types and so on) with attributes. Objects are flat, each with a `parent`, which is what `WorldModel` already is. In `.aslx`, nesting is only sugar.

### Syntax

A small custom syntax in which data stays minimal and script blocks are native braces, not quoted strings. From the [tutorial game](tutorial-game.md):

```
object TV in lounge is switchable
  alt: ["television", "telly"]
  look: "The TV is an old model, possibly 20 years old."

  watch {
    msg("You watch for a few minutes.")
  }
```

[syntax.md](syntax.md) settles the details. TOML and KDL were considered (#2997). Both leave scripts as strings, and TOML gets awkward for Quest's types: an attribute that can be a string or a script, object references, dictionaries and inheritance. A custom syntax means owning a grammar and its tooling, but the data part is small (names, parents, values, lists, inheritance), and script blocks are parsed by the language's own parser.

### Layout

A game is a folder with a `qv.json` project file at its root, holding the format revision (`"qv": 700`) and the game's metadata (title, author, game ID, cover). The `.qv` source files can be one per room or group of objects, in whatever arrangement the author likes, and the engine reads them all into one world. Libraries are copied into the folder, not referred to from elsewhere. A published game is a `.qvg` package, a zip of whatever's inside, with Core frozen in, and `.quest` stays for 6.x games. See [syntax.md](syntax.md#files).

Because metadata is JSON, tools like textadventures.co.uk's `GameQuery` can read it without an engine or a `.qv` parser.

### Round-trip

The editor keeps the author's comments, ordering and formatting. It doesn't regenerate files when it saves, as it does with `.aslx` today. Hand-editing is half the point of the format, and a game edited both by hand and in the editor (or by `qv` and agents) would otherwise churn in git on every save.

- The editor only rewrites the elements it changed.
- A new element goes in the file and position the author would expect: a new object in its room's file, after its siblings.
- The whole file format is parsed into a syntax tree that keeps comments and whitespace, as script blocks are (see the language section).

## 2. Script language

### One grammar

A lexer and a hand-written recursive-descent parser produce one syntax tree for statements, expressions and string interpolation. Hand-written is what Roslyn and TypeScript use: it gives the best error messages and recovery, and authors see the parser mostly through its errors. Every error has a file, line and column.

The syntax tree keeps comments and whitespace (Roslyn-style trivia attached to tokens), so the visual editor can change one statement without reformatting the rest.

### Semantics

QV7 defines its own semantics instead of inheriting them ([language.md](language.md)):

- `==` for comparison and `=` for assignment
- defined number behaviour (integer vs floating point), comparison, string conversion and null handling, written down in a spec, not left to an expression library
- an explicit standard library. **Scripts can't call host-language methods by reflection**, as they can call .NET methods today (`"x".StartsWith("y")`, `list.Count`, rooted in `src/Engine/Expressions/ScriptDispatchRoots.cs`). This keeps a game's behaviour independent of the engine's language, and makes other runtimes possible (see Portability).

### Additions

These become cheap once there's a real grammar:

- lambdas and local functions, replacing most uses of delegates and `scriptdictionary` (#2068)
- list and dictionary literals: `["a", "b"]`, `{ north: hall }`
- optional parameters (#2671)
- null-safe access (`?.`) and `??`, `+=` and `-=`, a richer `switch`, `for` with an index
- optional type hints, mainly for editor and language server completion
- regex as a string function, something like `matches(text, pattern)` returning the captured groups (see the command parser section)

### Removals

- the callback forms of `get input`, `ask`, `ShowMenu`, `wait` and so on. New games use the blocking forms already, since 6.0
- `request` and `requestspeak` (#2126)

### Not included: JavaScript as a script type

QV7 has one script language. JavaScript scripts would be host-language code inside the game, which goes against "no host-language reflection" (above), and their state would live outside the world model, where it can't be saved. JavaScript stays a declared browser capability for UI work, as `JS.*` calls are today.

## 3. Interpreter

### Saveable state

The interpreter keeps its own explicit frames (locals, and position in each block) as data, not on the host's call stack. A script waiting for input is then part of the game state, and can be saved and restored like anything else. This shapes the interpreter's core design, so it's decided up front.

JavaScript async functions and generators don't help here: they put the suspended state back on a stack that can't be serialized, as `Task`s do in C# today.

Undo builds on the same state. Each turn keeps a change log, as 6.x does. The last 20 turns of it are saved with the game, along with the random number state, so undo works after loading and gives the same result when a command is retried. Undoing while a question is waiting cancels it. See [Coverage of 6.x](syntax.md#coverage-of-6x), gap 11.

A save points into the game's code, unlike a 6.x save, which holds a copy of the whole game. So a save records the game version it came from. One made at the prompt loads into a newer version by matching elements and attributes by name. One made while a question is waiting loads only into the same version. `firsttime` keeps its state by a stable key rather than its position in the code. See [language.md](language.md#1-saves-across-game-versions).

**Built in the vertical slice** (`src/qv7/src/state.ts`, November 2026). A save file is a `.qvsave`: UTF-8 JSON, not a game. A 6.x `.quest-save` is a whole game file, XML, since it holds the game's code too. A QV7 save holds only state, so it has an extension of its own, which also stops it being mistaken for a 6.x one, and it's JSON because the state already is (`saveState`), readable and easy for tools to inspect. It holds:
- the game's id, title and version from `qv.json`, and a fingerprint of all its code, Core included
- whether a question was open: the parser's (Core's `IsWaitingForAnswer()`) or a script waiting for input
- the transcript as the player saw it, to show again
- the state: the attributes changed since the game started, `firsttime` and `once` state, the random number state, the undo history for the last 20 turns, and the interpreter's frames

How decision 1 works out in it:
- **A save must be for the same game**: `qv.json`'s `id`. Otherwise it's refused, with a message from the game's `gametext` (`SaveForOtherGame`).
- **"The same version" is the code fingerprint**, not `qv.json`'s `version`. An author who changes the game without changing its version number would otherwise let a mid-question save load into code its frames don't match. The version number is what the player is told.
- **Only changed attributes are saved.** So a save made at the prompt loads into a newer version with that version's own values for everything the player hasn't changed: a fixed typo shows, and an attribute the new version adds has its value. Elements and attributes are matched by name. What the save says about an element the new version has removed is dropped, and so is a value that refers to one. Where the new version has made an attribute code (a script, or text with `{}` in it), its code wins over a saved value. The undo history carries over too, minus changes to anything that's gone.
- **A save made with a question open loads only into the same version**, and otherwise the player is told why (`gametext.SaveNeedsSameVersion(version)`). That includes the parser's question, as decided, although it's only an attribute, since what it holds (the reading, and the command's grammar line) is tied to that version's code.
- **`firsttime` and `once` keys are the element, the attribute and which one it is in that script**, so renaming or adding other elements leaves them alone.
- **An unnamed command is known by its pattern.** 42% of the corpus's commands have no name, so numbering them in load order would reset a `firsttime` whenever an author added an unnamed command earlier in the game. A pattern stays the same when other commands are added, and it's already how the editor labels an unnamed command. The key is `command:` and the pattern, with spaces collapsed and lowercased, since patterns match without regard to case, and with the room or object first for a command `in` one, so two rooms' unnamed commands with the same pattern stay apart (`command:bar:listen`). A pattern that refers to a strings entry is keyed by the reference (`command:patterns.take`). If two unnamed commands still share a key, the second gets `#2`, which depends on their order, and `check` warns about it. Other unnamed elements, such as turn scripts, have nothing better to go on, so they're numbered in load order (`turnscript#1`), and naming one that has a `firsttime` keeps its state safe.

### Determinism

All randomness goes through the engine's seeded generator, and time through the engine's clock, so the corpus checks and Preview replays (#2790) stay deterministic.

### Code changes while running

A suspended frame holds a position in one version of a script. If a script changes while the game runs (the Preview's live changes, #3005), a suspended frame either finishes on its old version or the change waits until nothing is suspended.

### Templates

Templates are looked up when they're read, not filled in at load, so a changed template applies to a running game too.

## 4. Text processor

The text processor is rebuilt on the language's grammar (#2398):

- `{...}` in a string is parsed by the same parser as script expressions and evaluated in the current scope, so local variables work (#2668)
- text processor commands become ordinary functions inside the braces, not a separate mini-language, which ends the "rewrite the string, then evaluate it" class of bugs (#2351)
- text effects (#2912) are functions that return marked-up text
- player input and other dynamic strings are never parsed as text processor markup

### Semantic output

`msg` and the text processor produce structured output (text, emphasis, links, classes, effects), not HTML. The browser player turns it into HTML, `qv play` into plain or ANSI text, and another runtime into its own styles. HTML in game text stays possible as a browser capability (see below).

**What the interface shows is output too, as data.** Core doesn't call a player UI. It sends what the game wants shown, and the host's UI decides how to show it. Settled in November 2026, and built in the vertical slice. The output items are:

| Item | When | Holds |
|---|---|---|
| text | `msg`, and the text processor | Paragraphs of segments, each with its styles (`{i: ...}`) and maybe a link: `{object o}` to an object's verbs, `{command: look}` to a command |
| command | each line the player types, while `interface.echocommand` is set | The command, which the host echoes its own way |
| `panes` | after every turn (Core's `UpdateInterface`, from `EndTurn`) | The inventory and the places and objects, each object with its name, the name a command uses and its verbs (`displayverbs`, or `inventoryverbs` while it's held); the exits' directions, for the compass; and every visible object's verbs, for its links in the text |
| `location` | after every turn | The room's name, for the location bar |
| `status` | after every turn | The status lines, from `statusattributes` on `game` and the player, as in 6.x |
| `interface` | at the start, and whenever a script changes a setting | The `interface` element's settings, under their 6.x names (`showpanes`, `defaultforeground`, `defaultwebfont` and the rest), with Core's defaults, plus the UI's labels from the language library's `strings interfacetext` |

A text transcript (`qv`, walkthroughs, the corpus checks) shows only the text and the commands. The browser player passes the rest to the player UI, which maps the interface settings to its own tokens, fonts and visibility. In the vertical slice that mapping is `src/WasmPlayer/ui-v2/src/interface-settings.ts`, a TypeScript port of the relevant part of 6.x Core's `InitInterface`, `InitTextDefaults`, `AddSurfaceTokens` and `AddMenuTokens`, so a converted game looks as it did: the slice's Cloak of Darkness matches the original 6.x game token for token (`tests/e2e/wasmplayer/qv7-interface.spec.mjs`). Links follow `enablehyperlinks`, as in 6.x.

Why data, rather than Core calling the UI's contract (`JS.QuestUI.setTokens` and the rest) as 6.x's Core does:
- **Core is frozen into every published game.** Calls to the UI's own token names would go stale when the UI changes them, as the themes work (#2656) has several times, and nobody could fix them in published games. As data, the only contract is the author-facing `interface` names, and a fix to the UI reaches every QV7 game without republishing. QV7's player UI never needs a frozen contract like 6.x's.
- **It's the design's rule** that output is semantic and that browser features are capabilities.
- **Other runtimes get plain data**, which they can map to their own interface or ignore.
- **The cost** is that the colour and font mapping exists twice: frozen in 6.x's Core, where it never changes again, and in QV7's player UI.

`JS.f(args)` stays for a game's own JavaScript, not Core's.

### Browser capabilities

JS calls, custom UI, game stylesheets, sound and images are capabilities a game declares. A runtime without one can refuse the game or fall back, instead of failing partway through.

Core needs none of them: what it wants the interface to show goes out as data (see [Semantic output](#semantic-output)), which a runtime with no panes or styles simply ignores. A game's own `.js` files, called with `JS.f(args)`, are the capability, since they're written against one UI.

**What games commonly customise is built in, and a game's JavaScript gets a declared surface, not the page.** Quest 5.0's static picture frame was HTML and JavaScript written against the player's page. When the page changed it broke, and since it was frozen into published games, the player had to detect and replace it (the 2012 post, #1332). 6.x's classic interface has the same problem at larger scale, which is why customising it keeps a game on 6.x. So in QV7:
- things many games want, such as a fixed picture, panes, the status and the location bar, are `interface` settings and output items, which the player UI draws and can change freely
- a game's own JavaScript and stylesheets, when they come, use a small, versioned API from the player UI, with named places to put content and documented style tokens. Its version is part of the capability the game declares. Reaching into the player's page outside that API isn't supported, and a change to the page doesn't count as breaking it.

## 5. Command parser

The new command parser is sketched in #2852, and its data model, pipeline, scoring and hooks are in [parser.md](parser.md). In short:

- the input is matched against every command's grammar, and all the matches are kept as readings (actor, command, slots)
- each slot is a noun phrase with determiners, quantities, adjectives, a noun or pronoun, lists and exceptions (#3002)
- objects have vocabulary (nouns, adjectives, plurals) worked out from their names by default, plus state words (#2851)
- readings are resolved and scored as a whole, with author hooks (#2840 `disambiguate`, #2838 `beforecommand`)
- identical objects form groups, so the parser never asks between them and quantities work
- a question is parser state, not a modal menu. The next input is tried as an answer first, and saving works while a question is open
- an actor can be part of a command (#2848)

### Where it lives: Core, written in QV7

The parser is part of Core, written in QV7, as today's parser is in `CoreParser.aslx`. This reverses #2852's section 7, which put the core in engine code, mainly because 6.x's script language is awkward for this kind of code and slow when interpreted in WASM. The reasons:

- **Published games keep the parser they were tested with.** A published package freezes Core, so an engine update can't change how a published game parses commands. With the parser in the engine, it would need versioning inside the engine instead.
- **Other runtimes get it for free.** A runtime that implements the language runs the parser, without reimplementing scoring exactly.
- **It's what Inform and TADS do.** Both write their parsers in their own language, as a library.
- **It tests the language.** Readings, lists, dictionaries, lambdas, sorting with a comparison function and string handling are what a parser needs. If QV7 can't express the parser cleanly, the vertical slice shows it early.
- **Authors can still change anything.** Hooks (#2840, #2838, vocabulary, messages) are the supported way, and overriding part of the parser stays possible as a last resort, as some authors do today with `ResolveNextName` and `CompareNames`.

What this asks of the engine:

- **A fast enough interpreter.** The parser's work per command is modest (matching grammar lines, scoring a few dozen candidates per slot), but the interpreter has to be reasonably designed: names resolved when a script is parsed, locals in slots, not dictionary lookups. That helps every game script too.
- **A read-only mode.** Resolution and scoring have no side effects, so the parser can try every reading. The engine enforces it: while the parser resolves a command, setting an attribute or printing is an error. That protects author hooks too.
- **Low-level functions, only if needed.** If profiling shows a hot spot, the engine provides it as an ordinary standard library function with defined behaviour (candidates: tokenizing, a vocabulary index from words to objects, matching input against grammar lines). Everything starts in QV7 and moves only when measurements say so.

Bug fixes to the parser don't reach published games, the same trade-off as the rest of Core.

### Command grammar

Commands use a grammar, not regex (#3004): words, `[optional]` parts, `|` between alternatives, and typed slots (noun phrase, text, number, direction), with no special characters beyond the grammar's own syntax. A grammar line is a `p"..."` literal ([syntax.md](syntax.md#commands)):

```
command PutOn
  pattern: p"put {object1} on {object2} | place {object1} on {object2}"
```

The corpus check #3004 asked for is done ([syntax.md](syntax.md#what-the-corpus-shows)): 96% of author commands use `#object#` templates, and only about 2% need regex that a grammar line can't express. Those become a command with a text slot whose script matches the text with the regex string function.

### Debugging

A Debugger parser trace (#3003) shows every reading, its scoring and why the winner won. Resolution has no side effects, so the parser can record a trace without changing what happens.

## 6. Engine in TypeScript

The QV7 engine is written in TypeScript (#2187, and the comment on #2997). The cost of a port is mostly in reproducing existing behaviour exactly (int vs double, .NET regex, NCalc coercion, byte-level editor saves), and QV7 has none of that to reproduce. The parser, interpreter, loader and Core have to be written for QV7 whatever the language. TypeScript is the language of AppShell, the player UI and Electron, has no interop layer, and runs on V8's JIT.

- **Player.** QV7's player is the TypeScript engine and the player UI, with no .NET runtime. It reuses what 6.x's WasmPlayer host already does well (the Saves dialog, IndexedDB slots, Save to file, the boot prompt), carried over rather than shared, since 6.x's copy is frozen.
- **`qv`** becomes a Node tool that runs the engine natively. `play`, `serve`, `mcp`, `walkthrough`, `check` and `publish` work on QV7 games. It's published to npm (`npx qv play game`) and as single executables for each platform (built with Node's single executable support or Bun's compiler). The `QuestViva.Cli` dotnet tool stays with 6.x.
- **Electron** wraps QV7's player and editor, plus the bundled Quest 1–6 runtime ([Where each runs](#where-each-runs)).
- **textadventures.co.uk** reads QV7 metadata from the package's `qv.json`. It doesn't need an engine.

### Built in the vertical slice

November 2026. The slice runs inside 6.x's WasmPlayer for now, borrowing its host and its UI v2, because that was the quickest way to play a QV7 game in a real player UI. When QV7 gets its own player, this moves out of WasmPlayer.

- **Packages.** A QV7 game reaches the player as a `.qvg` package: a zip of `qv.json`, the game's `.qv` files, and Core frozen in under `.qv/core/` ([syntax.md](syntax.md#files) has the layout and why; `src/qv7/src/package.ts`; `node src/cli.ts publish` makes one). WasmPlayer's dev server packages `src/qv7/examples/<name>/` on each request as `/qv7-examples/<name>.qvg`, so the player only ever sees what a published game would be.
- **Choosing the engine.** `initWasmPlayer` checks the game's file name: a `.qvg` goes to `playQv7Game`, which imports `qv7/qv7-player.js`: QV7's side of the host (`src/WasmPlayer/qv7/player.js`), bundled with the engine from `src/qv7` by WasmPlayer's `npm run build`. It swaps in UI v2 (`?ui=legacy` doesn't apply) and puts an object of the .NET bridge's shape in `Bridge`, so the host's own code for commands, saving and bug reports drives the QV7 engine too. The engine's semantic output becomes the HTML the adapter's `addTextAndScroll` takes in `src/qv7/src/browser.ts`, the host's layer, not in Core. For `?url=` ending `.qvg`, the .NET runtime isn't downloaded or preloaded.
- **Saving, loading and restarting** use the host's own Saves dialog, IndexedDB slots, boot prompt and Save to file. The host asks the engine for a save's bytes (through `Bridge`) and hands a loaded save to a fresh session from the game's package, so restarting or loading leaves nothing of the earlier game behind. A save is checked before the Saves dialog closes, so one that can't be loaded leaves the dialog open with the reason. A save chosen at the boot prompt that can't be loaded starts the game from the beginning and says why. The save file is a `.qvsave` (see [Saveable state](#saveable-state)).
- **The panes, location bar, status, links and interface settings** work as for a 6.x game, from the output items in [Semantic output](#semantic-output).
- **Not yet:** interface settings that name a file in the game (`backgroundimage`, `locationbarimage`, `fontfiles`), the map, themes, colour changes made mid-game with 6.x's `SetBackgroundColour` and friends, and a game's own stylesheets and JavaScript. The slice's Core has no USE, so the inventory doesn't offer it.

## 7. Editor

- **The QV7 editor edits QV7 games only.** EditorCore and the C# editor bridge stay with 6.x, instead of two editors being maintained for years. An `.aslx` or a 6.x draft is converted first ([Converter](#8-converter-and-core)).
- **The editor's own definitions are data in the new format.** Today's tabs, controls and the attributes they edit are described in `src/Engine/Core/CoreEditor*.aslx`, and libraries add editor tabs the same way (#2387). QV7 has an `editor` kind of element for this, which the TypeScript editor renders. Defining them in TypeScript would mean a library couldn't add to the editor without shipping code into it.
- **Visual script editing falls back per statement.** Statements the visual editor understands render as they do now. Anything else (a lambda, an intricate expression) appears as an inline code block in the same list, editable as text. Nobody is pushed out of visual mode because of one line, and the visual vocabulary can grow over time.
- **Conditions are edited as trees, not text.** In 6.x's script editor, an `if` with `and` or `or` in it has to switch to a raw expression, which loses the dropdowns of objects and attributes (a complaint since 2012, #1332). With one grammar, a condition is a syntax tree, so the visual editor can show `and`, `or` and `not` as groups of simple conditions, each with its own dropdowns, and still fall back to text for anything it can't draw.
- **Any script can be shown as code and back**, without reloading the game. The syntax tree keeps comments and whitespace, so switching a script to code, editing it and switching back round-trips exactly, and the rest of the file is untouched. It's also how authors learn the language from the visual editor.
- **Libraries are edited like games.** A library is a folder of `.qv` files with its own `qv.json` ([syntax.md](syntax.md#libraries)), so the editor can open one on its own, with its editor definitions, and show what it adds to the game's editors. **Exporting to a library** is moving the chosen elements into a new library folder, with the editor saying which game elements they still refer to. Both come from #1332, where authors asked for them in 6.x.
- **One parser for everything.** The editor runs the engine's own parser for diagnostics and completion, and `qv` can host a language server for VS Code. A TextMate grammar is enough for highlighting.
- **Live Preview changes** (#3005) are a diff between versions of an element's source, applied to the running game with the rule in `docs/live-preview-world-changes.md`.

## 8. Converter and Core

### The converter

The converter reads an `.aslx` game with the C# loader, including its scripts as the old parser's script trees, and writes a QV7 game folder. 6.x regex command patterns that can't become grammar lines become text-slot commands whose scripts do the original match.

It converts text adventures only. **QV7 has no gamebook mode**: existing gamebooks keep playing and can still be edited in 6.x, and new ones are written in Squiffy, which converts Quest gamebooks (#2918).

A game the converter can't carry faithfully isn't converted. It says why, and that the game stays on 6.x: a gamebook, a game that customises the classic UI, or anything else it finds it can't express. Where exactly those lines fall is settled by running it over the corpus.

Because the converter needs the C# loader, it belongs to the 6.x line, not QV7: a `qv convert` in 6.x's `qv`, and an "export to Quest Viva 7" in the 6.x editor, both writing a QV7 folder. QV7 itself then never reads `.aslx`. Proposed, not yet settled (see Open questions).

### Porting Core

Core is ported to QV7 mostly by the converter, then tidied by hand. `CoreParser.aslx` isn't ported: the new parser (#2852), written in QV7, replaces it, so QV7 Core starts with the new parser and the old one stays only with 6.x. Core features added in 6.x get ported with the rest, which is one reason to keep large new Core features out of 6.x (see Phases).

**What a game can override.** Core is QV7 code, so a game or library can replace any Core function, type or command with `override` ([syntax.md](syntax.md#elements)), and any message by writing its own `strings gametext` entry. The engine's built-ins can't be overridden: statements, methods on values (`items.add`, `name.startsWith`), and the few functions the engine provides, such as `ReadOnly` and `Run`. They're the language, and they work the same in every game. #1332 asked for overridable built-ins. In QV7 the answer is that very little is built in: the parser, scope, room descriptions and the rest are Core, so they can be overridden. Anything an author needs to change that's still in the engine is a reason to move it into Core.

QV7 Core is also where new Core features go that would otherwise be built twice. Doors that both sides of an exit share, with one open and locked state (#2331, in 7.x), are one: exits stay one-way ([syntax.md](syntax.md#elements)), and a door is what keeps two sides in step.

### Checking

The game corpus checks both the converter and the engine:

- **The converter is faithful for what it converts:** a converted game loads into the same world model as the original. A game it can't convert faithfully is reported as staying on 6.x, and the corpus run counts how many those are and why.
- **The engine is correct:** a converted game on the QV7 engine produces the same transcripts as the original on 6.x. A difference is expected only where the new parser deliberately chooses differently. Those differences are the new parser's review list (#2852's "corpus unchanged except for disambiguation output").

The corpus transcripts also become a conformance suite for any other QV7 runtime.

## 9. Portability

Other runtimes aren't a goal, but QV7 keeps them possible: a written spec, the conformance suite, no host reflection, semantic output and declared capabilities. Realistic ones would be a Raspberry Pi (the TypeScript engine runs on Node on ARM), a C runtime for microcontrollers, or a compiler to Glulx so games run in IF interpreters like Gargoyle, Lectrote and Parchment. Z-machine would only fit a reduced subset, since it has fixed attributes per object and no heap.

A compiled target would struggle with dynamic features: attributes with computed names, `Eval`, and running script attributes by name. Those stay in the language, and a compiled target implements them in a support library or supports only games that don't use them.

So compiled targets come as profiles: checked subsets of the language, each with the Core that fits it, and `qv check --target` says which features keep a game off which one, so an author can aim for a target from the start rather than find out at the end. The compiler's intermediate representation records which features a game uses, so a new profile is a new set of rules rather than a new analysis.

- **Glulx:** nearly the full language. It's 32-bit, has a heap and Unicode, and does its I/O through Glk, so only the dynamic features above need care. The parser and Core are compiled into the story file. Emitting Inform 6 source and letting the I6 compiler assemble it is likely easier than writing Glulx directly, and I6 targets Z-machine too.
- **Z-machine (compact):** attribute names known at compile time, no growable lists or dictionaries (or ones with a fixed maximum), no strings built at runtime and stored, and a cut-down Core within the 16-bit address space and the 512 KB limit of `.z8`.
- **DAAD (tiny):** a 1988 system by Aventuras AD, now freeware, whose small interpreters run on the ZX Spectrum, C64, Amstrad CPC, MSX, Amiga, Atari ST and DOS. A compiler would emit `.DSF` source for the DAAD Reborn Compiler (DRC), which builds the game database. DAAD is well below Z-machine: around 256 objects and 256 byte-sized flags, static message tables, condition/action process tables with no general expressions, and a verb/noun parser that reads only the first five characters of a word. So this profile is integer flags, static text and rule-shaped scripts, and most games wouldn't fit it.

The order would be Glulx first, to prove the compiler, then the profile checks, then Z-machine, and DAAD if there's demand.

## Phases

The whole plan, in order. Each phase is a task of its own for a session, or several.

1. **Design. Done.** This doc, then more detailed ones for the format, the language and the parser's data model and hook API, designed together since they depend on each other. See [Where it stands](#where-it-stands-january-2027).
2. **Vertical slice. Done**, apart from running it in `qv`. Cloak of Darkness running end to end on the TypeScript engine: the new format, the language's parser, the interpreter with saveable state, a minimal Core and a basic new command parser, played in a browser player UI. It tested the hardest decisions to change (syntax, saveable frames, the shape of parser hooks) and whether the language and interpreter can carry a parser written in QV7, and gave a real engine to measure.
3. **Engine core, starting with the tutorial game. In progress:** the tutorial game plays. The full loader, world model, language, interpreter and standard library, checked by script-level tests. The tutorial game ([tutorial-game.md](tutorial-game.md)) comes first, since it's already written by hand and needs what Cloak of Darkness doesn't: types, verbs, timers and a library. It moves into `src/qv7/examples/tutorial-game/`, with its baking library under `libraries/`, and the doc quotes the files, as [syntax.md](syntax.md) does Cloak of Darkness. It's parsed first, then played, and its walkthrough is checked against the original `site/public/examples/tutorial-game.aslx` on 6.x. Decided in November 2026: a second working game sooner, and a richer engine for the converter to aim at. The converted corpus then drives the rest of the engine (phase 4).
4. **The converter**, the largest single piece. It reads an `.aslx` with the C# loader and writes a QV7 game folder, applying the converter rules collected in the syntax docs:
   - names with spaces
   - text processor syntax
   - input callbacks to blocking forms
   - `strings` for templates
   - `oneway` exits
   - games that customise the classic UI or are gamebooks stay on 6.x, and are reported as such

   Then it's run over the corpus: every converted game should load into the same world model as the original, and the run counts the games that stay on 6.x and why. What converted games need and the engine doesn't have yet is the rest of the engine core's work, so the two go on together from here. The scripts that measured the corpus for these docs are in `tools/corpus/`, including the baseline that tells inlined Core from an author's code.
5. **Tell authors**, once the converter's first corpus run has counted how many games convert and how many stay on 6.x (see [Telling authors](#telling-authors)). That needs a short post on #2997 and the forum, and a way to play the converted games without building the branch: a preview deploy of WasmPlayer from `qv7`, since play-beta builds from `main`.
6. **Core and the full parser.** The rest of Core in QV7, and the parser's later features (quantities, lists, interchangeable groups, AGAIN, OOPS, several commands on a line), with the corpus transcripts as the regression and review list: a converted game on the QV7 engine should produce the same transcript as the original on 6.x, except where the new parser chooses differently.
7. **`qv`.** A Node `qv` for QV7 games, so `qv play`, `walkthrough` and `check` work on them, with the transcript comparison against 6.x built in. Set aside for now, and it can come any time after the engine core.
8. **Player and editor.** QV7's own player, out of WasmPlayer, and the QV7 editor with per-statement fallback.
9. **Docs and release.** Docs rewritten for QV7, Quest Viva 6 moved to its own site, and the 7.0 release.

### After 7.0

7.0 needs what would be hard to change once QV7 games exist: the format, the language and its semantics, the parser's data model and hooks, and the shape of Core's actions. Anything that only adds to Core, the editor or the player can follow in 7.x, since a published `.qvg` carries its own Core. These are designed or sketched here but built after 7.0 (the 7.x milestone has the full list):

- the parser's EXCEPT (#3002), orders to NPCs (#2848) and state words (#2851), which the [parser's data model](parser.md) already has room for
- doors (#2331)
- the Debugger's parser trace (#3003)
- live Preview changes (#3005); replay (#2790) covers the Preview until then
- editable live samples in the docs (#3006)
- new Core features such as scenes, hints, furniture and NPC behaviour, and presentation features such as text effects (#2912), music and transitions

A Core element added in 7.x can clash with a game's own element of the same name, since names share one namespace and replacing one needs `override` ([language.md](language.md)). Private functions (#3102) keep Core's helpers out of the way, but before Core grows in 7.x it needs a rule for its new public names, such as a game's own definition winning over a Core name newer than the game's format revision.

### Where it stands (January 2027)

**The tutorial game plays** (phase 3, `src/qv7/examples/tutorial-game/`), in the terminal and in the browser. A 123-step walkthrough that tries every part of it gives the same output as the 6.x engine on the original `.aslx`, apart from the recipe card the QV7 version adds (`test/transcripts/tutorial.6x.txt`). The engine and Core gained timers, turn timeouts, verbs, containers, menus, dialogue pages, the score, ASK, TELL, GIVE and USE, and libraries that load before the game.

**Next:** the rest of phase 3, the standard library and the full language, and then the converter (phase 4), whose games say what else is needed.

Settled while building it (January 2027):

- **Timers run while a script is waiting for input**, as in 6.x, so a question can be timed. If a timer's script asks something itself while a question is open, its question, and whatever it printed before it, waits until the open one is answered. A timer doesn't run again while its own question is unanswered. A timer can't close the open question: the script that asked checks, once it has an answer, whether it came too late. It can't use `Undo()` then either.
- **Core's commands and verbs have plain names, and clash only with a game's commands and verbs** ([language.md](language.md#names-of-commands-and-verbs)).
- **A line that isn't one of a menu's options cancels the menu**, if it can be cancelled: `ShowMenu` returns null, the script carries on, and the line then runs as a command in a turn of its own. In 6.x the callback never runs, so the converter adds a check for null.
- **What a timer changes belongs to the turn before it**, as in 6.x, so one UNDO takes back both. That includes a timer that runs straight after an UNDO, whose changes 6.x doesn't record.

Two smaller points:

- **A list or dictionary in a save drops only the items a newer version can't load**, such as a turn timeout whose script has gone, and keeps the rest.
- **Names of switched-on descriptions are 6.x's** (`switchedondesc`, `switchedoffdesc`). The original tutorial game uses other names by mistake (#3617), so neither engine shows those texts.

Four [open questions](#open-questions) need settling soon: the renamed words before the converter (phase 4), the rules for null and running an inherited script before Core is ported (phase 6), and how a statement's `display` names its parts before the editor is built (phase 8).

**The design is written down**, and nothing in it is still open except where noted (the docs are listed at the top).

**The vertical slice works** (`src/qv7/`, its `README.md` says how to run it):

- Cloak of Darkness plays from its `.qv` files on the TypeScript engine, on the command line and in the browser from a `.qvg`, with no .NET downloaded. Its walkthrough's output is byte for byte the same as the C# engine's on the original `.aslx` (`test/transcripts/walkthrough.6x.txt`; the original is kept in `test/original/`, since the docs sample has changed since).
- The command parser is written in QV7 as part of Core, at under 2 ms a turn with 200 objects in scope in Node and about 1.3 ms in Chromium.
- Saving, loading, restarting and undo work, including mid-question, with saves loading into newer versions of a game.
- The panes, location, status, links and interface settings match 6.x's look, apart from the settings 6.2 added, such as the pane heading colours and the order of the panes.
- Checks: `npm test` in `src/qv7` (64 tests), and the `qv7-*` specs in `tests/e2e/wasmplayer/`.

Smaller items left over from the slice, to pick up as they're needed: interface settings that name files, the map, themes, mid-game colour changes, and a game's own stylesheets and JavaScript. textadventures.co.uk needs to accept and list `.qvg` uploads before QV7 games can be published there.

Design decisions are Alex's: when work hits a question these docs don't answer, ask rather than guess, and record the answer in the doc it belongs to, in the same commit as the code.

### Working on it: the `qv7` branch

Settled in January 2027.

- **QV7 lives on the long-lived `qv7` branch until phase 8**, when QV7 gets its own player and editor. Almost all of it is new files, so the branch costs little to keep.
- **Work is pushed straight to `qv7`, with no pull requests.** One small workflow (`.github/workflows/qv7.yml`) type-checks and tests the engine on each push, and blocks nothing. Before pushing a change to the engine, Core or the player, run `npm test` in `src/qv7`, and the `qv7-*` specs in `tests/e2e/wasmplayer` against a fresh WasmPlayer build.
- **Merge `main` into `qv7` about once a week**, with a merge commit. Don't rebase or force-push. A merge with no conflicts can still break QV7, since the host it borrows changes on `main`: in January 2027, `main` had started asking the .NET engine for the random seed on every start, and it treated a `.qvg` as an `.aslx`. So run the `qv7-*` specs after every merge.
- **Keep QV7 out of files that 6.x changes.** QV7's side of the player is `src/WasmPlayer/qv7/player.js`, and `wasm-player.js` has only the one-line checks that send a QV7 game there. A change to shared code that is worth having in 6.x too goes to `main` as its own pull request, and reaches `qv7` with the next merge.
- **The switch, at the start of phase 8.** 6.x moves to its last release branch, the way 6.2 did (`docs/release-channels.md`), `qv7` is merged into `main`, and `main` becomes the 7.0 prerelease line, with pull requests and the full CI again. Use a merge commit, so the history survives (`main`'s pull requests are squash-merged by default), and check what release-please makes of the branch's `feat:` and `fix:` commits before merging its release PR. Any 6.x feature release after that comes from the 6.x branch, which Quest Viva 6's own site and the desktop app's Quest 1–6 runtime are built from too.

### Quest Viva 6 meanwhile

6.x is the stable line, and `main` is where it's developed: 6.2 shipped in December 2026, and 6.3 is next. New features wait for QV7 unless there's a reason not to, and 6.x mostly gets:

- player-facing fixes for the existing catalogue, such as startup time (#2817, #2864), since old games are most of what's played for years, on 6.x
- the converter, if it lives in 6.x (see [The converter](#the-converter))
- work that carries over to QV7: host JavaScript, the player UI and the docs site
- small bug fixes and small features for authors

Large new Core and Editor features, and changes to the parser's internals, wait for QV7, so they're built once. When a feature splits, 6.x gets the half that uses the data shapes it already has or that carries over, and the rest waits: a conversation start page (#2336) but not conditional page options (#3058). The milestones are the record of what's where: the 6.3 milestone holds 6.x work, the 7.0 milestone what 7.0 needs, and the 7.x milestone what waits for QV7 but can follow 7.0 ([After 7.0](#after-70)). A new feature request goes to 7.0 or 7.x by default.

### Telling authors

The plan is announced once the converter's first corpus run is in, so there's something concrete to show: the new syntax, two working games and a conversion rate from real games. The message is "keep building in 6.x. Most games will convert, and the ones that can't keep working on 6.x", and until the corpus run it's a guess. Announcing earlier, when the vertical slice first ran, was decided against in November 2026: nobody is holding off on 6.x because of QV7 yet, and an announcement would start the "should I wait?" question the message then has to answer, before the syntax has been through the tutorial game. Until then, #2997 and the `qv7` branch are public for anyone following along, and early feedback on the syntax is asked for directly rather than announced.

## Open questions

**Settled:** the clean break from 6.x ([Quest Viva 6 and 7](#quest-viva-6-and-7)), the format and syntax ([syntax.md](syntax.md), [tutorial-game.md](tutorial-game.md)), the grammar sketch ([grammar.md](grammar.md)), the language's semantics ([language.md](language.md)) and the parser's design ([parser.md](parser.md)). Each of those docs records the decisions the vertical slice made while building them, in its "Settled by the vertical slice" section.

**Still open:**

- **Where the converter lives.** The proposal is the 6.x line (`qv convert`, and an export in the 6.x editor), so QV7 never reads `.aslx`. The alternative is QV7's editor loading the C# loader as WASM only to convert, which brings .NET back into QV7.
- **Where the converter draws its lines.** The rules are collected, but some need the corpus to settle them: how much JavaScript counts as customising the classic UI (so the game stays on 6.x), what happens to an input callback with code after it, and how many names in strings it can rewrite safely. Running the converter over the corpus answers these.
- **Quest Viva 6's own site.** Its name (v6.questviva.com, say), when it moves there (at 7.0, or earlier so links can settle), and the migration of 6.x drafts in QV7's editor ([Authors staying on 6.x](#authors-staying-on-6x)).
- **The desktop app's 6.x editor.** Whether the desktop app bundles the 6.x editor as well as its player, for authors whose games stay on 6.x.
- **`qv` and older games.** Whether QV7's `qv` bundles the Quest 1–6 runtime, as the desktop app does, or leaves older games to 6.x's `qv`.
- **The full grammar, language spec and standard library.** The sketches settle the hard decisions and the slice implements a subset. The complete grammar and spec, and the standard library's functions and methods, are written during the engine core phase, driven by what converted games need. The slice has already raised small ones there, such as `.count` for lists and `.length` for strings, and how `{br}` is written ([syntax.md](syntax.md#settled-by-the-vertical-slice)).
- **Null, and checks that need no annotations.** Proposed in [language.md](language.md#proposed-null-and-checks-that-need-no-annotations): null stays, but lists and dictionaries can't hold it and an unset attribute is the same as a null one, `qv check` works out what each attribute holds from the game's own data, and libraries get private functions (#3102) with the library as the unit, not namespaces. To settle before Core is ported, since Core's code depends on the null rules.
- **Running an inherited script and adding to it.** In 6.x an object can only replace a script attribute it inherits from a type, so changing a type's script for one object means copying all of it and editing the copy. An author on Discord hit this with `beforecommand` on an NPC type, and the 6.2 docs work around it by putting the group's rule on the game's script instead. In QV7 scripts are values, so an object's script could call the type's: `super.beforecommand(command, slots)`, say, or naming the type. To settle before Core is ported, since Core's types will be written with it in mind.
- **Speed on real games.** The slice is fast on Cloak of Darkness and on generated games of 100 rooms and 200 objects in scope. Converted corpus games are the real test, and [Where it lives](#where-it-lives-core-written-in-qv7) says what moves into the engine if they're slow.
- **The rest of the text processor** (#2398). The shape is decided (text commands told apart from interpolation by their form, and output as semantic items), and the slice has the commands Cloak of Darkness and two-keys use. The full set of commands, and the output items for things like pictures and sound, come with Core.
- **The renamed words** ([Words authors see](#words-authors-see)): the pronoun sets, what `TypeOf` and the Setup tab's dropdown are called. Proposed, and to be settled before Core is ported, since the converter and Core both depend on them.
- **How a statement's `display` names its parts.** [tutorial-game.md](tutorial-game.md#three-statement-definitions) writes `display: "The first time, run: {body} - otherwise run: {otherwise}"`. Parsing it in January 2027 showed two problems: `otherwise` is a reserved word, so it can't be an interpolation, and even `{body}` breaks the rule that text in an attribute sees only `this` and the game's elements ([grammar.md](grammar.md#2-what-text-in-an-attribute-can-see)). Proposed: a raw string, `display: r"... {otherwise}"`, whose `{}` the editor fills in itself. To settle before the editor is built.
- **The QV7 editor.** Editor definitions and round-tripping are designed, and the syntax tree keeps comments and whitespace, so editing one element won't reformat the rest. How the editor works with a folder of `.qv` files isn't designed yet.
- **Letting people try it.** Announcing needs a way to play a QV7 game without building the branch, such as a preview deploy of WasmPlayer from `qv7`.
- **`qv` for QV7.** The plan in [Engine in TypeScript](#6-engine-in-typescript) stands. Its timing is open.
- **textadventures.co.uk.** It needs to accept, list and serve `.qvg` games before QV7 games can be published there, and to send each game's players to the right site.

## Related issues

- #2997: tracking issue for QV7
- #2187: port to TypeScript
- #2852: the new command parser, with #3004 (command grammar), #2840 (disambiguate hooks), #2841 (partial matches), #2954 (abbreviations), and in 7.x #3002 (EXCEPT), #3003 (parser trace), #2848 (orders to NPCs), #2851 (state words)
- #2398: text processor redesign, with #2668, #2351, and #2912 (text effects, 7.x)
- 7.x: #3005 (live world changes in the Preview, tier 2), #3006 (editable docs samples), #2331 (doors)
- #2918: gamebook mode points to Squiffy; QV7 drops the mode
- #1332: the breaking-changes wishlist from Quest 5, and the 2012 blog post it links to: blocking input functions ([Saveable state](#saveable-state)), rooms ([Words authors see](#words-authors-see)), names, overriding ([Porting Core](#porting-core)), the script editor and libraries ([Editor](#7-editor)) and UI customisation ([Browser capabilities](#browser-capabilities))
- #2790, #2338: their 6.x halves
