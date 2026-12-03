---
title: Using walkthroughs
description: Record and replay a play-through, answer menus and questions from a walkthrough, and check the game with assertions
sidebar:
  order: 20
---

A walkthrough is a list of commands that the game can play for you. Record one, and then you can play it again when you want. For example, after you change a puzzle, run the walkthrough. Then you know that the player can still win the game, and that the other endings still work.

A walkthrough is also the quickest way to give a problem to a different person. If you report a bug, a walkthrough takes the person who looks at it directly to the point where the bug happens.

You can record and play walkthroughs in the editor. You can also play one in a running game: open the [Debugger](/howto/testing/debugging), and select the Walkthrough tab. When you publish, Quest Viva removes the walkthroughs. So a `.quest` file never has them.

## Creating and recording a walkthrough

1. In the tree, select **Advanced**.
2. Click **+ Add Walkthrough**.
3. Give it a name that tells what it does, such as "win game", "bad ending" or "the cellar puzzle".

When a game has a walkthrough, *Walkthrough* also shows below Advanced. Its "⋯" menu has **Add Walkthrough**.

Walkthroughs are not in the toolbar's "+ Add" menu. They are below Advanced, as functions, timers and types are.

The walkthrough editor is a list of steps. You can add, edit and change the order of the steps yourself. Above the list, there are **Play** and **Record** buttons.

**Record** opens the game, and plays the steps that the walkthrough already has. Then it records each thing that you do as a new step. While you play, a banner at the top of the player shows "Recording — 3 steps". When you are done, click its stop button, and the steps show in the editor. Recording first plays the steps that are already there. So you can come back to a walkthrough later, and continue from where it ended.

Recording also records menu choices and yes/no answers, not only commands. So a walkthrough that goes through a conversation plays it again correctly. To see how these steps look, see [Answering menus and questions](#answering-menus-and-questions).

**Play** runs the steps, and does not record.

## Random numbers

Play and Record always start the game with the same random numbers. Some walkthroughs go through something random, such as a dice roll, a character that walks about, or a `{random:...}` description. These walkthroughs play the same way each time that you run them. The [`qv walkthrough`](/howto/testing/command-line#running-walkthroughs) command also uses the same random numbers.

A number called the *seed* sets which random numbers a game gets. The same seed always gives the same numbers. To play a walkthrough with different random numbers, give it a **Random seed** in the walkthrough editor. This can be any whole number. A sub-walkthrough uses its parent's seed, if it does not have its own seed. To go back to the usual random numbers, make the field empty.

To change the seed is a quick way to check that a walkthrough does not pass only because of lucky dice rolls. If you know a player's seed, you can also use it to play the game with exactly the player's random numbers.

`qv walkthrough --seed` replaces the walkthrough's own seed.

A walkthrough that you run from the Debugger's Walkthrough tab is different. It continues from the current point in the game, with that game's random numbers. So something random can possibly have a different result from when you recorded it.

## Reproducing a player's bug

When a player finds a problem, ask them to do these steps:

1. In the game, open **Save / Load**.
2. Click **Copy for a bug report**.
3. Paste the text into their message to you.

The text gives the game's random seed. It also gives each thing that the player typed or selected after the game started, with one step on each line.

To play through the player's game:

1. Add a walkthrough, and set its **Random seed** to the seed in the report.
2. Copy the lines below "Steps", and paste them into the walkthrough's add-step box. Each line becomes a separate step.
3. Click **Play**. The game goes as it did for the player, to the point where they found the problem.

Sometimes the report says that the player started from a saved game. Then the steps start only from that save, so you also need the saved game. Ask the player to use **Save to file**, and to send you the file. Load it in the game with **Load from file**, and type the steps from there. The random numbers continue from where they were when the player saved.

A game whose timers use random numbers can possibly play differently. Timers use real time, so they possibly do not run between the same steps as they did for the player.

## Creating sub-walkthroughs

Often, walkthroughs have the same first half. For example, a game with three endings has one route to the last room, and then three different endings. Do not repeat these steps. In the tree, make one walkthrough a child of a different walkthrough. When the child runs, it first runs all of its parent's steps.

To make a new child walkthrough:

1. Click the "⋯" button next to the parent walkthrough.
2. Select **Add Walkthrough here**.

To move a walkthrough that already exists:

1. Click the "⋯" button next to it.
2. Select **Move to…**.
3. Select the parent.

## Answering menus and questions

When the game stops to ask something, a usual step does not work. The walkthrough must say what type of answer it is.

| The game is waiting at | Answer it with |
|---|---|
| `Ask(...)` or the `ask` script command | `answer:yes` or `answer:no` |
| `ShowMenu(...)`, `ShowMenu (...) { }` or the `show menu` script command | `menu:` followed by the option's key |
| `Ask (...) { }` | `menu:` followed by the key of Yes or No |
| `GetInput()` | An ordinary step containing whatever the player would type |

`answer:` knows only `yes` and `no`. Any other answer stops the walkthrough with "Question response was invalid".

`menu:` takes the option's *key*, not the text on the screen. When the game made the menu from a list, the key and the text are the same. When it made the menu from a string dictionary, the key is the dictionary key. For a menu of objects, the key is the object's name:

```
take pot
menu:potato
```

If the key is not one of the options, the walkthrough stops with "Menu response was not an option".

Some menus and questions show their options as numbered links in the game's text. You can also answer these with a usual step. Use the option's number or its text, as a player can type them. Record writes this when you click one of these links. So a recorded walkthrough can answer a menu with only `2`. If the player can cancel the menu, any other command closes the menu, and then runs, as it does for a player.

If a step does not answer what the game is waiting for, the walkthrough stops and tells you. The message is one of these:

- "No menu response defined in walkthrough"
- "Question response not defined in walkthrough"
- "No menu is waiting for an answer", for a `menu:` step when nothing is waiting
- "No question is waiting for an answer", for an `answer:` step when nothing is waiting

`Ask (...) { }` is a menu, so answer it with `menu:`, not `answer:`. Its keys are the words on its Yes and No links. You can also use `event:ShowMenuResponse;` followed by the key. Record writes this for these menus.

## Assertions

A line that starts with `assert:` checks an expression that must be true at that point. The walkthrough prints the expression, and then "Pass" or "Failed". When an assertion fails, the walkthrough stops immediately.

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

Without assertions, a walkthrough only checks that the game still gets to the end. With them, it is a real test. Check the things that the player cannot see. For example, check a flag that you set, a score, where an object is, or how many turns something took.

## Comments

The walkthrough ignores a line that starts with `label:`. Use it to mark the parts of a long walkthrough:

```
label: the cellar
open trapdoor
down
```

## Timing and display

`runtime:` prints how long the walkthrough has taken until that point. You can use it as many times as you want.

`delay:` sets a pause, in milliseconds, between the steps after it. Then you can see what happens, and the full run does not show all at one time. It applies from that line. You can change it again later in the same walkthrough.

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
