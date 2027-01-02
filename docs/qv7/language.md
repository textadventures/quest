# QV7 language: a sketch

Status: sketch, being tested by the vertical slice's interpreter (`src/qv7/src/runtime/`). Its nine decisions are settled (November 2026), and so are the points the slice settled (see [Settled by the vertical slice](#settled-by-the-vertical-slice)). Part of the [Quest Viva 7 plan](README.md) (tracking issue #2997). The format's grammar is in [grammar.md](grammar.md), which leaves expressions and statements to this doc. Like the grammar sketch, this one is written to find what the drafts take for granted, not to be the full spec. That's written alongside the vertical slice's interpreter.

## Values

| Type | Literals | Notes |
|---|---|---|
| `boolean` | `true`, `false` | |
| `int` | `42`, `-1` | |
| `decimal` | `2.5` | |
| `string` | `"..."`, `"""..."""`, `r"..."` | Interpolation and text commands: [Text](syntax.md#text). Text from a text effect (`{i: ...}`) is still a string, with styles that only the output sees |
| `pattern` | `p"take {object} \| get {object}"` | A grammar line (#3004), read by the command parser |
| `list` | `[a, b]` | |
| `dictionary` | `{key: value}` | Keys are strings |
| `record` | `Candidate(object: o, rank: 1)` | Fixed fields, declared by a `record` element. Read and set with a dot |
| `object` | an element's name | Any element: object, room, exit, command, timer |
| `script` | `(a, b) => expr`, `(a) => { ... }`, a trailing block | Script attributes and lambdas |
| `null` | `null` | An unset attribute reads as `null` |

Types are written in parameters and return values (`items: list`, `: int`) and are optional. A declared type is checked at the call and the return, and by `qv check` where it can tell statically.

## Operators

From loosest to tightest:

| Operators | |
|---|---|
| `or` | |
| `and` | |
| `not` | Looser than comparison, as in 6.x: `not object is recipe` means `not (object is recipe)` |
| `==` `!=` `<` `<=` `>` `>=` `is` | |
| `??` | |
| `..` | Inclusive range |
| `+` `-` | `+` also joins strings |
| `*` `/` `%` | |
| unary `-` | |
| `.` `?.` `[]` `()` | Attribute, safe attribute, index, call |

`and` and `or` short-circuit, as now.

## Statements

Assignment (`=`, `+=`, `-=`), a call, `if` / `else if` / `else`, `switch` / `case` / `default`, `for (x in ...)`, `while`, `firsttime` / `otherwise`, `return`, `finish`, and `error(...)`. Blocks are braces. A trailing block after a call is its last argument ([tutorial game](tutorial-game.md#what-the-draft-decides)).

## The decisions it forces

Writing this down turned up nine places where the drafts were silent or 6.x behaviour had to be chosen again. All nine are settled.

### 1. Saves across game versions

*Built in the vertical slice: see [the plan](README.md#saveable-state) for the save file and how it applies this decision.*

**This is the biggest one.** A 6.x save file holds a copy of the whole game, code included: saving even rewrites `firsttime` blocks to drop the branch that has run (`FirstTimeScript.Save`). So a save keeps working however the author changes the game later. QV7 saves state as data, with suspended scripts as frames that point into the game's code. If the author publishes version 1.1, a save from 1.0 points into code that may have changed.

**Settled:** a save records which game version it came from. A save made at the prompt, with no script suspended, which is the usual case, loads into a newer version by name. Elements and attributes are matched by name, ones the new version adds take their defaults, and ones it removes are dropped. A save made while a script is suspended (a question waiting) loads only into the same version, and the player is told why. `firsttime` remembers its state by a stable key, the element, attribute and which `firsttime` it is within that script, rather than by its position in the code, so ordinary edits don't reset it. The engine can also offer the author a `qv check` warning when a new version removes or renames something older saves rely on. A save could instead include the code of any suspended scripts, as a 6.x save includes the whole game, so that those saves load into new versions too. That's left out to start with, since a save made mid-question is rare, and can be added if players need it.

### 2. Integer division

`5 / 2` is `2` in 6.x, as in C#, which `tests/EngineTests/ExpressionTests.cs` checks. JavaScript and Python give `2.5`.

**Settled:** keep 6.x's rule. Two integers divide to an integer, and if either side is a decimal the result is a decimal. The alternative, `/` always giving a decimal with `div` for whole numbers, was rejected because the converter would have to rewrite every `/` it couldn't prove was a decimal. Games count things (score, money, turns) far more than they measure them, the converter needs no rewrite, and it's what Quest authors already expect. `int` is exact up to 2⁵³, which a TypeScript engine can do with plain numbers. Going beyond it is an error, not a silent loss of precision.

### 3. What a condition accepts

**Settled:** `if`, `while`, `not`, `and` and `or` accept `true`, `false` or `null` (which counts as false, as decided for unset attributes). Anything else is an error that names what it got, rather than JavaScript's rules where `""`, `0` and `[]` count as false. That keeps the null rule from growing into a whole set of surprises.

### 4. Equality and comparison

**Settled:**
- `==` compares numbers by value (`2 == 2.0`), strings exactly and case-sensitively, objects by identity, and lists and dictionaries by their contents. Values of different types are simply unequal (`"2" == 2` is false), with no conversion.
- `<` and the other orderings work on two numbers or two strings. Anything else is an error.
- **Strings are ordered by the game's language, not the player's machine.** 6.x sorts and compares strings with .NET's current culture: `CLAUDE.md` notes that invariant globalization was rejected because it changed `StringListSort` order and string `<`. That means the order can depend on where the game runs. In QV7 it uses the collation for the language in `qv.json`, so every player and every runtime sorts the same way.
- `+` with a string on either side joins them, converting the other side to text, as now.

### 5. Lists and dictionaries: sharing and copying

In 6.x a list is shared by reference, and a list inherited from a type is locked: changing it raises "Clone it before attempting to modify".

**Settled:**
- **A list or dictionary stored in an attribute belongs to that attribute.** Storing it in another attribute stores a copy. Local variables hold references, so `items.add(o)` changes the list a local refers to, as the drafts assume. Putting a list, dictionary or record into an attribute's list stores a copy too.
- **An inherited list is copied on first change**, so `this.displayverbs.add("Read")` gives the object its own copy rather than an error.
- The result is that no two attributes ever share a list. A save then never has to record shared structure, and changing one object's list can't change another's.

### 6. Variables, scope and closures

**Settled:**
- Assigning to a new name creates a local for the whole script or function, as in 6.x. There's no declaration keyword.
- A lambda or trailing block can read the locals around it. It **captures their values when it's created**, and can't assign to them. That's what lets a pending `SetTimeout` block be saved: its captured values are plain data, not a link to a stack frame that's gone.
- `this` is the element whose script is running. A lambda takes `this` from where it's written. A deferred value's `this` is the element it's on, or in an editor definition, the element being edited.

### 7. The order of elements

`AllObjects()`, scope, the parser's candidates and lists of what's in a room all come out in some order. With one `.aslx` file that's file order. With a folder of `.qv` files it isn't defined.

**Settled:** files are read in path order (comparing code points, so it doesn't depend on the machine either), and elements in file order within each. Libraries come before the game, in path order too. Moving an element to another file can then change the order, which is worth noting in the editor, and which the corpus transcript tests would show if it mattered.

What's in a room or container is listed in that order until something moves. As in 6.x, an object that changes parent goes to the end of its new parent's list, so a dropped object is listed last. The order is saved and undone like everything else.

### 8. Strings

**Settled:** strings are Unicode, and lengths, indexes and `substring` count code points, not UTF-16 units, so an accented letter or an emoji counts as one, whatever the runtime. Dictionary keys are strings, and iterating a dictionary goes in the order its keys were added, so output never depends on hash order.

### 9. Errors

**Settled:** an error, raised by the engine or by `error(...)`, stops the script running for the current turn, reports the file, line and message, and leaves the game playable, as 6.x mostly does. Changes the script made before the error stay made. The undo log could roll the turn back instead, but output already printed can't be taken back, so that's left out unless it proves useful. There's no `try` / `catch`. Catching errors would mean saving partly unwound frames, and 6.x has no `try` either, so the converter never needs one.

## Settled by the vertical slice

Building the interpreter for Cloak of Darkness settled these (November 2026). The first is the design decision in [the plan](README.md#saveable-state), now built; the rest are what the sketch was silent on.

- **Scripts compile to instructions, and the interpreter keeps its own frames.** A frame is the chunk of code (named by its element and attribute, such as `cloak.changedparent`, so a save can refer to it), the instruction it's at, its local slots, its operand stack and `this`. A call pushes a frame and never recurses in the host. A turn is frames too: the host runs a command's script with Core's `EndTurn` waiting beneath it. So a script suspended by `GetInput()` inside a function a command called is three frames of plain data, which the slice writes out as JSON and resumes in a fresh engine (`test/language.test.ts`).
- **A script called back by the standard library can't suspend.** `list.filter(o => ...)`, `list.map` and `ReadOnly(...)` run their script to completion before returning. Waiting for input inside one is an error that says so. Everything else, attribute text and deferred values included, runs as ordinary frames, and so does a command's script, which Core's parser runs with `Run(script, slots)`.
- **Records** are values with fixed fields, for data with a known shape, such as the parser's readings and candidates. `record Candidate`, with its fields and their defaults indented beneath, declares the type, and calling `Candidate(...)` makes one, with fields given in order and then by name. A field that doesn't exist is an error, whether read, set or given. They compare by contents, copy into attributes as lists and dictionaries do, and `r is Candidate` tests the type. Dictionaries stay for keys that vary. See [parser.md](parser.md#the-four-open-questions) for why.
- **Read-only mode.** While `ReadOnly(script)` runs, setting an attribute, changing a list, dictionary or record that belongs to one, printing and choosing at random are errors that name what was tried. Core's parser runs its matching, resolving and scoring this way, so the hooks it calls can't change anything either. Lists and records the script makes for itself can be changed freely.
- **Undo is a change log**, as gap 11 describes: every attribute set and every in-place change to a list, dictionary or record that belongs to an attribute is logged with its old value, so undo costs what a turn changed.
- **There's no `break` or `continue`.** The parser, the largest piece of QV7 so far, didn't need them: an early `return` from a small function did each job.
- **Reading an attribute** gives its value, except that text with `{}` in it and a deferred value with no parameters run each time they're read, and a script, or a deferred value with parameters, reads as a script value to call (`d = room.description`, then `d()`). A reference to a strings entry (`article: gametext.NeutralArticle`) reads as the entry does. `TypeOf(x)` tells them apart, returning one of the type names in [Values](#values).
- **Reading a local before it's assigned is an error**, naming it. Locals hold references, attributes hold copies (decision 5), and an inherited list or dictionary is copied the first time the element reads it.
- **A lambda that assigns to a name it captured is a load error** (decision 6), since the assignment would only change its own copy.
- **Calls are strict, the engine's are lenient.** A script calling a script with too many or too few arguments is an error. When the engine calls one (a command with its slots, `changedparent` with the old value, `unresolvedcommandhandler` with the input), missing arguments are null and extra ones are dropped, so a script declares only the parameters it uses (`changedparent { ... }`).
- **Every global name is checked when the game loads**: elements, functions and the standard library share one namespace, and an unknown name is a load error with its file, line and column, not a runtime surprise. The exception is the [names of Core's commands and verbs](#names-of-commands-and-verbs).
- **`null` in text is an error**, as other string operations on null are. An element in text shows its `alias`, or its name if it has none.
- **`..` makes a list**, so `for (i in 0..count - 1)` with a count of 0 does nothing. A `for` over a dictionary goes through its keys, in the order they were added.
- **Lists and dictionaries have `.count`, and strings `.length`** (in code points, decision 8). The draft uses `worn.count`. One name for both would be tidier, and is for the standard library to settle.

## Null, and checks that need no annotations

Status: settled, January 2027. Not built yet.

6.x's #3284 is the reason to look at this now. A null got into a typed list, and nothing complained until the game was saved, when the save failed. QV7 can't have that exact bug, because its values are plain data with no typed collections. But the cause is still here: null can turn up anywhere, and it means several different things.

### Keep null, with one meaning

QV7 could do without null, with an option type or by making every attribute have a value. It shouldn't. The slice's Core uses null about 55 times, and nearly all of those are plain questions about something that may not be there: `o.alias ?? o.name`, `exit.to == null`, `room.enter != null`, `best = null` before a search. A game does need to say "no weapon held" and "this room has no enter script", and authors already understand that. An option type would make them learn a new idea to say the same thing.

What goes wrong is that null can mean any of these:

- an attribute that isn't set
- a hole in a list, or a dictionary value
- a dictionary key that isn't there
- the result of a function that returned nothing
- a mistake somewhere earlier

**Settled: null means "there's nothing here", and it's something a script reads, not something it stores.** These rules follow from that.

1. **A list can't hold null.** `items.add(null)`, `[a, null]` and a `map` whose script gives null are errors at that line, which name what was tried. A `for` loop then never meets a hole, and the mistake shows up where it was made, not at a later turn or a save. To leave things out of a `map`, use `filter` first.
2. **A dictionary can't hold null either, and setting a key to null removes the key.** `d[key]` is already null when the key is missing. With this rule that's the only time it's null, so `d[key] ?? fallback` and `d[key] == null` mean exactly "no such key".
3. **An unset attribute and an attribute set to null are the same thing.** No script can tell them apart: `o.x == null` is true for both, `o.attributes` lists neither, and `changedx` runs when an attribute goes to null as for any other change. Setting an attribute to null when the object's type has a value for it hides the type's value, so `o.x = null` always leaves `o.x` reading as null. That's the one place the engine keeps a marker, and a save records it as "removed", not as a value.
4. **A function that returns nothing has no result to use.** Calling one where a value is needed (`x = Shout()`) is a load error if the function has no `return` with a value anywhere, which the loader can see. A function that returns a value on some paths and falls off the end on others is a `qv check` warning. `return null` stays, for a function whose answer can be "nothing", as the parser's searches do.
5. **A declared type doesn't accept null unless it says so.** `target: object` is an error at the call if it's given null. `target: object?` accepts it. The same goes for return types. `qv check` follows a test for null, so inside `if (target != null) { ... }` a `target: object?` counts as an `object`.

Record fields are the exception to "not stored". A record's fields are declared, and several of the parser's start as null (`command: null`, `object: null`, `value: null`), meaning "not filled in yet". A record field can hold null. If records get typed fields, those are written `object: object?`.

What stays as it is:

- null counts as false in a condition (decision 3)
- arithmetic, string operations and a method call on null are errors that name the attribute ([syntax.md](syntax.md#scripts))
- null in text is an error
- `?.` and `??`
- an argument the engine leaves out is null, and reading a local before it's assigned is an error

Null as false is safe only because of the check that's already settled: the editor and `qv check` warn about an attribute that's read somewhere and set nowhere ([syntax.md](syntax.md#scripts)). That stays a warning, not a load error, because a game with computed attribute names (`o[name] = value`) can't be checked completely.

For the converter, rule 1 is the one to watch. A 6.x game that adds null to a list on purpose is rare, and since #3284 it saves and loads. The converter can't tell statically, so the corpus transcript tests are what would show it.

### Checks from what the game already says

Optional type hints help authors who write them. Most authors won't. These checks need no annotations, because the game's own data says what's expected. All are `qv check` and editor warnings, not errors.

- **An attribute's type comes from what it's given.** `health: 10` on the player makes `health` an int. A script that sets `player.health = "low"`, or tests `player.health == "low"`, gets a warning. An attribute that's given two types on purpose (a `look` that's a string on one object and a script on another) is left alone: the check only speaks when every other use agrees.
- **A string compared with an attribute should be one the attribute can have.** The parser's `ParseResult.kind` is `"run"`, `"ambiguous"`, `"unresolved"` or `"none"`, and today only a comment says so. If every value given to an attribute is a string literal, comparing it with a literal that's never given to it (`door.state == "opne"`) is a warning. This is the same idea as the read-but-never-set check, for values rather than names. An `enum` would do the job more strictly, but it's a new kind of element for authors to learn, so it waits to see whether the warning is enough.
- **A local that's assigned and never read.** There's no declaration keyword (decision 6), so `cuont = count + 1` quietly makes a new local. Reading a local that was never assigned is already an error. This is the other half.
- **A misspelt record field**, once `qv check` knows a local's type, which [parser.md](parser.md#the-four-open-questions) already expects.

### Library names: private functions, not namespaces

Elements, functions and the standard library share one namespace. Two libraries that define the same name are a load error, which is loud, but neither author can fix it without editing a library. A namespace for each library (`Clothing.Wear(o)`) is the usual answer.

**Settled: QV7 doesn't get namespaces in 7.0.** Private functions (#3102) remove most of the need. The names that clash in practice are helpers: #3102 found four corpus games with their own `RunCommand`, which a Core helper of that name would have met. A library's public names are few and chosen with care. The corpus also shows libraries are few and small: the most shared one is in about 65 of 11,423 text adventures ([syntax.md](syntax.md#what-the-corpus-shows)).

This settles one of #3102's questions. **The unit of privacy is the library**: Core, the language library, or one library folder (the folder with its own `qv.json`, under `libraries/`). It isn't the file. Core is several files that call each other's helpers, and the library is the unit a namespace would use if QV7 ever needs one, so nothing is lost by waiting. A game's own files are one unit too, so a game can have private functions, though it has less reason to.

It also bears on #3102's question about overriding. `override` works on public names only. A private function can't be replaced, so Core's public functions are its override points, and making a helper public is a decision to support it.

What private functions don't solve is a name Core adds in 7.x that a game already uses. That needs its own rule ([After 7.0](README.md#after-70)).

### Running an inherited script

In 6.x an object can only replace a script it inherits, so changing a type's script for one object means copying all of it and editing the copy. An author on Discord hit this with `beforecommand` on an NPC type.

**Settled (January 2027, not built yet): `super(...)` runs the version of the script that this one replaces.**

```
object Bob in lounge is guard
  beforecommand(command, slots) {
    msg("Bob looks up.")
    super(command, slots)
  }
```

- **It's always the same script**, so there's no name to repeat or get wrong.
- **`this` is still the object**, not the kind that the inherited script is written on.
- **The next version is the one the object would have without this one**, so a kind's script can call `super(...)` too, and an object with several kinds goes through them in the order it lists them.
- **In an `override function` or `override command`, it runs the version that was overridden**, Core's or a library's. An override can then add to Core without copying it.

To decide when it's built: what `super(...)` does when there's nothing to run. An object that doesn't have another version can't always be seen when the game loads, since it depends on which other kinds it has.

### Names of commands and verbs

**Settled (January 2027):** a Core command or verb clashes only with a game's command or verb of the same name, which needs `override`. Any other element can use the name. A game's object called `look` loads, and in the game's scripts `look` means the object, while Core's own scripts still get Core's command. A library's commands and verbs work the same way. Within one game or library, a name is still used only once, whatever the kinds.

A save knows a command as `command look` and an object as `look`, so it still loads into a newer version that adds an object with a command's name.

A command that adds a form to one of Core's needs a name of its own, or none. The two-keys example's `unlock {object1} with {object2}` is `unlockwith`, since `override command unlock` would replace Core's UNLOCK.

In a rough count of the 21,704 corpus games, about 2% have an object with exactly the name of a Core command or verb, and commands such as `wait`, `sleep`, `help` and `look` account for more of them than verbs do. Scripts rarely need to refer to a command, so the plain name is worth more to the game.

### Not proposed

- **An option type, or no null at all**, for the reasons above.
- **`try` / `catch`.** Decision 9 stands.
- **Destructuring and constants.** They add ideas without removing a kind of mistake. Records already give names to the parts of a value, and the unread-local warning covers the mistake a constant would guard against.

## Naming conventions

The drafts follow three conventions, which the standard library keeps:
- **Statements and keywords are lowercase**: `if`, `firsttime`, `finish`.
- **Functions are PascalCase**, as Quest's always have been: `MoveObject`, `GetDisplayName`, `ShowMenu`.
- **Methods are camelCase**, as in JavaScript: `items.add`, `name.startsWith`, `list.filter`. The difference is deliberate: a method belongs to the value before the dot, and a function to the game.

## Not covered here

- The standard library itself: which functions and methods exist. It follows from porting Core and from the decisions above, so it's written then.
- The interpreter's design (frames, suspension), which is in [the plan](README.md#3-interpreter).
- Command grammar lines (#3004) and text commands (#2398).
