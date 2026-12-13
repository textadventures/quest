---
title: When scripts run
description: Every script that runs by itself - at the start of the game, on entering or leaving a room, every turn - and the order they run in
sidebar:
  order: 10
---

The player causes most of what happens in a game. They type a command, or click a verb, and a script runs. But some scripts run at a moment in the game, not for a command. Examples are when the game starts, when the player arrives in a room, and when a turn ends.

This page is the map of those scripts. It shows where each script is, when it runs, and what it is useful for.

| When you want something to happen | Use |
|---|---|
| Once, as the game begins | The game's [start script](#start-script) |
| Once, as the game begins, but set up per object | An [object initialisation script](#object-initialisation-scripts) |
| Before anything is drawn, and again when a saved game is loaded | [`inituserinterface`](/howto/scripting/advanced-game-scripts) |
| Whenever the player enters any room | The game's ["script when entering a room"](#script-when-entering-a-room) |
| Whenever the player enters or leaves one particular room | That room's [_Scripts_ tab](#the-room-scripts-tab) |
| Only the first time the player enters a room | That room's [first-time scripts](#the-first-time-variants) |
| After every turn | A [turn script](/howto/time/time-turns-and-timers) |
| A set number of turns or seconds from now | A [timer or turn timeout](/howto/time/time-turns-and-timers) |
| Whenever a particular attribute changes | A [change script](/reference/attributes/change-scripts) |
| When Quest Viva can't make sense of what the player typed | [`unresolvedcommandhandler`](/howto/scripting/advanced-game-scripts) |

## The game _Scripts_ tab

The _Scripts_ tab of the game object holds the scripts for the full game.

### Start script

The start script runs one time, when the game begins. Most games do their setup here. For example, they give the player the objects that they start with, and set attributes that the rest of the game reads. They can also set a random value, start a timer or print an introduction.

```quest
msg ("You wake up with no memory of the last three days.")
player.hasmap = false
MoveObject (torch, player)
```

The start script runs *before* the game shows the first room description. So any text that you print here shows above it. And the player sees any change that you make to the starting room in its description.

But some other things happen first:

1. The `inituserinterface` script on the [_Advanced Scripts_ tab](#the-game-advanced-scripts-tab) runs, if the game has one. This is the earliest that your own code can run, before anything is drawn.
2. The game prints the title and author, if "Display title and author when the game begins" is ticked on the _Setup_ tab.
3. The game finds the player object, and sets up the status attributes and verb lists.

Then the start script runs. After it, each object's [initialisation script](#object-initialisation-scripts) runs, and then the starting room's entry sequence.

Turn scripts do not run during the start script. To run them one time before the player's first command, call `RunTurnScripts` at the end of your start script.

### Script when entering a room

This script runs each time that the player enters a room, in all rooms. It is the game's version of a room's own "after entering" script. Use it for things that happen on each move. For example, count the rooms visited, check if a monster has caught the player, or update a status attribute.

```quest
game.roomsvisited = game.roomsvisited + 1
```

It also runs when a script moves the player, not only when they go through an exit. This is because it is part of the sequence for entering a room, not part of the `GO` command.

### Turn scripts

The list at the bottom of the tab holds the game's [turn scripts](/howto/time/time-turns-and-timers). These scripts run after each turn that the player takes, in all parts of the game. Add one here, or with "+ Add" on the toolbar when "game" is selected in the tree. To turn it on and off during play, give it a name.

A turn script that you make here belongs to the game, so it always runs. A turn script on a room's _Scripts_ tab runs only while the player is in that room.

Turn scripts run at the end of a turn, after everything else. When the player moved, they run after all of the new room's entry scripts. They do not run after a command that Quest Viva did not understand. The [Time, turns and timers](/howto/time/time-turns-and-timers#what-counts-as-a-turn) page lists the other things that do not count as a turn.

## The game _Advanced Scripts_ tab

Tick "Show advanced scripts for the game object" on the game's _Features_ tab, and a second tab shows. It holds three scripts that do not run at a moment in the story:

- `inituserinterface`, which runs before anything is drawn, and again each time that the player loads a saved game
- `unresolvedcommandhandler`, which runs when Quest Viva cannot match what the player typed
- `scopebackdrop`, which adds objects to what commands can see

See [Advanced game scripts](/howto/scripting/advanced-game-scripts) for what each one does.

## The room _Scripts_ tab

Each room has its own _Scripts_ tab. It holds the scripts that run as the player arrives and leaves. (Objects that are not rooms do not have this tab, because the player cannot enter them.)

### Before and after entering

"Before entering the room" runs before the room description shows, and "after entering the room" runs after it. This is why there are two. Use "before" to change the room, so that the description is correct. Use "after" to add something that happens when the player is in the room.

```quest
// Before entering: make sure the description will mention the fire
if (not fireplace.lit) {
  fireplace.look = "The fireplace is cold and black."
}
```

```quest
// After entering
msg ("Somewhere above you, a floorboard creaks.")
```

### The first-time variants

"Before entering the room for the first time" and "after entering the room for the first time" run only on the player's first visit. Quest Viva uses the room's `visited` attribute for this, so you do not need your own flag. It sets `visited` to true just after the "after entering the room for the first time" script.

Use these for text and events that must not happen again:

```quest
msg ("You have never seen so many books in one place.")
IncreaseScore (5)
```

### After leaving

"After leaving the room" runs when the player leaves for a different room. It runs on the room that the player leaves, at the *start* of the move, before the new room's scripts.

### Turn scripts and commands

The two lists at the bottom of the tab hold turn scripts and [commands](/howto/commands/how-commands-work#commands-for-one-room) for this room. Both work only in the room. A turn script here runs only while the player is in this room. The game knows a command here only while the player is in this room. So you can give one place a verb that has no meaning in other places.

### The order of events

When the player moves from one room to another, things happen in this order:

1. the old room's "after leaving" script
2. the new room's "before entering for the first time" script, if this is the first visit
3. the new room's "before entering" script
4. the location bar, map and room picture are updated
5. the room description is shown
6. the game object's "script when entering a room"
7. the new room's "after entering for the first time" script, if this is the first visit
8. the new room is marked as visited
9. the new room's "after entering" script
10. the turn scripts that are in scope

Each script finishes before the next one starts. A script can stop to ask the player something, with `GetInput()`, `Ask()` or `ShowMenu()`. Then it waits where it is, and all that comes after it also waits. The room description and the other scripts wait until the player answers. Then the sequence continues from that point.

A script in this sequence can move the player to a different room, for example a trapdoor in "after entering the room for the first time". Then the sequence for the first room stops, and the sequence for the new room starts. The first room is marked as visited only if the sequence got to step 7. So if "before entering" sends the player back, the first-time scripts still run when the player gets into the room later.

At the start of the game, there is no old room, so step 1 does not happen. Step 10 also does not happen. The sequence runs after the game's start script and the object initialisation scripts.

## Object initialisation scripts

An object can have its own script that runs one time when the game starts. Tick "Run an initialisation script for this object" on the object's _Features_ tab, and an _Initialisation script_ tab shows.

Initialisation scripts run just after the game's start script, for each object in the game in turn. Use them when an object's setup belongs with the object, not in one long start script. They are very useful for objects that get their scripts from a [type](/customise/object-types) or a [library](/customise/libraries). These cannot add to the game's start script.

```quest
this.originalparent = this.parent
this.timesmoved = 0
```

The game's start script finished before this, so an initialisation script can use anything that it set up. But it cannot know if another object's initialisation script ran. Do not depend on the order in which objects run their scripts.

Initialisation scripts also run for [clones](/howto/scripting/clones), but only if you make the clone with `CloneObjectAndInitialise`. The other cloning functions copy the script, but do not run it. Usually, this is what you want. A clone made during the game rarely needs the same setup as an object that was there at the start.

## Scripts attached to an attribute

A [change script](/reference/attributes/change-scripts) runs each time that a particular attribute changes, whatever part of the game changed it. For example, an attribute called `changedhits` on the player runs each time that `player.hits` is set. This can be from a trap, a poison or a fight. So you write the check for death only one time, not after each line that can hurt the player.

To add one, go to the object's _Attributes_ tab. Select the attribute, and click the "Add Change Script" button.

## Timers and delayed events

Turn scripts run "every turn". For "in three turns", "in ten seconds" or "every twenty seconds", see [Time, turns and timers](/howto/time/time-turns-and-timers). It tells you about turn scripts, `SetTurnTimeout`, timers and `SetTimeout`, and what counts as a turn.

## See also

- [Time, turns and timers](/howto/time/time-turns-and-timers)
- [Advanced game scripts](/howto/scripting/advanced-game-scripts)
- [Change scripts](/reference/attributes/change-scripts)
- [Asking the player](/howto/scripting/asking-the-player), for what happens when a script stops half-way to wait for an answer
