---
title: "Functions for objects and exits"
sidebar:
  order: 3
---

## AllKeysAvailable
```quest
AllKeysAvailable (object)
```

Returns a [boolean](/reference/attributes/types#boolean). It is **true** if the player carries each key object listed in the locked object's `key`/`key1`, `key2`, ... attributes. The built-in unlock code uses it when the object's `requireallkeys` attribute is true. See [KeysAvailable](#keysavailable).

## AnyKeyAvailable
```quest
AnyKeyAvailable (object)
```

Returns a [boolean](/reference/attributes/types#boolean). It is **true** if the player carries one or more of the key objects in the locked object's `key`/`key1`, `key2`, ... attributes. It is also **true** if the object has no keys. The built-in unlock code uses it when the object's `requireallkeys` attribute is false. See [KeysAvailable](#keysavailable).

## Clone
```quest
Clone (object object to clone)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Clones the object and returns the clone. Usually, it is better to use [CloneObject](#cloneobject). Each object must have a different name, so the clone gets a new name. CloneObject also gives the clone an alias, so it looks the same as the original to the player.

See also [CloneObjectAndMove](#cloneobjectandmove).

## CloneObject
```quest
CloneObject (object)
```

Returns an [object](/reference/attributes/types#object), the clone of the given object. If the original object has no alias, the clone gets the original object's name as its alias. So the clone looks the same as the original to the player.

The objects in the original object are also cloned. For example, clone a basket with a sandwich in it. Then the clone of the basket has a clone of the sandwich in it. If there is ham in the sandwich, the ham is also cloned, and so on.

As of 5.7.2, also sets the "prototype" attribute of the clone to point to the original (unless the attribute is already set). This allows you to quickly find all copies of a specific original, or to determine whether an object is the original or a copy. Note that if you make a clone of a clone, the "prototype" attribute will point to the original still.

See also [CloneObjectAndMove](#cloneobjectandmove) and [CloneObjectAndMoveHere](#cloneobjectandmovehere)

## CloneObjectAndMove
```quest
CloneObjectAndMove (object, object new parent)
```

Returns an [object](/reference/attributes/types#object). Helper function for cloning objects. Clones the object using the [CloneObject](#cloneobject) function and also moves it to the specified parent. For more details, see that function.

## CloneObjectAndMoveHere
```quest
CloneObjectAndMoveHere (object)
```

Returns an [object](/reference/attributes/types#object). Helper function for cloning objects. Clones the object using the [CloneObject](#cloneobject) function and also moves it to current room.  For more details, see that function.

## CreateBiExits
```quest
CreateBiExits (string direction, object from, object to)
```

Creates a new exit in the given direction, from and to the given rooms. Also creates a second exit in the opposite direction.

## DoesInherit
```quest
DoesInherit (object object, string type name)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [boolean](/reference/attributes/types#boolean) indicating whether the object inherits the specified type.

```quest
if (DoesInherit(o, "male")) {
  msg("'Hi,' he grunts.")
}
else if (DoesInherit(o, "female")) {
  msg("'Hi,' she smiles.")
}
else {
  msg("It says nothing.")
}
```

Note that the types "editor_player", "editor_room" and "editor_object" are removed when you publish your game, so it is a bad idea to test for them.

## GetExitByLink
```quest
GetExitByLink (object from room, object to room)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) containing the name of the exit joining the specified rooms, if it exists. If it does not exist, [null](/reference/attributes/types#null) is returned instead.

## GetExitByName
```quest
GetExitByName (object from room, string direction name)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) with the name of the exit from the specified room whose alias matches the given name. For a compass exit, the alias is its direction. A named exit also matches on its alias. If there is no such exit, [null](/reference/attributes/types#null) is returned instead.

## GetObject
```quest
GetObject (string object name)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns the [object](/reference/attributes/types#object) of the specified name (or exit, or command, or turn script; but not timer). Returns null if the object does not exist.

See also [HasObject](/reference/functions/attributes#hasobject)

## KeysAvailable
```quest
KeysAvailable (object)
```

Returns a [boolean](/reference/attributes/types#boolean) indicating whether the player has the key(s) needed to unlock the object. Delegates to [AllKeysAvailable](#allkeysavailable) if the object's `requireallkeys` attribute is true, otherwise to [AnyKeyAvailable](#anykeyavailable).

## LockExit
```quest
LockExit (exit)
```

Locks the specified exit, simply by setting the [locked](/reference/attributes/all#locked) property to true.

## MakeExitInvisible
```quest
MakeExitInvisible (object)
```

Makes exit invisible.

see also [MakeExitVisible](#makeexitvisible)

## MakeExitVisible
```quest
MakeExitVisible (object)
```

Makes exit visible.

see also [MakeExitInvisible](#makeexitinvisible)

## MakeObjectInvisible
```quest
MakeObjectInvisible (object)
```

Makes object invisible.

see also [MakeObjectVisible](#makeobjectvisible)

## MakeObjectVisible
```quest
MakeObjectVisible (object)
```

Makes object visible.

see also [MakeObjectInvisible](#makeobjectinvisible)

## MoveObject
```quest
MoveObject(object object1, object object2)
```

Moves object1 to object2.

Example to move the player into a room named lounge:

```quest
MoveObject (player, lounge)
```

This is just the same as setting the parent attribute:
    
```quest
player.parent = lounge
```

## RemoveObject
```quest
RemoveObject(object object1)
```

Removes an object from its parent, by setting its `parent` attribute to null. The object still exists, but it is not in anything. So it does not show in a room, in the inventory, or in other places. This is different from [destroy](/reference/script-commands/#destroy), which deletes the object completely.

## UnlockExit
```quest
UnlockExit (exit)
```

Unlocks the specified exit, simply by setting the [locked](/reference/attributes/all#locked) property to false.
