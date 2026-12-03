---
title: Before command scripts
description: Let an object, a room, the player or the whole game step in before any command runs, and stop it if they want to
sidebar:
  order: 5
---

A verb is always one verb on one object. But sometimes you want an object to react in the same way to a group of commands, or to any command that involves it. For example:

- a troll that reacts in the same way to `HIT`, `KILL`, `PUSH` and `THROW`
- a photo that Linda will not let go of, whatever the player tries to do with it
- a boat that changes how some commands work while the player is in it
- a room where something happens before each command, such as a tremor that stops the player for a moment

You can give each of these the same response for each verb, or write your own versions of the built-in commands. But a **Before command** script is easier. It runs before each command that involves its object. It can stop the command, or let it continue.

## Turning it on

1. Open the game's _Features_ tab.
2. Select "Before command".

Now each object and room, and the game, has a _Before command_ tab.

## Writing the script

The script runs after Quest Viva finds the command and the objects that the player meant. It runs before the command's own script. It has the same variables as the command's script, and some more:

| Variable | What it holds |
|---|---|
| `cmd` | The command being run, such as `hit` or `take` |
| `object`, `object1`, `object2`, `text`, `exit`, ... | The command's objects and text, as the command's script gets them |
| `multiple` | `true` if the player named several objects or said `ALL` |
| `this` | The object the script belongs to |
| `prefix` | Only for TAKE, DROP, WEAR and REMOVE: see [Several objects at once](#several-objects-at-once) |

`cmd` is a command, not the words that the player typed. So `cmd = hit` is true if the player typed `HIT TROLL`, `STRIKE TROLL` or `PUNCH TROLL`, in any language. Each built-in verb has the name of its attribute. See [Built-in verbs](/howto/commands/verbs#built-in-verbs). The built-in commands have names such as `take`, `drop`, `lookat`, `go`, `open` and `put`. To see all of them, show library elements in the tree, and look below _Commands_ and _Verbs_.

To stop the command, add "Stop the command" from the Scripts category, or call `StopCommand` in code. Then the command's own script does not run, and no more Before command scripts run. If the script does not stop the command, the command continues as usual. So a script can also only print or change something, and let the command continue.

This is the troll's script in code view:

```quest
switch (cmd) {
  case (hit, kill, push, throw) {
    msg ("The troll opens one eye. You decide against it.")
    StopCommand
  }
}
```

The photo lets the player look at it, but do nothing else:

```quest
if (cmd <> lookat) {
  msg (prefix + "Linda won't let go of it.")
  StopCommand
}
```

## Which scripts run, and in what order

Quest Viva runs the scripts in this order. The first script that stops the command wins:

1. the game
2. the player
3. the object that the player is in, which is usually the room. Then each object that contains that object, up to the top room. So a boat that the player sits in runs before the room that the boat is in.
4. the command's objects, in this order: `object2`, then `object1`, then `object`. In `HIT TROLL WITH BALLOON`, the balloon runs before the troll.

Each object runs only one time, even if it is in more than one of these places, as in `HIT TROLL WITH TROLL`.

The game, the player and the room run before each command. So their scripts must check `cmd` before they do anything. An object runs only when the command involves it.

Commands that are not part of the game world do not run Before command scripts. These are HELP, SAVE, UNDO, QUIT, OOPS, VERSION, RESTART and the transcript commands. You can make one of your own commands do the same, such as a HINTS command:

1. Open the command's _Attributes_ tab.
2. Add an attribute called `nobeforecommand`.
3. Set its type to Boolean, and select it.

## A rule for a whole group of objects

For example, the garden has some guards of the same [type](/customise/object-types), and none of them lets the player touch them. The captain is different. She has her own response when the player hits her, and other commands are not a problem.

You can give the guard type a Before command script. But then the captain inherits it. To change it for her, you must copy all of the script to her, and change it there. Her script cannot run the type's script and then add to it.

So put the group's rule in the game's Before command script, and leave out the objects that have their own rule:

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

The game's script runs before each command. So first it checks that the command has an `object`. Then it checks that this is one object, not a list from `TAKE ALL`. The game's script lets commands on the captain continue, so the captain's own script runs as usual:

```quest
if (cmd = hit) {
  msg ("The captain catches your arm without looking round.")
  StopCommand
}
```

## A stopped command is still a turn

When a Before command script stops a command, the command still counts as a turn. Turn scripts run after it, and UNDO takes it back. Most text adventures work like this: when the game refuses an action, it still uses the player's turn. If it must not use a turn, add "Suppress turn scripts" and "Stop the command".

The player did refer to the objects in a stopped command. So after it, `IT` and `THEM` refer to these objects.

## Several objects at once

TAKE, DROP, WEAR and REMOVE can act on [several objects at once](/howto/commands/multiple-items), as in `TAKE ALL`. For these commands, each object's script runs separately, immediately before the command gets to that object. If the script stops the command, it skips only that object. So `TAKE ALL` takes everything except the photo:

```
> take all
photo: Linda won't let go of it.
cushion: You pick it up.
biscuit: You pick it up.
```

Then `object` is the one object. `prefix` is the text at the start of each object's messages, such as `"photo: "`. When the player named one object, it is `""`. So `msg (prefix + "...")` is correct in both cases.

The game, player and room scripts still run only one time, before all of the objects. If the player named several objects or said `ALL`, `object` is a list of all of them. If the player named only one, `object` is that object, as for any other command.

Your own command can also [accept ALL](/howto/commands/multiple-items#accepting-all-in-your-own-command). It can do the same if it calls `RunObjectBeforeCommand` for each object, before it prints anything about the object. `RunObjectBeforeCommand` gives `false` if that object's script stopped the command:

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

If your command does not do this, the objects' own Before command scripts do not run for that command. This is because Quest Viva cannot know which object the command is acting on.

## Things to watch out for

- **Asking the player a question.** If a Before command script asks a question or shows a menu, the command does not wait for the answer. It continues. So stop the command first. Then do what the answer needs in the question's script. If the player chose to do the command, run the command yourself.
- **Using a different object.** To replace one object with a different object, do with the other object what the command would do. Then stop the command. For example, a fake coin can run `DoTake (realcoin, false)` and then `StopCommand`.
- **When Quest Viva does not understand the command.** A Before command script runs only when Quest Viva finds a command that matches, and each object that the player named. If the player types something that Quest Viva does not understand, or names something that is not there, no Before command scripts run.

## When to use which

| You want | Use |
|---|---|
| A response to one verb on one object | A [verb](/howto/commands/verbs) |
| A new action the game doesn't have | A [command](/howto/commands/how-commands-work) |
| The same response to several commands, or to anything involving an object | A Before command script on that object |
| Something that changes what the player can do while they're in a room or vehicle | A Before command script on the room or vehicle |
| Something that happens after every turn, whatever the player did | A [turn script](/howto/time/time-turns-and-timers#turn-scripts) |
