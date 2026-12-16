---
title: Before command scripts
description: Let an object, a room, the player or the whole game step in before any command runs, and stop it if they want to
sidebar:
  order: 5
---

A verb is always one verb on one object. Sometimes, though, you want an object to react in the same way to a whole group of commands, or to anything at all that involves it. For example:

- a troll that reacts in the same way to `HIT`, `KILL`, `PUSH` and `THROW`
- a photo that Linda won't let go of, whatever the player tries to do with it
- a boat that changes how some commands work while the player is in it
- a room where something happens before every command, such as a tremor that stops the player for a moment

You could give each of these the same response for every verb, or write your own versions of the built-in commands, but a **Before command** script is easier. It runs before any command that involves its object, and it can stop the command or let it carry on.

## Turning it on

1. Open the game's _Features_ tab.
2. Select "Before command".

Now every object and room, and the game itself, has a _Before command_ tab.

## Writing the script

The script runs after Quest Viva has worked out the command and the objects that the player meant, and before the command's own script. It has the same variables as the command's script, plus some more:

| Variable | What it holds |
|---|---|
| `cmd` | The command being run, such as `hit` or `take` |
| `object`, `object1`, `object2`, `text`, `exit`, ... | The command's objects and text, as the command's script gets them |
| `multiple` | `true` if the player named several objects or said `ALL` |
| `this` | The object the script belongs to |
| `prefix` | Only for TAKE, DROP, WEAR and REMOVE: see [Several objects at once](#several-objects-at-once) |

`cmd` is a command, not the words that the player typed, so `cmd = hit` is true whether they typed `HIT TROLL`, `STRIKE TROLL` or `PUNCH TROLL`, in any language. Each built-in verb is named after its attribute (see [Built-in verbs](/howto/commands/verbs#built-in-verbs)), and the built-in commands have names such as `take`, `drop`, `lookat`, `go`, `open` and `put`. To see all of them, show library elements in the tree, and look under _Commands_ and _Verbs_.

To stop the command, add "Stop the command" from the Scripts category, or call `StopCommand` in code. Then the command's own script doesn't run, and neither do any more Before command scripts. If the script doesn't stop the command, the command carries on as usual, so a script can also just print or change something.

This is the troll's script in code view:

```quest
switch (cmd) {
  case (hit, kill, push, throw) {
    msg ("The troll opens one eye. You decide against it.")
    StopCommand
  }
}
```

The photo lets the player look at it, and nothing else:

```quest
if (cmd <> lookat) {
  msg (prefix + "Linda won't let go of it.")
  StopCommand
}
```

## Which scripts run, and in what order

Quest Viva runs the scripts in this order, and the first one to stop the command wins:

1. the game
2. the player
3. the object that the player is in (usually the room). Then each object containing that one, up to the room at the top. So a boat that the player is sitting in runs before the room that the boat is in.
4. the command's objects, in this order: `object2`, then `object1`, then `object`. In `HIT TROLL WITH BALLOON`, the balloon runs before the troll.

Each object runs only once, even if it's in more than one of these places, as in `HIT TROLL WITH TROLL`.

The game, the player and the room run before every command, so their scripts should check `cmd` before doing anything. An object only runs when the command involves it.

Commands that aren't part of the game world don't run Before command scripts at all. These are HELP, SAVE, UNDO, QUIT, OOPS, VERSION, RESTART and the transcript commands. You can make one of your own commands skip them too, such as a HINTS command:

1. Open the command's _Attributes_ tab.
2. Add an attribute called `nobeforecommand`.
3. Set its type to Boolean, and select it.

## A rule for a whole group of objects

Say the garden has several guards of the same [type](/customise/object-types), and none of them will let the player touch them. The captain is different: she has her own response to being hit, and doesn't mind the rest.

You could give the guard type a Before command script, but then the captain inherits it, and to change it for her you'd have to copy the whole script onto her and edit it there. There's no way for her script to run the type's script and then add to it.

Instead, put the group's rule in the game's Before command script, and leave out the objects that have their own rule:

```quest
if (IsDefined("object")) {
  if (TypeOf(object) = "object") {
    if (DoesInherit(object, "guard") and object <> captain) {
      if (cmd <> lookat and cmd <> speak) {
        msg ("The guard levels a spear at you. You step back.")
        StopCommand
      }
    }
  }
}
```

The game's script runs before every command, so it checks first that the command has an `object` at all, and that it's one object rather than a list from `TAKE ALL`. The game's script lets commands on the captain through, so the captain's own script runs as usual:

```quest
if (cmd = hit) {
  msg ("The captain catches your arm without looking round.")
  StopCommand
}
```

## A stopped command is still a turn

A command that a Before command script stops still counts as a turn. Turn scripts run after it, and UNDO takes it back. Most text adventures work like this: refusing to do something still uses up the player's turn. If it shouldn't take a turn, add "Suppress turn scripts" as well as "Stop the command".

The player did still refer to the objects in a stopped command, so `IT` and `THEM` refer to them afterwards.

## Several objects at once

TAKE, DROP, WEAR and REMOVE can act on [several objects at once](/howto/commands/multiple-items), as in `TAKE ALL`. For these commands, each object's script runs separately, just before the command gets to that object. Stopping the command then only skips that one object, so `TAKE ALL` takes everything except the photo:

```
> take all
photo: Linda won't let go of it.
cushion: You pick it up.
biscuit: You pick it up.
```

`object` is then the one object, and `prefix` is the text at the start of each object's messages, such as `"photo: "`. It's `""` when the player named a single object, so `msg (prefix + "...")` is right either way.

The game, player and room scripts still run only once, before any of the objects. If the player named several objects or said `ALL`, `object` is a list of all of them. If they named just one, `object` is that object, as it would be for any other command.

A command of your own that [accepts ALL](/howto/commands/multiple-items#accepting-all-in-your-own-command) can do the same by calling `RunObjectBeforeCommand` for each object, before it prints anything about it. `RunObjectBeforeCommand` returns `false` if that object's script stopped the command:

```quest
foreach (obj, object) {
  if (RunObjectBeforeCommand(obj, MultipleObjectPrefix(obj, multiple))) {
    if (multiple) {
      OutputTextNoBr (MultipleObjectPrefix(obj, multiple))
    }
    msg ("You give " + obj.article + " a quick polish.")
  }
}
```

Without this, the objects' own Before command scripts don't run for that command, since Quest Viva can't tell which object the command is acting on.

## Things to watch out for

- **Asking the player a question.** If a Before command script asks a question or shows a menu, the command carries on without waiting for the answer. Stop the command first, and then do whatever the answer calls for in the question's script, including running the command yourself if that's what the player chose.
- **Using a different object.** To swap one object for another, do with the other object what the command would have done, then stop the command. For example, a fake coin could run `DoTake (realcoin, false)` and then `StopCommand`.
- **When Quest Viva doesn't understand the command.** A Before command script only runs once Quest Viva has found a command that matches and every object that the player named. If the player types something that it doesn't understand, or names something that isn't there, no Before command scripts run.

## When to use which

| You want | Use |
|---|---|
| A response to one verb on one object | A [verb](/howto/commands/verbs) |
| A new action the game doesn't have | A [command](/howto/commands/how-commands-work) |
| The same response to several commands, or to anything involving an object | A Before command script on that object |
| Something that changes what the player can do while they're in a room or vehicle | A Before command script on the room or vehicle |
| Something that happens after every turn, whatever the player did | A [turn script](/howto/time/time-turns-and-timers#turn-scripts) |
