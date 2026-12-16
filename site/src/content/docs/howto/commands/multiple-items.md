---
title: Handling multiple items (and all)
description: What TAKE ALL and DROP ALL include, how to exclude an object, and how to accept ALL in your own commands
sidebar:
  order: 4
---

Some commands let the player act on several objects at once, either by listing them, such as `DROP BAT, BALL AND HAT`, or by saying `ALL`. This page explains which objects Quest Viva includes when they do, and how to accept a list or `ALL` in your own command.

Four built-in commands accept them: TAKE (and GET), DROP, WEAR and REMOVE. No other commands do, and most commands don't need to.

Whichever form the player uses, the whole thing is one turn: turn scripts run once, not once for each object.

## What the player can type

- `ALL` or `EVERYTHING` - everything in the command's scope, except the objects that the next sections exclude.
- A list with commas, "and", or both: `TAKE BOOK, LAMP AND ROPE`.
- `ALL` as one item in a list: `TAKE ALL AND THE KEY`. The command acts on everything that `ALL` gives, plus the objects that the player named, and if an object is in both, it only acts on it once. As with any list, if Quest Viva can't find one of the named objects, the player gets "I can't see that.", and nothing happens.

There is no EXCEPT. Quest Viva reads `TAKE ALL EXCEPT THE HAT` as the name of one object, so the player gets "I can't see that.".

## What ALL includes

Say a room has these objects:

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

Several things to notice:

- The **book isn't taken**, because the rucksack that it's in has already been taken. The ball of string and the apple *are* taken, because the cupboard and the table stay in the room.
- The **door isn't mentioned at all**, because ALL never includes scenery.
- **Mary isn't taken**, and neither is her cup. ALL automatically excludes characters, and anything that a character is carrying.
- The cupboard and the table are tried and refused. TAKE ALL doesn't quietly skip things that the player can't pick up.

Making a character a transparent container, as Mary is here, is a good way to show what they're carrying, and it doesn't put those things into ALL.

`DROP ALL` is simpler: it drops everything that the player is carrying. Anything inside a dropped container goes with it, and isn't listed separately.

### Excluding an object

To keep an object out of ALL:

1. Open the object's _Inventory_ tab.
2. In the _Advanced_ section, select "Object is excluded when entering TAKE ALL".

The player can still take it if they name it. This sets a Boolean attribute called `not_all`.

This only excludes the object itself. If it's a container, ALL still includes the objects in it.

### Including a character

If you want the player to be able to take a character (Mary is really a poodle), clear "Object is excluded when entering TAKE ALL", and select "Object can be taken" as usual. ALL still excludes anything that the character is carrying.

## Accepting ALL in your own command

There are three things to do.

**1. Turn it on.** The _Command_ tab has no control for this, so:

1. Open the command's _Attributes_ tab.
2. Add an attribute called `allow_all`.
3. Set its type to Boolean, and select it.

**2. Set the scope.** The scope tells Quest Viva what `ALL` means for this command. If you leave it empty, it means everything that the player can see, which is rarely right. For TAKE, that would include the things that the player is already carrying.

Use the **Scope** box on the _Command_ tab. TAKE uses `notheld`, and DROP, WEAR and REMOVE use `inventory`. For the other values, see [Advanced scope](/howto/commands/scope).

**3. Handle a list in the script.** When `allow_all` is set, the `object` variable is always an object *list*, even when the player named a single object. A second variable, `multiple`, is true when the player said `ALL` or gave a list, and false when they named exactly one thing.

The built-in TAKE command is a good template:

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

- **Skipping.** When the player named an object, act on it whatever the circumstances: they asked for it, and deserve a real answer. When the list came from `ALL`, quietly skip the objects that it would be pointless or silly to act on. TAKE skips anything in a container that the player has just taken, and anything that a character is holding. Quest Viva has already removed scenery and `not_all` objects before the script runs.
- **Nothing to say.** If `ALL` matches nothing, or the script skips everything, the player still needs a reply. A command should never produce no output at all.

When you handle a list, start each line with the object's name, so the player can tell the responses apart. TAKE does this in `DoTake`. In your own script, use `OutputTextNoBr (GetDisplayAlias(obj) + ": ")` before the response.

`RunObjectBeforeCommand` runs the object's own [Before command script](/howto/commands/before-command#several-objects-at-once), if it has one, and returns `false` if that script stopped the command for this object. Your command only needs it if your game uses Before command scripts.

Putting it together, here's a POLISH command that accepts ALL:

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
