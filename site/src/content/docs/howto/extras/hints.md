---
title: Hints
description: Add a HINT command that gives gradually stronger hints for the puzzle the player is stuck on, and a menu of hint questions
---

A puzzle that seemed obvious to you can stop a player completely. A hint system lets them get unstuck without looking up a full walkthrough, and without seeing the answers to puzzles that they haven't reached yet. This page shows you how to add one.

| You want | Use |
|---|---|
| `HINT` to help with whatever the player is stuck on now, a little more each time | [Hints for each stage](#hints-for-each-stage) |
| Hints that apply only in one room | [Hints for a room](#hints-for-a-room) |
| The player to pick which puzzle they want help with | [A menu of hint questions](#a-menu-of-hint-questions) |

Quest Viva doesn't have a `HINT` command, so you add your own. Core's `HELP` command explains how to play in general, and only matches `HELP` or `?` on its own, so your `HINT` command doesn't clash with it.

## Hints for each stage

Most games move through stages: first the player has to get through the door, then past the bugbear, and so on. The idea is to keep the hints for each stage in a list, and record which stage the player is on. Each time the player types `HINT`, they get the next hint for that stage, starting vague and ending with the answer:

```
> hint
Hint 1 of 3: Have you looked carefully at everything in the room?

> hint
Hint 2 of 3: What might be under the mat?

> hint
Hint 3 of 3: LOOK UNDER MAT, then UNLOCK DOOR.
```

### Setting up the hints

Put each stage's hints on the object that the puzzle is about, such as the door or the bugbear, or on the room where it happens.

1. Select the object, and open its _Attributes_ tab.
2. Add an attribute called "hints".
3. Set its type to "String List".
4. Add the hints in order, from the gentlest nudge to the full answer.

Then tell the game which stage the player starts on. On the game's _Scripts_ tab, add this to the "Start script". In the editor, use "Set a variable or attribute", with `game.hintstage` on the left and `door` on the right:

```quest
game.hintstage = door
```

### Moving to the next stage

When the player solves a puzzle, set `game.hintstage` to the next stage, in the same script that solves it. For example, in the door's "unlock" script:

```quest
msg ("You unlock the door.")
UnlockExit (door exit)
game.hintstage = bugbear
```

From then on, `HINT` gives the bugbear's hints. That one line is all you need at each point where the game moves on. When there's nothing left to give hints for, set `game.hintstage = null`.

If your game doesn't have a fixed order, set `game.hintstage` to whichever puzzle the player should work on next. It's just an attribute, so you can change it whenever you like.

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

Here's how it works:

- `SuppressTurnscripts` stops asking for a hint from counting as a turn, just like Core's `HELP`. See [Commands that shouldn't take a turn](/howto/time/time-turns-and-timers#commands-that-shouldnt-take-a-turn).
- `GetAttribute` gets the current stage. It gives `null` if the game has not set a stage, or has set it back to `null`.
- `hintsgiven` counts the hints that the player has seen for this stage. `GetInt` gives 0 if it hasn't been set yet. It's stored on the stage object, so each stage has its own count.
- `StringListItem` gets a hint from the list. The list starts at 0, so hint 1 is item 0.

Once the player has seen all the hints for a stage, `HINT` shows the last one again.

Tell the player about `HINT`, in the game's introduction for example, or they might never try it.

## Hints for a room

Some puzzles belong to a room rather than to the main story, such as a side quest or an optional treasure. You can give a room its own hints, which the player gets while they're in that room, instead of the hints for the current stage.

Give the room a "hints" string list attribute, just as for a stage. Then change the start of the `HINT` command, so that it checks the player's room first:

```quest
SuppressTurnscripts
if (HasAttribute(game.pov.parent, "hints")) {
  stage = game.pov.parent
}
else {
  stage = GetAttribute(game, "hintstage")
}
```

The rest of the script stays the same. `game.pov.parent` is the room that the player is in.

When the player solves the room's puzzle, remove the room's hints, so that `HINT` goes back to helping with the main story:

```quest
garden.hints = null
```

When you set an attribute to `null`, Quest Viva removes it, so `HasAttribute` then gives `false`.

## A menu of hint questions

Another approach, which you might know from Infocom's InvisiClues booklets, is a list of the questions that a player might be asking. The player picks the one that they're stuck on, and sees only the answer to that. Use a string dictionary, where each key is a question and each value is its answer, and [`ShowMenu()`](/howto/scripting/asking-the-player#menus) to let the player choose.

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

The `foreach` makes a list of the questions for the menu. The player sees them as numbered links, and can click one or type its number:

```
> hint
What do you need help with?
1: How do I open the door?
2: How do I get past the bugbear?

> 2
- How do I get past the bugbear?
Bugbears are allergic to jam.
```

The `true` lets the player back out of the menu by typing something else, in which case `ShowMenu` gives an empty string, and the script shows nothing.

The questions themselves can give things away: "How do I get past the bugbear?" tells the player that there's a bugbear. If that matters, only add each question once the player has reached that puzzle, using "Add a value to a dictionary" from the Variables category:

```quest
dictionary add (game.hintmenu, "How do I get past the bugbear?", "Bugbears are allergic to jam.")
```

Only add each question once, because a dictionary can't have the same key twice. If the script could run more than once, check with `DictionaryContains` first.

## Testing your hints

Play through your game, typing `HINT` at every stage, and check that each hint shows when it should. A misspelt object name in a `game.hintstage` line only causes an error when that line runs, so it's easy to miss. A [walkthrough](/howto/testing/walkthroughs) that types `HINT` at each stage catches this every time you run it.
