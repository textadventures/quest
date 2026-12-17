---
title: Using walkthroughs
description: Record and replay a play-through, answer menus and questions from a walkthrough, and check the game with assertions
sidebar:
  order: 20
---

A walkthrough is a list of commands that the game can play back for you. Record one, and you can play it again whenever you like. After you change a puzzle, for example, run the walkthrough to check that the game can still be won, and that the other endings still work.

Walkthroughs are also the quickest way to hand a problem to someone else. If you report a bug, a walkthrough takes whoever looks at it straight to the point where it happens.

You can record and play walkthroughs in the editor, or play one in a running game: open the [Debugger](/howto/testing/debugging), and select the Walkthrough tab. Quest Viva removes walkthroughs when you publish, so a `.quest` file never has them.

## Creating and recording a walkthrough

1. In the tree, select **Advanced**.
2. Click **+ Add Walkthrough**.
3. Give it a name that says what it does, such as "win game", "bad ending" or "the cellar puzzle".

Once a game has a walkthrough, *Walkthrough* also shows below Advanced, and its "⋯" menu has **Add Walkthrough**.

Walkthroughs aren't in the toolbar's "+ Add" menu. Like functions, timers and types, they're below Advanced.

The walkthrough editor is a list of steps that you can add, edit and reorder by hand, with **Play** and **Record** buttons above it.

**Record** opens the game, plays any steps that the walkthrough already has, and then records everything that you do from there as new steps. While you play, a banner at the top of the player shows "Recording — 3 steps". When you're done, click its stop button, and the steps show in the editor. Because recording plays the existing steps first, you can come back to a walkthrough later and carry on from where it ended.

