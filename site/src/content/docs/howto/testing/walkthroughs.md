---
title: Using walkthroughs
description: Record and replay a play-through, answer menus and questions from a walkthrough, and check the game with assertions
sidebar:
  order: 20
---

A walkthrough is a list of commands the game can play back for you. Record one and you can replay it whenever you like: after changing a puzzle, run the walkthrough to check the game is still winnable, and that the alternative endings still work too.

Walkthroughs are also the quickest way to hand a problem to someone else. If you report a bug, a walkthrough takes whoever looks at it straight to the point where it happens.

You can record and play back walkthroughs in the editor, or play one from inside a running game by opening the [Debugger](/howto/testing/debugging) and choosing the Walkthrough tab. Walkthroughs are stripped out when you publish, so a `.quest` file never carries them.

## Creating and recording a walkthrough

Select **Advanced** in the tree and click **+ Add Walkthrough**. Give it a name that says what it does - "win game", "bad ending", "the cellar puzzle". Once a game has one, a *Walkthrough* node appears under Advanced, and its own "⋯" menu offers **Add Walkthrough** as well.

Walkthroughs aren't in the toolbar's "+ Add" menu - like functions, timers and types, they live under Advanced.

The walkthrough editor is a list of steps you can add, edit and reorder by hand, with **Play** and **Record** buttons above it.

**Record** opens the game, replays any steps the walkthrough already has, and then records everything you do from there as new steps. A banner at the top of the player shows "Recording — 3 steps" as you go; click its stop button when you are done, and the steps appear in the editor. Because recording replays what is already there first, you can come back to a walkthrough later and carry on from where it ended.

Recording captures menu choices and yes/no answers as well as commands, so a walkthrough that goes through a conversation replays it correctly. See [Answering menus and questions](#answering-menus-and-questions) for how they're written.

**Play** runs the steps without recording.

## Random numbers

Play and Record always start the game with the same random numbers, so a walkthrough that goes through something random - a dice roll, a wandering character, a `{random:...}` description - plays out the same way every time you run it. The [`qv walkthrough`](/howto/testing/command-line#running-walkthroughs) command uses the same random numbers too.

Which random numbers a game gets is decided by a number called its *seed*: the same seed always gives the same numbers. To play a walkthrough with different ones, give it a **Random seed** - any whole number - in the walkthrough editor. A sub-walkthrough uses its parent's seed unless it has one of its own. Leave the field empty to go back to the usual random numbers.

Changing the seed is a quick way to check that a walkthrough doesn't only pass because of lucky dice rolls. It's also how you play through a game with exactly the random numbers a player had, if you know their game's seed.

`qv walkthrough --seed` overrides the walkthrough's own seed.

A walkthrough run from the Debugger's Walkthrough tab is different: it carries on from wherever the game has got to, with whatever random numbers that game has, so anything random may turn out differently from when you recorded it.

## Reproducing a player's bug

When a player finds a problem, ask them to open **Save / Load** in the game and click **Copy for a bug report**, then paste what it copies into their message to you. It gives the game's random seed and everything they typed or chose since the game started, one step per line.

To play through their game:

1. Add a walkthrough and set its **Random seed** to the one in the report.
2. Copy the lines under "Steps" and paste them into the walkthrough's add-step box. Each line becomes a step of its own.
3. Click **Play**. The game goes the way it went for the player, random numbers and all, up to the point where they found the problem.

If the report says the player started from a saved game, the steps only begin from that save, so you need the save as well: ask them to use **Save to file** and send you the file. Load it in the game with **Load from file** - the random numbers carry on from where they were when the player saved - and type the steps from there.

A game whose timers use random numbers may not replay exactly: timers run in real time, so they may not fire between the same steps as they did for the player.

## Creating sub-walkthroughs

Walkthroughs often share their first half - a game with three endings has one route as far as the last room, then three different finishes. Rather than repeating those steps, make one walkthrough a child of another in the tree: when the child runs, it runs all of its parent's steps first.

To do that, click the "⋯" button next to the parent walkthrough and choose **Add Walkthrough here**, or, for one that already exists, click its own "⋯" and choose **Move to…** and pick the parent.

## Answering menus and questions

When the game stops to ask something, an ordinary step won't do - the walkthrough has to say what kind of answer it is.

| The game is waiting at | Answer it with |
|---|---|
| `Ask(...)` or the `ask` script command | `answer:yes` or `answer:no` |
| `ShowMenu(...)`, `ShowMenu (...) { }` or the `show menu` script command | `menu:` followed by the option's key |
| `Ask (...) { }` | `menu:` followed by the key of Yes or No |
| `GetInput()` | An ordinary step containing whatever the player would type |

`answer:` only understands `yes` and `no`; anything else stops the walkthrough with "Question response was invalid".

`menu:` takes the option's *key*, not the text on screen. When the menu was built from a list, those are the same thing. When it was built from a string dictionary, the key is the dictionary key, and for a menu of objects it is the object's name:

```
take pot
menu:potato
```

If the key isn't one of the options, the walkthrough stops with "Menu response was not an option".

A menu or question that shows its options as numbered links in the game's text can also be answered with an ordinary step: the option's number, or its text, just as a player could type them. That's what Record writes when you click one of those links, so a recorded walkthrough may answer a menu with a plain `2`. Any other command dismisses a menu that can be cancelled and then runs, as it would for a player.

If a step doesn't answer what the game is waiting for, the walkthrough stops and says so - "No menu response defined in walkthrough", "Question response not defined in walkthrough", or, for a `menu:` or `answer:` step when nothing is waiting, "No menu is waiting for an answer" or "No question is waiting for an answer". `Ask (...) { }` is a menu underneath, so answer it with `menu:` rather than `answer:`; its keys are the words on its Yes and No links. `event:ShowMenuResponse;` followed by the key, which is what Record produces for these menus, works too.

## Assertions

A line starting with `assert:` checks an expression that should be true at that point. The walkthrough prints the expression and then "Pass" or "Failed", and stops as soon as one fails.

```xml
<walkthrough name="main">
  <steps>
    look at tin
    open tin
    look at biscuit
    take biscuit
    assert:biscuit.parent = player
  </steps>
</walkthrough>
```

This is what turns a walkthrough from "does it still get to the end?" into a real test. Assert on the things the player can't see: a flag you set, a score, where an object ended up, how many turns something took.

## Comments

A line starting with `label:` is ignored. Use it to mark the sections of a long walkthrough:

```
label: the cellar
open trapdoor
down
```

## Timing and display

`runtime:` prints how long the walkthrough has taken so far. You can use it as often as you like.

`delay:` sets a pause in milliseconds between the steps that follow it, so you can watch what is happening rather than seeing the whole run appear at once. It applies from that line on, and you can change it again later in the same walkthrough.

```xml
<walkthrough name="main">
  <steps>
    look
    get apple
    delay:1000
    examine apple
    north
    look
    delay:200
    examine horse
    use apple with horse
    runtime:
  </steps>
</walkthrough>
```

## See also

- [Debugging your game](/howto/testing/debugging) - inspect and change attributes while the game runs
- [Asking the player](/howto/scripting/asking-the-player) - the question and menu forms the table above refers to
