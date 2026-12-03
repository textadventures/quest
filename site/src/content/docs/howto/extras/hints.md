---
title: Hints
description: Add a HINT command that gives gradually stronger hints for the puzzle the player is stuck on, and a menu of hint questions
---

A puzzle that seemed easy to you can stop a player completely. With a hint system, the player can continue without a full walkthrough. They also do not see the answers to puzzles that they have not found yet. This page shows how to add one.

| You want | Use |
|---|---|
| `HINT` to help with whatever the player is stuck on now, a little more each time | [Hints for each stage](#hints-for-each-stage) |
| Hints that apply only in one room | [Hints for a room](#hints-for-a-room) |
| The player to pick which puzzle they want help with | [A menu of hint questions](#a-menu-of-hint-questions) |

Quest Viva does not have a `HINT` command, so you add your own. Core's `HELP` command explains how to play in general. It matches only `HELP` or `?` on its own, so your `HINT` command does not clash with it.

## Hints for each stage

Most games move through stages. For example, first the player must get through the door, and then past the bugbear. Keep the hints for each stage in a list, and record which stage the player is on. Each time the player types `HINT`, they get the next hint for that stage. The first hint is vague, and the last hint is the answer:

```
> hint
Hint 1 of 3: Have you looked carefully at everything in the room?

> hint
Hint 2 of 3: What might be under the mat?

> hint
Hint 3 of 3: LOOK UNDER MAT, then UNLOCK DOOR.
```

### Setting up the hints

Put each stage's hints on the object that the puzzle is about, such as the door or the bugbear. You can also put them on the room where the puzzle is.

1. Select the object, and open its _Attributes_ tab.
2. Add an attribute called "hints".
3. Set its type to "String List".
4. Add the hints in order, from the smallest help to the full answer.

Then tell the game which stage the player starts on. On the game's _Scripts_ tab, add this to the "Start script". In the editor, use "Set a variable or attribute", with `game.hintstage` on the left and `door` on the right:

```quest
game.hintstage = door
```

### Moving to the next stage

When the player solves a puzzle, set `game.hintstage` to the next stage. Do this in the script that solves the puzzle. For example, in the door's "unlock" script:

```quest
msg ("You unlock the door.")
UnlockExit (door exit)
game.hintstage = bugbear
```

After this, `HINT` gives the bugbear's hints. You need only this one line at each point where the game moves on. When there are no more hints to give, set `game.hintstage = null`.

Your game possibly does not have a fixed order. Then set `game.hintstage` to the puzzle that the player should work on next. It is an ordinary attribute, so you can change it at any time.

### The HINT command

1. In the tree, select "Commands" (below "game").
2. Click "+ Add Command".
3. In "Pattern", type `hint;hints;clue`.
4. Give it this script:

```quest
SuppressTurnscripts
stage = GetAttribute(game, "hintstage")
if (stage = null) {
  msg ("There are no hints right now.")
}
else {
  total = ListCount(stage.hints)
  given = GetInt(stage, "hintsgiven")
  if (given < total) {
    given = given + 1
    stage.hintsgiven = given
  }
  msg ("Hint " + given + " of " + total + ": " + StringListItem(stage.hints, given - 1))
}
```

This is how it works:

- `SuppressTurnscripts` stops a hint from counting as a turn, as Core's `HELP` does. See [Commands that shouldn't take a turn](/howto/time/time-turns-and-timers#commands-that-shouldnt-take-a-turn).
- `GetAttribute` gets the current stage. It gives `null` if the game has not set a stage, or has set it back to `null`.
- `hintsgiven` counts the hints that the player has seen for this stage. `GetInt` gives 0 if it is not set yet. It is on the stage object, so each stage has its own count.
- `StringListItem` gets a hint from the list. The list starts at 0, so hint 1 is item 0.

When the player has seen all the hints for a stage, `HINT` shows the last one again.

Tell the player about `HINT`, for example in the game's introduction. If you do not, they possibly never try it.

## Hints for a room

Some puzzles are part of a room, not of the main story. Examples are a side quest or a treasure that the player does not need. You can give a room its own hints. While the player is in that room, they get these hints, not the hints for the current stage.

Give the room a "hints" string list attribute, as for a stage. Then change the start of the `HINT` command, so that it checks the player's room first:

```quest
SuppressTurnscripts
if (HasAttribute(game.pov.parent, "hints")) {
  stage = game.pov.parent
}
else {
  stage = GetAttribute(game, "hintstage")
}
```

The rest of the script does not change. `game.pov.parent` is the room that the player is in.

When the player solves the room's puzzle, remove the room's hints. Then `HINT` helps with the main story again:

```quest
garden.hints = null
```

When you set an attribute to `null`, Quest Viva removes it. So `HasAttribute` then gives `false`.

## A menu of hint questions

A different method is a list of the questions that a player can ask. You possibly know this from Infocom's InvisiClues booklets. The player selects the question that they are stuck on, and sees only its answer. Use a string dictionary, where each key is a question and each value is its answer. Then use [`ShowMenu()`](/howto/scripting/asking-the-player#menus) to let the player select one.

1. Select "game" in the tree, and open its _Attributes_ tab.
2. Add an attribute called "hintmenu".
3. Set its type to "String dictionary".
4. Add an entry for each question. For example, add "How do I open the door?" with the answer "The key is under the mat."

Then add a command with the pattern `hint;hints;clue`:

```quest
SuppressTurnscripts
questions = NewStringList()
foreach (question, game.hintmenu) {
  list add (questions, question)
}
choice = ShowMenu("What do you need help with?", questions, true)
if (choice <> "") {
  msg (StringDictionaryItem(game.hintmenu, choice))
}
```

The `foreach` makes a list of the questions for the menu. The player sees them as numbered links. They can click one, or type its number:

```
> hint
What do you need help with?
1: How do I open the door?
2: How do I get past the bugbear?

> 2
- How do I get past the bugbear?
Bugbears are allergic to jam.
```

With `true`, the player can leave the menu if they type something else. Then `ShowMenu` gives an empty string, and the script shows nothing.

A question can also tell the player too much. For example, "How do I get past the bugbear?" tells the player that there is a bugbear. If this is a problem, add each question only when the player gets to that puzzle. Use "Add a value to a dictionary" from the Variables category:

```quest
dictionary add (game.hintmenu, "How do I get past the bugbear?", "Bugbears are allergic to jam.")
```

Add each question only one time, because a dictionary cannot have the same key two times. If the script can run more than one time, check with `DictionaryContains` first.

## Testing your hints

Play through your game, and type `HINT` at each stage. Make sure that each hint shows when it should. If you spell an object's name incorrectly in a `game.hintstage` line, the error shows only when that line runs. So it is easy to miss. A [walkthrough](/howto/testing/walkthroughs) that types `HINT` at each stage finds this each time you run it.
