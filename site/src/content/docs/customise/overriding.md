---
title: Overriding Core library functions
description: Copy a function, type, template or command out of the Core library into your game so you can change it - and what that costs you later
---

Almost all of what Quest Viva does is written in Quest script in the Core library. For example, it lists the objects in a room, finds if the player can reach something, and prints "I can't see that." This is the same language that your own game uses. You can copy any of it into your game and change it. This is **overriding**.

This page shows how to find and copy a library element, and what you can and cannot override. Most importantly, it tells you what overriding costs you later.

## Before you override

Overriding is the biggest change that you can make. First, find out if a smaller change does the job:

| You want | Try first |
|---|---|
| Different wording for a standard message | [Change the template](/howto/text/messages) - the same mechanism, already documented |
| Something to happen at the start of every game | The game's _Advanced Scripts_ tab - [`inituserinterface`](/howto/scripting/advanced-game-scripts) |
| To handle commands the parser does not recognise | `unresolvedcommandhandler`, on the same tab |
| Different behaviour for a group of objects | A [type](/customise/object-types) with the behaviour on it |
| Something to run whenever an attribute changes | A [change script](/reference/attributes/change-scripts) |

Some Core functions are there only for you to override. `GridSquareClick` has only a comment that tells you to copy it into your game. `InitUserInterface` is empty for the same reason. But unless you are writing a library, the _Advanced Scripts_ tab is easier. It is safe to replace these functions. If you replace a function that does real work, such as `ShowRoomDescription`, you must maintain it.

## Showing library elements

The library's elements are hidden in the tree by default. To show them:

1. Click the **Tree view options** button above the tree, next to the "Filter..." box.
2. Tick **Show Library Elements**.

The library's functions, commands, types and templates show in the tree in grey. They are in groups under the file that they came from, such as `Core.aslx`, `CoreCommands.aslx` and `English.aslx`. To find one quickly, type part of its name into the "Filter..." box.

This is also the fastest way to read Core and see how something works, even if you do not want to change it.

## Copying an element into your game

Select the element that you want. A banner shows across the top of the editor:

> This element comes from a library (Core.aslx) and can't be edited directly.  **Copy into your game**

Click **Copy into your game**. The element is now part of your game, the banner goes, and you can edit it like any other element. To cancel the copy, click the toolbar's **Undo** button.

Do not change the name, the parameters or the return type. The rest of Core still calls the function as if it is the original. So if you change these, it can break things in other parts of the game. Change as little as possible, and test it.

### Not only functions

You copy types, templates, dynamic templates and commands in the same way. Three of them need more information:

- **Templates** hold each standard message in the game, so you are most likely to want them. [Changing the game's messages](/howto/text/messages) tells you about them, and how to give a random response.
- **Commands** - you can also replace a command without a copy. Give your own command the same pattern. If a command in your game and a library command match the same text, the game uses your command. So a new command with the pattern `i;inv;inventory` replaces Core's `inventory`.
- **The `defaultobject` type** - each object in the game inherits this type. So if you copy it into your game and add an attribute, each object gets that attribute. See [Attributes and types](/understanding/attributes-and-types#default-attributes-for-every-object).

## What can't be overridden

Quest script does not do all of what Quest Viva does. Some functions are part of the engine, written in C#. Examples are `CapFirst`, `ToInt`, `ListCount`, `TypeOf`, `GetBoolean` and `IsRegexMatch`. Each [script command](/reference/script-commands/) is also part of the engine, such as `msg`, `if`, `foreach` and `list add`.

You cannot override these. The rule is: **if it is not in the tree when library elements show, it is not an element, and you cannot replace it.**

You can make your own function called `CapFirst`, but an expression such as `x = CapFirst(name)` does not call it. The engine looks at its own functions before the functions in Quest script. Case does not matter, so the engine also has `capfirst`. Only a statement, `CapFirst (name)` on a line of its own, calls your function. But a statement cannot use the value that a function returns.

So a function that returns a value must not have a name that the engine uses. If it does, the editor shows a warning below its return type, and `qv check` reports it. Give it a different name.

## What overriding costs you

A published game does not link to Core.aslx, but has a copy of it. When you publish, each function, type, template and command from the Core libraries goes into the `.quest` file, with your own code. The HTML export also has them. So a published game has the library as it was on the day that you published. It does not use the library of the current engine.

This is intentional. So games written years ago still play the same on a current player, even if a Core function changed or was removed since.

But while you edit, only the elements that you override stay the same. Your game file stores your copies of those. The editor loads the rest of Core again each time that you open the game. So a new version of Quest Viva fixes and improves each function that you did not change, the next time that you save or publish. When you click **Copy into your game**, that element does not get these changes. From then on, your copy is yours, with any bugs that it has.

In practice:

- Override the smallest thing that does the job. It is much better to copy one short function than the long function that calls it.
- Keep a note of what you override. For functions, **Functions** in the tree is that list. But nothing tells you *why* you changed them, so add a comment at the top of your copy.
- If something does not work correctly after you upgrade to a new version of Quest Viva, look at your overrides first. The original possibly changed, and your copy did not.
- If you can make the change with an attribute, do that.

## See also

- [Creating functions](/howto/scripting/functions) - writing your own from scratch
- [Using libraries](/customise/libraries) - packaging your changes for reuse across games
- [Editing the raw XML](/howto/scripting/raw-xml) - reading Core's source directly
- [Attributes and types](/understanding/attributes-and-types) - what `defaultobject` does
