---
title: Overriding Core library functions
description: Copy a function, type, template or command out of the Core library into your game so you can change it - and what that costs you later
---

Almost everything that Quest Viva does is written in Quest script, in the Core library. That includes listing the objects in a room, working out whether the player can reach something, and saying "I can't see that." It's the same language that your own game uses, so you can copy any of it into your game and change it. This is called **overriding**.

This page shows you how to find and copy a library element, and what you can and can't override. Most importantly, it explains what overriding costs you later.

## Before you override

Overriding is the most drastic way to change something. Check first whether there's a simpler one:

| You want | Try first |
|---|---|
| Different wording for a standard message | [Change the template](/howto/text/messages) - the same mechanism, already documented |
| Something to happen at the start of every game | The game's _Advanced Scripts_ tab - [`inituserinterface`](/howto/scripting/advanced-game-scripts) |
| To handle commands the parser doesn't recognise | `unresolvedcommandhandler`, on the same tab |
| Different behaviour for a group of objects | A [type](/customise/object-types) with the behaviour on it |
| Something to run whenever an attribute changes | A [change script](/reference/attributes/change-scripts) |

Some Core functions only exist so that you can override them. `GridSquareClick` has nothing in it except a comment that tells you to copy it into your game. `InitUserInterface` is empty for the same reason, although the _Advanced Scripts_ tab is easier unless you're writing a library. It's safe to replace these. Replacing a function that does real work, such as `ShowRoomDescription`, is a bigger commitment, because from then on you have to look after your copy.

## Showing library elements

The library's elements are hidden in the tree by default. To show them:

1. Click the **Tree view options** button above the tree, next to the "Filter..." box.
2. Tick **Show Library Elements**.

The library's functions, commands, types and templates show in the tree in grey, grouped under the file that they came from, such as `Core.aslx`, `CoreCommands.aslx` and `English.aslx`. To find one quickly, type part of its name into the "Filter..." box.

This is also the fastest way to read Core and see how something works, even if you don't want to change it.

## Copying an element into your game

Select the element that you want. A banner shows across the top of the editor:

> This element comes from a library (Core.aslx) and can't be edited directly.  **Copy into your game**

Click **Copy into your game**. The element is now part of your game, the banner disappears, and you can edit it like any other element. If you change your mind, click the toolbar's **Undo** button.

Do not change the name, the parameters or the return type. The rest of Core still calls the function as if it were the original, so changing these can break things in completely different parts of the game. Change as little as you can, and test it.

### Not only functions

You can copy types, templates, dynamic templates and commands in the same way. Three of them are worth knowing more about:

- **Templates** hold all the standard messages in the game, so they're what you're most likely to want to change. [Changing the game's messages](/howto/text/messages) covers them, including how to give a random response.
- **Commands** can also be replaced without copying anything. If a command in your game and a library command match the same text, the game uses yours, so just give your own command the same pattern. For example, a new command with the pattern `i;inv;inventory` replaces Core's `inventory`.
- **The `defaultobject` type** is inherited by every object in the game. If you copy it into your game and add an attribute, every object gets that attribute. See [Attributes and types](/understanding/attributes-and-types#default-attributes-for-every-object).

## What can't be overridden

Not everything that Quest Viva does is written in Quest script. Some functions are part of the engine itself, which is written in C#, such as `CapFirst`, `ToInt`, `ListCount`, `TypeOf`, `GetBoolean` and `IsRegexMatch`. So is every [script command](/reference/script-commands/), such as `msg`, `if`, `foreach` and `list add`.

You can't override any of these. The rule is simple: **if it isn't in the tree when library elements are showing, it isn't an element, and you can't replace it.**

You can make your own function called `CapFirst`, but an expression such as `x = CapFirst(name)` won't call it. The engine looks at its own functions before the ones written in Quest script, and it ignores capital letters, so calling yours `capfirst` doesn't help. Only a statement, `CapFirst (name)` on a line of its own, calls your function, and a statement can't use the value that a function returns.

So if your function returns a value, don't give it a name that the engine already uses. If you do, the editor shows a warning below its return type, and `qv check` reports it.

## What overriding costs you

A published game doesn't link to Core.aslx: it has its own copy. When you publish, every function, type, template and command from the Core libraries goes into the `.quest` file (or the HTML export) along with your own code. So a published game keeps the library as it was on the day that you published, whatever version of Quest Viva plays it.

This is deliberate. It's why games written years ago still play the same today, even if a Core function has been changed or removed since.

While you're still editing, though, only the elements that you've overridden are frozen. Your game file stores your own copies of those, and the editor loads the rest of Core fresh each time you open the game. So if a new version of Quest Viva fixes or improves a function that you haven't overridden, your game gets the change the next time you save or publish.

Once you click **Copy into your game**, that element stops getting those changes. From then on your copy is yours, bugs and all.

In practice:

- Override the smallest thing that does the job. Copying one short function costs you far less than copying the long one that calls it.
- Keep a note of what you've overridden. For functions, **Functions** in the tree is that list, but it doesn't tell you *why* you changed them, so add a comment at the top of your copy.
- If something behaves oddly after you upgrade to a new version of Quest Viva, look at your overrides first. The original might have changed when your copy didn't.
- If you can make the change by setting an attribute instead, do that.

## See also

- [Creating functions](/howto/scripting/functions) - writing your own from scratch
- [Using libraries](/customise/libraries) - packaging your changes for reuse across games
- [Editing the raw XML](/howto/scripting/raw-xml) - reading Core's source directly
- [Attributes and types](/understanding/attributes-and-types) - what `defaultobject` does
