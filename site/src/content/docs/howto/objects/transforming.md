---
title: Turning one thing into another
description: Combine objects into something new, or have a machine transform one object into another
---

Sometimes the player must make something. For example, the player ties a string to a branch to make a bow. Or the player puts a tray in a machine, and something different comes out. This page shows how to do the two.

Quest Viva cannot change an object into a different object. Instead, make all of the objects that you need at the start. Keep the objects that do not exist yet out of the game. When the change happens, remove the old objects and bring in the new one. The player sees one thing change into another.

Changes of quantity are different. When the player fills a cup with water or drinks some of it, a number on the cup changes. The objects stay the same. See [Liquids](/howto/objects/liquids).

## Keeping objects out of the game

Make a room `nowhere`, with no exits to it or from it. Put the objects that do not exist yet in this room. The player can never go there. So the player cannot see or use those objects until you move them.

To remove the parts, use the "Remove object" script command (`RemoveObject`). It removes the object from the game.

## Making a bow

Make a `string` and a `branch` that the player can take. Then make a `bow` in the `nowhere` room. Let the player take the bow too.

The player can make the bow in different ways: MAKE BOW, TIE STRING TO BRANCH, or USE STRING ON BRANCH. So put the work in a [function](/howto/scripting/functions), and call it from each command. Add a function `MakeBow`, with no parameters:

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

In the editor, the checks are "If" with the condition "player is not carrying object". The other commands are "Remove object", "Move object" and "Print a message".

### MAKE BOW

Add a command with this pattern:

```
make bow;make a bow
```

You cannot use `#object#` in this pattern, because the bow is not in scope yet. It is in `nowhere`. For the script, use "Call function" to call `MakeBow`:

```quest
MakeBow
```

### USE STRING ON BRANCH

The player can also try USE STRING ON BRANCH, or USE BRANCH ON STRING. The Use/Give feature handles the two commands. To set it up on the string:

1. On the _Features_ tab, select _Use/Give_.
2. On the _Use/Give_ tab, find "Use (other object) on this".
3. Set the action to "Handle objects individually".
4. Add the branch, and give it a script that calls `MakeBow`.
5. Do steps 3 and 4 again for "Use this on (other object)".

The first setting handles USE BRANCH ON STRING. The second setting handles USE STRING ON BRANCH. Set this up on only one of the two objects.

### TIE STRING TO BRANCH

The two objects in this command are in scope. So the pattern can use `#object1#` and `#object2#`:

```
tie #object1# to #object2#;fasten #object1# to #object2#
```

"tie" is a built-in verb. But when a command with more fixed words matches, such as "tie ... to ...", that command has priority. The script makes sure that the player gave the correct two objects, in either order:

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

This example is a T-remover. The player puts an object in its compartment, closes it and pushes the button. The object comes out without its letter T. A tray becomes Ray, and a tape becomes an ape.

### Setting up the objects

Make a `tray` and a `tape` that the player can take. In the `nowhere` room, make `ray` and an `ape` that the player can take. On the _Setup_ tab of `ray`, set its type to "Male character (named)". Then the game says "Ray", not "a Ray".

Each object that the machine can change must know what it changes into. To set this up:

1. On the tray's _Attributes_ tab, add an attribute `convertsto`.
2. Select "Object" as its type, and select `ray`.
3. Give the tape a `convertsto` of `ape`.

Objects without a `convertsto` attribute come out with no change.

### The machine

Make an object `t_remover`, with the alias "T-remover". Object names cannot contain a hyphen. On its _Object_ tab, add the other names "machine", "compartment", "button" and "red button". Then the player can use all of these names.

To make the machine a container:

1. On the game's _Features_ tab, select _Inventory limits_. The editor allows limited containers only when this feature is on.
2. On the machine's _Features_ tab, select _Container_.
3. On the _Container_ tab, set the container type to "Limited container". By default, it holds one object, which is correct here.
4. Clear "Is open", so that the compartment is closed at the start.
5. Below "Advanced", select "List children when object is looked at or opened". Then the player can see the contents.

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

`GetDirectChildren(this)` gives a list of the objects directly in the machine. The machine holds only one object, so the script uses the first. That object's `convertsto` attribute gives the object to put in its place.

The machine does not need its own attributes to record its state. Quest Viva already knows `isopen` and the contents, so the script only reads them.

To let the player use PRESS BUTTON, add a "press" verb on the _Verbs_ tab. Set it to "Run a script":

```quest
do (this, "use")
```

This runs the "Use (on its own)" script. So the machine does the same thing for each command that starts it.

### Describing it

The player must open and close the compartment, so the description must give its state. On the _Setup_ tab, set _"Look at" object description_ to "Run script":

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

Ray must not stay in the compartment. On the _Container_ tab, add an "After opening the object" script:

```quest
if (ray.parent = this) {
  MoveObject (ray, this.parent)
  msg ("A boy leaps out of the machine! Hey, it's Ray, that kid from school.")
}
```

Here is the full example:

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

The player can possibly find many objects with a T in their names. If so, make sure that the player can still complete the game, whatever they put in the machine.

## See also

- [Containers and surfaces](/howto/objects/containers)
- [Custom commands](/tutorial/custom-commands)
- [Using verbs](/howto/commands/verbs)
