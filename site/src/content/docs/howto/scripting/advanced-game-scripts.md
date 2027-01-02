---
title: Advanced game scripts
description: The game's Advanced Scripts tab - inituserinterface, unresolvedcommandhandler and scopebackdrop
sidebar:
  order: 9
---

The game object's _Advanced Scripts_ tab has three scripts that aren't tied to a moment in the story, the way the [start script and room scripts](/understanding/when-scripts-run) are. Each one lets you take over something that Quest Viva would otherwise do itself.

The tab is hidden until you show it:

1. Select the game object, and open the _Features_ tab.
2. Select **Show advanced scripts for the game object**.

| Script | Runs when |
|---|---|
| **User interface initialisation script** (`inituserinterface`) | Before the game shows anything, at the start of the game and every time that the player loads a saved game |
| **Unresolved command script** (`unresolvedcommandhandler`) | The player types something that Quest Viva can't match to any command or verb |
| **Backdrop scope script** (`scopebackdrop`) | Quest Viva works out which objects are present, which happens many times in each turn |

## The user interface initialisation script

`inituserinterface` is the earliest place where your own code can run. It runs before the title, the start script and the first room description, so anything that changes how the game looks should go here, not in the start script. If you put it in the start script instead, the player sees the default appearance for a moment first.

It also runs *again* every time that the player loads a saved game. The start script doesn't, because it belongs to the start of the story, and a loaded game is already part of the way through. A new browser window doesn't have the changes that your own JavaScript made to the page, so your game has to make them again, in `inituserinterface`:

```quest
JS.QuestUI.setInterfaceString ("InventoryLabel", "You are holding")
JS.setUpMyControls ()
```

You might need this script less than you think. Quest Viva applies the game's **Stylesheet** again by itself, and so it does with anything set by the script commands in the Interface category, such as a pane that you added. See [Changing the interface during play](/customise/interface-scripts).

Don't print anything from this script. At the start of the game, it runs before the title, so your text would show above the title.

At the start of a new game, `game.pov` isn't set yet when this script runs, so the script can't find out where the player is.

There is also a function called `InitUserInterface`, which is empty in Core and which you can [override](/howto/scripting/functions#overriding-a-built-in-function) with your own. It runs at the same times, directly before the `inituserinterface` script. Use the script on this tab unless you're writing a library. In a library, override the function instead, so that the tab stays free for the game that includes your library.

## The unresolved command script

When Quest Viva can't match what the player typed to any command or verb, it prints the `UnrecognisedCommand` template, "I don't understand your command.", and the turn ends. If you add an `unresolvedcommandhandler` script, yours runs instead. The string variable `command` has what the player typed:

```quest
msg ("You try to " + command + ", but nothing comes of it.")
```

You can use it to do these things:

- **Give the game its own voice.** Every player sees this message, and it usually sounds nothing like the rest of the game. If you only want different wording, you don't need this script at all: change the `UnrecognisedCommand` [template](/howto/text/messages) instead. Use the script when the reply should vary.
- **Record what players type.** Collecting the text that didn't match while you test tells you which verbs your players expect that your game doesn't have yet.
- **Read the text yourself.** You have the player's text, so you can do your own matching. For example, you can make a system of magic words, or a conversation mode where anything typed is speech. Or you can remove "please" from the start of the text and try again.

You don't need to worry about turn scripts here. An unrecognised command never completes a turn, so turn scripts don't run after one anyway, and `SuppressTurnscripts` in this script does nothing.

This script only gets text that matched nothing at all. A command that matched, but named an object that isn't there ("I can't see that."), never gets to it. For that, see [Scope](/howto/commands/scope).

## The backdrop scope script

Quest Viva often has to work out which objects are present. For example, it does this when it:

- finds the wall for LOOK AT WALL
- decides whether TAKE LAMP can reach the lamp
- makes the list of things that the player can see

Each time, it runs `scopebackdrop`, if the game has one. The script gets an object list called `items`, which has all the objects that Quest Viva found, and anything you add to that list counts as present too. It also gets `room`, the room whose objects Quest Viva is working out. That's usually the player's room, but not always.

That's how you can give a game walls, a floor, a sky or a river without making a copy of them in every room:

```quest
list add (items, walls)
list add (items, floor)
list add (items, ceiling)
```

Keep the objects themselves somewhere that the player can never go, and mark them as scenery so that they don't show in every room description.

Be careful about these three things:

- You must add to the `items` list that the script gets. Making a new list and returning it, or using `ListCombine`, has no effect, because Quest Viva goes on to use the list that it gave the script.
- This script runs many times in each turn, so keep it short. If it loops over every object in the game, the game gets slower.
- Do not use scope functions such as `ScopeReachable` in this script. In it, they give the room's objects without the backdrop objects. To check whether an object is present, use `ListContains (items, car)`.

[Scope](/howto/commands/scope) covers this in full, along with the other ways to change what a command can reach.

## See also

- [When scripts run](/understanding/when-scripts-run) - every other script that fires by itself
- [Scope](/howto/commands/scope)
- [Styling the player with CSS](/customise/css)
