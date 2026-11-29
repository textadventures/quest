# ASL 700 syntax: the tutorial game

Status: second draft, for discussion. Follows [asl-700-syntax.md](asl-700-syntax.md), which settled the syntax by writing Cloak of Darkness. Part of [asl-700.md](asl-700.md) (tracking issue #2997).

This is the finished game from the Quest Viva tutorial (`site/public/examples/tutorial-game.aslx`), written by hand in ASL 700, plus a small baking library made up for this doc. Between them they cover what Cloak of Darkness didn't:

- types and inheritance
- verbs
- functions with parameters and return values
- a timer and a turn timeout
- dictionaries and script dictionaries
- dialogue pages (#2040)
- names with spaces
- a library with its own `qv.json`
- an editor definition
- a menu that 6.x writes with a callback

The game gains an oven and a recipe card so that it uses the library. Nothing else about it changes.

## Layout

```
tutorial-game/
  qv.json
  game.qv
  lounge.qv
  kitchen.qv
  garden.qv
  commands.qv
  libraries/
    baking/
      qv.json
      baking.qv
      editor.qv
```

## The game

### qv.json

```json
{
  "qv": 700,
  "language": "en",
  "title": "Tutorial Game",
  "id": "7b1f3c2e-5d64-4a8b-9f01-6c2a4e8d9b37",
  "version": "1.0",
  "description": "The finished game from the Quest Viva tutorial: a lounge, a kitchen, a dead man, a bee and a locked back door."
}
```

### game.qv

```
game
  showscore
  feature_asktell

turnscript turn_counter
  enabled
  script {
    player.turns += 1
  }

verb watch
  default: "You can't watch {object.article}."

timer bee_timer
  interval: 20
  enabled: false
  script {
    if (game.pov.parent == kitchen) {
      msg("The bee buzzes past you. Pesky bee.")
    }
  }

function ReviveBob() {
  if (Bob.alive) {
    msg("Bob is already about as alive as he gets.")
  }
  else if (game.pov.parent == lounge) {
    msg("Miraculously, the defibrillator lived up to its promise, and Bob is now alive again. He says his head feels kind of fuzzy.")
    Bob.alive = true
    IncreaseScore(2)
  }
  else {
    msg("It would be remarkable for a defibrillator to work at this range.")
  }
}

room offstage

object bee in offstage
  look: "{random: A fat bee | A fat and determined bee | A bee the size of a small plum}, making its way round the kitchen with no obvious plan."

object cake in offstage
  look: "A slightly lopsided sponge cake. It smells wonderful."
```

### lounge.qv

```
room lounge
  description: """
    This is quite a plain lounge with an old beige
    {object carpet: carpet that has seen better days} and peeling
    {object wallpaper}. {once: You have lived here for six years, and you
    still hate that wallpaper.}
    """

  exit south to kitchen

object player in lounge
  turns: 0
  statusattributes: {turns: "Turns: !"}

object TV in lounge is switchable
  alt: ["television", "telly"]
  look: "The TV is an old model, possibly 20 years old."
  switchedon: false
  switchonmsg: "You switch the TV on. It shows an old western."
  switchoffmsg: "You switch the TV off."
  descriptionwhenon: "It is showing an old western."
  descriptionwhenoff: "It is switched off."

  watch {
    if (this.switchedon) {
      msg("You watch for a few minutes. As your will to live slowly ebbs away, you remember that you've always hated watching westerns.")
    }
    else {
      msg("You watch for a few minutes, thinking that the latest episode of 'Big Brother' is even more boring than usual. You then realise that the TV is in fact switched off.")
    }
  }

object sofa in lounge
  look: "A sagging two-seater in a colour nobody has ever asked for."
  sit {
    msg("There's no time for lounging about now.")
  }

object table in lounge
  look: "A low coffee table with a ring-shaped stain in the middle."

object newspaper in lounge
  look: "Yesterday's paper. The crossword has been started and abandoned."
  take
  takemsg: "You fold the newspaper and place it neatly under your arm."
  read: "You read about a local man who has been banned from every library in the county."

object wallpaper in lounge
  scenery
  look: "The horrible beige wallpaper hangs loosely on the walls."

object carpet in lounge
  scenery
  look: "The carpet was probably beige once. It is hard to be sure."

object Bob in lounge is namedmale
  alive: false
  look: "{either Bob.alive: Bob is sitting up, appearing to feel somewhat under the weather. | Bob is lying on the floor, a lot more still than usual.}"
  feature_usegive

  useon[defibrillator] {
    ReviveBob()
  }

  ask["heart attack cardiac arrest"] {
    if (Bob.alive) {
      msg("\"One moment I was enjoying a cheeseburger, the next everything went dark. Then you showed up.\"")
    }
    else {
      msg("Bob is in no state to answer.")
    }
  }

  speak {
    if (Bob.alive) {
      ShowPage(bob_chat, true, false)
    }
    else {
      msg("Bob says nothing.")
    }
  }

object bob_chat in Bob is dialoguepage
  description: "Bob rubs his chest gingerly. \"What do you want to know?\" he asks."
  options: {
    bob_defib: "Ask about the defibrillator",
    bob_heart: "Ask about his heart attack",
  }

object bob_defib in Bob is dialoguepage
  description: "\"That thing? No idea how it works, but I'm glad you had it handy,\" he says."

object bob_heart in Bob is dialoguepage
  description: "\"One moment I was enjoying a cheeseburger, the next everything went dark. Then you showed up,\" he says."
  options: {bob_chat: "Ask something else"}

object defibrillator in lounge
  look: "A heart defibrillator can magically revive a dead person, if all those hospital dramas are to be believed."
  take
  feature_usegive
  use {
    ReviveBob()
  }
```

### kitchen.qv

```
room kitchen
  hasoven
  description: """
    The kitchen is cold and the stench of the overflowing bin makes you feel
    somewhat faint.{if window.isopen: A cold draught comes in through the open
    window.} The back door is in the south wall.
    """

  exit north to lounge
  exit south to garden as garden_exit
    locked
    lockmessage: "The back door is locked."

object bin in kitchen
  scenery
  look: "You decide not to look too closely."
  smell {
    msg("You lean over the bin and inhale. This was a mistake.")
    SetTurnTimeout(3) {
      msg("You can still taste that bin.")
    }
  }

object oven in kitchen
  scenery
  look: "An elderly gas oven. It still works, mostly."

object cupboard in kitchen is container_closed
  look: "A cupboard above the worktop."
  listchildren
  onopen {
    firsttime {
      IncreaseScore(2)
    }
  }

object flour in cupboard is ingredient
  weight: 500
  look: "A paper bag of plain flour."

object eggs in cupboard is ingredient, plural
  weight: 250
  look: "A box of eggs, weighing {this.weight} grams."

object sugar in cupboard is ingredient
  weight: 1000
  look: "A bag of sugar, gone solid in one corner."

object brass_key in cupboard
  alias: "brass key"
  take
  look: "A small brass key."

object recipe_card in cupboard is recipe
  alias: "recipe card"
  needs: [flour, eggs, sugar]
  makes: cake

object window in kitchen is openable
  look: "A small window over the sink."
  openscript {
    HelperOpenObject(this)
    if (bee.parent == kitchen) {
      msg("You open the window. Nothing much happens this time.")
    }
    else {
      msg("You open the window, and a bee flies into the kitchen.")
      bee.parent = kitchen
      EnableTimer(bee_timer)
    }
  }

object back_door in kitchen
  alias: "back door"
  scenery
  look: "A back door with a small brass lock."
  unlock {
    if (Got(brass_key)) {
      msg("You unlock the back door with the brass key.")
      UnlockExit(garden_exit)
      firsttime {
        IncreaseScore(3)
      }
    }
    else {
      msg("It is locked, and you do not have the key.")
    }
  }
```

### garden.qv

```
room garden
  description: "Fresh air at last. The grass needs cutting, but it is a beautiful afternoon."

  enter {
    IncreaseScore(3)
    msg("You step out into the garden and close the door behind you.")
    msg("")
    msg("{b: You have escaped the house, with {game.score} points out of 10.}")
    finish
  }

  exit north to kitchen
```

### commands.qv

```
command
  pattern: say {text} | shout {text} | yell {text}
  script {
    msg("You say \"{text}\", but nobody replies.")
  }

command
  pattern: sit
  script {
    if (sofa.parent == player.parent) {
      sofa.sit()
    }
    else {
      msg("There's nothing to sit on here.")
    }
  }
```

The tutorial's `weigh` command has moved into the library.

## The library

### libraries/baking/qv.json

```json
{
  "qv": 700,
  "name": "baking",
  "version": "1.0",
  "description": "Ingredients with weights, recipes that need them, and BAKE and WEIGH commands."
}
```

### libraries/baking/baking.qv

```
// Baking needs a room with hasoven set.

type ingredient
  take
  usedefaultprefix: false
  prefix: "some"
  weight: 0

type recipe
  take
  needs: []
  look: "A recipe for {GetDisplayName(this.makes)}. It needs {FormatList(this.needs, ",", "and", "nothing")}."

function MissingIngredients(recipe: object): list {
  return recipe.needs.filter(o => o.parent != player)
}

function TotalWeight(items: list): int {
  total = 0
  for (o in items) {
    total += o.weight ?? 0
  }
  return total
}

function Bake(recipe: object) {
  missing = MissingIngredients(recipe)
  if (not player.parent.hasoven) {
    msg("You need an oven for that.")
  }
  else if (missing.count > 0) {
    msg("You still need {FormatList(missing, ",", "and", "nothing")}.")
  }
  else {
    weight = TotalWeight(recipe.needs)
    for (o in recipe.needs) {
      o.parent = null
    }
    recipe.makes.parent = player
    msg("You mix {weight} grams of ingredients, and some time later you take {GetDisplayName(recipe.makes)} out of the oven.")
  }
}

command
  pattern: weigh {object}
  script {
    if (object.weight == null) {
      msg("You can't weigh that.")
    }
    else {
      msg("It weighs {object.weight} grams.")
    }
  }

command
  pattern: bake [{object}]
  script {
    if (object == null) {
      recipes = ScopeInventory().filter(o => o is recipe)
      if (recipes.count == 0) {
        msg("You don't have a recipe.")
        return
      }
      else if (recipes.count == 1) {
        object = recipes[0]
      }
      else {
        object = ShowMenu("What would you like to bake?", recipes, true)
        if (object == null) {
          return
        }
      }
    }
    if (not (object is recipe)) {
      msg("You don't have a recipe for that.")
    }
    else {
      Bake(object)
    }
  }
```

### libraries/baking/editor.qv

```
feature baking on object
  caption: "Baking: this object is an ingredient or a recipe"

tab baking on object
  caption: "Baking"
  showif: this.feature_baking

control in baking
  kind: types
  caption: "Use in baking as"
  choices: {
    none: "Not used in baking",
    ingredient: "An ingredient",
    recipe: "A recipe",
  }

control in baking
  kind: number
  attribute: weight
  caption: "Weight (grams)"
  minimum: 0
  showif: this is ingredient

control in baking
  kind: objects
  attribute: needs
  caption: "Ingredients needed"
  showif: this is recipe

control in baking
  kind: object
  attribute: makes
  caption: "Makes"
  showif: this is recipe
```

## What the draft decides

These are proposals, as in the first draft.

- **Script dictionaries are written one entry at a time**: `useon[defibrillator] { ... }`, `ask["heart attack cardiac arrest"] { ... }`. Each entry reads like the handler it is, and the attribute is a script dictionary because its entries are scripts. A bare key is a name, as Quest 5's keys are; a key with spaces is a string.
- **A dictionary literal's bare keys are strings**, as in JavaScript: `{turns: "Turns: !"}`, `{bob_defib: "Ask about the defibrillator"}`. Dialogue page options and status attributes are keyed by name today, so this is what they already store.
- **A text command that takes an expression doesn't need text**: `{object wallpaper}` is a link with the default text, and `{object carpet: carpet that has seen better days}` is a link with its own. A name followed by a space and an expression is a command with or without a colon, since it can't be an expression.
- **`is` tests inheritance in expressions**, as it does in element headers: `o is recipe`, `not (object is recipe)`. It replaces `DoesInherit(o, "recipe")`.
- **A command slot can be optional**: `bake [{object}]`, and the slot is null when the player leaves it out.
- **A blocking `ShowMenu` returns the choice**, and accepts a list of objects, returning the object chosen or null if the player cancels. 6.x writes this with a callback (see below).
- **A function can declare its parameters' and return value's types**: `function TotalWeight(items: list): int`. Both are optional, as in the first draft.
- **`return` with no value ends a script early**, in commands as well as functions.
- **Exits can be named** for scripts that refer to them: `exit south to garden as garden_exit`.
- **`feature_*` flags that a type implies are dropped.** `TV` is a `switchable`, so `feature_switchable` would say nothing new; the same goes for `feature_container` on the cupboard and window. Flags that turn on a part of the editor no type implies stay: `feature_usegive`, `feature_asktell`.
- **A library is plain `.qv` files**, like a game, with a `qv.json` of its own (see [Libraries](asl-700-syntax.md#libraries)). Its elements count as library elements, like Core's: a game that redefines one needs `override`.
- **The editor definition is three kinds of element**: `feature NAME on KIND` adds a checkbox to an editor's Features tab, `tab NAME on KIND` adds a tab, and `control in TAB` adds a control to a tab, in the order they're written. This is the `editor` element [asl-700.md](asl-700.md#7-editor) describes, split so nothing nests more than one level. `showif` is an expression, the way `onlydisplayif` is today. `kind: types` is today's `dropdowntypes`: choosing an entry sets which of those types the object inherits.

## What a converter would do differently

- The game's own names with spaces get underscores (`brass key` becomes `brass_key`), with an alias added where the object had none. `revive bob` would become `revive_bob`, not `ReviveBob`.
- Command names (`say command`, `weigh command`) are dropped, since nothing refers to them. The exit's name, `garden exit`, is kept as `garden_exit` because `UnlockExit` uses it.
- `GetBoolean(Bob, "alive")` becomes `Bob.alive`, `HasAttribute(object, "weight")` becomes `object.weight != null`, and `do (sofa, "sit")` becomes `sofa.sit()`.
- The eggs' `look` is a script in the original (`msg ("A box of eggs, weighing " + eggs.weight + " grams.")`). The converter would keep it as a script and only change the concatenation to interpolation. Writing it as text is a hand edit.
- `&lt;b&gt;...&lt;/b&gt;` in the ending becomes `{b: ...}`.
- `simplestringdictionary` values (`bob_defib = Ask about the defibrillator;bob_heart = ...`) become dictionary literals.
- `MoveObject (bee, kitchen)` can stay a function call. The draft writes `bee.parent = kitchen`, which Cloak of Darkness also uses.

**The library's `bake` command is where the converter does the most work.** In 6.x, written with the callback form most of the corpus uses, it would be:

```
recipes = NewObjectList()
foreach (o, ScopeInventory()) {
  if (DoesInherit(o, "recipe")) {
    list add (recipes, o)
  }
}
ShowMenu ("What would you like to bake?", recipes, true) {
  if (not result = null) {
    Bake (GetObject(result))
  }
}
```

The callback can't see the command's local variables, and anything after `ShowMenu` runs before the player answers. The converter turns it into the blocking form by moving the callback's body after the call, with `result` as the returned value. That's only safe when nothing follows `ShowMenu` in the same block, which is the usual case. Anything else is reported for the author to rewrite. 25% of the corpus's text adventures use one of these callbacks, so this rule needs testing against them.

## Questions the draft raises

- **Trailing script blocks.** `SetTurnTimeout(3) { ... }` keeps 6.x's form: a script block after a call's arguments, as Swift and Kotlin write trailing closures. It's the same thing as `SetTurnTimeout(3, () => { ... })`. Should the language have this shorthand, and for which functions? A pending timeout holds a script that has to survive a save, which the interpreter's saveable state has to cover.
- **Slot kinds.** `{object}` is an object and `{text}` is text because of today's rule: a slot whose name starts with `object` is an object. #3004 could make the kind explicit instead (`{recipe: object}`), which would also let a slot be named for what it holds.
- **Arguments by name.** `ShowPage(bob_chat, true, false)` doesn't say what `true` and `false` mean. With optional parameters (#2671), `ShowPage(bob_chat, allowcancel: true)` would.
- **The editor definition against Core's.** The library's tab is simple. `src/Engine/Core/CoreEditor*.aslx` has dozens of control kinds, multi-field controls and controls shown by type. Converting a few of the larger tabs would check whether three element kinds are enough.
- **What a library adds to a room.** The `hasoven` flag on the kitchen comes from the library but is set on a game's room, with nothing to say it belongs to the library. That's fine for a flag. A library with many such attributes might want a type for them (`room kitchen is bakery`).
