---
title: Debugging your game
sidebar:
  order: 21
---

While you make your game, sometimes things happen that you did not expect. Usually, this is because you forgot to set something up, or you made a mistake in a script command.

Quest Viva has the Debugger to help you. While you test your game, it shows what happens in your game. You can also use it to change things and try a fix, and you do not have to edit the game.

## Opening the Debugger

1. In the editor, click "Preview" to run your game.
2. At the top of the Preview pane, click **Debugger**.

The Debugger opens below the editor, across the whole window. So it does not cover the game. On a narrow screen, such as a phone, the Preview fills the editor. There, the Debugger opens over the game, in a window of its own.

If you play the game in a tab of its own, click "Debug" at the top of the player. The "Debug" button is also there when you play an `.aslx` file, not a published game. For example:

- one of your own games that you opened with "Open a game file…" on the Play tab
- a game from [`qv preview`](/howto/testing/command-line#previewing-in-the-browser)
- a game on a web server that you opened with the player's `?url=` link

It is not there when you play a published `.quest` file.

![](/images/Debugger.png)

The Debugger does not stop the game, so you can keep it open while you play. It updates after each turn, so you can see the attributes change while you type commands.

Below the editor, you can do these things:

- To change its height, drag its top edge. The editor keeps the height for next time.
- To close it, click **Debugger** at the top of the Preview pane again. You can also click the close button at its top right.

If you close the Preview, the Debugger stays open, but it is empty. It fills again when you click "Preview".

When the Debugger is a window over the game, you can do these things:

- To move it, drag its title bar.
- To change its size, drag the bottom-right corner.

To make the list or the attributes wider, drag the divider between them.

In the Preview, there are also **Restart** and **Replay to here** buttons. They start the game again with your changes, and they do not close the Preview. See [Testing in the Preview](/howto/testing/preview).

## Viewing attributes

Use the tabs at the top to select what to look at. There are tabs for objects, exits, commands, the game itself, turn scripts and timers. There are also tabs for your [walkthroughs](#running-walkthroughs) and for the [errors](#listing-errors). Select an item from the list on the left to see its current attributes.

Attributes that come from a type show in grey. Usually, there are many of these. Each object inherits the "defaultobject" type, which has many default attributes. The Source column shows where each attribute comes from. This is the object itself, or the name of the type that the attribute comes from.

There can be many attributes. To find the attribute that you want:

- Type in the search box. Then only the attributes that match show.
- Click a column heading to sort by that column. Click it again to reverse the order.
- Click "Name" above the list on the left to reverse the order of the list.

You can also drag the edges of the column headings to change the width of the columns.

In the Debugger below the editor, click "Show in editor" to select the item in the editor. The game can make objects while it runs, for example with `clone`. These objects are not in the editor.

## Changing attributes

1. In the attribute table, click the row of the value. A box with the current value shows at the bottom.
2. Edit the value.
3. Click "Apply".

Quest Viva reads what you type as the right side of a script that sets the attribute. So:

- Put strings in quotes, for example `"a rusty key"`.
- Booleans are `true` or `false`.
- Numbers are only the number, for example `42`.
- Objects are the object's name, without quotes, for example `kitchen`.

You can also type an expression, such as `player.parent` or `game.score + 10`. If what you type is not correct, the error shows below the box, and nothing changes.

When you set an attribute here, it is the same as when a script sets it. So if the object has a change script for that attribute, the change script also runs. For example, set `player.parent` to a different room. Then the player's `changedparent` script runs. It describes the new room, as if the player walked there.

You can change only strings, numbers, booleans and objects. You can look at lists, dictionaries and scripts, but you cannot edit them.

Changes stay only until the game starts again. They do not go into your game file. When you find a fix that works, make the change in the editor.

## Running walkthroughs

The Walkthrough tab shows your game's [walkthroughs](/howto/testing/walkthroughs). Select one to see its steps. Then click "Run" to play them. To stop a walkthrough while it runs, click "Cancel".

## Reading error messages

When a script goes wrong, the player prints "[Sorry, an error occurred]". After this, there is a line that starts with "Error running script:" or "Error evaluating expression:". The rest of that line is the useful part:

| Message | What it usually means |
|---|---|
| Unknown object or variable 'x' | Nothing called `x` exists at that point. It can be a misspelt object name, or a local variable that was never set. It can also be a variable in a `ShowMenu (...) { }` block that is from the script outside the block. See [Asking the player](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting) |
| Function did not return a value | A function with a return type reached the end of its script without a `return` - usually a missing `return` on one branch of an `if` |
| Too few parameters passed to X function | The call doesn't match the function's parameter list - see [Functions](/howto/scripting/functions#parameters) |
| Error evaluating expression '…': The input string 'abc' was not in a correct format | `ToInt` or `ToDouble` was given something that isn't a number - typically what the player typed at a `GetInput()`. Check it with `IsInt` first |
| X function can't take … | A built-in function got the wrong number of values, or a type of value that it does not take. For example, it got a double as the length for `Left`, or an object where it needs a string. The message lists the values that it got. Check the function's reference page for the values that it takes. Use `TypeOf` to find what a variable really holds |

In the editor's Preview, the error also tells you where it happened. It gives the element and attribute that the script is in, and the statement that failed. Click "Show in editor" to go directly to that script. The script stops at the error. So the things that you expected after that point did not happen. Often, the player sees this first.

Some things look like problems, but are not errors. "I don't understand your command." means that nothing matched what the player typed. "I can't see that." means that a command matched, but the object that it named is not in scope. For this, see [Scope](/howto/commands/scope).

## Listing errors

The Errors tab shows the errors since the game started, with the newest first. The tab also shows the number of errors. It updates when each error happens, including errors in timer scripts. For an error in a script, it gives:

- the error message
- the element and attribute that the script is in
- the statement that failed

Some scripts are on a type that an object inherits. For these, it gives the type, and the object that the script ran for is in brackets. For a script in a library, it gives the library's file. In the editor's Preview, each error also has a "Show in editor" link. Some errors happen outside a script, for example while the game handles a command. For these, it can give only the message.

The tab keeps the last 50 errors. When you start the game again, the list becomes empty. It is a good way to find an error that went past while you played. You can also see how often the same error happens.
