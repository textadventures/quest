---
title: Items that can be eaten
sidebar:
  order: 11
---

Many games have food and drink. Examples are rations that keep the player alive, a potion that heals, or a mushroom that is better not eaten. Quest Viva has a built-in feature for all of these.

To make an object edible:

1. Open the object's [_Features_ tab](/howto/objects/features#object-features).
2. Select "Edible".
3. Open the _Edible_ tab.
4. In the dropdown, select "Can be eaten".

The object then has these properties:

- The `EAT` command works on the object.
- "Eat" is in the display verbs and inventory verbs of the object, so the player can click it.
- When the player eats the object, Quest Viva destroys it.

## The default behaviour

When "Can be eaten" is selected, eating the object shows a message and removes the object from the game. For the standard message, keep "Message to print when eating" empty. Or type your own message:

```
The apple is crisp and sharp, and gone in four bites.
```

If the "Health" feature is on in the game's _Features_ tab, a "Change health by" box also appears. When the player eats the object, Quest Viva adds this number to the player's health. For example, use `20` for a good meal, or `-30` for the mushroom.

The player's health starts at 100. It stays between 0 and 100, so a meal cannot increase it above 100, and poison cannot decrease it below 0. When health becomes 0, the game's "script to run when health reaches zero" runs. See [Score, health and money](/howto/score/score-health-money).

## Running a script instead

For more complex behaviour, select "Run a script" and write the script.

A script replaces all of the default behaviour. Quest Viva shows no message and does not change the health. Also, **Quest Viva does not destroy the object**. Many authors do not expect this. Your script must do all of these things:

```quest
msg ("You drink the potion. The pain in your leg fades.")
player.health = player.health + 40
player.poisoned = false
destroy ("potion")
```

Use a script when eating something has other effects. Some examples:

**Something stays after the meal.** The player eats the sandwich but keeps the foil:

```quest
msg ("You eat the sandwich, and screw the foil into a ball.")
MoveObject (foil, player)
destroy ("sandwich")
```

**Several helpings.** The player can eat from a bag of biscuits more than one time:

```quest
this.helpings = this.helpings - 1
if (this.helpings > 0) {
  msg ("You eat a biscuit. There are " + this.helpings + " left.")
}
else {
  msg ("You eat the last biscuit and screw up the packet.")
  destroy (this.name)
}
```

For this script, give the object a `helpings` integer attribute on its _Attributes_ tab.

**No eating.** The script does not have to let the player eat:

```quest
if (player.parent = kitchen) {
  msg ("You eat the stew straight from the pot.")
  destroy ("stew")
}
else {
  msg ("You would rather not eat that cold.")
}
```

"Run a script" is an advanced option. You see it only when advanced options are on.

## Drink, and other verbs

There is no "drinkable" feature. A potion or a bottle of water is an edible object with messages about drinking. To let the player type `DRINK POTION` and `EAT POTION`, add a "drink" [verb](/howto/commands/verbs) on the object's _Verbs_ tab.

Use the same method for other ways to consume an object, such as `SMOKE`, `SWALLOW` or `SNIFF`. Use the edible feature for the command that destroys the object. Use verbs for the other commands.
