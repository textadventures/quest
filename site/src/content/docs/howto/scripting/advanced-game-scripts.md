---
title: Advanced game scripts
description: The game's Advanced Scripts tab - inituserinterface, unresolvedcommandhandler and scopebackdrop
sidebar:
  order: 9
---

The game object's _Advanced Scripts_ tab has three scripts. They do not run at a specific point in the story, as the [start script and room scripts](/understanding/when-scripts-run) do. With each one, you can replace something that Quest Viva usually does itself.

The tab is hidden until you show it:

1. Select the game object, and open the _Features_ tab.
2. Select **Show advanced scripts for the game object**.

| Script | Runs when |
|---|---|
| **User interface initialisation script** (`inituserinterface`) | Before the game shows anything. This is at the start of the game, and each time that the player loads a saved game |
| **Unresolved command script** (`unresolvedcommandhandler`) | The player types something that Quest Viva cannot match to a command or verb |
| **Backdrop scope script** (`scopebackdrop`) | Quest Viva finds which objects are present. This happens many times in each turn |

## The user interface initialisation script

`inituserinterface` is the first place where your own code can run. It runs before the title, before the start script, and before the first room description. So put anything that changes how the game looks here, not in the start script. If not, the player sees the default appearance for a short time first.

It also runs *again* each time that the player loads a saved game. The start script does not, because it is for the start of the story, and a loaded game is already partly played. A new browser window does not have the changes that your own JavaScript made to the page. So your game must do them again, in `inituserinterface`:

```quest
JS.QuestUI.setInterfaceString ("InventoryLabel", "You are holding")
JS.setUpMyControls ()
```

Usually, you need this script less than you think. Quest Viva applies the game's **Stylesheet** again itself. It also applies again the changes from the script commands in the Interface category, such as a pane that you added. See [Changing the interface during play](/customise/interface-scripts).

Do not print anything from this script. At the start of the game, it runs before the title, so your text shows above the title.

At the start of a new game, `game.pov` is not set yet when this script runs. So the script cannot find where the player is.

There is also a function called `InitUserInterface`. It is empty in Core, and you can [override](/howto/scripting/functions#overriding-a-built-in-function) it with your own. It runs at the same times, immediately before the `inituserinterface` script. Usually, use the script on this tab. But if you write a library, override the function. Then the tab stays free for the game that includes your library.

## The unresolved command script

Sometimes Quest Viva cannot match what the player typed to a command or verb. Then it prints the `UnrecognisedCommand` template, "I don't understand your command.", and the turn ends. If you add an `unresolvedcommandhandler` script, your script runs, not the template. The string variable `command` has what the player typed:

```quest
msg ("You try to " + command + ", but nothing comes of it.")
```

You can use it to do these things:

- **Give the game its own voice.** Each player sees this message, and usually it sounds different from the rest of the game. If you only want different words, you do not need this script. Change the `UnrecognisedCommand` [template](/howto/text/messages). Use the script when the reply must change.
- **Record what players type.** While you test, keep the text that did not match. Then you know which verbs your players expect that your game does not have yet.
- **Read the text yourself.** You have the player's text, so you can match it yourself. For example, you can make a system of magic words, or a conversation mode where all typed text is speech. Or you can remove "please" from the start of the text and try again.

You do not have to think about turn scripts here. An unrecognised command never completes a turn. So turn scripts do not run after it, and `SuppressTurnscripts` in this script does nothing.

This script gets only text that matched nothing. Sometimes a command matches, but the object that the player typed is not there ("I can't see that."). This text never gets to the script. For this, see [Scope](/howto/commands/scope).

## The backdrop scope script

Quest Viva often must find which objects are present. For example, it does this when it:

- finds the wall for LOOK AT WALL
- finds if TAKE LAMP can reach the lamp
- makes the list of things that the player can see

Each time, it runs `scopebackdrop`, if the game has one. The script gets an object list called `items`, which has all the objects that Quest Viva found. Each object that you add to that list is also present. The script also gets `room`. This is the room whose objects Quest Viva finds. Usually, it is the player's room, but not always.

So you can give a game walls, a floor, a sky or a river. You do not have to make a copy of them in each room:

```quest
list add (items, walls)
list add (items, floor)
list add (items, ceiling)
```

Put the objects themselves in a place that the player cannot go to. Mark them as scenery, so that they do not show in each room description.

Be careful about these three things:

- You must add to the `items` list that the script gets. Do not make a new list and give it back, or use `ListCombine`. These have no effect, because Quest Viva uses the list that it gave the script.
- This script runs many times in each turn, so keep it short. If it goes through each object in the game, the game becomes slower.
- Do not use scope functions such as `ScopeReachable` in this script. In it, they give the room's objects without the backdrop objects. To find if an object is present, use `ListContains (items, car)`.

[Scope](/howto/commands/scope) tells you more about this, and about the other ways to change what a command can reach.

## See also

- [When scripts run](/understanding/when-scripts-run) - every other script that fires by itself
- [Scope](/howto/commands/scope)
- [Styling the player with CSS](/customise/css)
