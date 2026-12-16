---
title: Randomness
description: Vary descriptions, pick random objects and exits, roll dice and decide outcomes by chance
---

Some randomness makes a game feel less mechanical. A description that the player sees many times can change. A character can go away in a random direction. An attack can hit or miss. This page shows the ways that Quest Viva gives you to do this, and some ways to use them.

| You want | Use | In the editor |
|---|---|---|
| Different text in a description or message | `{random:one:two:three}` | "Random text" in the text processor buttons above a text box |
| Something to happen only some of the time | `RandomChance(percent)` | "If", then "random chance" |
| A random whole number | `GetRandomInt(min, max)` | "Set a variable or attribute", then "random number" |
| A random item from a list, a room or its exits | `PickOneString`, `PickOneObject`, `PickOneChild`, `PickOneExit` and similar | Code only |
| A dice roll, such as "3d6+2" | `DiceRoll(dice)` | Code only |

[Randomising functions](/reference/functions/random) lists all of these.

## Random text

The easiest way to get different text is the text processor's `random` directive. Each time the text prints, it selects one of the options:

```quest
It was a {random:blue:red:yellow} flower.
```

You can use it in any text that goes through the [text processor](/howto/text/text-processor), such as a room description or an object description. It selects again each time. So if the player looks two times, the flower can change colour. To make a choice that does not change, see [Descriptions that don't change](#descriptions-that-dont-change) below.

## Chances and numbers

`RandomChance` takes a percentage from 0 to 100. It gives `true` for that percentage of the time:

```quest
if (RandomChance(75)) {
  msg ("You hit the troll.")
}
else {
  msg ("You miss.")
}
```

`RandomChance(100)` is always `true`, and `RandomChance(0)` is always `false`.

`GetRandomInt` gives a whole number between the two numbers that you give it. The result can also be one of the two numbers. This prints 1, 2 or 3, ten times:

```quest
for (i, 1, 10) {
  msg (GetRandomInt(1, 3))
}
```

`GetRandomDouble()` has no parameters. It gives a number between 0 and 1, such as 0.5395070795755296.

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

Use `PickOneExit` and `PickOneUnlockedExit` to make a character walk about. The exit's `to` attribute is the room that it goes to. But a "look only" exit has no `to`. So check for `to` before you move the character:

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

In this example, each weapon has a `damage` attribute. For example, a dagger has "d4", and a great sword has "3d6+2".

## One of several outcomes

To select one of several outcomes, each with the same chance, use `GetRandomInt` and a `switch`:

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

If the outcomes are only different text, `PickOneString` does the same thing in one line.

A series of `RandomChance` calls looks like it does the same thing:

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

This does not give each outcome the same chance:

- The first outcome happens for one third of the time.
- The script gets to the second `RandomChance` only for the other two thirds of the time. So the second outcome happens for 1/3 of 2/3 of the time. This is approximately 22%.
- The last outcome happens for approximately 44% of the time.

To give each outcome the same chance, divide 100 by the number of outcomes that are left at each step. In this example, use `RandomChance(33)` and then `RandomChance(50)`. A series of calls is still useful when you want outcomes with different chances. An example is a rare event, and then a usual one.

## Descriptions that don't change

`{random:...}` selects again each time that the text prints. So do not use it for something that must stay the same, such as how a clone looks. Use `ProcessText` one time, when you make the clone, and keep the result:

```quest
clone = CloneObjectAndMove(alien, room)
clone.look = ProcessText("The alien has {random:red:blue:yellow} skin.")
```

Each clone gets its own colour, and keeps it.

The description can use the clone's other attributes. In the text, use `this` for the clone. Usually, `this` is the object in the player's current command. So first set `game.text_processor_this` to the clone:

```quest
clone = CloneObjectAndMove(alien, room)
clone.size = GetRandomInt(0, 2)
clone.weapon = CloneObjectAndMove(PickOneChild(weapons), clone)
clone.weapon_name = GetDisplayName(clone.weapon)
game.text_processor_this = clone
clone.look = ProcessText("The {select:this.size:big:huge:enormous} alien has {random:red:blue:yellow} skin, and is armed with {this.weapon_name}.")
game.text_processor_this = null
```

This gives the clone a random size. It also gives the clone a copy of a random weapon from a room called "weapons", which the player never goes to. The `select` directive uses `this.size` to select the word for the size. So a clone can be "The huge alien has blue skin, and is armed with a sword." The last line clears `game.text_processor_this`. Then `this` in other text does not stay as the clone.

For more about clones, see [Clones](/howto/scripting/clones).