Recording captures menu choices and yes/no answers as well as commands, so a walkthrough that goes through a conversation plays it again correctly. To see how these steps look, see [Answering menus and questions](#answering-menus-and-questions).

**Play** runs the steps without recording.

You can also play the game in the Preview first, and then save what you played as a new walkthrough. See [Saving what you played as a walkthrough](/howto/testing/preview#saving-what-you-played-as-a-walkthrough).

## Random numbers

Play and Record always start the game with the same random numbers. So a walkthrough that goes through something random, such as a dice roll, a wandering character or a `{random:...}` description, plays out the same way every time. The [`qv walkthrough`](/howto/testing/command-line#running-walkthroughs) command uses the same random numbers too.

A number called the *seed* decides which random numbers a game gets, and the same seed always gives the same numbers. To play a walkthrough with different ones, give it a **Random seed** in the walkthrough editor, which can be any whole number. A sub-walkthrough uses its parent's seed unless it has one of its own. To go back to the usual random numbers, clear the field.

Changing the seed is a quick way to check that a walkthrough doesn't only pass because of lucky dice rolls. If you know a player's seed, you can also use it to play the game with exactly the random numbers that they had.

`qv walkthrough --seed` replaces the walkthrough's own seed.

A walkthrough that you run from the Debugger's Walkthrough tab is different. It carries on from wherever the game has got to, with that game's random numbers, so anything random might turn out differently from when you recorded it.

## Reproducing a player's bug

When a player finds a problem, ask them to do these steps:

1. In the game, open **Save / Load**.
2. Click **Copy for a bug report**.
3. Paste the text into their message to you.

The text gives the game's random seed, and everything that the player typed or selected since the game started, one step per line.

To play through the player's game:

1. Add a walkthrough, and set its **Random seed** to the seed in the report.
2. Copy the lines below "Steps", and paste them into the walkthrough's add-step box. Each line becomes a separate step.
3. Click **Play**. The game goes the way it went for the player, up to the point where they found the problem.

If the report says that the player started from a saved game, the steps only begin from that save, so you need the saved game too. Ask the player to use **Save to file** and send you the file. Load it in the game with **Load from file**, and type the steps from there. The random numbers carry on from where they were when the player saved.

A game whose timers use random numbers might not play out exactly the same way. Timers run in real time, so they might not run between the same steps as they did for the player.

## Creating sub-walkthroughs

Walkthroughs often share their first half. A game with three endings, for example, has one route to the last room and then three different finishes. Instead of repeating those steps, make one walkthrough a child of another in the tree. When the child runs, it runs all of its parent's steps first.

To make a new child walkthrough:

1. Click the "⋯" button next to the parent walkthrough.
2. Select **Add Walkthrough here**.

To move a walkthrough that already exists:

1. Click the "⋯" button next to it.
2. Select **Move to…**.
3. Select the parent.

### Branching from a step

A sub-walkthrough continues from the end of its parent. To try something different partway through a walkthrough, branch it at that step:

1. Select the walkthrough.
2. In its list of steps, click the branch button next to the step where the new branch starts. Its tooltip is **Branch from here**.

The walkthrough now ends at that step, and it gets two new sub-walkthroughs:

- The first has the steps that came after that step. The walkthrough's sub-walkthroughs move into it, because they play those steps first. So every walkthrough still plays the same steps as before.
- The second is empty, and the editor selects it. This is the new branch. Click **Record** to play it from that step, or add its steps by hand.

The two get names from the walkthrough's name, such as "route_1" and "route_2". To give them better names, rename them in the tree.

The recorded output (see [Checking the output](#checking-the-output)) is split at the same step, so each walkthrough keeps the output of its own steps. The new walkthroughs use their parent's [random seed](#random-numbers). **Undo** puts everything back in one step.

The last step has no branch button. To branch there, add a sub-walkthrough.

Over time, branching gives a tree of walkthroughs, one for each way through the game, that share the steps they have in common.

## Answering menus and questions

When the game stops to ask something, an ordinary step won't do. The walkthrough has to say what type of answer it is.

| The game is waiting at | Answer it with |
|---|---|
| `Ask(...)` or the `ask` script command | `answer:yes` or `answer:no` |
| `ShowMenu(...)`, `ShowMenu (...) { }` or the `show menu` script command | `menu:` followed by the option's key |
| `Ask (...) { }` | `menu:` followed by the key of Yes or No |
| `GetInput()` | An ordinary step containing whatever the player would type |

`answer:` only understands `yes` and `no`, and any other answer stops the walkthrough with "Question response was invalid".

`menu:` takes the option's *key*, not the text on the screen. When the menu was made from a list, the key and the text are the same. When it was made from a string dictionary, the key is the dictionary key, and for a menu of objects it's the object's name:

```
take pot
menu:potato
```

If the key isn't one of the options, the walkthrough stops with "Menu response was not an option".

Some menus and questions show their options as numbered links in the game's text. You can also answer these with an ordinary step, using the option's number or its text, just as a player could type them. That's what Record writes when you click one of these links, so a recorded walkthrough might answer a menu with a plain `2`. If the menu can be cancelled, any other command closes it and then runs, as it would for a player.

If a step doesn't answer what the game is waiting for, the walkthrough stops and tells you. The message is one of these:

- "No menu response defined in walkthrough"
- "Question response not defined in walkthrough"
- "No menu is waiting for an answer", for a `menu:` step when nothing is waiting
- "No question is waiting for an answer", for an `answer:` step when nothing is waiting

`Ask (...) { }` is really a menu, so answer it with `menu:` rather than `answer:`. Its keys are the words on its Yes and No links. `event:ShowMenuResponse;` followed by the key, which is what Record writes for these menus, works too.

## Assertions

A line that starts with `assert:` checks an expression that has to be true at that point. The walkthrough prints the expression and then "Pass" or "Failed", and stops as soon as an assertion fails.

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

Assertions turn a walkthrough from "does it still get to the end?" into a real test. Check the things that the player can't see, such as a flag that you set, a score, where an object ended up, or how many turns something took.

## Checking the output

A walkthrough can also remember what the game printed at each step. After that, **Play** checks every step's output against it, and tells you about the first step whose output changed. You find the changes that you didn't mean to make, without an assertion for each one.

To keep a walkthrough's output:

1. Click **Play**.
2. Check that the game did what you expected.
3. Above the steps, click **Accept new output**.

The walkthrough now keeps the output of that run in the game file, with its steps. Each later **Play** shows one of these above the steps:

- A message that every step's output is the same as the recorded output.
- A message that names the first step whose output is different. The step is marked in the list, and the Preview has a notice at that point too. Click **Compare the output** to see the recorded output and the output now.

If the change is one that you meant to make, click **Accept new output** again. If not, fix the game, and click **Play** again. **Accept new output** shows only when every step ran.

When you edit a step, or add or remove one, the steps from there on have no recorded output, because the game might do something different from that point. Accept the output again to check them too.

A sub-walkthrough keeps the output of its own steps only. Its parent checks the steps that they share.

The comparison ignores where the lines break, so a change of spacing doesn't count. Timers that run in real time can print at different steps each time. So a walkthrough that has timers but no `tick:` steps might show changes that aren't real. Use `tick:` steps for timers, as the next section describes.

[`qv walkthrough`](/howto/testing/command-line#running-walkthroughs) checks the output too, and fails a walkthrough whose output changed. `qv walkthrough --accept` keeps the new output instead.

The output is in the game file, so it makes the file bigger. Quest Viva removes it with the walkthroughs when you publish.

## Comments

The walkthrough ignores a line that starts with `label:`. Use it to mark the sections of a long walkthrough:

```
label: the cellar
open trapdoor
down
```

## Timers and waits

A walkthrough doesn't run in real time. So if a timer has to run at a particular point, the walkthrough has to say how much time passes there. These steps do that, and they're what the Preview's **Save as walkthrough** writes:

| Step | What it does |
|---|---|
| `tick:` followed by a number of seconds | The game's clock moves on that many seconds, and any timers that are due run. |
| `wait:` | Ends the wait that the game is showing, as if the player had pressed a key. |
| `pause:` | Ends a pause that the game is showing. |
| `cancel:` | Closes a menu that the player can cancel, without choosing an option. |

For example, this walkthrough lets 10 seconds pass while the game waits, so a 10-second timer runs before the rest of the waiting script:

```
light fuse
tick:10
wait:
```

If the walkthrough has no `wait:` or `pause:` step after a wait or pause, it ends it straight away, before the next step.

A walkthrough with any `tick:` steps runs only in game time: the game's clock moves on only at its `tick:` steps, and not while the walkthrough plays. Without them, timers run in real time while it plays, as they do in the game.

[`qv walkthrough`](/howto/testing/command-line#running-walkthroughs) always ends a wait or a pause straight away. So it ignores `wait:` and `pause:` steps, and a timer that ran during a wait in the editor runs after it instead.

## Timing and display

`runtime:` prints how long the walkthrough has taken so far. You can use it as often as you like.

`delay:` sets a pause, in milliseconds, between the steps after it, so you can watch what's happening instead of seeing the whole run appear at once. It applies from that line on, and you can change it again later in the same walkthrough.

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
