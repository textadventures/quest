---
title: Spells and magic
description: Let the player learn spells and cast them on objects, with a mana cost shown in the status pane
---

This page shows one way to add magic to a game. By the end, the player will be able to:

- learn spells, when they read a scroll
- see their mana in the status pane, and use it to cast spells
- type CAST FROTZ ON STICK to make an object glow
- cast a spell that reverses a different spell

Spells can do almost anything, so there's no single right way to make them. On this page, each spell is an object, and one CAST command casts all of them. That keeps everything about a spell in one place, and adding a new spell doesn't mean touching the command.

## Mana

Give the player a `mana` attribute, and show it in the status pane:

1. Select the player object, and open its _Attributes_ tab.
2. Add an attribute called `mana`.
3. Make it an Integer, and set it to 5.
4. In the "Status attributes" box at the top of the tab, add `mana`.
5. Set its display text to `Mana: !`.

The `!` shows the value, so the player sees "Mana: 5". For more, see [Status attributes](/reference/attributes/status).

Because it's a status attribute, the pane updates by itself whenever a script changes `mana`, so you don't need to print it.

## Where the spells live

Each spell is an object, and where it is tells you whether the player knows it:

1. Add two rooms, `known_spells` and `unknown_spells`. They don't need exits or descriptions, because the player never goes there.
2. In the tree, select "Advanced", and click "+ Add Type". Call the type `spell`.
3. On the type's _Attributes_ tab, add an Integer attribute called `cost`, and set it to 1. This is the default cost of a spell.
4. Add an object called `frotz` in `unknown_spells`, with the alias `Frotz`.
5. On its _Attributes_ tab, add `spell` below "Inherited types".

Put the spells that the player knows at the start in `known_spells`. To make a spell cost more, give that spell its own `cost` attribute.

## The CAST command

Add a command (see [Commands](/howto/commands/how-commands-work)) with this pattern:

```
cast #object1# on #object2#;cast #object1# at #object2#
```

Set its "Scope" box to:

```
object1=known_spells|object2=all;known_spells
```

The scope tells Quest Viva where to look first for each object. It looks for the spell (`object1`) in `known_spells`, and for the target (`object2`) among everything that the player can see, and the known spells. That's because the last spell on this page needs a spell as its target. For more about scopes, see [Scope](/howto/commands/scope#setting-the-scope-on-a-command).

A scope isn't a limit, though. If nothing in the scope matches, Quest Viva also looks at everything that the player can see, so if the player types CAST LAMP ON STICK, `object1` might be a lamp in the room. The script has to check for that.

Set the command's script to:

```quest
if (not object1.parent = known_spells) {
  msg ("You don't know a spell called " + GetDisplayAlias(object1) + ".")
}
else if (game.pov.mana < object1.cost) {
  msg ("You don't have enough mana to cast " + GetDisplayAlias(object1) + ".")
}
else {
  do (object1, "cast", QuickParams("target", object2))
}
```

This checks that `object1` is a spell that the player knows, and that they have enough mana. Then it runs the spell's own `cast` script, passing it the target in a variable called `target`.

### When the spell isn't known

If the player types the name of a spell that they don't know, or of something that isn't here, Quest Viva can't find `object1`, and says "I can't see that." To show a better message, set "Unresolved object text" to "Run script", and use:

```quest
if (key = "object1") {
  msg ("You don't know a spell called \"" + object + "\".")
}
else {
  msg ("You can't see \"" + object + "\" here.")
}
```

`key` tells you which part of the command didn't match, and `object` is the text that the player typed for it.

Players will also type CAST FROTZ on its own. Add a second command with the pattern `cast #object#`, the scope `known_spells` and this script:

```quest
if (not object.parent = known_spells) {
  msg ("You don't know a spell called " + GetDisplayAlias(object) + ".")
}
else {
  msg ("What do you want to cast " + GetDisplayAlias(object) + " on?")
}
```

When more than one command matches, Quest Viva uses the one whose pattern matches more of the text, so CAST FROTZ ON STICK still goes to the first command.

## Frotz: making something glow

Frotz makes its target give off light. Quest Viva has [light and darkness](/howto/rooms/light-and-darkness) built in, so all the spell has to do is make the target a strong light source.

On the `frotz` object's _Attributes_ tab, add an attribute called `cast`, make it a Script, and type:

