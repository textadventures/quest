# QV7 and QuestJS

Status: notes, November 2026. Nothing here is settled. Each idea below is a candidate for the doc it names, to be decided there. Part of the [Quest Viva 7 plan](README.md) (tracking issue #2997).

From 2017 to 2024 Quest was maintained by ThePix, who wrote [QuestJS](https://github.com/ThePix/QuestJS), also called Quest 6: a new system in JavaScript that runs in the browser, documented in a [wiki](https://github.com/ThePix/QuestJS/wiki) of about 190 pages. It set out to do much of what QV7 does, so this doc reads it for two things: where it agrees with decisions QV7 has already made, and ideas QV7 hasn't covered.

## Where it agrees with QV7

**Saves hold state, loaded over the current game.** QuestJS saw the problem [language.md](language.md#1-saves-across-game-versions) starts from: a Quest 5 save holds the whole game, so an author's later fixes never reach it. It made the same choice, saving attributes and loading them on top of whatever version of the game is running ([Save-Load](https://github.com/ThePix/QuestJS/wiki/Save-Load)). Its limits show why QV7's save format is shaped as it is:

- functions can't be saved, so timer functions are registered by name before the game starts, and change listeners can't be added once it's running
- lists of objects aren't saved
- types are guessed when a save loads, so a string of digits comes back as a number

QV7's typed JSON state, lambdas that capture values rather than variables, and interpreter frames held as data avoid all three ([Saveable state](README.md#saveable-state)).

**JavaScript isn't the script language.** A QuestJS game is a set of JavaScript files. That made the engine quick to build, but its editor ([QEdit](https://github.com/ThePix/QEdit)) stopped in 2022, unfinished. Arbitrary JavaScript is hard for a visual editor to read and write back, and most Quest authors use the editor. It's the case [Not included: JavaScript as a script type](README.md#not-included-javascript-as-a-script-type) makes.

**Commands are matched by a grammar, not regex.** QuestJS's language file gives each command a regex (`/^(?:put|place|drop) (.+) (?:in to|into|in|on to|onto|on) (.+)$/`), as 6.x's patterns can. QV7's `p"..."` grammar lines ([parser.md](parser.md#grammar-lines)) replace that.

## Ideas worth taking

In rough order of how much they'd matter.

### 1. Whether a turn passes

A QuestJS command returns one of `SUCCESS`, `SUCCESS_NO_TURNSCRIPTS`, `FAILED` and `PARSER_FAILURE` ([Command results](https://github.com/ThePix/QuestJS/wiki/Command-results)). Only `SUCCESS` passes a turn and runs turn scripts. Meta commands, LOOK and INVENTORY return `SUCCESS_NO_TURNSCRIPTS`, and by default a refused action (no exit that way, not a container) costs no game time, on the grounds that the character knew already. Settings change both.

[parser.md](parser.md#settled-by-the-vertical-slice) settles that a command stopped by `StopCommand()` still passes the turn. **For parser.md:** decide this on purpose, for refusals and for commands like LOOK, rather than as a side effect of how `StopCommand` works. One way is a value `StopCommand` can take.

### 2. Restrictions, messages and reactions for each verb

QuestJS objects have three attributes for each verb ([Restrictions, Messages and Reactions](https://github.com/ThePix/QuestJS/wiki/Restrictions,-Messages-and-Reactions)): `testTake` returns false to refuse and says why, `msgTake` replaces the success message, and `afterTake` reacts once it has happened. The same names cover rooms (`afterEnter`, `afterFirstEnter`) and moving (`testMove`).

`beforecommand` is more general, but it's one hook for every command. **For Core:** a convention like this, built on `beforecommand`, is easier to explain and to show in the editor, as three boxes on each verb.

### 3. Messages for any actor

QuestJS writes Core's messages once, for whoever is acting: `"{nv:char:take:true} {nm:item:the}."` reads "You take the hat." for the player and "Bob takes the hat." for an NPC, and conjugates for a plural or first-person character too ([Using Neutral Language](https://github.com/ThePix/QuestJS/wiki/Using-Neutral-Language)).

Dynamic templates in [tutorial-game.md](tutorial-game.md#cores-editor-definitions) conjugate with `WriteVerb(game.pov, ...)`, for the player only. Once orders to NPCs (#2848) let an NPC carry out Core's commands, the messages need the actor. **For Core and the language library:** give dynamic templates an actor parameter, defaulting to `game.pov`.

### 4. Pronoun sets

Each QuestJS object has a pronoun set: subject, object, possessive and reflexive forms. The language file has sets for the first, second and third person, plural, mass nouns, male, female, nonbinary "they", and several neopronouns. Text and the parser both use them.

[parser.md](parser.md#running-a-command) resolves HIM and HER "by gender", and IT and THEM by number. **For parser.md and the language library:** one `pronouns` attribute driving both what the text says and which of IT, THEM, HIM and HER refers to an object, so a character who uses "they" answers to THEM. Cheap to do now, and hard to change once games are published. Proposed in [the plan](README.md#words-authors-see), replacing `article` and `gender`.

### 5. `respond()`: rules in a list

QuestJS's [`respond`](https://github.com/ThePix/QuestJS/wiki/The-respond-function) takes a situation and an ordered list of entries, and uses the first that fits. An entry has a `test` (or a regex against the topic), a `msg`, a `script` or both, a `failed` flag, an `id` so it's used only once, and nested `responses` that share a parent's test. One structure handles ASK and TELL, NPC reactions, GIVE and dynamic hints (the HINT command checks where the player is stuck and says the next thing).

With QV7's lambdas and records this is easy to write, and the editor could show it as a table of rules. Conversation libraries are the most widely shared non-Core code in the corpus ([syntax.md](syntax.md#what-the-corpus-shows)). **For Core:** a rules function like this, with conversation and hints built on it.

### 6. Regions

`setRegion('castle', {smell, listen, wall, floor, ceiling})` puts every room created after it into the region ([Handling regions](https://github.com/ThePix/QuestJS/wiki/Handling-regions)). Its rooms answer SMELL and LISTEN with the region's text unless they have their own, and generic walls, floor and ceiling (`BACKSCENE`) are in scope only in rooms whose region describes them.

QV7 games are folders of `.qv` files, and a file per region is an obvious way to lay one out. `extendscope` already does the scope half, as `scopebackdrop` did. **For syntax.md and Core:** regions as a way to give a group of rooms shared defaults and backdrop objects. Two smaller QuestJS ideas in the same area:

- `ROOM_SET`: rooms that can be found in any order, with text that depends on which the player found first ("When you enter the corridor, you are blown away by the ceiling" the first time, wherever that is)
- `ZONE`: a large open area (a desert) as a grid of positions in one room, with descriptions and features that vary by position

### 7. NPC agendas and reactions

A QuestJS NPC can follow an agenda, a list of steps such as `walkTo:garden` (one room per turn), `joinedBy:Lara` and `text:...`, which can be paused or suspended ([Following an agenda](https://github.com/ThePix/QuestJS/wiki/NPCs-‐-Following-an-agenda)). Its `reactions` are rules (5) checked each turn the player is there, each used once, and one can override others ([Reactions](https://github.com/ThePix/QuestJS/wiki/NPCs-‐-Reactions)). The corpus has NPC and path-finding libraries in about 40 games. **For Core:** a candidate after the port, once orders to NPCs (#2848) are in.

### 8. Tools for authors

- **Recording a walkthrough while playing.** SCRIPT ON, play, then SCRIPT WALK prints the commands as a walkthrough to paste into the game, menu choices included ([Walk-throughs](https://github.com/ThePix/QuestJS/wiki/Walk-throughs)). **For the editor:** record from the Preview into QV7's walkthrough format ([syntax.md](syntax.md#the-gaps), gap 13).
- **A game clock.** A start date and `secondsPerTurn`, with the date and time as a text command and as a dictionary ([Date and Time](https://github.com/ThePix/QuestJS/wiki/Date-and-Time)). Small, and a common need. Its time has to come from the engine's clock to stay deterministic ([Determinism](README.md#determinism)).

## Worth a look later

- **COUNTABLE**: one object with a quantity in each place (`COUNTABLE({lounge: 7, dining_room: 1})`), so TAKE 3 BRICKS works. Another way to do what [parser.md](parser.md#identical-objects)'s identical objects do. Compare the two when quantities are built.
- **Playing without a command line**: QuestJS games can be played entirely from the panes and links, with a world model behind them ([Three Ways To Interact](https://github.com/ThePix/QuestJS/wiki/Three-Ways-To-Interact)). QV7 has no gamebook mode (#2918), so a world-model game played only by links might give some gamebook authors a way to QV7.
- **Ensembles**: separate items that are named as one when together (trousers, jacket and waistcoat as "the suit").
