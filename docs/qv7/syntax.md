# QV7 syntax

Status: settled (November 2026), and played unchanged by the vertical slice. Part of the [Quest Viva 7 plan](README.md) (tracking issue #2997).

This works out the QV7 file syntax by writing real games in it. The first is Cloak of Darkness, rewritten by hand from `site/public/examples/cloak_of_darkness.aslx` as it was in November 2026 (kept in `src/qv7/test/original/`). It's written the way an author would write it in QV7, not as the converter's output, so it uses the new language where that's clearer. The differences from a mechanical conversion are noted.

Cloak of Darkness covers rooms, exits, objects, commands, a function, turn scripts, game settings, text processor use and a walkthrough. It doesn't cover types, verbs, functions with parameters, timers, dictionaries, script dictionaries, libraries or an `editor` definition. Those need a larger game (see Next).

## The game

### Layout

```
cloak-of-darkness/
  qv.json
  game.qv
  foyer.qv
  cloakroom.qv
  bar.qv
  everywhere.qv
  commands.qv
```

`qv.json` makes the folder a game. The engine reads every `.qv` file in it, at any depth, into one world. No `.qv` file is special: `game.qv` is only the name the editor would give the file holding the `game` element. The split into files is the author's choice. A game this size could just as well be one `.qv` file.

### qv.json

```json
{
  "qv": 700,
  "language": "en",
  "title": "Cloak of Darkness",
  "id": "18ad63b5-78e2-4846-872b-9177d78cc5e6",
  "version": "1.0",
  "author": "The Pixie",
  "firstPublished": 2018,
  "description": "The worked example from the Quest Viva tutorial. Originally written for Quest 5 by The Pixie, from Roger Firth's Cloak of Darkness specification (https://www.ifwiki.org/Cloak_of_Darkness)"
}
```

### game.qv

```
// Cloak of Darkness, written in the QV7 draft syntax.

game
  feature_advancedscripts
  feature_devmode

  // Room descriptions
  autodescription_description: 2
  autodescription_youcansee: 4
  autodescription_youcango: 0
  autodescription_youarein_useprefix: false
  autodescription_youcango_newline: false

  unresolvedcommandhandler(command) {
    msg("Sorry, I do not understand '{command}'.")
    SuppressTurnscripts()
  }

  extendscope(items, command, slot) {
    for (o in GetAllChildObjects(everywhere)) {
      items.add(o)
    }
  }

interface
  showpanes: false
  showlocation: false
  showcommandbar
  enablehyperlinks: false
  colourblend: false
  classiclocation: false
  borderlesscursor
  customlocationcolour: "Black"
  customlocationtextcolour: "White"
  defaultwebfont: "Kavivanar"
  defaultforeground: "Pink"
  defaultbackground: "#333"
  marginscolour: "#333"

turnscript reset_background_sounds
  enabled
  script {
    player.suppress_background_sounds = false
  }

function CloakHere(): boolean {
  return cloak.parent == player.parent or cloak.parent.parent == player.parent
}

walkthrough test
  steps: [
    "l", "west", "west", "i", "x hook",
    "put cloak on hook", "east", "south", "x message",
  ]
```

### foyer.qv

```
room foyer
  usedefaultprefix: false
  description: """
    There is something oppressive about the {either CloakHere(): dark | dingy}
    {once: room}{notfirst: foyer}; a presence in the air that almost suffocates
    you. It's former glory has all but faded, the walls still sport old posters
    from productions that ended over twenty years ago. Paint is peeling, dust is
    everywhere and it smells decidedly musty. You can see doors to the north,
    west and south.
    """
  listen: "You can hear the rain pounding against the windows."

  beforefirstenter {
    msg("You hurry through the night, keen to get out of the rain. Ahead, you can see the old opera house, a brightly lit beacon of safety.")
    msg("Moments later you are pushing though the doors into a foyer. Now that you are here it does not seem so bright. The door closes behind you with an ominous finality...")
    msg("")
  }

  exit north to bar
    locked
    lockmessage: "You try the doors out of the opera house, but they are locked. {once: {i: How did that happen?} you wonder.}"
  exit south to bar
  exit west to cloakroom

object player in foyer

object cloak in player
  alt: ["cape", "mantle", "robe"]
  take
  worn: true
  look: "The cloak is black... Very black... So black it seems to absorb light."

  changedparent {
    this.worn = false
  }

object posters in foyer
  scenery
  usedefaultprefix: false
  look: "The posters are ripped and peeling off the wall."
```

### cloakroom.qv

```
room cloakroom
  usedefaultprefix: false

  description {
    s = "The cloakroom is {either CloakHere(): dimly | brightly} lit, and is little more than a cupboard. "
    if (cloak.parent == hook) {
      s += "Your cloak is hung from the only hook."
    }
    else if (cloak.parent == this) {
      s += "There is a single hook, which apparently was not good enough for you, to judge from the cloak on the floor."
    }
    else {
      s += "There is a single hook, which strikes you as strange for a cloakroom."
    }
    msg(s + " The only way out is back to the east.")
  }

  exit east to foyer

object hook in cloakroom is surface
  alt: ["peg"]
  scenery
  look: "An ornate brass hook, {either cloak.parent == hook: with a cloak hanging from it | ideal for hanging cloaks on}."
```

### bar.qv

```
room bar
  usedefaultprefix: false
  listen: "Is there something moving?"

  description {
    if (CloakHere()) {
      msg("It is too dark to see anything except the door to the north.")
    }
    else {
      msg("The bar is dark, and somehow brooding. It is also thick with dust. So much so that someone has scrawled a message in the dust on the floor. The only exit is north.")
    }
  }

  enter {
    message.visible = not CloakHere()
  }

  onexit {
    message.count = 0
  }

  exit north to foyer

turnscript disturbance in bar
  enabled
  script {
    message.count += 1
    if (CloakHere() and message.count > 1) {
      message.disturbed += 1
      firsttime {
        msg("You think it might be a bad idea to disturb things in the dark.")
      }
      otherwise {
        if (not player.suppress_background_sounds) {
          msg("You can hear {random: scratching | something moving in the dark | rasping breathing}.")
        }
      }
    }
  }

object message in bar
  alt: ["note", "writing"]
  scenery
  count: 0
  disturbed: 0

  look {
    if (this.disturbed < 3) {
      msg("The message in the dust says 'You have won!'")
    }
    else {
      msg("The message in the dust says 'You have lost!'")
    }
    finish
  }

  read {
    this.look()
  }
```

### everywhere.qv

```
// Never visited. The game's extendscope puts its contents in every room.
room everywhere

object walls in everywhere
  scenery
  look {
    if (CloakHere() and player.parent == bar) {
      msg("It is too dark to see the walls.")
    }
    else {
      msg("The walls are covered in a faded red and gold wallpaper, that is showing signs of damp.")
    }
  }

object ceiling in everywhere
  look: "{either CloakHere() and player.parent == bar: It is too dark to see the ceiling. | The ceiling is - or was - white. Now it is a dirty grey.}"

object floor in everywhere
  alt: ["carpet"]
  look: "{either CloakHere() and player.parent == bar: It is too dark to see the floor. | A red carpet covers the floor, worn almost though in places.}"
```

### commands.qv

```
command HangOnHook
  pattern: p"hang [up] {object}"
  script {
    if (object.parent != player) {
      msg("You aren't carrying {object.article}.")
    }
    else if (player.parent != cloakroom) {
      msg("Hang {object.article} where, exactly?")
    }
    else {
      object.parent = hook
      msg("You hang the {GetDisplayAlias(object)} on the hook.")
    }
  }

command HangOn
  pattern: p"hang {object1} on {object2}"
  script {
    if (object1.parent != player) {
      msg("You aren't carrying {object1.article}.")
    }
    else if (object2 != hook) {
      msg("You can't hang stuff on {GetDisplayName(object2)}.")
    }
    else {
      object1.parent = object2
      msg("You hang the {GetDisplayAlias(object1)} on the {GetDisplayAlias(object2)}.")
    }
  }

command NewHelp
  pattern: p"help | ?"
  script {
    msg("Just type stuff at the prompt!")
    SuppressTurnscripts()
  }

command About
  pattern: p"about"
  script {
    msg("This game was created by The Pixie, following the Cloak of Darkness specification by Roger Firth. Thats to KV for beta-testing.")
    SuppressTurnscripts()
  }

command Listen
  pattern: p"listen"
  script {
    msg(player.parent.listen ?? "It is quiet as the grave...")
    player.suppress_background_sounds = true
  }

command Smell
  pattern: p"smell | sniff"
  script {
    switch (player.parent) {
      case foyer {
        msg("It smells of damp and neglect in here.")
      }
      case bar {
        msg("There is a musty smell, but behind that, something else, something that reminds you of the zoo, perhaps?")
      }
      default {
        msg("It smells slightly musty.")
      }
    }
  }

command Wear
  pattern: p"wear {object} | put {object} on | put on {object} | don {object}"
  scope: inventory
  unresolved: "You want to wear what?"
  script {
    if (not HasBoolean(object, "worn")) {
      msg("That's not something you can wear.")
    }
    else if (object.worn) {
      msg("You're already wearing {object.article}.")
    }
    else {
      msg("You put {object.article} on.")
      object.parent = player
      object.worn = true
    }
  }

command Remove
  pattern: p"remove {object} | take {object} off | take off {object} | doff {object}"
  scope: inventory
  script {
    if (not object.worn) {
      msg("You're not wearing {object.article}.")
    }
    else {
      msg("You take {object.article} off.")
      object.worn = false
    }
  }

command Inventory
  pattern: p"i | inv | inventory"
  script {
    carried = ScopeInventory().filter(o => not o.worn)
    worn = ScopeInventory().filter(o => o.worn)
    if (carried.count == 0) {
      if (worn.count == 0) {
        msg("You are not carrying anything.")
      }
      else {
        msg("You are wearing {FormatList(worn, ",", "and", "nothing")}.")
      }
    }
    else {
      s = "You are carrying {FormatList(carried, ",", "and", "nothing")}"
      if (worn.count == 0) {
        msg(s + ".")
      }
      else {
        msg(s + ", and wearing {FormatList(worn, ",", "and", "nothing")}.")
      }
    }
  }
```

## What the draft decides

These started as proposals, since the draft needed some answer to be written at all. They're settled now (November 2026).

### Files

- **Source files use `.qv`.** It goes with the `qv` tool, and no earlier Quest version uses it (`.asl`, `.aslx` and `.quest` are all taken). A version number in the extension, like `.q7`, would date badly. Nothing well known uses it (checked November 2026). GitHub's Linguist has no language for it, so GitHub would show `.qv` files as plain text until Quest Viva adds one (Linguist wants an extension in use in 200 repositories first). On GitHub, `.qv` files are mostly data files and a few small hobby languages. The largest is Quiver (quiver.run), a 4-star repository. The old IBM Rational Quantify profiler also used `.qv`, for binary run files. Qlik's files are `.qvw`, `.qvd` and `.qvs`, not `.qv`. (For comparison, Linguist already gives `.asl` to ACPI Source Language.)
- **Published games are `.qvg` files** (a Quest Viva game), and `.quest` stays for 6.x games. A package is a zip, as a `.quest` is, holding `qv.json`, the game's `.qv` files and its other files. The extension says which engine a game needs before anything has downloaded, so the player never fetches the .NET runtime for a QV7 game, and never has to look inside a download to decide. Anyone with Quest 5 installed has `.quest` opening in it, and Quest 5 won't get another release, so a QV7 game called `.quest` would open there and fail confusingly. textadventures.co.uk has to change to take QV7 games anyway, so it can take a new extension. This reverses an earlier draft, which kept `.quest` for both. Nothing well known uses `.qvg` (checked November 2026): GitHub's Linguist doesn't list it, a 2009 Qt blog post floated "qvg" for a vector graphics format that doesn't appear to have shipped, and GitHub's code search finds two placeholder or build-cache files.
- **A package keeps the game's files as they are.** The author's `.qv` files go in at their paths, libraries in `libraries/` as in the source folder, and Core and the language library frozen in `.qv/core/` (and `.qv/core/en/`). `qv.json` is the first entry by convention, though nothing depends on it. A dot-folder can't clash with the author's files, since their dotfiles are never packaged. Nothing is minified, and nothing is merged into one file. Inlining everything into one file, minified, as 6.x does, was considered and rejected:
  - With Core in its own folder, any tool can tell Core from the author's code by its path: the editor, the debugger, the `override` check, `qv check` and future corpus studies. Separating inlined Core from authors' code in the 6.x corpus took every version of Core from git history and several rounds of matching rules, and still couldn't compare types, templates or verbs.
  - The package is a zip anyway, for pictures and sounds, so one file wouldn't make the format simpler. Minifying barely shrinks a compressed zip, and the vertical slice's timings show load time doesn't need it.
  - Keeping the files means a runtime error can give the file and line (`foyer.qv:12`) for a bug a player reports, and a published game stays readable, as a 6.x `.quest` is.
  - Element order (libraries first, then by path, then by position) works the same either way.
  - If load time ever needs it, a precompiled syntax tree can go in the package alongside the source, not in place of it.
- **A game is a folder with a `qv.json` at its root.** It's the project file, like `package.json`, `Cargo.toml` or `go.mod`. It holds the format version and the game's metadata: title, game ID, the game's own version, author, first published year, description and cover. Every `.qv` file under the folder is part of the game, and none is special, so the engine never has to work out which file is "the game file".
- **`"qv": 700` is the format version.** Scripting languages don't usually put a version in each source file. The ones that record one put it in the project file: Rust's `edition` in `Cargo.toml`, Go's `go` line in `go.mod`, C#'s `LangVersion` in the `.csproj`. The number says which revision of the language within 7, as `<asl version="610">` does in 6.x. It's `qv`, not `asl`, since QV7 drops the name ASL ([Naming](README.md#naming)). The numbers carry on from `asl version` (580, 610, 700) and stay three-digit integers, so they compare simply. It isn't called `version`, because that's the game's own release number, which sits in the same file. Nor is it the product version: 7 is the product, 700 the first revision of its format.
- **Metadata is in JSON so tools don't need the engine.** textadventures.co.uk's `GameQuery` opens the `.qvg` zip and reads `qv.json`, with no `.qv` parser. JSON has no comments, which is acceptable for a short file that's mostly written by the editor and `qv`.
- **A game is always at least two files.** One `.qv` file posted on a forum doesn't run on its own. Players get `.qvg` packages, so this mostly affects authors sharing code. If it turns out to matter, a lone `.qv` file could be opened as a game later, with a warning that its version is assumed.

### Libraries

- **A game's libraries are in its folder**, under `libraries/` by convention. Adding one copies it in (`qv add`, or the editor), the way vendoring works in other languages. A game can't refer to a library elsewhere on the author's machine, as `<include ref>` can today by looking in Quest's own folder. That would make a game that works for its author and not for anyone they send the folder to, and updating a shared library would quietly change every game that uses it. A published `.quest` already freezes its libraries, and the folder now behaves the same way.
- **Nothing lists them.** A library is part of the game because it's in the folder, so there's no `include` or `use` line.
- **A library is a folder with its own `qv.json`**, giving its name, its version and the `qv` version it needs. If the game's `qv` version is older than that, the author gets "this library needs qv 710", not a parse error. Its `.qv` files are read with the game's, and the editor treats them as the library's, not the author's.
- **Updating a library is a deliberate step for each game**, done by copying in the new version (`qv update`, or the editor).
- **Core is the exception** (see below).

### Core and the language library

- **Core isn't referenced.** Every game gets it from the engine, so nothing in the folder names it. A game being written gets the engine's current Core, so fixes reach games that aren't published yet, as `.aslx` games do today. A published `.qvg` has Core frozen into it. So `qv.json` doesn't pin a Core version: a pin would stop fixes reaching unpublished games, and publishing already freezes it. The `qv` number says which language revision a game needs, not which Core release.
- **`"language"` in `qv.json` picks the language library**, as a language tag: `"en"`, `"de"`, `"pt-PT"`. Leaving it out means `"en"`. It's in the project file because the engine needs it before it reads any `.qv` file (the language library supplies the parser's vocabulary and the templates), and because the catalog wants to know a game's language without reading the game. Today's libraries in `src/Engine/Core/Languages/` ship with the engine, keyed by tag.
- **A language that doesn't ship with the engine is a library** in `libraries/` whose `qv.json` says which tag it provides. Community translations then work without an engine release.
- **The editor's language follows the editor's own interface setting**, not the game's. Today a game's language also brings in its editor strings (`EditorDeutsch.aslx` and the rest), so a German author writing an English game gets an English editor.
- **There's one Core.** QV7 has no gamebook mode, so there's no `GamebookCore` to choose in its place. Gamebooks stay on 6.x, and new ones are written in Squiffy (#2918). Pages in text adventure mode (#2040) are part of Core and carry over.

### Names

- **A name is an identifier**: letters, digits and `_`, not starting with a digit. Letters include any Unicode letter, so names can be in the author's language, as `\w` allows today. This applies to elements and attributes alike.
- **Names can't contain spaces.** Today they can, through a workaround: `Utility.EncodeIdentifierSpaces` joins adjacent words in an expression with `___SPACE___` before evaluating it, unless one of them is a keyword. That's why an attribute name can't contain `and` or `not`, and why `a b` is read as one name rather than reported as an error. A single grammar can't keep that without the same ambiguity.
- **The alias holds what the player sees**, so "brass lantern" is still what the player reads. The editor suggests a name from the alias as the author types it (`brass lantern` gives `brass_lantern`) and shows the name less prominently, so most authors never pick one.
- **There's no syntax for quoting an unusual name**, like backticks in SQL. Old games have the converter, and new ones don't need it.

### Elements

- **An element starts at the beginning of a line**, with a keyword and a name: `room foyer`, `object cloak`, `command Wear`, `function CloakHere`, `turnscript disturbance`, `walkthrough test`. Its attributes are indented beneath it, and the next line that starts at the margin ends it. `game` has no name, since there's only one, and its title is in `qv.json`.
- **Elements use indentation, and scripts use braces.** The rule is mostly "a line at the margin starts an element": anything indented belongs to the element above it, however far it's indented, so a slightly wrong depth doesn't change the meaning. The only second level is an exit's own attributes (`locked` under `exit north to bar`). Inside a script's `{ }`, indentation means nothing, as now. Braces for elements too were considered. They're more uniform and survive lost whitespace, but every room and object would carry a pair of braces, and most of a game is data. Pasted text that's lost its leading spaces gives a parse error rather than a different meaning. A mix of tabs and spaces at the second level is an error. The editor writes indentation itself, and `qv format` tidies hand-written files.
- **The header can say where an element is and what it inherits**: `object cloak in player`, `object hook in cloakroom is surface`. Several types are separated by commas.
- **Names are optional for commands, turn scripts and exits.** The corpus has 42% of commands, 11% of turn scripts and 87% of exits unnamed. An unnamed command is its pattern and script, and the editor labels it by its pattern. The converter keeps a name only when something refers to it, and drops the names Quest made up. The draft names its commands and turn scripts anyway, which is also allowed.
- **Objects are placed only with `in`**, never by nesting under a room. In 75% of the corpus's games objects go no deeper than objects in rooms, so nesting would rarely save anything and would give two ways to say where an object is. Writing a room's objects next to it in the same file keeps them together.
- **`room` means an object that's a room.** It sets `isroom`, as the editor's room type does today.
- **Exits are written inside their room**, as indented blocks under its attributes. They have no names of their own and only ever belong to one room, so writing them where they belong is clearer than `in`. Everything else that belongs to a room uses `in`, objects, commands and turn scripts alike (`turnscript disturbance in bar`), which keeps them at the margin however deep they are (the cloak is in the player, who is in the foyer). An earlier version of this draft nested turn scripts too; the grammar sketch ([grammar.md](grammar.md#3-turn-scripts-in-rooms)) made it exits only.
- **Exits stay one-way, with `oneway` for one that has no way back.** Each side of a passage is its own exit with its own state, as in 6.x, TADS and ZIL. Inform 7's map connections are two-way by default instead. The corpus is why: of the exits that have a matching exit back, a quarter differ between the two sides, most often by being locked on one side only (19,921 pairs), and also by having a script, a lock message or being hidden on one side. Two-way exits would need syntax for each side's state, and a room's file would no longer show all its exits. `exit down to cellar oneway` says the missing way back is intended. The editor and `qv check` flag any other exit with no way back, the commonest map mistake. The check skips look-only exits and exits with no `to`, so it never flags those, and the converter needn't mark them `oneway`. `lookonly` stays a flag, written under the exit like any attribute, and a missing `to` doesn't mean look-only: the corpus has 2,172 look-only exits in 681 text adventures, 2,135 of them with a `to`, and separately 1,453 exits with no `to` that aren't look-only, 944 of which run a script. The slice implements the check (`node src/cli.ts check`, in `src/qv7/src/check.ts`). 13% of the corpus's exits have none, in 40% of games, and the converter marks those `oneway` so converted games don't start with warnings. The editor still creates the reverse exit by default. A door that both sides share, with one open and locked state, is a Core feature for QV7, #2331, not syntax.
- **Display settings are an `interface` element of their own**, at the margin like `game`, not a block inside it. They're the most-set `game` attributes after the metadata, and there are dozens of them, so this keeps `game` to what affects play and needs no new nesting syntax. The converter moves the display attributes it knows into `interface` and leaves the rest on `game`. Whether they get shorter names in QV7 (`font` for `defaultfont`) is left until the attribute list is written. The room description settings (`autodescription_*`) stay on `game`, since they change what the game says, not how it looks.
- **Overriding Core is explicit**: `override function DoTake(object, ismultiple) { ... }`, `override command go`. Defining an element with a Core name without `override` is an error, so a name that clashes by accident is caught. 4% of the corpus's text adventures override Core. Hooks that Quest 5 expects authors to replace, most of all `InitUserInterface` (107 of the 487 games that override anything), become script attributes or events on `game` in QV7, so they need no override.
- **`editor_room`, `editor_object` and `editor_player` are gone.** They only tell today's editor which tabs to show, and the QV7 editor can work that out. So is `feature_startscript`, along with the `_initialise_` script it enables: plain attributes and scripts do the same job (see below).

### Attributes

- **`name: value`** sets an attribute. Values use the script language's literal syntax: strings in double quotes, numbers, `true` and `false`, lists in `[...]`, dictionaries in `{...}`, and bare names for objects (`to bar`, `exit north to bar`).
- **A name on its own is `true`**: `scenery`, `take`, `locked`. This matches `<scenery />` in `.aslx`, and most flags are written this way.
- **Long strings use `"""`.** The indentation of the closing `"""` is removed from every line, so text can be indented with the element.
- **`name { ... }` is a script attribute**, and `name(params) { ... }` is one that takes parameters. **Scripts declare their parameters.** Today they arrive as unnamed variables (`command` in `unresolvedcommandhandler`, `items` in `scopebackdrop`), which nothing tells the author about. The engine passes them by position.
- **`//` comments** work everywhere, in data and in scripts.

### Commands

- **`pattern:` is a grammar line** (#3004): words, `[optional]` parts, `|` between alternatives, and `{slot}`s. Nothing else is special, so `help | ?` matches a question mark. Each slot's name becomes a local variable in the command's script, as `#object#` does today.
- **A grammar line is written `p"..."`**, a literal of its own like `r"..."`, in which `{` starts a slot rather than an interpolation. Values carry their type in their syntax (coverage gap 2, below), so a grammar line can't be told apart by the attribute it's in. That also keeps `pattern: patterns.take`, a language library's grammar line, an ordinary reference to a strings entry ([grammar](grammar.md#lexical-rules)).
- With the new parser (#2852), `hang [up] {object}` and `hang {object1} on {object2}` don't compete the way they would today. HANG CLOAK ON HOOK matches both, but "cloak on hook" doesn't resolve as one object, so the reading with two slots wins.

### Scripts

- **`==` compares and `=` assigns.** `not`, `and` and `or` stay as words.
- **`+=`, `-=` and `??`** (use the left side unless it's null) are new.
- **Values have methods, and the game world has functions.** Lists, dictionaries and strings use methods: `items.add(o)`, `worn.count`, `name.startsWith("x")`, `ScopeInventory().filter(o => o.worn)`. They chain, and the editor can offer completion after the dot. These are standard library methods the spec defines, not host methods reached by reflection. Anything that acts on the game world stays a function: `msg`, `MoveObject`, `ScopeVisible()`, `FormatList`. There's one way to do each: today's value functions (`ListCount`, `ListContains`, `StringLength`, `list add`) don't exist in QV7, and the converter rewrites them as methods, since most map one to one.
- **An unset attribute reads as null, and null counts as false** in `if`, `not`, `and` and `or`, so `not player.suppress_background_sounds` needs no `GetBoolean`. Arithmetic, string operations or a method call on null is an error that names the attribute, as an arithmetic error on an unset attribute does today. `??` gives a default: `player.score ?? 0`. The risk with null as false is a typo that's silently false (`if (door.lokced)`), so the editor and `qv check` warn about any attribute that's read somewhere and set nowhere: not in source, not in a type and not by any script.
- **A script attribute is called like a method**: `this.look()` in place of `do (this, "look")`.
- **`for (o in list)`** in place of `foreach (o, list)`, and `case foyer` in place of `case (foyer)`.
- **Function return types are optional**: `function CloakHere(): boolean`.

### Text

- **`{expression}` in a string is interpolation**: `"You aren't carrying {object.article}."` It's evaluated when the string is, with lexical scope: text in a script sees that script's local variables and parameters (#2668), and text in an attribute sees `this` and the game's elements, with anything else passed as a parameter (`default(object): "..."`). See the [grammar sketch](grammar.md#2-what-text-in-an-attribute-can-see). An interpolated value is inserted as text and never parsed for more markup, so a command the player typed can't run text processor commands.
- **Text processor commands use the same braces**, with text after a colon and `|` between alternatives: `{once: room}`, `{i: How did that happen?}`, `{random: scratching | something moving in the dark}`. A command can take an expression before the colon: `{either CloakHere(): dark | dingy}`. The alternatives are text, and can contain more braces.
- This lets simple conditional text stay as text where today it needs a script, like the hook's `look`.
- **The shape inside the braces says which it is**, so text commands don't need declaring before text can be read:
  - `{name: ...}`, a name right after the brace and then a colon, is a text command: `{once: room}`, `{img: "cloak.png"}`.
  - `{name expression: ...}`, a name, an expression, then a colon, is a text command that takes an expression: `{if player.dark: ...}`, `{either CloakHere(): dark | dingy}`.
  - Anything else is an expression to insert: `{player.alias}`, `{FormatList(worn, ...)}`.

  This works because names have no spaces, so a name followed by a space and more text can't be an expression, and no expression starts with `name:`. A command name the engine doesn't know is reported as an unknown text command when the game is checked. Games and libraries can add text commands, as `game.textprocessorcommands` allows today. The corpus fits this: 585 games already write `{object.attribute}`, and the common text commands (`img`, `object`, `once`, `random`, `if`) already have the command shape.
- **Strings can appear inside an interpolation**: `"You are wearing {FormatList(worn, ",", "and", "nothing")}."` Inside braces the lexer reads an expression up to the matching `}`, and strings in it can nest, as in C# 11, JavaScript template literals and Python 3.12. Authors already do this: 100 games in the corpus use `{=expression}`, such as `{=WriteVerb(game.pov, "be")}`. A literal `"` is `\"`. For a long expression, a local variable reads better, and the docs say so.
- **Line breaks in output work like Markdown.** A single line break in text reads as a space, so long descriptions can wrap in the file. A blank line starts a new paragraph, and `{br}` forces a line break within one (how `{br}` is told apart from inserting a variable is still open, see [Settled by the vertical slice](#settled-by-the-vertical-slice)). This is a rule for output, not for strings: a string keeps its line breaks, so strings used as data (like the walkthrough's steps) aren't affected.
- **Escaping:**
  - `{{` and `}}` are a literal brace, as in C# and Python interpolated strings. Braces in prose are rare in the corpus.
  - `|` is only special between a command's alternatives, and `:` only after the command's name and expression. Elsewhere both are ordinary text. A literal `|` inside an alternative is written `{"|"}`.
  - A raw string, `r"..."` or `r"""..."""`, has no interpolation at all. It's for CSS and JavaScript, which is what most of the corpus's stray braces turn out to be. Better still, they go in their own files, and the converter moves them there where it can.

## What a converter would do differently

A mechanical conversion keeps everything that affects behaviour, so its output would differ from the hand-written draft:

- The cloak's `_initialise_` script sets `worn` and assigns `changedparent` while the game starts. The draft declares both as attributes. The converter can't tell that's equivalent in general, so it would keep an `initialise` script.
- The game's `start` script sets `message.count = 0`, which the message's own initialisation also does. The draft drops it.
- The hook has `isroom` and `feature_container` set in the original. The draft drops them, and the converter would keep them.
- Metadata and the language move from the `game` element to `qv.json` (`English.aslx` becomes `"language": "en"`), and libraries the game includes are copied into `libraries/`, including ones `<include ref>` found in Quest's own folder.
- Names with spaces are renamed, `brass lantern` to `brass_lantern`, with references in scripts and attributes updated. Names inside strings are the risky part, like `GetObject("brass lantern")` or `{object:brass lantern}` in text. The converter rewrites the ones it's sure of and reports the rest. (Cloak of Darkness has none apart from the game's title, which is a string anyway.)
- Text processor commands are converted from today's syntax (`{either CloakHere():dark|dingy}`, and `{random:a:b:c}` becomes `{random: a | b | c}`), literal braces are doubled, `<br/><br/>` becomes a blank line and a single `<br/>` becomes `{br}`, and strings holding CSS or JavaScript become raw strings. Scripts get `==`, explicit parameters and the other syntax changes, and today's value functions become methods (`ListCount(x)` becomes `x.count`). `GetBoolean(o, "a")` becomes `o.a`.

It also found two mistakes in the original's command patterns, the kind the converter should report:

- `Remove`'s pattern starts with `> `, which makes its first alternative match only `> take cloak off`.
- `Wear`'s pattern has `wear #object#` twice.

## What the corpus shows

Measured in November 2026 over 21,704 games uploaded to textadventures.co.uk up to June 2026, from before Quest Viva 6. They're published packages, so Core and libraries are inlined in each one. To tell an author's code from library code, every version of Core and the language libraries in this repository's history was used as a baseline. A function or command whose script matches some version of Core counts as Core. One that doesn't counts as an override. Scripts are compared ignoring whitespace, braces, comments and string contents, because the package saver reformats them and resolves `[Template]` references. So an override that changes only message text isn't counted. Types, templates and verbs with Core names are always counted as Core, because the saver rewrites them too much to compare. Only aggregate counts are recorded here, and the corpus isn't in the repository. The analysis scripts are in `tools/corpus/`.

11,423 games are text adventures (TA below) and 10,068 are gamebooks. 213 are neither, mostly files with no Core inlined. 96% are in English. The rest are in 13 other languages, led by French (224), Spanish (206) and German (168). Most were last saved by ASL 550 (11,004) or 580 (8,649).

| Question | What the corpus shows | What it suggests |
|---|---|---|
| Names with spaces | 8,868 TA games (78%) have an object name with a space. 230 games have an attribute name with one. Counting each name once per game, 73,868 spaced names are used unquoted in TA games' code. They appear as an exact string literal (`GetObject("red door")`) in 430 games, and inside a `{...}` text command in 1,176. | Renaming is the converter's normal case, not an edge case. References in code and text commands can be rewritten mechanically, since both are parsed. The string literals need the "rewrite what's certain, report the rest" rule. A renamed object with no alias needs the old name as its alias, so players still see "red door". |
| Unnamed elements | In TA games, 42% of commands, 11% of turn scripts and 87% of exits have no name. Timers always have one. | Names stay optional for commands, turn scripts and exits. |
| Command patterns (#3004) | Of 35,850 author commands, 96% use `#object#` templates. 716 use regex that a grammar line could express (words, alternatives, optional words, slots), and 839 use other regex. | Grammar lines cover almost everything. The fallback (a text slot whose script does the original match) is needed for about 2% of commands, in 839 games or fewer. |
| Text processor | 2,962 TA games (26%) and 2,792 gamebooks use text processor commands. The most used are `img`, `object`, `once`, `page`, `random`, `command` and `if`. 585 games already write `{object.attribute}`, 157,293 times in all, and 100 use `{=expression}`. | `{expression}` interpolation is something authors already reach for. The draft's text commands cover the common ones. |
| Literal braces and `\|` in text | Braces outside text commands appear in the plain text of 371 games. Nearly all of them are CSS or JavaScript in strings, and very few are braces in prose. Quest 5's escape for a literal brace is used in 5 games. `\|` in plain text appears in 494 games. | Escaping can be simple and rarely needed, as long as CSS and JavaScript go in their own files (or a raw string) rather than ordinary text. `\|` only needs to be special inside a text command's alternatives. |
| Callback forms of input | 2,888 TA games (25%) use `get input`, `wait`, `ask`, `show menu` or `ShowMenu` with a callback. 1,614 use `SetTimeout`. | Turning callbacks into the blocking forms is a core converter job, not a rare case. |
| Overriding Core | 487 TA games (4%) override a Core function or command. The most overridden are `InitUserInterface` (107 games), `go` (99), `DoTake` (67), `wait` (62), `look` (49), `help` (45) and `ShowMenu` (44). | `override function` would be rare. `InitUserInterface` is a hook that Quest 5 expects authors to override, so in QV7 it should be an event or a script attribute on `game`, not an override. |
| Third-party libraries | The most widely shared non-Core code is a conversation library's topics, in about 65 games, then path-finding and NPC libraries in about 40. | Libraries are few and small. Copying them into the game folder suits this. |
| Interface settings | Display settings are the most common `game` attributes after the metadata: `menufont` in 7,861 games, `defaultbackground` in 7,121, then fonts, colours, `showhealth`, `showborder` and `showpanes`. Some of these are values the editor writes by default, so they overstate how many authors chose them. | There are enough of them that an `interface` block would make the `game` element easier to read. |
| Exits | 74% of exits have a matching exit back, 13% have none (in 40% of games), and 12% go back by a direction that isn't the opposite, nearly all of them named exits such as "door". A quarter of matching pairs differ between the two sides, mostly locked on one side only (19,921 pairs). | Exits stay one-way, with `oneway` for one that has no way back and a check for any other (see [Elements](#elements)). |
| Object nesting | In 75% of games, objects go no deeper than objects in rooms. 11% go four levels or more. | `in` for objects is enough. Nesting objects under rooms would rarely save anything. |
| JavaScript | 832 games call `JS.` functions, and 292 have a `javascript` element. | The browser capabilities in [the plan](README.md#browser-capabilities) need to cover what these calls do. Measuring that is a later pass. |

The corpus also bears on #2918: gamebooks are 46% of these uploads.

## Coverage of 6.x

A check that the two drafts cover everything 6.x games can contain, made in November 2026 after dynamic templates had been missed. The lists come from the loader (the `AppliesTo` element and attribute loaders in `src/Engine/GameLoader/`) and the script parser (each `Keyword` in `src/Engine/Scripts/`). The counts are text adventures in the corpus (11,423) that use each thing in their own code, measured the same way as above. Below, "Cloak" is this doc and "tutorial" is [tutorial-game.md](tutorial-game.md).

### Elements

| 6.x element | Where it's covered |
|---|---|
| `game`, `object`, `exit`, `command`, `turnscript`, `timer`, `function`, `walkthrough` | Cloak and tutorial |
| `type` (376 games) | tutorial (`ingredient`, `recipe`) |
| `verb` | tutorial (`verb watch`, and `defaulttemplate`) |
| `template`, `dynamictemplate` (208 games), `verbtemplate` | tutorial (`strings gametext`, and `strings patterns`) |
| `include`, `library` | [Libraries](#libraries) |
| `editor`, `tab`, `control` | tutorial (`statement`, `tab`, `control`, `feature`, `choice`) |
| `asl` | `qv.json` ([Files](#files)) |
| `delegate` (28 games) | **gap 1** |
| `implied` | **gap 2** |
| `javascript` (247 games) | **gap 3** |
| `resource` | **gap 4** |
| `output` | Not an author's element: it holds the output log for saved games, which is part of the interpreter's saveable state. |

### Attribute types

Every 6.x attribute type maps to a literal: `string`, `int`, `double`, `boolean`, `object` (a bare name, 4,394 games), the list types (`stringlist`, `simplestringlist`, `objectlist`, `list`), the dictionary types (`stringdictionary`, `simplestringdictionary`, `objectdictionary`, `dictionary`), `script` and `scriptdictionary` (4,595 games). `simplepattern` is a command's `pattern:`. Delegate-typed attributes (`type="script_returns_object"`) are gap 1. `listextend` is **gap 5**.

### Where elements go

Objects, exits and turn scripts in rooms are covered. **Commands inside a room or object** (887 games), which only work there, are **gap 6**.

### Statements and common functions

| 6.x | In QV7 |
|---|---|
| `msg` (8,514 games), `if`, `else if`, `switch`/`case`, `return`, `finish`, `error` | the same, with `==` (Cloak) |
| `firsttime` (1,990) and `otherwise` (2,057) | the same (tutorial) |
| `foreach` (782), `while` (271) | `for (o in list)`, `while` (Cloak) |
| `for (i, 1, 10)` (312) | **gap 7** |
| `list add`/`list remove`, `dictionary add`/`dictionary remove` | methods: `items.add(o)` |
| `set` (930), and `GetAttribute`, `HasAttribute` or `do` with a computed name (about 290) | **gap 8** |
| `do`, `invoke`, `rundelegate` | method calls: `this.look()` (Cloak), and gap 1 |
| `get input`, `ask`, `show menu`, `wait`, `ShowMenu` with a callback | the blocking forms (tutorial) |
| `on ready` (164) | **gap 9** |
| `SetTimeout` (1,636), `SetTurnTimeout` (515) | trailing script blocks (tutorial) |
| `DoesInherit` (302) | `is` (tutorial) |
| `Template` (189), `DynamicTemplate` (486) | `gametext.X` (tutorial) |
| `create`, `destroy`, `CloneObject` (435), `create exit` (385), `create timer`, `create turnscript` | **gap 10** |
| `undo` (195), `start transaction` (3) | **gap 11** |
| `picture` (2,280), `play sound` (1,567), `stop sound`, `insert` (5) | **gap 12** |
| `JS.` calls (720), `JS.eval` (512), `request` (373) | gap 3 |
| `Eval` (131), `GetObject` (446), `IsDefined` (175) | stay as functions. `Eval` is in [the plan](README.md#9-portability). `IsDefined` is mostly used in callbacks, which the converter removes. |
| `SetObjectFlagOn`/`Off` (2,112) | `o.flag = true`, by the converter |
| walkthrough steps (`menu:`, `answer:`, `assert:`, `label:`, `delay:`, `event:`) | **gap 13** |

### The gaps

All thirteen are settled (November 2026).

1. **Delegates.** A delegate gives a script attribute parameters and a return type (`<delegate name="script_returns_object" type="object"/>`), and `rundelegate` or `RunDelegateFunction` calls it. QV7 script attributes already declare their parameters, so delegates go. **Settled:** a script attribute declares a return type as functions do (`price(): int { ... }`), a type can give the default, and `rundelegate(o, "price")` becomes `o.price()`.
2. **Implied types.** `<implied element="object" property="alt" type="simplestringlist"/>` tells the 6.x loader what type an attribute has when the XML doesn't say. QV7 values carry their type in their syntax (`alt: [...]`, `look { ... }`), so implied types go. **Settled:** the editor learns what an attribute holds from the control that edits it.
3. **JavaScript and other browser code.** Today a game adds `.js` files with `<javascript src="...">`, calls them with `JS.` (or `JS.eval` on a string of code), and sends `request` commands to 6.x's UI. In the corpus nearly all of it changes the classic UI's own page: `JS.eval` (572 games) is mostly jQuery aimed at its elements (`#txtCommandDiv`, `#status`, `#gameBorder`, the compass and the panes), and the most used `JS.` helpers and `request` types (`Hide`, `Show`, `SetInterfaceString`) hide panes and restyle it. **Settled:** QV7 has no classic UI, and games that customise it stay on 6.x, which keeps it. 6.1 already warns about such JavaScript when a game loads, and the author can carry on with the classic UI there. The converter does the same: it says the game should stay on 6.x rather than converting it, as it does for gamebooks. A QV7 game can still have JavaScript of its own: `.js` and `.css` files listed in `qv.json` (`"scripts": ["ui.js"]`, `"styles": ["game.css"]`), which also declares the browser capabilities [the plan](README.md#browser-capabilities) describes, and `JS.f(args)` calls a function in them, written against QV7's player UI rather than the classic page. `JS.eval` isn't in QV7. `request` types that the player UI does have, such as `ClearScreen` and `RequestSave`, become functions.
4. **Resources.** Images, sounds and other files sit in the game folder and go into the `.qvg` package with it. Today `publishfileextensions` decides which go in. **Settled:** every file under the folder goes in except those `qv.json`'s `"ignore"` list names, written like a `.gitignore`. By default it ignores dotfiles and `.qvg` and `.quest` files, so an old build doesn't get packaged inside a new one. `GetFileURL` stays.
5. **`listextend`.** It adds to a list inherited from a type, rather than replacing it, as when Core's `openable` type adds Open and Close to `displayverbs`. **Settled:** that's `+=` in data: `displayverbs += ["Open", "Close"]`. `name: [...]` replaces the inherited list, `name += [...]` extends it, and `name -= [...]` takes entries away, so an object can drop a verb its type gives it (`displayverbs -= ["Take"]`) without copying the whole list. These match what `+=` and `-=` mean in scripts.
6. **Commands in a room or object.** **Settled:** they're placed with `in`, as objects are: `command in kitchen`, then the pattern and script indented as usual. The command is active where it is in 6.x: while the player is in that room, or while that object is in scope.
7. **Counting loops.** **Settled:** `for (i, 1, 10)` becomes `for (i in 1..10)`, with `..` an inclusive range. A step is `for (i in range(1, 10, 2))`.
8. **Attributes by computed name.** About 290 games use `set(obj, name, value)`, or `GetAttribute`, `HasAttribute` or `do` with the name in a variable. **Settled:** `obj[name]` reads an attribute by computed name, `obj[name] = value` sets one, and `obj[name]()` calls a script attribute. That's the same brackets as a dictionary entry, and as `useon[defibrillator] { ... }` in data. With a literal name the converter writes plain access (`GetAttribute(o, "weight")` becomes `o.weight`, `HasAttribute(o, "weight")` becomes `o.weight != null`). A computed write could set anything, so in a game that has one, the "read but never set" check skips any attribute whose name appears as a string literal somewhere in the game, since computed names are nearly always built from literals. Games without computed writes, about 97%, keep the full check. `GetAttributeNames(o)` becomes `o.attributes`.
9. **`on ready`.** It waits for pending UI work before going on. With blocking input there's nothing for it to wait for. **Settled:** the converter drops the wrapper and keeps its body in place. If any case needs it, running the corpus will find it.
10. **Creating elements while playing.** `create`, `CloneObject`, `create exit`, `create timer` and `create turnscript` **Settled:** they become functions that return the new element (`CloneObject(o)`, `CreateExit(...)`, `CreateTimer(...)`). The engine names clones uniquely, as now, the converter keeps the names a game gives what it creates, and everything created is part of the saveable state.
11. **Undo.** Every game has the UNDO command, and 195 call `undo` from scripts. 6.x keeps a change log for each turn (`UndoLogger`: an undo stack and a redo stack, unlimited, and not saved with the game). **Settled:**
    - **The same model: a change log for each turn.** As attributes change and elements are created or destroyed, the interpreter records each change and its old value, and undo plays one turn's changes back in reverse. It costs what a turn changed, not a copy of the world. The redo stack stays, for the editor's live Preview.
    - **A turn runs from a command to the next prompt**, including any blocking `ShowMenu` or `GetInput` in it. Suspended scripts are part of the state, so undoing while a question is waiting cancels it and goes back to the start of the turn.
    - **The undo history is saved with the game, for the last 20 turns**, so a player who loads a save can still undo. The number can be tuned.
    - **The random number state is undone too**, so undoing and typing the same command gives the same result, as in Inform. That keeps walkthroughs and transcript tests deterministic. It's a change from 6.x, where undo can retry a random outcome, so a game can opt out with a `game` setting.
    - **Output isn't undone**: the transcript keeps what was printed and shows the undo, as now.
    - **`undo` becomes `Undo()`.** `start transaction` (3 games) is dropped, and the converter reports it.
12. **Pictures and sounds.** **Settled:** `picture` becomes `ShowPicture(file)`, `play sound` becomes `PlaySound(file, wait: false, loop: false)` with its options passed by name, and `stop sound` becomes `StopSound()`. They produce semantic output (#2398), so the UI decides how a picture is shown, and sound is a browser capability, so a runtime without it can tell the player rather than fail. `insert`, which inserts an HTML file (5 games), is reported by the converter.
13. **Walkthrough steps.** **Settled:** steps stay a list of strings, with the prefixes kept, but `assert:` is a QV7 expression, parsed and checked like any other, instead of a string evaluated when the step runs. `menu:` and `answer:` answer the blocking `ShowMenu` and `GetInput`.

## Questions the draft raised

All of them are settled above (November 2026), several with help from the corpus: names with spaces, unnamed elements, nesting, overriding Core, interface settings, indentation, text commands and escaping, strings inside interpolation, line breaks, unset attributes, and methods or functions.

## Settled by the vertical slice

The vertical slice (`src/qv7/`) plays this draft of Cloak of Darkness, unchanged, from its `.qv` files, and its transcripts match the 6.x game's line for line apart from random choices. It settled these points about the format and Core (November 2026). The grammar and language docs list theirs.

- **`qv.json`'s metadata is readable as attributes of `game`**: `game.title`, `game.author`, `game.version` and the rest, by the names `qv.json` uses. Core's start-up prints the title and author from them.
- **Default types, as in 6.x.** The engine adds Core's `defaultgame` type to `game`, `defaultobject` to every object and room, and `defaultexit` to every exit, after any types the header lists. That's where defaults such as `visible`, `usedefaultprefix`, `article` and the `autodescription_*` settings come from.
- **`exit north` gives the exit the alias `north`.** Core lists its directions (`game.directions`) and the language library gives each its words in `strings patterns` (`north: north | n`), so a command slot of kind `direction` (`{exit: direction}`, as #3004 proposes) matches only those words. That keeps Core's bare-direction command from swallowing every unknown word, as 6.x's direction list does. How directions are translated, and whether `exit nord` in a German game is the same direction, belongs to the parser work in #2852.
- **A command with a slot that doesn't resolve takes no turn**, as in 6.x: "I can't see that." and no turn scripts. An unrecognised command that the game's `unresolvedcommandhandler` handles does take one, which is why Cloak's handler calls `SuppressTurnscripts()`.
- **Core's messages are `strings gametext` entries, and its grammar lines `strings patterns` entries**, as the tutorial draft proposes, in `core/en/`. Only the messages the slice needs are there, without 6.x's `WriteVerb` point of view.

- **Links are text commands.** `{object o}` shows the object's name as a link to its verbs, and `{object o: text}` shows the text. `{command: look}` is a link that sends LOOK, and `{command "x hook": the hook}` sends X HOOK, showing "the hook". They're semantic output, so a player that doesn't show links (or a game with `enablehyperlinks` off) shows the text plain.
- **An inherited list reads as a copy, which becomes the object's own the first time it's changed** (language decision 5), so reading `o.displayverbs` changes nothing, and a save holds only what changed.

Still open:

- **`{br}` and other text commands with no colon and no expression** read as an expression to insert by the rule in [Text](#text), since `{name}` alone is how a variable is inserted. The slice doesn't need one. Either a few commands like `br` are reserved names, or they're written differently (`{br:}`).

## Next

- The second draft, [tutorial-game.md](tutorial-game.md), writes the Quest Viva tutorial game and a small library in this syntax, covering types, verbs, functions with parameters, timers, dictionaries, script dictionaries, a library and an editor definition. Its questions are settled too.
- A sketch of the format's grammar, [grammar.md](grammar.md), turned up four more decisions, now settled. The full grammar is written alongside the vertical slice's parser.
