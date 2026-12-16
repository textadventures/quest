---
title: Randomness
description: Vary descriptions, pick random objects and exits, roll dice and decide outcomes by chance
---

A little randomness makes a game feel less mechanical: a description that the player sees many times can change, a character can wander off in a random direction, and an attack can hit or miss. This page shows the ways that Quest Viva gives you to do that, and how you might use them.

| You want | Use | In the editor |
|---|---|---|
| Different text in a description or message | `{random:one:two:three}` | "Random text" in the text processor buttons above a text box |
| Something to happen only some of the time | `RandomChance(percent)` | "If", then "random chance" |
| A random whole number | `GetRandomInt(min, max)` | "Set a variable or attribute", then "random number" |
| A random item from a list, a room or its exits | `PickOneString`, `PickOneObject`, `PickOneChild`, `PickOneExit` and similar | Code only |
| A dice roll, such as "3d6+2" | `DiceRoll(dice)` | Code only |

[Randomising functions](/reference/functions/random) lists all of these.

## Random text

The easiest way to add variety is the text processor's `random` directive, which selects one of the options each time the text is printed:

```quest
It was a {random:blue:red:yellow} flower.
```

You can use it in any text that goes through the [text processor](/howto/text/text-processor), such as a room description or an object description. It selects again every time, so if the player looks twice, the flower might have changed colour. To make a choice that sticks, see [Descriptions that don't change](#descriptions-that-dont-change) below.

## Chances and numbers

`RandomChance` takes a percentage from 0 to 100, and gives `true` that percentage of the time:

```quest
if (RandomChance(75)) {
  msg ("You hit the troll.")
}
else {
  msg ("You miss.")
}
```

`RandomChance(100)` is always `true`, and `RandomChance(0)` is always `false`.

`GetRandomInt` gives a whole number between the two numbers that you give it, including both of them. This prints 1, 2 or 3, ten times:

```quest
for (i, 1, 10) {
  msg (GetRandomInt(1, 3))
}
```

`GetRandomDouble()` takes no parameters and gives a number between 0 and 1, such as 0.5395070795755296.

## Picking one from a list

Each of these functions gives one random item:

- `PickOneString` gives a string from a string list. It can also take a string with the options separated by semicolons.
- `PickOneObject` gives an object from an object list.
- `PickOneChild` gives an object that is directly in a room or container. It does not look in the containers in it.
- `PickOneChildOfType` does the same, but gives only objects of the type that you give it.
- `PickOneExit` gives a visible exit from a room.
- `PickOneUnlockedExit` gives a visible exit from a room that is not locked.

```quest
msg ("The parrot squawks '" + PickOneString("Pieces of eight;Who's a pretty boy;Hello sailor") + "'.")
```

If there is nothing to pick from, these functions give `null`. `PickOneString` gives an empty string.

`PickOneExit` and `PickOneUnlockedExit` are handy for characters that wander about. The exit's `to` attribute is the room that it leads to, but a "look only" exit has no `to`, so check for one before you move the character:

```quest
exit = PickOneUnlockedExit(cat.parent)
if (exit <> null and HasObject(exit, "to")) {
  MoveObject (cat, exit.to)
}
```

## Rolling dice

`DiceRoll` takes dice in the usual RPG form, such as "d6", "3d6", "d6+1" or "3d8-2". It gives the total:

```quest
damage = DiceRoll(weapon.damage)
```

Here each weapon has a `damage` attribute, so a dagger might be "d4" and a great sword "3d6+2".

## One of several outcomes

To select one of several outcomes, each equally likely, use `GetRandomInt` and a `switch`:

```quest
switch (GetRandomInt(1, 3)) {
  case (1) {
    msg ("The bat flies past your head.")
  }
  case (2) {
    msg ("The bat lands on the ceiling.")
  }
  case (3) {
    msg ("The bat flies off into the dark.")
  }
}
```

If the outcomes are just different text, `PickOneString` does the same job in one line.

You might think of doing it with a series of `RandomChance` calls instead:

```quest
if (RandomChance(33)) {
  msg ("The bat flies past your head.")
}
else if (RandomChance(33)) {
  msg ("The bat lands on the ceiling.")
}
else {
  msg ("The bat flies off into the dark.")
}
```

This doesn't give each outcome an equal chance:

- The first outcome happens a third of the time.
- The script only gets to the second `RandomChance` the other two thirds of the time, so the second outcome happens 1/3 of 2/3 of the time, which is about 22%.
- The last outcome happens about 44% of the time.

To make it fair, the chance at each step has to be 100 divided by the number of outcomes that are left, so here that's `RandomChance(33)` and then `RandomChance(50)`. A series of calls is still useful when you want outcomes that aren't equally likely, such as a rare event followed by a common one.

## Descriptions that don't change

Because `{random:...}` selects again every time the text is printed, it isn't right for something that should stay the same, such as how a particular clone looks. Instead, run the text through `ProcessText` once, when you make the clone, and store the result:

```quest
clone = CloneObjectAndMove(alien, room)
clone.look = ProcessText("The alien has {random:red:blue:yellow} skin.")
```

Each clone gets its own colour, and keeps it.

If the description depends on the clone's other attributes, you can refer to them with `this` in the text. `this` normally means the object in the player's current command, so set `game.text_processor_this` to the clone first:

```quest
clone = CloneObjectAndMove(alien, room)
clone.size = GetRandomInt(0, 2)
clone.weapon = CloneObjectAndMove(PickOneChild(weapons), clone)
clone.weapon_name = GetDisplayName(clone.weapon)
game.text_processor_this = clone
clone.look = ProcessText("The {select:this.size:big:huge:enormous} alien has {random:red:blue:yellow} skin, and is armed with {this.weapon_name}.")
game.text_processor_this = null
```

This gives the clone a random size, and a copy of a random weapon from a room called "weapons", which the player never goes to. The `select` directive uses `this.size` to select the word for the size, so one clone might be "The huge alien has blue skin, and is armed with a sword." The last line clears `game.text_processor_this` again, so that `this` in other text isn't left pointing at the clone.

For more about clones, see [Clones](/howto/scripting/clones).