```quest
if (DoesInherit(target, "spell")) {
  msg ("Spells can't glow.")
}
else if (GetBoolean(target, "lightsource")) {
  msg (WriteVerb(target, "be") + " already glowing.")
}
else {
  game.pov.mana = game.pov.mana - this.cost
  target.lightsource = true
  target.lightstrength = "strong"
  msg ("You cast {i:Frotz}. " + WriteVerb(target, "start") + " to glow brightly.")
}
```

`this` is the spell, and `target` is the object that the player cast it on. The first check stops the player casting Frotz on a different spell, which the command's scope would otherwise allow. The spell only takes the mana once it works, so a cast that fails is free.

`WriteVerb` starts the sentence with the right pronoun and verb for the target: "It starts to glow" for a stick, "They start to glow" for a pair of boots, and "You start to glow" if the player casts it on themselves.

The player can cast Frotz on something that they're carrying even in a dark room, because they can always find the things that they're carrying.

## Learning a spell

To learn a spell, the player reads a scroll:

1. Add a `scroll` object.
2. On its _Inventory_ tab, select "Object can be taken".
3. On its _Verbs_ tab, add the verb "read", with this script:

```quest
if (frotz.parent = known_spells) {
  msg ("You already know this spell.")
}
else {
  MoveObject (frotz, known_spells)
  msg ("As you read the scroll, the words sink into your memory. You have learnt {i:Frotz}!")
}
```

Learning a spell is just a matter of moving it into `known_spells`. You could just as well do that when the player talks to a wizard, drinks a potion or reaches a certain level.

To let the player see which spells they know, add a command with the pattern `spells` and this script:

```quest
msg ("You know " + FormatList(GetDirectChildren(known_spells), ",", "and", "no spells") + ".")
```

## Lleps: reversing a spell

Lleps reverses a different spell. Cast it on Frotz, and Frotz puts lights out instead of making them. Cast it on Frotz again, and Frotz goes back to normal. The target of Lleps is a spell, which is why the command's scope includes `known_spells` for `object2`.

Add a `lleps` object, with the alias `Lleps`, that inherits `spell`. Put it in `known_spells`, or in `unknown_spells` with its own scroll. Give it this `cast` script:

```quest
if (not DoesInherit(target, "spell")) {
  msg ("Lleps only works on other spells.")
}
else if (target = this) {
  msg ("You suspect the universe would turn inside out if you did that.")
}
else {
  game.pov.mana = game.pov.mana - this.cost
  target.reversed = not GetBoolean(target, "reversed")
  msg ("You cast {i:Lleps} on {i:" + GetDisplayAlias(target) + "}. You feel it twist inside out in your memory.")
}
```

`not GetBoolean(target, "reversed")` flips the target's `reversed` flag: on if it was off, and off if it was on.

Each spell then decides what "reversed" means for it. Here's Frotz's `cast` script again, with a reversed version that makes a glowing object stop glowing:

```quest
if (DoesInherit(target, "spell")) {
  msg ("Spells can't glow.")
}
else if (GetBoolean(this, "reversed")) {
  if (not GetBoolean(target, "lightsource")) {
    msg (WriteVerb(target, "be") + "n't glowing.")
  }
  else {
    game.pov.mana = game.pov.mana - this.cost
    target.lightsource = false
    msg ("You cast {i:Frotz}, and the light fades.")
  }
}
else if (GetBoolean(target, "lightsource")) {
  msg (WriteVerb(target, "be") + " already glowing.")
}
else {
  game.pov.mana = game.pov.mana - this.cost
  target.lightsource = true
  target.lightstrength = "strong"
  msg ("You cast {i:Frotz}. " + WriteVerb(target, "start") + " to glow brightly.")
}
```

Reversed Frotz works on any light source, including a torch that you set up on its _Light/Dark_ tab, so the player could use it to put out a light that's guarding something.

## Adding more spells

Every new spell is an object in `known_spells` or `unknown_spells` that inherits `spell` and has a `cast` script. The script follows the same pattern as Frotz's:

1. Check for each thing that stops the spell, such as the wrong type of target. Tell the player.
2. If the spell is reversed, take the mana, and do the reverse effect.
3. Otherwise, take the mana, and do the usual effect.

Mana only goes down, so give the player a way to get it back, such as a potion that adds to `mana`, or a [turn script](/howto/time/time-turns-and-timers#turn-scripts) that adds one every few turns, up to a maximum.
