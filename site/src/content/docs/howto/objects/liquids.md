---
title: Liquids
description: Let the player fill a container with water, drink from it, empty it and pour it over things
---

Water, wine and potions do not work well as ordinary objects. The player cannot take a litre of water and put it in a pocket. Instead, keep the liquid as a quantity on its container. This page makes a waterskin. The player can fill it from a pool or a tap, drink from it, and empty it. The player can also pour it on a campfire to extinguish the fire.

| You want | Use |
|---|---|
| Something the player can drink once, like a potion | The built-in "drink" verb on the object |
| Water the player can drink where it is, like a pool | The "drink" verb on the pool |
| A container that holds an amount of liquid | Integer attributes on the container, plus "fill", "empty" and "drink" verbs |
| Pouring liquid over something else | A command with two objects |

## Drinking

"drink" is a built-in verb. All objects accept DRINK, and show "You can't drink it." until you give a response. To make an object drinkable:

1. Select the object.
2. Open the _Verbs_ tab.
3. Add the verb "drink".
4. Select a message to show or a script to run.

For a potion that the player drinks only one time, the script can be:

```quest
msg ("You drink the potion. You feel much stronger.")
RemoveObject (this)
```

Do not use the _Edible_ feature for this. It only adds EAT.

For a pool, the drink verb needs only a message, such as "You kneel and drink from the pool. The water is cold and fresh." Also add "water" to the pool's _Other names_, on the _Object_ tab. Then DRINK WATER also works.

## A container of water

Make a `waterskin` object that the player can take. On its _Attributes_ tab, add two Integer attributes:

- `water`, set to 0. This is the quantity of water in the waterskin now.
- `capacity`, set to 3. This is the maximum quantity, as a number of drinks.

### Describing it

The easiest description uses the text processor. On the waterskin's _Setup_ tab, set _"Look at" object description_ to:

```
A leather waterskin. {if waterskin.water=0:It's empty.}{if waterskin.water>0:There's some water in it.}
```

To tell the player how full the waterskin is, change the description to "Run script". Then use this script:

```quest
if (this.water = 0) {
  msg ("A leather waterskin. It's empty.")
}
else if (this.water = this.capacity) {
  msg ("A leather waterskin, full of water.")
}
else {
  msg ("A leather waterskin, about " + (this.water * 100 / this.capacity) + "% full.")
}
```

`water` and `capacity` are whole numbers, so Quest Viva rounds the percentage down. After one drink, a full waterskin for three drinks is "about 66% full".

### Drinking from it

On the waterskin's _Verbs_ tab, add "drink" and select "Run a script":

```quest
if (this.water = 0) {
  msg ("It's empty.")
}
else {
  this.water = this.water - 1
  msg ("You take a drink of water.")
}
```

If your game records thirst, decrease it in this script.

### Emptying it

Add an "empty" verb. It is not a built-in verb, so the editor makes a new verb for it:

```quest
if (this.water = 0) {
  msg ("It's already empty.")
}
else {
  this.water = 0
  msg ("You pour the water out on the ground.")
}
```

## Somewhere to fill it

A water source is an object with a Boolean attribute `watersource` set to true. On the pool's _Attributes_ tab, add this attribute.

To make a tap:

1. On the tap's _Features_ tab, select _Switchable_.
2. On the _Switchable_ tab, select "Can be switched on/off".
3. Add a `watersource` attribute.

The fill verb below uses a switchable source only when it is on. So you do not have to change the tap's switch scripts. Only the tap's `switchedon` attribute tells if the water runs.

Now add a "fill" verb to the waterskin:

```quest
source = null
foreach (obj, ScopeReachable()) {
  if (GetBoolean(obj, "watersource")) {
    if (not DoesInherit(obj, "switchable") or GetBoolean(obj, "switchedon")) {
      source = obj
    }
  }
}
if (source = null) {
  msg ("There's no water here.")
}
else if (this.water = this.capacity) {
  msg ("It's already full.")
}
else {
  this.water = this.capacity
  msg ("You fill " + GetDefiniteName(this) + " from " + GetDefiniteName(source) + ".")
}
```

`ScopeReachable()` gives all objects that the player can reach. So the player can fill the waterskin from a source in the room, or from a source that the player carries.

```
> fill waterskin
There's no water here.

> turn on tap
You switch it on.

> fill waterskin
You fill the waterskin from the tap.
```

For more containers, give each container `water` and `capacity` attributes and the same verbs. If you have more than two such objects, [make a type](/customise/object-types) that holds the attributes and verb scripts. Then make each container inherit the type.

## Pouring it over something

To let the player extinguish a campfire, you need a command with two objects. Add a new command to the game with this pattern:

```
pour #object1# on #object2#;pour #object1# over #object2#;empty #object1# on #object2#;empty #object1# over #object2#
```

Give the command this script:

```quest
if (not HasInt(object1, "water")) {
  msg ("You can't pour " + object1.article + ".")
}
else if (object1.water = 0) {
  msg (CapFirst(GetDefiniteName(object1)) + " is empty.")
}
else {
  object1.water = 0
  if (HasScript(object2, "douse")) {
    do (object2, "douse")
  }
  else {
    msg ("You pour the water over " + GetDefiniteName(object2) + ".")
  }
}
```

The player can pour from all containers that have a `water` attribute. If the second object has a `douse` script, that script sets the result. If not, the water flows away. EMPTY WATERSKIN alone still runs the "empty" verb. Quest Viva selects that command because it agrees with more of the text that the player typed.

Give the campfire these properties:

- A Boolean `lit` attribute, set to true.
- "fire" as an other name.
- A Script attribute `douse`:

```quest
if (this.lit) {
  this.lit = false
  msg ("The fire hisses and spits, and goes out.")
}
else {
  msg ("You pour the water over the soggy ashes.")
}
```

Its description can use the text processor: `{if campfire.lit:The fire crackles merrily.}{if not campfire.lit:A heap of soggy ashes.}`

## Other ways the player might say it

A verb only matches the verb and then an object. So Quest Viva does not yet understand DRINK FROM WATERSKIN or FILL WATERSKIN FROM POOL. Two more commands correct this for all objects in the game.

The first command has the pattern `drink from #object#;drink out of #object#`:

```quest
if (HasScript(object, "drink")) {
  do (object, "drink")
}
else {
  msg ("You can't drink from " + object.article + ".")
}
```

The second command has the pattern `fill #object1# from #object2#;fill #object1# at #object2#;fill #object1# with #object2#`. It runs the fill verb, and the fill verb finds the source:

```quest
if (HasScript(object1, "fill")) {
  do (object1, "fill")
}
else {
  msg ("You can't fill " + object1.article + ".")
}
```

Now FILL WATERSKIN WITH WATER works near the pool, because "water" is one of the pool's other names. The `HasScript` checks are necessary. They run a verb only if it is set to "Run a script", not if it shows a message.

## See also

- [Using verbs](/howto/commands/verbs)
- [Custom commands](/tutorial/custom-commands)
- [Custom attributes](/tutorial/custom-attributes)
- [Turning one thing into another](/howto/objects/transforming)
