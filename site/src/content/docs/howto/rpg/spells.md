---
title: Spells and magic
description: Let the player learn spells and cast them on objects, with a mana cost shown in the status pane
---

This page shows one way to add magic to a game. At the end, the player can:

- learn spells, when they read a scroll
- see their mana in the status pane, and use it to cast spells
- type CAST FROTZ ON STICK to make an object glow
- cast a spell that reverses a different spell

Spells can do almost anything, so there is no one correct way to make them. On this page, each spell is an object, and one CAST command casts all of them. So all of a spell's parts are in one place. And when you add a new spell, you do not change the command.

## Mana

Give the player a `mana` attribute, and show it in the status pane:

1. Select the player object, and open its _Attributes_ tab.
2. Add an attribute called `mana`.
3. Make it an Integer, and set it to 5.
4. In the "Status attributes" box at the top of the tab, add `mana`.
5. Set its display text to `Mana: !`.

The `!` shows the value, so the player sees "Mana: 5". For more, see [Status attributes](/reference/attributes/status).

It is a status attribute, so the pane changes each time a script changes `mana`. You do not have to print it.

## Where the spells live

Each spell is an object. Its location tells you if the player knows it:

1. Add two rooms, `known_spells` and `unknown_spells`. They do not need exits or descriptions, because the player never goes there.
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

The scope tells Quest Viva where to look first for each object. For the spell (`object1`), it looks in `known_spells`. For the target (`object2`), it looks at everything that the player can see, and at the known spells. The last spell on this page needs a spell as a target. For more about scopes, see [Scope](/howto/commands/scope#setting-the-scope-on-a-command).

A scope is not a limit. If nothing in the scope matches, Quest Viva also looks at everything that the player can see. So if the player types CAST LAMP ON STICK, `object1` can be a lamp in the room. The script must check this.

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

This makes sure that `object1` is a spell that the player knows, and that the player has enough mana. Then it runs the spell's own `cast` script, and gives it the target in a variable called `target`.

### When the spell isn't known

Sometimes the player types the name of a spell that they do not know, or of something that is not here. Then Quest Viva cannot find `object1`, and it says "I can't see that." To show a better message, set "Unresolved object text" to "Run script", and use:

```quest
if (key = "object1") {
  msg ("You don't know a spell called \"" + object + "\".")
}
else {
  msg ("You can't see \"" + object + "\" here.")
}
```

`key` tells you which part of the command did not match. `object` is the text that the player typed for it.

Players will also type only CAST FROTZ. Add a second command with the pattern `cast #object#`, the scope `known_spells` and this script:

```quest
if (not object.parent = known_spells) {
  msg ("You don't know a spell called " + GetDisplayAlias(object) + ".")
}
else {
  msg ("What do you want to cast " + GetDisplayAlias(object) + " on?")
}
```

When more than one command matches, Quest Viva uses the command whose pattern matches more of the text. So CAST FROTZ ON STICK still goes to the first command.

## Frotz: making something glow

Frotz makes its target give light. Quest Viva has [light and darkness](/howto/rooms/light-and-darkness) already. So the spell must only make the target a strong light source.

On the `frotz` object's _Attributes_ tab, add an attribute called `cast`. Make it a Script, and type:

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

`this` is the spell, and `target` is the object that the player cast it on. The command's scope lets the player cast Frotz on a different spell. The first check stops this. The spell uses the mana only when it works, so a cast that fails is free.

`WriteVerb` starts the sentence with the correct pronoun and verb for the target. For example, it gives "It starts to glow" for a stick, and "They start to glow" for a pair of boots. If the player casts it on themselves, it gives "You start to glow".

The player can cast Frotz on an object that they carry, even in a dark room. This is because the player can always find the objects that they carry.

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

To learn a spell, the script only moves it into `known_spells`. You can also do this when the player talks to a wizard, drinks a potion or gets to a specified level.

To let the player see the spells that they know, add a command with the pattern `spells` and this script:

```quest
msg ("You know " + FormatList(GetDirectChildren(known_spells), ",", "and", "no spells") + ".")
```

## Lleps: reversing a spell

Lleps reverses a different spell. If the player casts it on Frotz, Frotz then puts lights out, and does not make them. If the player casts it on Frotz again, Frotz becomes normal again. The target of Lleps is a spell. This is why the command's scope includes `known_spells` for `object2`.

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

`not GetBoolean(target, "reversed")` changes the target's `reversed` flag. If it was off, it is now on. If it was on, it is now off.

Each spell then decides what "reversed" means for it. This is Frotz's `cast` script again. It now has a reversed version, which makes a glowing object stop:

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

Reversed Frotz works on any light source. This includes a torch that you set up on its _Light/Dark_ tab. So the player can use it to put out a light that guards something.

## Adding more spells

Each new spell is an object in `known_spells` or `unknown_spells`. It inherits `spell`, and has a `cast` script. The script has the same parts as the Frotz script:

1. Check for each thing that stops the spell, such as the wrong type of target. Tell the player.
2. If the spell is reversed, take the mana, and do the reverse effect.
3. If not, take the mana, and do the usual effect.

The player's mana goes down, so give the player a way to get it back. For example, use a potion that adds to `mana`. Or use a [turn script](/howto/time/time-turns-and-timers#turn-scripts) that adds one every few turns, up to a maximum.
