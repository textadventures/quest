# QV7 command parser: data model and hooks

Status: first draft, with its subset built in the vertical slice (`src/qv7/core/parser.qv`), which answered its open questions (see [Settled by the vertical slice](#settled-by-the-vertical-slice)). Part of the [Quest Viva 7 plan](README.md) (tracking issue #2997). It turns #2852's sketch of a new parser into a design: the data the parser works with, the order it works in, how it scores, the hooks authors use, and how a question is held as state. The parser is part of Core, written in QV7 ([Where it lives](README.md#where-it-lives-core-written-in-qv7)). The vertical slice (`src/qv7/`) is what tests it, starting with the subset at the end of this doc.

EXCEPT (#3002), orders to actors (#2848) and state words (#2851) are designed here so the data model has room for them, but they're built after 7.0, in 7.x ([After 7.0](README.md#after-70)). Adding them then changes no game's format.

## How games use the 6.x parser

Measured over the corpus's 11,423 text adventures (November 2026), in the authors' own code, as in [What the corpus shows](syntax.md#what-the-corpus-shows):

| What | Games | |
|---|---|---|
| A command's own `unresolved` message | 1,021 | |
| `game.multiplecommands` | 748 | Several commands on one line |
| `scopebackdrop` on `game` | 111 | Adds objects to every room's scope |
| `unresolvedcommandhandler` on `game` | 108 | When no command matches |
| `allow_all` on an author's own command | 84 | ALL and lists |
| Overriding a parser function | 73 | `HandleCommand` 42, `ProcessScopeCommand` 21, `UnresolvedCommand` 10, `CompareNames` 4, others 1 to 3 each |
| `changecommandscope` on a command | 19 | |
| A command `scope` | | Mostly `none`, `inventory`, `notheld`, `world` and `room`, and sometimes a named room or object |
| Two or more objects with the same name | 3,317 | Usually in different rooms. How often they're in scope together isn't measured |
| Objects with alt names | | 36,924 of 447,353 objects (8%) |

So the parser's hooks matter to a few hundred games, and overriding its functions to 73. Every hook below has a 6.x feature it replaces, and the 6.x names stay where authors know them.

## The pipeline

For each line the player types:

1. **The input hook.** `game.oninput(text)` can handle the line itself and return `true`. This is what most of the 42 `HandleCommand` overrides do: catching a password, a custom prompt, or input with a format of its own.
2. **An open question.** If the parser asked a question last turn, the line is tried as an answer first ([Questions](#questions)).
3. **Splitting.** With `game.multiplecommands`, the line is split at full stops and THEN, and each part goes through the rest of the pipeline in turn.
4. **Tokenising.** Words, numbers and punctuation, lowercased, using the language library's rules.
5. **Matching.** The tokens are matched against every grammar line of every command in scope, and every match is kept as a [reading](#readings).
6. **Resolving.** Each reading's noun phrases are resolved to candidate objects, using scope and [vocabulary](#vocabulary).
7. **Scoring.** Each reading is scored as a whole, with every slot's candidates ([Scoring](#scoring)).
8. **Choosing.** The best reading is used. If its slots are still ambiguous between objects that aren't [interchangeable](#identical-objects), the parser asks.
9. **Running.** `beforecommand` hooks, then the command's script, once per object for a slot that holds several ([Running a command](#running-a-command)).
10. **Remembering.** The objects used become what IT, THEM, HIM and HER refer to, and the line becomes what AGAIN repeats.

**Steps 4 to 8 are read-only.** The engine enforces it, as [the plan](README.md#where-it-lives-core-written-in-qv7) decided: while the parser matches, resolves and scores, setting an attribute or printing anything is an error. That covers author hooks run during those steps (`disambiguate`, `extendscope`, vocabulary). It's what makes it safe to try every reading, and to record a trace (#3003) without changing what happens.

## Data

The parser's data are plain QV7 values: records, which have fixed fields ([Records](#settled-by-the-vertical-slice)), dictionaries and lists. None of it is saved except the [question](#questions) and the pronoun and AGAIN state, and those are saved as ordinary attributes on `game.pov`.

### Grammar lines

A command's `pattern` is a `p"..."` literal (#3004), parsed when the game loads into parts:

- **words**, with alternatives (`put | place`)
- **optional parts** (`[up]`)
- **slots**: `{name}` is a noun phrase slot, and `{name: kind}` is a slot of another kind: `text`, `number` or `direction`

Grammar lines come from a game's commands, its verbs (a verb's `pattern`, or its name: `verb watch` is `watch {object}`), and the language library's `strings patterns` for Core's commands.

### Readings

```
{
  command: take,                // the command element
  line: 0,                      // which of its grammar lines matched
  actor: null,                  // or an object, for "bob, go north" (#2848)
  slots: {object: nounphrase},  // by slot name
  words: 1,                     // how many of the line's literal words matched
}
```

Matching keeps every way a line can match. A slot followed by a literal word ends at that word, and a slot at the end of a line takes the rest, so `put {object1} in {object2}` against PUT THE BOX IN THE CUPBOARD gives one reading, and against PUT THE BOX IN THE CUPBOARD IN THE KITCHEN gives two. Scoring decides between them.

### Noun phrases

```
{
  words: ["the", "red", "key"],
  determiner: "the",       // "the", "a" or null
  quantity: null,          // a number, "all", or null
  adjectives: ["red"],
  noun: "key",             // or null if every word could be an adjective
  pronoun: null,           // "it", "them", "him", "her"
  plural: false,
  list: [],                // other noun phrases joined by AND, or commas
  except: [],              // noun phrases after EXCEPT or BUT (#3002)
}
```

Which words are determiners, quantities, pronouns and conjunctions comes from the language library. The parser doesn't decide which of the remaining words is the noun until it compares them with objects' vocabulary: a phrase is a list of words, and resolution finds the objects whose vocabulary accounts for all of them.

### Candidates

```
{
  object: red_key,
  match: "noun",       // "name", "noun", "adjectives" or "partial"
  reachable: true,
  rank: 0,             // from disambiguate hooks
}
```

## Vocabulary

Each object has:

- **nouns** and **adjectives**, worked out from its alias by the language library: in English, the last word is the noun and the others are adjectives, so "small gold coin" has the noun `coin` and the adjectives `small` and `gold`
- **a plural**, from the language's plural rules (`coins`), so TAKE COINS and TAKE ALL COINS work
- **alt names**, which match as whole names, as today
- **state words** (#2851), which count as adjectives. A type adds them with a script attribute that returns a list, such as `switchable`'s:

  ```
  statewords() {
    if (this.switchedon) {
      return ["lit", "on"]
    }
    return ["unlit", "off"]
  }
  ```

An author changes any of these with `nouns:`, `adjectives:` and `plural:` when the defaults are wrong. In English that should be rare: 92% of the corpus's objects have no alt names at all, so their alias is all the parser has today. A language with a different word order needs it more, and its library supplies the rule. A word matches if it's equal to a vocabulary word, or if it's at least `game.partialmatchlength` letters (3 by default, #2841) and starts one.

## Scope

A command's `scope` says where the parser looks first for each slot's candidates, as in 6.x: `visible` (the default), `reachable`, `inventory`, `notheld`, `room`, `world` or `none`, or an element whose contents are the scope. It can differ per slot: `scope: {object1: "inventory", object2: "visible"}`, which replaces 6.x's `object1=inventory|object2=visible` string. **It's a preference, not a limit**: if nothing in the command's scope matches, the parser looks at everything visible, as 6.x does. So WEAR CLOAK finds the cloak hanging on the hook although `wear` prefers the inventory, and the command's script decides what to say about it.

**`extendscope(items, command, slot)`** adds to a scope. It replaces both `scopebackdrop` and `changecommandscope`. It's a script attribute on `game`, on rooms, on commands and on objects, and the parser runs each that applies: the game's, the room's and its parents', the command's, then the objects already in scope. The converter turns `scopebackdrop(items)` into `extendscope(items, command, slot)`, and `changecommandscope` the same way.

## Scoring

**Readings are compared factor by factor**, not by adding up a score, so there are no weights to tune. The first factor that differs decides:

1. **Every slot resolves.** A reading whose noun phrases all find at least one candidate beats one with a slot that finds none.
2. **Logical rank**, from `disambiguate` hooks (#2840): each candidate starts at 0, and hooks raise or lower it. A reading's rank is its worst slot's best candidate. That's how TAKE KEY prefers the key you aren't holding and EAT APPLE the edible one.
3. **Match quality.** A whole name or alt name beats nouns and adjectives, which beat adjectives alone, which beat a partial word.
4. **Reach.** Reachable beats only visible.
5. **More literal words.** `put {object1} in {object2}` beats `put {object}` for PUT BOX IN CUPBOARD, because more of the input matched the grammar itself.
6. **Recency.** An object used in the last command beats one that wasn't.
7. **Order.** If everything else is equal, a room's own command beats a global one, and a later command beats an earlier one, as in 6.x.

**`disambiguate(candidates, command, slot, reading)`** is a script attribute on commands and on objects, as #2840 proposes, but it sees the whole reading, so it can rank `object2`'s candidates using `object1`. It changes each candidate's `rank` and nothing else, since it runs read-only. The command's runs first, then each candidate's. A command's logical rules, such as TAKE preferring what you don't hold, are Core's `disambiguate` scripts on its own commands, which a game can change.

Within a slot, the parser keeps the candidates that are best on factors 2 to 6. If one object or one interchangeable group is left, that's the slot's object. If several are left, the reading is ambiguous, and the parser asks.

## Identical objects

Objects are **interchangeable** when they have the same vocabulary and either are clones of the same object (`CloneObject`) or have `interchangeable` set. The parser treats a group of them as one candidate:

- it never asks between members of a group, and picks one it can reach
- quantities work: TAKE TWO COINS takes two, TAKE COINS and TAKE ALL COINS take all of them
- with a plural, a group counts as a match for the plural noun

Listing them together ("five gold coins") belongs to Core's room descriptions and inventory, using the same groups.

## Questions

When the chosen reading is ambiguous, the parser asks "Which do you mean, the red key or the blue key?" (`gametext.WhichDoYouMean(candidates)`), with each candidate's name as a link, and stores the question:

```
game.pov.parserquestion = {
  reading: ...,          // the chosen reading
  slot: "object",
  candidates: [red_key, blue_key],
  input: "take key",
}
```

On the next line:

1. The line is parsed as a noun phrase against just the question's candidates. RED, THE BLUE ONE, BLUE KEY or a clicked link resolves it, and the original reading runs with that object.
2. If it doesn't resolve against them, the question is dropped and the line is parsed as a new command.

The question is an attribute, so the game can be saved while it's open, and undo cancels it like anything else. No script is suspended, and there's no modal menu. That's #2852's point 6, and it removes the 6.x menu callback that #2073 and #2074 come from.

## Running a command

Once a reading is chosen and every slot has its object:

1. **`beforecommand(command, slots)`** hooks run (#2838): on `game`, then `game.pov`, then the room and each parent above it, then the command's objects, indirect before direct (`object2`, `object1`, `object`). The first to call `StopCommand()` ends the command.
2. **The command's script runs**, with each slot as a local (`object`, `text`, `exit`). For a slot that holds several objects, which the command allows with `multiple` (6.x's `allow_all`), the parser runs the object hooks and the script once per object, so one object refusing doesn't stop the rest. `multiple` is true in those runs, as 6.x passes it.
3. **The objects are remembered** for pronouns: IT for the last singular object, THEM for the last plural or list, and HIM and HER by the object's pronoun set ([Words authors see](README.md#words-authors-see)).

An **order to an actor** (BOB, GO NORTH or TELL BOB TO GO NORTH, #2848) is a reading with `actor` set. The parser asks the actor's `ordered(reading)` script, which can carry out the command as the actor, refuse, or say why not. Without one, the actor ignores it (`gametext.ActorIgnoresOrder(actor)`).

## When nothing matches

- **No grammar line matches**: `game.unresolvedcommandhandler(command)` if the game has one, as in 6.x, and otherwise `gametext.UnrecognisedCommand`.
- **A line matches but a slot finds nothing**: the command's `unresolved` message if it has one, as in 6.x, and otherwise `gametext.ObjectNotFound(text)`.
- **OOPS** replaces the word the last failed command didn't recognise, and **AGAIN** (G) repeats the last command. Both are Core commands that read parser state, as `isoops` does today.

## Where today's overrides go

| 6.x override (games) | QV7 |
|---|---|
| `HandleCommand` (42) | `game.oninput(text)`, or `beforecommand` when the override is really about a command |
| `ProcessScopeCommand` (21) | `extendscope`, or a command's `scope` |
| `UnresolvedCommand` (10) | a command's `unresolved`, or `game.unresolvedcommandhandler` |
| `CompareNames` (4), `ResolveName*` (about 10) | vocabulary attributes, `disambiguate` |

Overriding a parser function stays possible (`override function`), as a last resort.

## Languages

The language library supplies everything language-specific, so the parser itself has no English in it:

- the tokeniser's rules, articles, determiners, quantities and number words, pronouns, and the words for AND, EXCEPT and THEN
- how a name splits into nouns and adjectives, and the plural rule
- `strings patterns` for Core's commands, and the parser's messages in `strings gametext`

## The slice's subset

Enough to replace the slice's temporary matcher, and to test the shape of the hooks:

- grammar lines from `p"..."`, with words, alternatives, optional parts and noun-phrase and text slots, kept as readings
- noun phrases with the determiner, adjectives and a noun, and IT
- vocabulary from aliases and alt names, with English's noun-last rule
- `visible` and `inventory` scope, and `extendscope`. Cloak of Darkness's `scopebackdrop` becomes one, changed in the slice's copy of the game and in [syntax.md](syntax.md#gameqv) together, so they keep matching
- scoring factors 1 and 3 to 7, and `disambiguate` for factor 2
- questions as state, tested with a small game that has two keys
- `beforecommand`, the command's `unresolved` message and `unresolvedcommandhandler`
- the read-only mode
- a timing figure: how long a turn takes in Node and in the browser, for Cloak of Darkness and for a larger generated game

Quantities, lists, EXCEPT, interchangeable groups, orders to actors, `multiplecommands`, OOPS and AGAIN come after the slice.

## Settled by the vertical slice

The slice's subset is built in `src/qv7/core/parser.qv` (November 2026), written in QV7, with nothing parser-specific in the engine beyond read-only mode and grammar lines parsed once. The slice's temporary TypeScript matcher is gone. Cloak of Darkness's walkthrough still matches the 6.x engine's transcript byte for byte, and so do the slice's three longer Cloak runs, apart from random choices. A small game with two keys (`src/qv7/examples/two-keys/`) tests asking, answering, ignoring the question with a new command, both kinds of `disambiguate` hook, `beforecommand`, a command's `unresolved` message, IT, saving and loading with a question open, and undo.

### The four open questions

- **Records: yes.** The parser's data are records, a value type with fixed fields, declared as an element: `record Candidate` with each field and its default indented beneath it, as an object's attributes are. Calling the name makes one (`Candidate(object: o, match: 3)`, positional in declaration order, then by name), fields are read and set with a dot (`c.rank += 1`), a field that doesn't exist is an error that names it, and `c is Candidate` tests the type. Like lists and dictionaries, a record stored in an attribute is a copy, and `.copy()` copies one. Dictionaries stay for data keyed by something variable: a reading's `slots` is a dictionary from slot name to a `Slot` record. The deciding reason is the hooks: authors write `c.object` and `c.rank` in `disambiguate`, and a dictionary would make that `c["rank"]`, or need dot access on dictionaries, which clashes with `.count` and the methods. Records also let `qv check` catch a misspelt field once it knows a local's type. See [language.md](language.md#settled-by-the-vertical-slice).
- **"No opinion" is leaving the rank alone.** Ranks are integers starting at 0, and every hook the slice needed only adds or subtracts 1: TAKE preferring what isn't held, DROP what is, and a key preferring the door it fits. A TADS-style split between "logical" and "no objection" hasn't been needed. If one is, it can be a second field on the candidate without changing the hook's signature.
- **Language words are grammar lines in `strings patterns`**: `determiner: p"the | a | an | some"`, `it: p"it"`, `one: p"one"`, and each direction's words (`north: p"north | n"`). The parser reads the words from the lines' alternatives, so a language library writes them the way it writes commands, and there's no second kind of word list. How a name splits into nouns and adjectives is a pair of functions in the language library, `NameNouns(name)` and `NameAdjectives(name)` (in English, the last word and the rest).
- **Speed is fine in QV7**, with no engine functions needed yet. In Node 24 on an Apple M1 Pro (`node src/bench.ts`), a turn takes about 0.3 ms in Cloak of Darkness, about 0.4 ms in a generated game of 100 rooms with 10 objects each and a 20-object backdrop from `extendscope`, and about 2 ms with 200 objects in scope in one room. That's every grammar line matched, every reading resolved and scored, and the hooks run, read-only. In Chromium, in the v2 UI, a Cloak of Darkness turn takes about 1.2 ms, with drawing the output included (`tests/e2e/wasmplayer/qv7-cloak-of-darkness.spec.mjs`). The engine's only parser support is `p"..."` lines parsed once into records of a built-in `GrammarPart` type, `ReadOnly(script)`, and `Run(script, slots)`, which runs a command's script with its slots as an ordinary frame, so the script can still wait for input.

### Other points

- **A command's scope is a preference, not a limit**, as [Scope](#scope) now says. Cloak of Darkness relies on it: WEAR CLOAK works while the cloak hangs on the hook, although `Wear` has `scope: inventory`.
- **Factors 2 to 4 for a reading with a slot that found nothing** count only the slots that did resolve, and a reading where none did is worst. That's what picks `hang {object1} on {object2}` over `hang {object}` for HANG CLOAK ON POSTERS when the posters aren't there, so the message is 6.x's "I can't see that. (posters)". A reading with no noun-phrase slots at all counts as certain.
- **`ObjectNotFound(text)` has a twin**, `ObjectNotFoundIn(text)`, used when the command has more than one object slot, which is how English keeps 6.x's "(posters)".
- **Recency breaks ties without asking**, as factor 6 says: after X RED KEY, TAKE KEY takes the red key. **The parser says what it chose**, before the command's output, when recency or a `disambiguate` hook chose between candidates the words matched equally well, and when IT resolves, as 6.x does: "(the red key)". It's `gametext.PronounResolved(object)`, 6.x's name for it, and a language or game can make it empty. The two-keys walkthrough has all three cases, and examines the door before the questions it wants, so that neither key is IT.
- **Asking takes no turn**, and the answer runs the original reading as that turn. An answer drops a determiner and a trailing ONE (THE BLUE ONE), and so does any noun phrase. If an answer still matches several candidates, the parser asks again between those.
- **Every extent of a slot is tried**, rather than ending a slot at the next literal word. The readings are the same, and it covers a slot followed by an optional part.
- **`|` separates alternatives of a whole grammar line, or of an optional part**, as Cloak of Darkness's lines use it (`wear {object} | put {object} on`), not single words. `put | place {object}` is "put" or "place {object}". Word alternatives inside a line would need grouping, such as `(put | place) {object}`, which the slice hasn't needed.
- **`beforecommand` hooks that call `StopCommand()` stop the command's script, but the turn still passes**, so turn scripts run. IT is set before the hooks run, since the player named the object either way.
- **Read-only mode covers random numbers too**, and reading text with `{once: ...}` in it during parsing doesn't use it up. A hook that sets an attribute, changes a list in one, or prints gets an error naming what it tried, and the game stays playable.
- **The question isn't yet a set of links.** `WhichDoYouMean` lists the names as plain text. The player UI shows links now (`{object o}`), so making each name one is a small change to Core's message.
- **Undo** is built as [gap 11](syntax.md#the-gaps) describes: a change log for each turn, kept for the last 20 turns, saved with the game, with the random number state restored too. UNDO's own turn isn't a turn to undo, and turn scripts don't run for it. 6.x's messages are kept: "Undo: x key" and "Nothing to undo!".
