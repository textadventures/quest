---
title: Turning one thing into another
description: Combine objects into something new, or have a machine transform one object into another
---

Sometimes the player needs to make something, such as tying a string to a branch to make a bow, or putting a tray in a machine and getting something else out. This page shows how to do both.

Quest Viva can't turn an object into a different object. Instead, you make every object that you need at the start, and keep the ones that don't exist yet out of the game. When the change happens, remove the old objects and bring in the new one. To the player, it looks like one thing has turned into another.

Changes of quantity are different. Filling a cup with water, or drinking some of it, changes a number on the cup, not which objects exist. See [Liquids](/howto/objects/liquids).

## Keeping objects out of the game

Make a room called `nowhere`, with no exits to it or from it, and put the objects that don't exist yet inside it. The player can never get there, so they can't see or use those objects until you move them.

To get rid of the parts, use the "Remove object" script command (`RemoveObject`). It takes the object out of the game altogether.

## Making a bow

Make a `string` and a `branch` that the player can take, and a `bow` in the `nowhere` room. Let the player take the bow too.

The player might make the bow in several ways, such as MAKE BOW, TIE STRING TO BRANCH or USE STRING ON BRANCH, so put the work in a [function](/howto/scripting/functions) and call it from each one. Add a function `MakeBow`, with no parameters:

```quest
if (not Got(branch)) {
  msg ("You need something to make the bow from.")
}
else if (not Got(string)) {
  msg ("You need some string.")
}
else {
  RemoveObject (string)
  RemoveObject (branch)
  MoveObject (bow, game.pov)
  msg ("You tie the string to each end of the branch. Now you have a bow - of sorts.")
}
```

In the editor, the checks are "If" with the condition "player is not carrying object", and the rest is "Remove object", "Move object" and "Print a message".

### MAKE BOW

Add a command with this pattern:

```
make bow;make a bow
```

You can't use `#object#` in this pattern, because the bow isn't in scope yet: it's still in `nowhere`. For the script, use "Call function" to call `MakeBow`:

```quest
MakeBow
```

### USE STRING ON BRANCH

Players might also try USE STRING ON BRANCH, or USE BRANCH ON STRING. The Use/Give feature handles both. To set it up on the string:

1. On the _Features_ tab, select _Use/Give_.
2. On the _Use/Give_ tab, find "Use (other object) on this".
3. Set the action to "Handle objects individually".
4. Add the branch, and give it a script that calls `MakeBow`.
5. Do steps 3 and 4 again for "Use this on (other object)".

The first setting handles USE BRANCH ON STRING, and the second handles USE STRING ON BRANCH. You only need to set this up on one of the two objects.

### TIE STRING TO BRANCH

Both objects in this command are in scope, so the pattern can use `#object1#` and `#object2#`:

```
tie #object1# to #object2#;fasten #object1# to #object2#
```

"tie" is one of the built-in verbs, but a command with more fixed words, such as "tie ... to ...", takes priority when it matches. The script checks that the player named the right two objects, in either order:

```quest
if (object1 = string and object2 = branch) {
  MakeBow
}
else if (object1 = branch and object2 = string) {
  MakeBow
}
else {
  msg ("That's not going to work.")
}
```

```
> tie string to spoon
That's not going to work.

> tie string to branch
You tie the string to each end of the branch. Now you have a bow - of sorts.
```

## A machine that transforms things

This example is a T-remover. The player puts an object in its compartment, closes it and presses the button, and the object comes out without its letter T: a tray becomes Ray, and a tape becomes an ape.

### Setting up the objects

Make a `tray` and a `tape` that the player can take. In the `nowhere` room, make `ray` and an `ape` that the player can take. On the _Setup_ tab of `ray`, set its type to "Male character (named)". Then the game says "Ray", not "a Ray".

Each object that the machine can change needs to know what it changes into. To set this up:

1. On the tray's _Attributes_ tab, add an attribute `convertsto`.
2. Select "Object" as its type, and select `ray`.
3. Give the tape a `convertsto` of `ape`.

Objects without a `convertsto` attribute come out unchanged.

### The machine

Make an object called `t_remover`, with the alias "T-remover" (object names can't contain a hyphen). On its _Object_ tab, add the other names "machine", "compartment", "button" and "red button", so that the player can use any of them.

To make the machine a container:

1. On the game's _Features_ tab, select _Inventory limits_. The editor only allows limited containers when it's on.
2. On the machine's _Features_ tab, select _Container_.
3. On the _Container_ tab, set the container type to "Limited container". It holds one object by default, which is what you want.
4. Clear "Is open", so that the compartment is closed at the start.
5. Below "Advanced", select "List children when object is looked at or opened", so that the player can see the contents.

Then set up the button:

1. On the machine's _Features_ tab, select _Use/Give_.
2. On the _Use/Give_ tab, set "Use (on its own)" to "Run script".
3. Add this script:

```quest
contents = GetDirectChildren(this)
if (this.isopen) {
  msg ("You press the button, but nothing happens. Perhaps the compartment needs to be closed?")
}
else if (ListCount(contents) = 0) {
  msg ("The machine hums for a moment, then stops. Perhaps it needs something in the compartment?")
}
else {
  oldobj = ObjectListItem(contents, 0)
  if (HasObject(oldobj, "convertsto")) {
    msg ("The machine rattles and shakes, there is a loud pop, and then it is quiet again.")
    MoveObject (oldobj.convertsto, this)
    RemoveObject (oldobj)
  }
  else {
    msg ("The machine clanks unhappily for a moment, then falls silent.")
  }
}
```

`GetDirectChildren(this)` gives a list of the objects directly inside the machine. The machine only holds one object, so the script takes the first. That object's `convertsto` attribute says what to put in its place.

The machine doesn't need any attributes of its own to track what state it's in. Quest Viva already knows `isopen` and what's inside it, so the script just asks.

To let the player use PRESS BUTTON, add a "press" verb on the _Verbs_ tab. Set it to "Run a script":

```quest
do (this, "use")
```

This runs the "Use (on its own)" script, so the machine behaves the same way however the player starts it.

### Describing it

Since the player opens and closes the compartment, the description should say which it is. On the _Setup_ tab, set _"Look at" object description_ to "Run script":

```quest
s = "This strange machine has a compartment, which is "
if (this.isopen) {
  s = s + "open."
}
else {
  s = s + "closed."
}
s = s + " There is a big red button on the top."
msg (s)
```

When the compartment is open, the "List children" option adds "It contains a tray." after the description.

### Letting Ray out

Ray shouldn't stay in the compartment. On the _Container_ tab, add an "After opening the object" script:

```quest
if (ray.parent = this) {
  MoveObject (ray, this.parent)
  msg ("A boy leaps out of the machine! Hey, it's Ray, that kid from school.")
}
```

Here's the whole thing working:

```
> open machine
You open it.

> put tray in machine
Done.

> close machine
You close it.

> press button
The machine rattles and shakes, there is a loud pop, and then it is quiet again.

> open machine
You open it.
A boy leaps out of the machine! Hey, it's Ray, that kid from school.
```

If the player can find plenty of objects with a T in their names, make sure that the game can still be completed, whatever they put in the machine.

## See also

- [Containers and surfaces](/howto/objects/containers)
- [Custom commands](/tutorial/custom-commands)
- [Using verbs](/howto/commands/verbs)
