---
title: When scripts run
description: Every script that runs by itself - at the start of the game, on entering or leaving a room, every turn - and the order they run in
sidebar:
  order: 10
---

The player drives most of what happens in a game: they type a command, or click a verb, and a script runs. But some scripts are tied to moments in the game rather than to a command, such as the game starting, the player arriving in a room, or a turn ending.

This page is the map of those scripts: where each one is, when it runs, and what it's good for.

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

The _Scripts_ tab of the game object holds the scripts that apply to the whole game.

### Start script

The start script runs once, as the game begins. It's where most games do their setup, such as giving the player their starting objects and setting attributes that the rest of the game reads. It's also a good place to set a random value, start a timer or print an introduction.

```quest
msg ("You wake up with no memory of the last three days.")
player.hasmap = false
MoveObject (torch, player)
```

The start script runs *before* the game shows the first room description, so anything that you print here shows above it. Any change that you make to the starting room shows in the description that the player sees.

A few other things happen first, though:

1. The `inituserinterface` script on the [_Advanced Scripts_ tab](#the-game-advanced-scripts-tab) runs, if the game has one. This is the earliest that your own code can run, before anything is drawn.
2. The game prints the title and author, if "Display title and author when the game begins" is ticked on the _Setup_ tab.
3. The game finds the player object, and sets up the status attributes and verb lists.

Then the start script runs, followed by every object's [initialisation script](#object-initialisation-scripts), and then the starting room's entry sequence.

Turn scripts don't run during the start script. If you want them to run once before the player's first command, call `RunTurnScripts` at the end of your start script.

### Script when entering a room

This script runs every time that the player enters any room. It's the game-wide version of a room's own "after entering" script, so it's useful for anything that should happen on every move. You might count the rooms visited, check whether a monster has caught up with the player, or update a status attribute.

```quest
game.roomsvisited = game.roomsvisited + 1
```

It also runs when a script moves the player, not just when they walk through an exit, because it's part of the sequence for entering a room rather than part of the `GO` command.

### Turn scripts

The list at the bottom of the tab holds the game's [turn scripts](/howto/time/time-turns-and-timers), which run after every turn that the player takes, anywhere in the game. Add one here, or with "+ Add" on the toolbar when "game" is selected in the tree. Give it a name if you want to turn it on and off during play.

A turn script that you make here belongs to the game, so it always runs. A turn script on a room's _Scripts_ tab only runs while the player is in that room.

Turn scripts run at the very end of a turn, after everything else, including all of the new room's entry scripts if the player has moved. They don't run after a command that Quest Viva didn't understand. The [Time, turns and timers](/howto/time/time-turns-and-timers#what-counts-as-a-turn) page lists the other things that don't count as a turn.

## The game _Advanced Scripts_ tab

Tick "Show advanced scripts for the game object" on the game's _Features_ tab, and a second tab shows, holding three scripts that aren't tied to a moment in the story:

- `inituserinterface`, which runs before anything is drawn, and again each time that the player loads a saved game
- `unresolvedcommandhandler`, which runs when Quest Viva can't match what the player typed
- `scopebackdrop`, which adds objects to what commands can see

See [Advanced game scripts](/howto/scripting/advanced-game-scripts) for what each one does.

## The room _Scripts_ tab

Every room has its own _Scripts_ tab, holding the scripts that run as the player arrives and leaves. (Objects that aren't rooms don't have this tab, because there's nothing to enter.)

### Before and after entering

"Before entering the room" runs before the room description shows, and "after entering the room" runs after it. That's the whole point of having two. Use "before" to change the room so that the description comes out right, and "after" to add something that should seem to happen once the player is in the room.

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

"Before entering the room for the first time" and "after entering the room for the first time" run only on the player's first visit. Quest Viva keeps track of this with the room's `visited` attribute, so you don't need a flag of your own. It sets `visited` to true just after the "after entering the room for the first time" script.

These are the natural place for text and events that shouldn't happen again:

```quest
msg ("You have never seen so many books in one place.")
IncreaseScore (5)
```

### After leaving

"After leaving the room" runs when the player leaves for another room. It runs on the room that the player is leaving, at the *start* of the move, before any of the new room's scripts.

### Turn scripts and commands

The two lists at the bottom of the tab hold turn scripts and [commands](/howto/commands/how-commands-work#commands-for-one-room) for this room. Both only work in the room: a turn script here only runs while the player is in this room, and the game only recognises a command here while the player is in this room. That's how you can give one place a verb that would make no sense anywhere else.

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

Each script finishes before the next one starts. If a script stops to ask the player something, with `GetInput()`, `Ask()` or `ShowMenu()`, it waits where it is, and everything after it waits too. The room description and the other scripts don't run until the player has answered. Then the sequence carries on from where it left off.

A script in this sequence can move the player to another room, such as a trapdoor in "after entering the room for the first time". If it does, the sequence for the first room stops, and the sequence for the new room starts. The first room is only marked as visited if the sequence got to step 7, so if "before entering" sends the player back, the first-time scripts still run when the player gets into the room later.

At the start of the game, there's no old room, so step 1 doesn't happen, and neither does step 10. The sequence runs after the game's start script and the object initialisation scripts.

## Object initialisation scripts

An object can have its own script that runs once when the game starts. Tick "Run an initialisation script for this object" on the object's _Features_ tab, and an _Initialisation script_ tab shows.

Initialisation scripts run just after the game's start script, for every object in the game in turn. They're useful when an object's setup belongs with the object rather than in one long start script. That's especially true for objects that get their scripts from a [type](/customise/object-types) or a [library](/customise/libraries), which can't add to the game's start script.

```quest
this.originalparent = this.parent
this.timesmoved = 0
```

The game's start script has already finished by then, so an initialisation script can rely on anything that it set up. What it can't rely on is another object's initialisation script having run, so don't depend on the order in which objects run their scripts.

Initialisation scripts also run for [clones](/howto/scripting/clones), but only if you make the clone with `CloneObjectAndInitialise`. The other cloning functions copy the script without running it. That's usually what you want, because a clone made during the game rarely needs the same setup as an object that was there at the start.

## Scripts attached to an attribute

A [change script](/reference/attributes/change-scripts) runs whenever a particular attribute changes, wherever in the game the change came from. For example, an attribute called `changedhits` on the player runs every time that `player.hits` is set, whether that was by a trap, a poison or a fight. So you only have to write the check for death once, instead of after every line that could hurt the player.

To add one, go to the object's _Attributes_ tab. Select the attribute, and click the "Add Change Script" button.

## Timers and delayed events

Turn scripts cover "every turn". For "in three turns", "in ten seconds" or "every twenty seconds", see [Time, turns and timers](/howto/time/time-turns-and-timers), which covers turn scripts, `SetTurnTimeout`, timers and `SetTimeout`, and what counts as a turn.

## See also

- [Time, turns and timers](/howto/time/time-turns-and-timers)
- [Advanced game scripts](/howto/scripting/advanced-game-scripts)
- [Change scripts](/reference/attributes/change-scripts)
- [Asking the player](/howto/scripting/asking-the-player), for what happens when a script stops half-way to wait for an answer
