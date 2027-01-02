# QV7 syntax: the tutorial game

Status: settled (November 2026). The game is in `src/qv7/examples/tutorial-game/`, and this doc quotes its files exactly (a test checks that they match). It plays as the original does on 6.x, which a test checks step by step (`test/tutorial.test.ts`, January 2027). Follows [syntax.md](syntax.md), which settled the syntax by writing Cloak of Darkness. Part of the [Quest Viva 7 plan](README.md) (tracking issue #2997).

This is the finished game from the Quest Viva tutorial (`site/public/examples/tutorial-game.aslx`), written by hand in QV7, plus a small baking library made up for this doc. Between them they cover what Cloak of Darkness didn't:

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
  showtitle: false
  showscore
  feature_asktell

turnscript turn_counter
  enabled
  script {
    player.turns += 1
  }

verb watch
  default(object): "You can't watch {object.article}."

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
      ShowPage(bob_chat, allowcancel: true, runturnscripts: false)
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
    somewhat faint. {if window.isopen: A cold draught comes in through the open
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
  pattern: p"say {text: text} | shout {text: text} | yell {text: text}"
  script {
    msg("You say \"{text}\", but nobody replies.")
  }

command
  pattern: p"sit"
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
  pattern: p"weigh {object}"
  script {
    if (object.weight == null) {
      msg("You can't weigh that.")
    }
    else {
      msg("It weighs {object.weight} grams.")
    }
  }

command
  pattern: p"bake [{object}]"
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

feature baking on game
  caption: "Baking: ingredients, recipes and ovens"

tab baking on object
  caption: "Baking"
  showif(): this.feature_baking

control in baking
  kind: types
  caption: "Use in baking as"
  choices: {
    "*": "Not used in baking",
    ingredient: "An ingredient",
    recipe: "A recipe",
  }

control in room
  kind: checkbox
  attribute: hasoven
  caption: "Has an oven for baking"
  showif(): game.feature_baking

control in baking
  kind: number
  attribute: weight
  caption: "Weight (grams)"
  minimum: 0
  showif(): this is ingredient

control in baking
  kind: objects
  attribute: needs
  caption: "Ingredients needed"
  showif(): this is recipe

control in baking
  kind: object
  attribute: makes
  caption: "Makes"
  showif(): this is recipe
```

## What the draft decides

These started as proposals, as in the first draft, and are settled now (November 2026).

- **Script dictionaries are written one entry at a time**: `useon[defibrillator] { ... }`, `ask["heart attack cardiac arrest"] { ... }`. Each entry reads like the handler it is, and the attribute is a script dictionary because its entries are scripts. A bare key is a name, as Quest 5's keys are; a key with spaces is a string.
- **A dictionary literal's bare keys are strings**, as in JavaScript: `{turns: "Turns: !"}`, `{bob_defib: "Ask about the defibrillator"}`. Dialogue page options and status attributes are keyed by name today, so this is what they already store.
- **A text command that takes an expression doesn't need text**: `{object wallpaper}` is a link with the default text, and `{object carpet: carpet that has seen better days}` is a link with its own. A name followed by a space and an expression is a command with or without a colon, since it can't be an expression.
- **`is` tests inheritance in expressions**, as it does in element headers: `o is recipe`, `not (object is recipe)`. It replaces `DoesInherit(o, "recipe")`.
- **A command slot can be optional**: `bake [{object}]`, and the slot is null when the player leaves it out.
- **A blocking `ShowMenu` returns the choice**, and accepts a list of objects, returning the object chosen or null if the player cancels. 6.x writes this with a callback (see below).
- **A function can declare its parameters' and return value's types**: `function TotalWeight(items: list): int`. Both are optional, as in the first draft.
- **`return` with no value ends a script early**, in commands as well as functions.
- **A script block after a call is shorthand for a script argument**: `SetTurnTimeout(3) { ... }` means `SetTurnTimeout(3, () => { ... })`, for any function whose last parameter is a script. 1,614 of the corpus's text adventures use `SetTimeout` this way. Unlike a 6.x callback, the block can use the local variables around it. A pending timeout is saved with the game, along with the values it captured. The input functions don't need this, since they block.
- **Slots have kinds**, as #3004 proposes: `{object}` is an object, and other kinds are declared: `{text: text}`, `{n: number}`, `{way: direction}`. Object is the default because most commands take objects, and today's rule (a slot is an object if its name starts with `object`) would make `{recipe}` a text slot by surprise. The converter turns `#text#` into `{text: text}`.
- **Arguments can be passed by name**, after any positional ones: `ShowPage(bob_chat, allowcancel: true, runturnscripts: false)`. With optional parameters (#2671), any parameter with a default can be left out. `name: value` matches attributes, and doesn't clash with the text command rule, since `{ShowPage(...)}` is a name followed by `(`.
- **A library says which attributes it adds to other elements through its editor definition**, not through a separate mechanism. The baking library's `hasoven` checkbox on the room editor is that declaration, and it also tells the "read but never set" check that the attribute is expected. A library that adds several attributes or some behaviour to rooms provides a type instead (`room kitchen is bakery`).
- **Exits can be named** for scripts that refer to them: `exit south to garden as garden_exit`.
- **`feature_*` flags that a type implies are dropped.** `TV` is a `switchable`, so `feature_switchable` would say nothing new; the same goes for `feature_container` on the cupboard and window. Flags that turn on a part of the editor no type implies stay: `feature_usegive`, `feature_asktell`.
- **A library is plain `.qv` files**, like a game, with a `qv.json` of its own (see [Libraries](syntax.md#libraries)). Its elements count as library elements, like Core's: a game that redefines one needs `override`.
- **The editor definition is four kinds of element**: `feature NAME on KIND` adds a checkbox to an editor's Features tab, `tab NAME on KIND` adds a tab, `statement NAME` defines how the visual script editor shows a function or statement, and `control in NAME` adds a control to a tab or statement, in the order they're written. The fourth kind came from converting Core's own definitions (see [Core's editor definitions](#cores-editor-definitions)). This is the `editor` element [the plan](README.md#7-editor) describes, split so nothing nests more than one level. `showif()` is a deferred value ([grammar](grammar.md#1-what-an-attribute-value-can-be)), an expression evaluated each time the editor draws the tab, with `this` the element being edited, the way `onlydisplayif` is today. `kind: types` is today's `dropdowntypes`: choosing an entry sets which of those types the object inherits. Core's tabs have names too, so `control in room` adds a control to the end of Core's Room tab, and `feature baking on game` adds the checkbox to the game's Features tab, so a game opts into the library's room setting as it does for objects.

## What a converter would do differently

- The game's own names with spaces get underscores (`brass key` becomes `brass_key`), with an alias added where the object had none. `revive bob` would become `revive_bob`, not `ReviveBob`.
- Command names (`say command`, `weigh command`) are dropped, since nothing refers to them. The exit's name, `garden exit`, is kept as `garden_exit` because `UnlockExit` uses it.
- `GetBoolean(Bob, "alive")` becomes `Bob.alive`, `HasAttribute(object, "weight")` becomes `object.weight != null`, and `do (sofa, "sit")` becomes `sofa.sit()`.
- The eggs' `look` is a script in the original (`msg ("A box of eggs, weighing " + eggs.weight + " grams.")`). The converter would keep it as a script and only change the concatenation to interpolation. Writing it as text is a hand edit.
- `&lt;b&gt;...&lt;/b&gt;` in the ending becomes `{b: ...}`.
- `simplestringdictionary` values (`bob_defib = Ask about the defibrillator;bob_heart = ...`) become dictionary literals.
- A space at the start of a text command's text moves outside the braces: `faint.{if window.isopen: A cold draught...}` becomes `faint. {if window.isopen: A cold draught...}`, since QV7 doesn't count the space after the colon as text. When the text isn't shown, that leaves two spaces together, which show as one.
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

## Core's editor definitions

To check the three editor element kinds against something larger than the baking library, these are three of Core's definitions converted by hand:

- the object editor's Setup tab (`src/Engine/Core/CoreEditorObjectSetup.aslx`), all of it
- the start of the Container tab (`CoreEditorObjectContainer.aslx`), for controls shown by type
- three of the visual script editor's statement definitions (`CoreEditorScriptsOutput.aslx`, `CoreEditorScriptsObjects.aslx` and `CoreEditorScriptsScripts.aslx`)

Captions come from the editor's strings in its own language, so they're written `editortext.ObjectSetupName` (see `strings` below).

### The Setup tab

```
tab setup on object
  caption: editortext.ObjectSetupSetup
  helpurl: "/howto/rooms/objects-and-rooms/#the-setup-tab"
  showif(): not (this is dialoguepage)

control in setup
  kind: checkbox
  attribute: isroom
  caption: editortext.ObjectSetupIsRoom
  advanced

control in setup
  kind: textbox
  attribute: name
  caption: editortext.ObjectSetupName

control in setup
  kind: textbox
  attribute: alias
  caption: editortext.ObjectSetupAlias
  nullable

control in setup
  kind: checkbox
  attribute: visible
  caption: editortext.ObjectSetupVisible
  showif(): not this.isroom

control in setup
  kind: checkbox
  attribute: scenery
  caption: editortext.ObjectSetupScenery
  showif(): not this.isroom

control in setup
  kind: checkbox
  attribute: usedefaultprefix
  caption: editortext.ObjectSetupUsedefault

control in setup
  kind: textbox
  attribute: prefix
  caption: editortext.ObjectSetupPrefix
  showif(): not this.usedefaultprefix

control in setup
  kind: textbox
  attribute: suffix
  caption: editortext.ObjectSetupSuffix
  showif(): not this.usedefaultprefix and not this.scenery

control objecttype in setup
  kind: types
  caption: editortext.ObjectSetupType
  choices: {
    "*": editortext.TypeInanimateObject,
    plural: editortext.TypeInanimateObjects,
    male: editortext.TypeMaleCharacter,
    namedmale: editortext.TypeMaleCharacterNamed,
    maleplural: editortext.TypeMaleCharacters,
    female: editortext.TypeFemaleCharacter,
    namedfemale: editortext.TypeFemaleCharacterNamed,
    femaleplural: editortext.TypeFemaleCharacters,
  }
  showif(): not this.isroom

control in setup
  kind: textbox
  attribute: gender
  caption: editortext.ObjectSetupGender
  showif(): not this.isroom
  advanced

control in setup
  kind: textbox
  attribute: article
  caption: editortext.ObjectSetupArticle
  showif(): not this.isroom
  advanced

control in setup
  kind: textbox
  attribute: possessive
  caption: editortext.ObjectSetupPossessive
  showif(): not this.isroom
  advanced

control in setup
  kind: title
  caption: editortext.ObjectSetupDescription
  showif(): not this.isroom

control in setup
  kind: textbox
  attribute: inroomdescription
  caption: editortext.ObjectSetupInroomdescription
  showif(): not this.isroom and game.appendobjectdescription

control in setup
  kind: multi
  attribute: look
  selfcaption: editortext.ObjectSetupLookatobject
  types: {
    null: editortext.TypeNoDescription,
    string: editortext.TypeText,
    script: editortext.TypeRunScript,
  }
  editors: {string: "richtext"}
  expand
  showif(): not this.isroom
```

### The start of the Container tab

```
function CanOpenAndClose(o: object): boolean {
  return (o is container_base or o is openable) and not (o is surface)
}

tab container on object
  caption: editortext.ObjectContainerContainer
  helpurl: "/howto/objects/containers/"
  showif(): not this.isroom and this.feature_container

control in container
  kind: types
  caption: editortext.ObjectContainerContainertype
  choices: {
    "*": editortext.TypeContainerNot,
    container_open: editortext.TypeContainer,
    container_closed: editortext.TypeContainerClosed,
    surface: editortext.TypeContainerSurface,
    container_limited: editortext.TypeContainerLimited,
    openable: editortext.TypeContainerOpenable,
  }

control in container
  kind: label
  caption: editortext.ObjectContainerTurnonInventory
  bold
  showif(): this is container_limited and not game.feature_limitinventory

control in container
  kind: textbox
  attribute: contentsprefix
  caption: editortext.ObjectContainerContentsprefix
  showif(): this is container_base

control in container
  kind: checkbox
  attribute: open
  caption: editortext.ObjectContainerCanbeopened
  showif(): CanOpenAndClose(this)

control in container
  kind: checkbox
  attribute: close
  caption: editortext.ObjectContainerCanbeclosed
  showif(): CanOpenAndClose(this)

control in container
  kind: checkbox
  attribute: isopen
  caption: editortext.ObjectContainerIsopen
  showif(): CanOpenAndClose(this)

control in container
  kind: script
  attribute: openscript
  caption: editortext.ObjectContainerScripttorun
  showif(): this is openable or this.openscript != null

control in container
  kind: number
  attribute: maxobjects
  caption: editortext.ObjectContainerMaximumnumber
  width: 100
  minimum: 0
  showif(): this is container_limited and game.feature_limitinventory
```

### Three statement definitions

```
statement msg
  display: "Print {text}"
  category: editortext.ScriptsOutputOutput
  add: editortext.ScriptsOutputPrintamessage
  common: editortext.ScriptObjectsPrint

control in msg
  kind: label
  caption: editortext.ScriptsOutputPrint

control in msg
  kind: expression
  parameter: text
  simple: "message"
  expand
  multiline

statement MoveObject
  display: "Move {object} to {parent}"
  category: editortext.ScriptsObjectsObjects
  add: editortext.ScriptsObjectsMoveobject
  common: editortext.ScriptObjectsMove

control in MoveObject
  kind: label
  caption: editortext.ScriptsObjectsMoveobject

control in MoveObject
  kind: expression
  parameter: object
  simple: "object"
  simpleeditor: "objects"

control in MoveObject
  kind: label
  caption: editortext.ScriptsObjectsto

control in MoveObject
  kind: expression
  parameter: parent
  simple: "object"
  simpleeditor: "objects"

statement firsttime
  display: "The first time, run: {body} - otherwise run: {otherwise}"
  category: editortext.ScriptsScriptsScripts
  add: editortext.ScriptsScriptsFirsttime

control in firsttime
  kind: label
  caption: editortext.ScriptsScriptsThefirsttime

control in firsttime
  kind: script
  parameter: body
  caption: editortext.ScriptsScriptsRunscript

control in firsttime
  kind: label
  caption: editortext.ScriptsScriptsOtherwise
  breakbefore

control in firsttime
  kind: script
  parameter: otherwise
  caption: editortext.ScriptsScriptsRunscript
```

### What this shows

- **Three kinds aren't enough. A fourth, `statement`, is needed.** About 160 of Core's editor definitions aren't tabs but statements in the visual script editor: how `msg` or `MoveObject` is shown, which menu adds it, and a control for each argument. `statement NAME` defines one, for a function or a language statement such as `firsttime`, and `control in NAME` adds its controls as it does for tabs. A tab and a statement can't have the same name.
- **A control binds to a parameter by name**, now that functions name their parameters and calls can use them: `parameter: object` rather than `<attribute>0</attribute>`. `display` uses the same names: `"Move {object} to {parent}"` in place of `Move #0 to #1` (settled in January 2027: it becomes a raw string, `r"Move {object} to {parent}"`, whose parts the editor fills in, since text in an attribute can't see them and `otherwise` is a reserved word. The definitions above aren't changed yet). A language statement names its parts in the grammar (`body` and `otherwise` for `firsttime`).
- **`create` is gone.** Today it's a fragment of code to insert (`MoveObject (,)`), which isn't valid code. The editor can build an empty call from the function's parameters instead. `msg("")` comes from `text` being a string, which needs Core's functions to declare their parameters' types.
- **One `showif` replaces four ways of hiding a control.** `mustinherit`, `mustnotinherit`, `onlydisplayif` and `alsodisplayifset` are all conditions, and an expression can say any of them: `this is container_limited and game.feature_limitinventory`, `this is openable or this.openscript != null`. The Container tab repeats one condition nine times today. As an expression, it can call a function (`CanOpenAndClose(this)`).
- **`editor_room` becomes `this.isroom`**, since the editor-only types are gone. The Setup tab's first control, which picks between `editor_room`, `editor_object` and "room and/or object", becomes a checkbox for `isroom`.
- **Everything else carries over as attributes.** Flags (`advanced`, `nullable`, `expand`, `multiline`, `bold`, `breakbefore`), numbers (`width`, `minimum`) and dictionaries (`choices`, `types`, `editors`) need nothing new. The 33 control kinds Core uses today, from `label` (294 controls) to `csseditor` (1), stay names the TypeScript editor implements.
- **Dictionary keys can be keywords.** `null:` in the `multi` control's `types` is a key, not a value, as JavaScript allows.
- **Translated text is a `strings` element.** Each language library defines `strings editortext` and `strings gametext`, whose attributes are the strings:

  ```
  strings editortext
    ObjectSetupName: "Name"
    ObjectSetupAlias: "Alias"
  ```

  `editortext.X` reads the editor's language, and `gametext.X` the game's. Strings aren't objects: they aren't game state, aren't saved and aren't listed with the game's objects. They replace templates: `Template("DefaultHelp")` and `[DefaultHelp]` both become `gametext.DefaultHelp`, and `Editor` is dropped from the start of the editor's names. A game changes a default message by writing its own `strings gametext` with just the entries it wants. Entries merge one at a time, and replacing one doesn't need `override`, because changing a message is customisation, not a clash. A library can ship its own strings in several languages, such as `strings bakingtext for de` in a file of its own.
- **Dynamic templates are strings entries that take parameters**, written the way script attributes that take parameters are:

  ```
  strings gametext
    DefaultHelp: "..."
    TakeSuccessful(object): "{WriteVerb(game.pov, "pick")} {object.article} up."
    FullInventory(object): "{WriteVerb(object, "be")} too heavy to be taken."
  ```

  English has 89 of them today, written as expressions such as `WriteVerb(game.pov, "pick") + " " + object.article + " up."`, and called with `DynamicTemplate("TakeSuccessful", obj)`. The engine gives them parameters with fixed names: `object`, or `object1`, `object2` and so on, or `text` (`Templates.cs`, `GetDynamicTextAsync`). In QV7 they're called `gametext.TakeSuccessful(obj)`, in scripts and in text, and declare their parameters, as scripts do. A game changes one entry by entry, as with plain strings. Changing Core's messages, like "You pick it up", is probably the commonest reason to touch these, but the corpus pass didn't measure it, because it counted anything with a Core template name as Core.
- **A strings entry can be kept in an attribute and called later.** Verbs need this. Today a verb holds a dynamic template's name as a string (`defaulttemplate`), and Core runs it with `DynamicTemplate(this.defaulttemplate, object)`. In QV7 the verb holds the entry itself (`defaulttemplate: gametext.CantWatch`), and Core calls `this.defaulttemplate(object)`. A verb whose message is written inline, like `watch` above, has a deferred value that takes the object: `default(object): "..."`.
- **Command templates become grammar lines in a third table, `strings patterns`.** Templates marked `templatetype="command"`, such as `take` (`take #object#; get #object#; pick up #object#`), are the patterns a language library gives Core's commands, not messages. Core's `take` command says `pattern: patterns.take`, so a language library translates commands the way it translates messages, and the new parser (#2852) works from the translated grammar. Its entries are grammar lines, written `p"..."` as any grammar line is:

  ```
  strings patterns
    take: p"take {object} | get {object} | pick up {object}"
    drop: p"drop {object} | put down {object} | put {object} down"
  ```
- **The converter** turns each dynamic template's expression into interpolated text with its parameters declared, `DynamicTemplate("X", obj)` into `gametext.X(obj)`, and a game's own changed templates and dynamic templates into entries in its `strings gametext`.
- **A choice can be added to another definition's control**, the same way objects go in rooms and controls in tabs:

  ```
  choice neuter in objecttype
    caption: editortext.TypeNeuter
  ```

  This is how a language library adds its own gender types to Core's Setup tab, which `[LanguageSpecificObjectTypes]` does today, and any library can do the same. A control's own `choices` dictionary still defines its starting list. There's no general `extend`, which would let a library patch any definition, and types don't carry editor details. The control needs a name to be added to, which is why `objecttype` has one.

## Questions the draft raised

All of them are settled above (November 2026): trailing script blocks, slot kinds, arguments by name, library attributes, the editor definition against Core's, translated text, and extending another definition.
