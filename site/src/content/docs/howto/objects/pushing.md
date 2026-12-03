---
title: Pushing objects between rooms
description: Let the player push a heavy object through an exit, such as PUSH CRATE NORTH, and use it in the next room
---

Some objects are too heavy to carry, but the player can move them. For example, the player pushes a crate into the next room, then stands on it to reach a trapdoor. This page shows how to add a PUSH command. The command takes an object and a direction, and moves the object and the player through that exit.

## The PUSH command

To add the command:

1. In the tree, select "Commands" (below "game").
2. Click "+ Add" and select "Add Command".
3. Type this pattern:

```
push #object# #exit#;shove #object# #exit#
```

`#object#` matches all objects that the player can see. `#exit#` matches all exits from the current room. So PUSH CRATE NORTH and SHOVE CRATE N both work. If the object is not there, or the direction has no exit, the script does not run. Quest Viva then shows "I can't see that."

Then add this script. In the editor, the moves are "Move object" from the Objects category. To move the player, select "player" as the object. But it is quicker to paste the script into code view:

```quest
if (not GetBoolean(object, "pushable")) {
  if (GetBoolean(object, "take")) {
    msg ("You can just pick " + object.article + " up.")
  }
  else {
    msg (DynamicTemplate("DefaultPush", object))
  }
}
else if (exit.locked) {
  msg (exit.lockmessage)
}
else if (not TestExitGlobal(exit)) {
  // The player isn't allowed to leave, and has already been told why
}
else if (exit.runscript or exit.lookonly or DoesInherit(exit, "updowndirection")) {
  msg ("You can't push " + object.article + " that way.")
}
else {
  msg ("You push " + GetDefiniteName(object) + " " + exit.alias + ".")
  MoveObject (object, exit.to)
  MoveObject (game.pov, exit.to)
}
```

Most objects must not move in this way. So the command works only on objects that you mark as pushable. On the crate's _Attributes_ tab, add a Boolean attribute `pushable`, and select it.

The script then checks each reason that the push can fail, in turn:

- **The object is not pushable.** `GetBoolean` returns false when the attribute is false or is not there. So add the attribute only to objects that the player can push. If the player can carry the object, the script tells the player to take it. For all other objects, the script shows the standard response to PUSH, "You can't push it."
- **The exit is locked.** The player sees the exit's "Print message when locked" text. If that text is empty, the player sees "That way is locked." Without this check, the player can push the crate through a door that the player cannot open.
- **The player cannot leave.** `TestExitGlobal` is the check that the built-in GO command does. If you set the player's `notallowedtoexit` attribute, `TestExitGlobal` shows that message and returns false. See [Stopping the player leaving](/howto/rooms/doors#stopping-the-player-leaving).
- **The player cannot push through the exit.** The script refuses three kinds of exit:
  - Up and down exits. They inherit the `updowndirection` type. This check is more reliable than a check of the alias for "up" and "down", because it works for all aliases.
  - Exits that "Run a script (instead of moving the player automatically)", such as the doors on [Doors, locks and keys](/howto/rooms/doors#a-door-between-two-rooms). For these exits, the script sets the player's destination, not the exit's "To" room.
  - Look-only exits, because they have no destination.

If there is no failure, the script shows the message. It then moves the object to the exit's destination (its `to` attribute), and moves the player after it. The player then sees the new room, as if the player walked there:

```
> push crate north
You push the crate north.

You are in a barn.
You can see a crate.
You can go south or up.
```

The script uses `game.pov`, not `player`. So the command still works if the player changes to a different character during the game.

Sometimes the object must move, but the player must stay. An example is a barrel that rolls down a corridor. For this, delete the last `MoveObject` line.

### Blocking a single exit

You can stop the crate at one exit, such as a doorway with a step. To do this:

1. On that exit's _Attributes_ tab, add a string attribute `nopushing`.
2. Set it to the message to show, such as "The step is too high to push the crate over."
3. Add this check immediately after the `exit.locked` check:

```quest
else if (HasString(exit, "nopushing")) {
  msg (exit.nopushing)
}
```

### Pull and drag

To let the player also PULL or DRAG the object, add these words to the pattern. Put a semicolon between each part:

```
push #object# #exit#;shove #object# #exit#;pull #object# #exit#;drag #object# #exit#
```

The messages say "push" for all of these words. If this is a problem, make a separate command for PULL with its own messages. The script is the same in all other ways.

## Using the object in the next room

When the crate is in the barn, it usually must do something there. For most puzzles, it is enough to check if the crate is in the same room as the player. The player does not have to stand on it.

In this example, the barn has an "up" exit to the loft through a trapdoor. The trapdoor is too high to reach without the crate. To set up the exit:

1. On the exit's _Exit_ tab, select "Run a script (instead of moving the player automatically)".
2. Add this "Script to run":

```quest
if (crate.parent = this.parent) {
  msg ("You climb on to the crate and pull yourself up through the trapdoor.")
  MoveObject (game.pov, this.to)
}
else {
  msg ("The trapdoor is too high to reach.")
}
```

In an exit's script, `this` is the exit. So `this.parent` is the room that contains the exit, and `this.to` is its destination. In the editor, add an "If". Keep its condition set to "expression", and type `crate.parent = this.parent`.

```
> up
The trapdoor is too high to reach.

> south
...
> push crate north
You push the crate north.
...
> up
You climb on to the crate and pull yourself up through the trapdoor.

You are in a loft.
```

The up exit is still an ordinary exit. So the player sees "up" in the list of exits and on the compass. This tells the player that there is a way up.

## See also

- [Exits](/howto/rooms/exits) - exit scripts, `this.to` and other exit attributes
- [Doors, locks and keys](/howto/rooms/doors) - locking and unlocking exits
- [Custom commands](/tutorial/custom-commands) - more on command patterns
