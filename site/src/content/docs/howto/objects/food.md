---
title: Items that can be eaten
sidebar:
  order: 11
---

Food and drink turn up in a lot of games: rations that keep the player going, a potion that heals, or a mushroom that's better left alone. Quest Viva has a built-in feature for all of these.

To make an object edible:

1. Open the object's [_Features_ tab](/howto/objects/features#object-features).
2. Select "Edible".
3. Open the _Edible_ tab.
4. In the dropdown, select "Can be eaten".

The object then has these properties:

- The `EAT` command works on the object.
- "Eat" is in the object's display verbs and inventory verbs, so the player can click it.
- When the player eats the object, Quest Viva destroys it.

## The default behaviour

With "Can be eaten" selected, eating the object shows a message and removes the object from the game. Leave "Message to print when eating" empty for the standard message, or type your own:

```
The apple is crisp and sharp, and gone in four bites.
```

If the "Health" feature is on in the game's _Features_ tab, a "Change health by" box also appears. Quest Viva adds whatever number you put there to the player's health when they eat the object, so you might use `20` for a good meal, or `-30` for the mushroom.

The player's health starts at 100. It stays between 0 and 100, so a meal can't take it above 100, and poison can't take it below 0. When health reaches 0, the game's "script to run when health reaches zero" runs. See [Score, health and money](/howto/score/score-health-money).

## Running a script instead

For anything more involved, select "Run a script" and write the script yourself.

A script replaces the default behaviour completely. Quest Viva shows no message, doesn't change the health, and (this is the one that catches people out) **doesn't destroy the object**. Your script has to do all of that:

```quest
msg ("You drink the potion. The pain in your leg fades.")
player.health = player.health + 40
player.poisoned = false
destroy ("potion")
```

You'll usually want a script as soon as eating something has other effects. Some examples:

**Something stays after the meal.** The player eats the sandwich but keeps the foil:

```quest
msg ("You eat the sandwich, and screw the foil into a ball.")
MoveObject (foil, player)
destroy ("sandwich")
```

**Several helpings.** The player can eat from a bag of biscuits more than once:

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

Give the object a `helpings` integer attribute on its _Attributes_ tab to go with that.

**No eating.** The script doesn't have to let the player eat at all:

```quest
if (player.parent = kitchen) {
  msg ("You eat the stew straight from the pot.")
  destroy ("stew")
}
else {
  msg ("You would rather not eat that cold.")
}
```

"Run a script" is an advanced option, so you'll only see it when advanced options are on.

## Drink, and other verbs

There's no "drinkable" feature: a potion or a bottle of water is just an edible object with messages about drinking. If you want the player to be able to type `DRINK POTION` as well as `EAT POTION`, add a "drink" [verb](/howto/commands/verbs) on the object's _Verbs_ tab.

The same goes for anything else the player might do to consume something, such as `SMOKE`, `SWALLOW` or `SNIFF`. Use the edible feature for the command that destroys the object, and verbs for the rest.
