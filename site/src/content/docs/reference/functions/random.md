---
title: "Randomising functions"
sidebar:
  order: 11
---

These functions all return a random value. See also [Randomness](/howto/scripting/randomness).

## DiceRoll
```quest
DiceRoll (string dicetype)
```

Returns an [int](/reference/attributes/types#int) - the result of the dice roll.

The format of **dicetype** is [number of dice]d[number of sides]:

```quest
//roll 3 dice with 6 sides
result=DiceRoll("3d6")
if (result>12){
   msg ("you hit the troll.")
} 
```

It can also take strings such as "d6+1" and "3d8-2", in these formats:

```
d[number of sides]
[number of dice]d[number of sides]
d[number of sides]+[bonus]
[number of dice]d[number of sides]+[bonus]
d[number of sides]-[penalty]
[number of dice]d[number of sides]-[penalty]
```

## GetRandomDouble
```quest
GetRandomDouble ()
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a random [double](/reference/attributes/types#double) value from 0.0 up to but not including 1.0.

## GetRandomInt
```quest
GetRandomInt (integer min, integer max)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a random [int](/reference/attributes/types#int) between the given minimum and maximum. The result can be the minimum or the maximum, so `GetRandomInt(1, 6)` can return 6. This is different from .NET's own `Random.Next`, which never returns its maximum.

## PickOneChild
```quest
PickOneChild (object room or container)
```

Returns an [object](/reference/attributes/types#object), picked at random from the direct children of the given object. For a room, this is any object in the room, but not an object in a container. Returns null if there are none.

## PickOneChildOfType
```quest
PickOneChildOfType (object room or container, string typename)
```

Returns an [object](/reference/attributes/types#object) of the given type, picked at random from the direct children of the given object. For a room, this is any object in the room, but not an object in a container. Returns null if there are none.

## PickOneExit
```quest
PickOneExit (object room)
```

Returns a visible exit, picked at random from the given room. Returns null if there are none. The exit's `to` attribute is the room that it goes to. A "look only" exit has no `to`.

## PickOneObject
```quest
PickOneObject (objectlist)
```

Returns an [object](/reference/attributes/types#object), picked at random from the given list. Returns null if the list is empty.

## PickOneString
```quest
PickOneString (string or stringlist)
```

Returns a [string](/reference/attributes/types#string), picked at random from the given list. If you give a string, the function splits it into a list, with `;` as the separator. Returns an empty string if the list is empty.

## PickOneUnlockedExit
```quest
PickOneUnlockedExit (object room)
```

Returns a visible exit that is not locked, picked at random from the given room. Returns null if there are none. The exit's `to` attribute is the room that it goes to. A "look only" exit has no `to`.

## RandomChance
```quest
RandomChance (integer percentile)
```

The percentile should be between 0 and 100.

This function makes a random number between 1 and 100. If the result is less than or equal to the percentile, the function returns true.

So `RandomChance(10)` has a 10% chance to return true, and `RandomChance(50)` has a 50% chance.
