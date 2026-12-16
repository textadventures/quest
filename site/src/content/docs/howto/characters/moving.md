---
title: Characters that move
description: Make characters follow the player, patrol a route, wander at random or carry out a list of tasks, and tell the player only what they can see
---

A character who just stays in one room waiting to be spoken to can feel like part of the furniture. This page shows how to make characters move around on their own:

| You want a character to | See |
|---|---|
| Come with the player wherever they go | [Following the player](#following-the-player) |
| Walk the same circuit of rooms over and over | [Patrolling a route](#patrolling-a-route) |
| Wander about unpredictably | [Wandering at random](#wandering-at-random) |
| Go somewhere and do something, then stop | [Going somewhere specific](#going-somewhere-specific) |

All of them work in the same way: each character that moves has a script called `takeaturn`, and a turn script runs it after every turn. Characters keep moving while the player is elsewhere, but the player only sees what happens in their own room.

## Giving characters a turn

First, add a turn script that gives a turn to every character with a `takeaturn` script:

1. Select the game in the tree, and open the _Scripts_ tab.
2. Below "Turn scripts - run after every turn the player takes in this game", click "Add Turn Script".
3. Give the turn script a name, such as `npcturns`.
4. Select "Enabled when the game begins".
5. Type this script:

```quest
foreach (o, AllObjects()) {
  if (HasScript(o, "takeaturn")) {
    if (GetBoolean(o, "paused")) {
      o.paused = false
    }
    else {
      do (o, "takeaturn")
    }
  }
}
```

The `paused` check lets a character stay put for one turn. See [Pausing while the player talks to them](#pausing-while-the-player-talks-to-them).

Then, to make a character move:

1. Select the character, and open the _Attributes_ tab.
2. Add an attribute called `takeaturn`, and set its type to "Script".

The sections below give scripts to put in this attribute. In the script, `this` is the character.

## Moving a character and telling the player

When a character moves, the player should only see what happens in their own room:

- If the player is in the room that the character leaves, they see the character leave.
- If the player is in the room that the character goes to, they see the character arrive.

It's easiest to put this in a function that every character can use:

1. In the tree, select "Advanced".
2. Click "+ Add Function".
3. Name it `MoveCharacter`.
4. Add two parameters, `npc` and `room`.
5. Type this script:

```quest
oldroom = npc.parent
if (room <> oldroom) {
  exitname = GetExitByLink(oldroom, room)
  if (game.pov.parent = oldroom) {
    if (exitname = null) {
      msg (CapFirst(GetDefiniteName(npc)) + " leaves.")
    }
    else {
      msg (CapFirst(GetDefiniteName(npc)) + " goes " + GetObject(exitname).alias + ".")
    }
  }
  npc.parent = room
  if (game.pov.parent = room) {
    msg (CapFirst(GetDefiniteName(npc)) + " comes in.")
  }
}
```

`GetExitByLink` finds the exit from one room to the other, if there is one, so the player sees "Mary goes north." rather than just "Mary leaves." `GetDefiniteName` gives "Mary" for a named character, and "the cat" for anything else.

`MoveCharacter` doesn't check that there is an exit, or that the exit is unlocked. It simply puts the character in the new room. Change the messages to suit your game. You could give each character their own by storing them in attributes.

## Following the player

For a character who goes wherever the player goes, such as a dog:

1. On the dog's _Attributes_ tab, add a Boolean attribute called `following`, and select it.
2. Give the dog this `takeaturn` script:

```quest
if (GetBoolean(this, "following") and this.parent <> game.pov.parent) {
  this.parent = game.pov.parent
  msg (CapFirst(GetDefiniteName(this)) + " follows you.")
}
```

```
> NORTH

You are in a kitchen.
You can see Mary.
You can go south.
The dog follows you.
```

Because turn scripts run at the end of the turn, "The dog follows you." comes after the room description. To stop the dog following, set `dog.following = false`, and the dog stays in the room that it's in. Set it back to `true`, and it catches up at the end of the next turn.

You might do this from a "Tell to" topic on the dog's _Ask/Tell_ tab, so that `TELL DOG TO STAY` works. See [Building an Ask/Tell system](/howto/characters/ask-tell).

For variety, use the [text processor](/howto/text/text-processor) in the message, and show it with `msg` as usual:

```
{random:The dog follows you.:The dog trots in behind you.:The dog pads after you, tail wagging.}
```

## Patrolling a route

For a character who walks a fixed circuit:

1. On the character's _Attributes_ tab, add an attribute called `route`, and set its type to "String List".
2. Add the names of the rooms in order, for example `lounge`, `kitchen`, `lounge`, `hall`.
3. Put the character in the first room in the list.
4. Give the character this `takeaturn` script:

```quest
this.patrolstep = (GetInt(this, "patrolstep") + 1) % ListCount(this.route)
MoveCharacter (this, GetObject(StringListItem(this.route, this.patrolstep)))
```

Each turn, the character moves to the next room in the list, and goes back to the start after the last one. `patrolstep` records where they've got to. `GetInt` gives 0 if it hasn't been set yet, and `%` wraps it back to 0 at the end of the list.

```
> WAIT
Time passes.
Mary goes north.

> WAIT
Time passes.
Mary comes in.
```

To make the character stay in a room for longer, list it several times in a row. You can change the route during the game with `Split`, as long as every item is the name of a room:

```quest
Mary.route = Split("lounge;garden", ";")
```

## Wandering at random

`PickOneUnlockedExit` picks one of a room's exits at random, ignoring any that are locked or invisible. This `takeaturn` script moves a cat through a random exit about half the time:

```quest
if (RandomChance(50)) {
  exit = PickOneUnlockedExit(this.parent)
  if (exit <> null) {
    if (not GetBoolean(exit, "lookonly")) {
      MoveCharacter (this, exit.to)
    }
  }
}
```

`PickOneUnlockedExit` returns `null` if the room has no unlocked exits. It can also pick a [look direction](/howto/rooms/exits#look-directions), which goes nowhere. The script checks for both before it uses `exit.to`. To make the character move more or less often, change the 50.

## Going somewhere specific

Sometimes you want a character to carry out a series of steps and then stop, such as fetching something, meeting the player somewhere, or acting out a scene. To do this, give the character an agenda: a string list of steps, taken one per turn. Give the character a `takeaturn` script like this:

```quest
if (ListCount(this.agenda) > 0) {
  step = StringListItem(this.agenda, 0)
  list remove (this.agenda, step)
  if (GetObject(step) <> null) {
    MoveCharacter (this, GetObject(step))
  }
  else if (HasScript(this, step)) {
    do (this, step)
  }
  else if (this.parent = game.pov.parent) {
    msg (step)
  }
}
```

Each step is one of:

- **The name of a room**: the character goes there.
- **The name of a script attribute on the character**: that script runs, so the character can do anything that you can write a script for.
- **Anything else**: Quest Viva shows it, if the player is there to see it.

To start with, add an empty "String List" attribute called `agenda`. Then give the character something to do whenever it suits the story. Here, Jeeves's "speak to" verb sends him to the kitchen for a key:

```quest
msg ("'Could you fetch the key, Jeeves?'")
msg ("'Certainly, sir.'")
Jeeves.agenda = Split("kitchen;fetchkey;lounge;'Your key, sir.';givekey", ";")
```

`fetchkey` and `givekey` are scripts on Jeeves's _Attributes_ tab:

```quest
// fetchkey
MoveObject (key, this)
if (this.parent = game.pov.parent) {
  msg ("Jeeves takes the key from its hook.")
}
```

```quest
// givekey
if (this.parent = game.pov.parent) {
  MoveObject (key, game.pov)
  msg ("Jeeves hands you the key.")
}
else {
  MoveObject (key, this.parent)
}
```

If the player has wandered off by the time Jeeves gets back, `givekey` leaves the key in the room where he is. Each step takes a turn, and because semicolons separate the steps, a text step can't contain one.

List every room on the way, in order, because the character moves one room per step, wherever those rooms are. To have a character work out their own route through the map, you need a path-finding function. ThePix's [NpcLib](https://github.com/ThePix/quest/blob/master/NpcLib.aslx) library, written for Quest 5, has one, and it has a fuller agenda system.

To stop a character in their tracks, give them an empty agenda: `Jeeves.agenda = NewStringList()`. A script step can also set a new agenda. For example, to repeat a routine, make its last step a script that sets the agenda again.

## Pausing while the player talks to them

It's annoying to be halfway through a conversation when the other person walks off. How you stop that depends on how the player talks to the character:

- **Pages conversations** pause everyone automatically. Turn scripts don't run for the choices in a Pages conversation, so no character moves until it ends, unless you select "Run turn scripts after each choice" for a start page, or "Run turn scripts during the dialogue" in "Show a page".
- **Other ways to talk**, such as a "speak to" verb, an Ask/Tell topic or a menu, can set `paused`. The turn script above then skips the character's next turn:

```quest
msg ("You chat to Mary for a while.")
this.paused = true
```

As long as the player keeps talking to Mary, she stays put. As soon as they do something else, she carries on.

## See also

- [Talking to characters](/howto/characters/talking)
- [Turns and timers](/tutorial/turns-and-timers)
- [Moving objects during the game](/tutorial/moving-objects-during-the-game)
