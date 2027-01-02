---
title: Pushing objects between rooms
description: Let the player push a heavy object through an exit, such as PUSH CRATE NORTH, and use it in the next room
---

Some objects are too heavy to carry, but the player can still move them, such as a crate that they push into the next room and then stand on to reach a trapdoor. This page shows you how to add a PUSH command that takes an object and a direction, and moves both the object and the player through that exit.

## The PUSH command

To add the command:

1. In the tree, select "Commands" (below "game").
2. Click "+ Add Command".
3. Type this pattern:

```
push #object# #exit#;shove #object# #exit#
```

`#object#` matches any object that the player can see, and `#exit#` matches any exit from the current room, so PUSH CRATE NORTH and SHOVE CRATE N both work. If the object isn't there, or the direction has no exit, the script doesn't run and Quest Viva shows "I can't see that."

Then add this script. In the editor, the moves are "Move object" from the Objects category (select "player" as the object to move the player), but it's quicker to paste the script into code view:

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

Most objects shouldn't move this way, so the command only works on objects that you've marked as pushable. On the crate's _Attributes_ tab, add a Boolean attribute `pushable`, and select it.

The script then checks each reason why the push might fail, in turn:

- **The object isn't pushable.** `GetBoolean` returns false when the attribute is false or missing altogether, so you only need to add it to the objects that can be pushed. Something that the player could just carry gets a hint to pick it up. Anything else gets the standard response to PUSH, "You can't push it."
- **The exit is locked.** The player sees the exit's "Print message when locked" text, or "That way is locked." if it's empty. Without this check, the player could push the crate through a door that they can't open themselves.
- **The player can't leave.** `TestExitGlobal` is the check that the built-in GO command does. If you've set the player's `notallowedtoexit` attribute, it shows that message and returns false. See [Stopping the player leaving](/howto/rooms/doors#stopping-the-player-leaving).
- **The player can't push through the exit.** The script refuses three kinds of exit:
  - Up and down exits. They inherit the `updowndirection` type. Checking for that is more reliable than checking the alias for "up" and "down", because it works whatever the alias says.
  - Exits that "Run a script (instead of moving the player automatically)", such as the doors on [Doors, locks and keys](/howto/rooms/doors#a-door-between-two-rooms). The exit's script decides where the player goes, not its "To" room.
  - Look-only exits, because they don't lead anywhere.

If all is well, the script shows the message, moves the object to the exit's destination (its `to` attribute), and moves the player after it. Moving the player shows them the new room, just as if they'd walked there:

```
> push crate north
You push the crate north.

You are in a barn.
You can see a crate.
You can go south or up.
```

The script uses `game.pov` rather than `player`, so the command still works if the player changes to a different character during the game.

If the object should move but the player should stay where they are, such as for a barrel that rolls down a corridor, delete the last `MoveObject` line.

### Blocking a single exit

To stop the crate going through one particular exit, such as a doorway with a step:

1. On that exit's _Attributes_ tab, add a string attribute `nopushing`.
2. Set it to the message to show, such as "The step is too high to push the crate over."
3. Add this check straight after the `exit.locked` check:

```quest
else if (HasString(exit, "nopushing")) {
  msg (exit.nopushing)
}
```

### Pull and drag

To let the player PULL or DRAG the object as well, add these words to the pattern, with semicolons between the parts:

```
push #object# #exit#;shove #object# #exit#;pull #object# #exit#;drag #object# #exit#
```

The messages say "push" whichever word the player used. If that matters, make a separate command for PULL with its own messages. The script is otherwise the same.

## Using the object in the next room

Once the crate is in the barn, you'll usually want it to do something there. For most puzzles, it's enough to check whether the crate is in the same room as the player. They don't need to be standing on it.

In this example, the barn has an "up" exit to the loft through a trapdoor that's too high to reach without the crate. To set up the exit:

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

In an exit's script, `this` is the exit, so `this.parent` is the room that the exit is in and `this.to` is the room that it leads to. In the editor, add an "If", leave its condition set to "expression", and type `crate.parent = this.parent`.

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

Because the up exit is still an ordinary exit, the player sees "up" in the list of exits and on the compass, which hints that there's a way up.

## See also

- [Exits](/howto/rooms/exits) - exit scripts, `this.to` and other exit attributes
- [Doors, locks and keys](/howto/rooms/doors) - locking and unlocking exits
- [Custom commands](/tutorial/custom-commands) - more on command patterns
