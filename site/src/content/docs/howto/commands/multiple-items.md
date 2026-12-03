---
title: Handling multiple items (and all)
description: What TAKE ALL and DROP ALL include, how to exclude an object, and how to accept ALL in your own commands
sidebar:
  order: 4
---

With some commands, the player can act on several objects at once. They can give a list, such as `DROP BAT, BALL AND HAT`, or say `ALL`. This page tells you which objects Quest Viva includes. It also shows how to accept a list or `ALL` in your own command.

Four built-in commands accept them: TAKE (and GET), DROP, WEAR and REMOVE. No other commands do, and most commands do not need to.

In both forms, the command is one turn. Turn scripts run one time, not one time for each object.

## What the player can type

- `ALL` or `EVERYTHING` - everything in the command's scope, except the objects that the next sections exclude.
- A list with commas, "and", or both: `TAKE BOOK, LAMP AND ROPE`.
- `ALL` as one item in a list: `TAKE ALL AND THE KEY`. The command acts on all the objects that `ALL` gives, and the objects that the player named. If an object is in both, the command acts on it only one time. If Quest Viva cannot find one of the named objects, the player gets "I can't see that.", and nothing happens. This is the same as for a list without `ALL`.

There is no EXCEPT. Quest Viva reads `TAKE ALL EXCEPT THE HAT` as the name of one object, so the player gets "I can't see that.".

## What ALL includes

For example, a room has these objects:

- a rucksack, with a book in it
- an open cupboard, with a ball of string in it
- a character called Mary, who holds a cup
- a table, with an apple on it
- a door, which is scenery

```
You can see a rucksack (containing a book), a cupboard (containing a ball of string), a mary (containing a cup) and a table (on which there is an apple).

> TAKE ALL
rucksack: You pick it up.
cupboard: You can't take it.
ball of string: You pick it up.
table: You can't take it.
apple: You pick it up.
```

Look at these things:

- TAKE **does not take the book**, because the player already took the rucksack that it is in. It takes the ball of string and the apple, because the cupboard and the table stay in the room.
- TAKE **does not mention the door**, because ALL never includes scenery.
- TAKE **does not take Mary**, or her cup. ALL excludes characters automatically, and everything that a character carries.
- TAKE tries the cupboard and the table, and refuses them. TAKE ALL does not skip things that the player cannot pick up.

You can make a character a transparent container, as Mary is here. This is a good way to show what the character carries, and it does not put those things into ALL.

`DROP ALL` is easier. It drops everything that the player carries. When it drops a container, the things in the container go with it, and DROP does not list them separately.

### Excluding an object

To keep an object out of ALL:

1. Open the object's _Inventory_ tab.
2. In the _Advanced_ section, select "Object is excluded when entering TAKE ALL".

The player can still take it if they name it. This sets a Boolean attribute called `not_all`.

This excludes only the object itself. If it is a container, ALL still includes the objects in it.

### Including a character

You can make a character that the player can take, for example if Mary is really a poodle. Clear "Object is excluded when entering TAKE ALL", and select "Object can be taken" as usual. ALL still excludes the things that the character carries.

## Accepting ALL in your own command

You must do three things.

**1. Turn it on.** The _Command_ tab has no control for this. So:

1. Open the command's _Attributes_ tab.
2. Add an attribute called `allow_all`.
3. Set its type to Boolean, and select it.

**2. Set the scope.** The scope tells Quest Viva what `ALL` means for this command. If you leave it empty, it means everything that the player can see. This is not often correct. For TAKE, it would include the things that the player already carries.

Use the **Scope** box on the _Command_ tab. TAKE uses `notheld`, and DROP, WEAR and REMOVE use `inventory`. For the other values, see [Advanced scope](/howto/commands/scope).

**3. Handle a list in the script.** When `allow_all` is set, the `object` variable is always an object *list*, even when the player named one object. A second variable, `multiple`, is true when the player said `ALL` or gave a list. It is false when the player named exactly one thing.

The built-in TAKE command is a good example:

```quest
took_something = false
foreach (obj, object) {
  // if this is multiple then we should skip anything in a container that has already been taken
  // (always earlier in the list) and anything held by an NPC.
  // Scenery and anything flagged "not_all" will already be excluded
  if (not multiple or (not Contains(game.pov, obj.parent) and not DoesInherit(obj.parent, "npc_type"))) {
    // An object whose beforecommand script stops the command has said why, so it still
    // counts as something taken as far as "There's nothing here to take" is concerned
    if (RunObjectBeforeCommand(obj, MultipleObjectPrefix(obj, multiple))) {
      DoTake (obj, multiple)
    }
    took_something = true
  }
}
if (multiple and not took_something) {
  msg (Template("NothingToTake"))
}
```

The script checks `multiple` for two reasons:

- **Skipping.** When the player named an object, act on it in all conditions. The player asked for it, so give a real answer. When the list came from `ALL`, skip the objects that would not be sensible, and say nothing about them. TAKE skips everything in a container that the player just took, and everything that a character holds. Quest Viva removes scenery and `not_all` objects before the script runs.
- **Nothing to say.** Sometimes `ALL` matches nothing, or the script skips all the objects. The player still needs an answer. A command must always show something.

When you handle a list, start each line with the object's name. Then the player can tell the responses apart. TAKE does this in `DoTake`. In your own script, use `OutputTextNoBr (GetDisplayAlias(obj) + ": ")` before the response.

`RunObjectBeforeCommand` runs the object's own [Before command script](/howto/commands/before-command#several-objects-at-once), if it has one. It gives `false` if that script stopped the command for this object. Your command needs it only if your game uses Before command scripts.

This is a POLISH command that accepts ALL:

```quest
polished = false
foreach (obj, object) {
  if (not multiple or GetBoolean(obj, "polishable")) {
    if (multiple) {
      OutputTextNoBr (GetDisplayAlias(obj) + ": ")
    }
    msg ("You give " + obj.article + " a quick polish.")
    polished = true
  }
}
if (multiple and not polished) {
  msg ("There is nothing here worth polishing.")
}
```
