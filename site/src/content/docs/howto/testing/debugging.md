---
title: Debugging your game
sidebar:
  order: 21
---

As you make your game, things will sometimes happen that you didn't expect, usually because you've forgotten to set something up, or you've made a mistake in a script command.

Quest Viva has the Debugger to help. It lets you keep an eye on what's going on inside your game while you're testing it, and change things to try out a fix without editing the game.

## Opening the Debugger

1. In the editor, click "Preview" to run your game.
2. At the top of the Preview pane, click **Debugger**.

The Debugger opens below the editor, across the whole window, so it doesn't cover the game. On a narrow screen, such as a phone's, the Preview fills the editor, and the Debugger opens over the game, in a window of its own.

If you play the game in a tab of its own, click "Debug" at the top of the player. The "Debug" button is also there whenever you play an `.aslx` file rather than a published game, such as:

- one of your own games that you opened with "Open a game file…" on the Play tab
- a game from [`qv preview`](/howto/testing/command-line#previewing-in-the-browser)
- a game on a web server that you opened with the player's `?url=` link

It isn't there when you play a published `.quest` file.

![](/images/Debugger.png)

The Debugger doesn't stop the game, so you can keep it open while you play. It updates after every turn, so you can watch attributes change as you type commands.

Below the editor, you can do these things:

- To change its height, drag its top edge. The editor remembers the height for next time.
- To close it, click **Debugger** at the top of the Preview pane again. You can also click the close button at its top right.

If you close the Preview, the Debugger stays open, but it's empty until you click "Preview" again.

When the Debugger is a window over the game, you can do these things:

- To move it, drag its title bar.
- To change its size, drag the bottom-right corner.

To make the list or the attributes wider, drag the divider between them.

The Preview also has **Restart** and **Replay to here** buttons, which start the game again with your changes without closing the Preview. See [Testing in the Preview](/howto/testing/preview).

## Viewing attributes

Use the tabs at the top to select what to look at: objects, exits, commands, the game itself, turn scripts or timers, as well as your [walkthroughs](#running-walkthroughs) and the [errors](#listing-errors) so far. Select an item from the list on the left to see its current attributes.

Attributes that come from a type show in grey. There are usually quite a few of these, because every object inherits the "defaultobject" type, which has many default attributes. The Source column shows where each attribute comes from: the object itself, or the name of the type that it comes from.

There can be a lot of attributes. To find the one that you want:

- Type in the search box. Then only the attributes that match show.
- Click a column heading to sort by that column. Click it again to reverse the order.
- Click "Name" above the list on the left to reverse the order of the list.

You can also drag the edges of the column headings to change the width of the columns.

In the Debugger below the editor, click "Show in editor" to select the item in the editor. Objects that the game makes while it runs, with `clone` for example, aren't in the editor.

## Changing attributes

1. In the attribute table, click the row of the value. A box with the current value shows at the bottom.
2. Edit the value.
3. Click "Apply".

Quest Viva reads what you type as the right-hand side of a script that sets the attribute. So:

- Put strings in quotes, such as `"a rusty key"`.
- Booleans are `true` or `false`.
- Numbers are just the number, such as `42`.
- Objects are the object's name, without quotes, such as `kitchen`.

You can also type an expression, such as `player.parent` or `game.score + 10`. If what you type isn't valid, the error shows below the box, and nothing changes.

Setting an attribute here works just as if a script had done it, so if the object has a change script for that attribute, that runs too. For example, if you set `player.parent` to another room, the player's `changedparent` script runs and describes the new room, just as if the player had walked there.

You can only change strings, numbers, booleans and objects. You can look at lists, dictionaries and scripts, but you can't edit them.

Changes only last until the game starts again, and they don't go into your game file. Once you've found a fix that works, make the change in the editor.

## Running walkthroughs

The Walkthrough tab lists your game's [walkthroughs](/howto/testing/walkthroughs). Select one to see its steps, then click "Run" to play them. To stop a walkthrough while it's running, click "Cancel".

## Reading error messages

When a script goes wrong, the player prints "[Sorry, an error occurred]", followed by a line that starts with "Error running script:" or "Error evaluating expression:". The rest of that line is the useful part:

| Message | What it usually means |
|---|---|
| Unknown object or variable 'x' | Nothing called `x` exists at that point. It might be a misspelt object name, a local variable that was never set, or a variable used inside a `ShowMenu (...) { }` block that belongs to the script outside it (see [Asking the player](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting)) |
| Function did not return a value | A function with a return type reached the end of its script without a `return` - usually a missing `return` on one branch of an `if` |
| Too few parameters passed to X function | The call doesn't match the function's parameter list - see [Functions](/howto/scripting/functions#parameters) |
| Error evaluating expression '…': The input string 'abc' was not in a correct format | `ToInt` or `ToDouble` was given something that isn't a number - typically what the player typed at a `GetInput()`. Check it with `IsInt` first |
| X function can't take … | A built-in function got the wrong number of values, or a type of value that it doesn't take, such as a double as the length for `Left`, or an object where it needs a string. The message lists what it was given. Check the function's reference page for what it accepts, and use `TypeOf` to find out what a variable really holds |

In the editor's Preview, the error also tells you where it happened: the element and attribute that the script is in, and the statement that failed. Click "Show in editor" to go straight to that script. The script stops at the error, so anything that you expected to happen after that point didn't, and that's often what you notice first.

Not everything that looks like a problem is an error. "I don't understand your command." means that nothing matched what the player typed, and "I can't see that." means that a command matched, but the object that it named isn't in scope. For that one, see [Scope](/howto/commands/scope).

## Listing errors

The Errors tab lists the errors since the game started, newest first, and shows how many there are on the tab. It updates as they happen, including errors in timer scripts. For an error in a script, it gives:

- the error message
- the element and attribute that the script is in
- the statement that failed

For a script that an object inherits from a type, it gives the type, with the object that the script ran for in brackets. For a script in a library, it gives the library's file. In the editor's Preview, each error also has a "Show in editor" link. A few errors happen outside any script, such as while the game is handling a command, and for those it can only give the message.

The tab keeps the last 50 errors, and it starts empty again when you restart the game. It's a handy way to catch an error that scrolled past while you were playing, or to see how often the same one comes up.
