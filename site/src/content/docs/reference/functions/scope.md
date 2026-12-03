---
title: "Scope functions"
sidebar:
  order: 7
---

Functions that will return a list of objects (in the loosest sense). See [Scope](/howto/commands/scope#the-scope-functions).

## AllCommands
```quest
AllCommands()
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an [objectlist](/reference/attributes/types#objectlist) of all commands defined in the game.

## AllExits
```quest
AllExits()
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an [objectlist](/reference/attributes/types#objectlist) of all exits defined in the game.

## AllObjects
```quest
AllObjects()
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an [objectlist](/reference/attributes/types#objectlist) of all objects defined in the game.

## AllRooms
```quest
AllRooms()
```

Returns an [objectlist](/reference/attributes/types#objectlist) of all objects defined in the game that have "isroom" set to true. This will generally be all the rooms in the game.

## AllTurnScripts
```quest
AllTurnScripts()
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an [objectlist](/reference/attributes/types#objectlist) of all turn scripts defined in the game.

## GetAllChildObjects
```quest
GetAllChildObjects (object)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an [objectlist](/reference/attributes/types#objectlist) containing all objects directly or indirectly contained by the parent object (i.e. including all children of children etc.)

For example, if object A contains object B, and object B contains object C, then GetAllChildObjects(A) returns a list containing B and C.

Use [GetDirectChildren](#getdirectchildren) instead if you only want children directly contained (in the above example, only B).

## GetDirectChildren
```quest
GetDirectChildren (object)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an [objectlist](/reference/attributes/types#objectlist) containing all objects directly contained by the parent object.

Use [GetAllChildObjects](#getallchildobjects) instead to return all objects directly *or* indirectly contained (i.e. including children of children).

## GetExitsList
```quest
GetExitsList ()
```

Returns an [objectlist](/reference/attributes/types#objectlist) containing the exits from the current room that should be mentioned to the player: [ScopeExits](#scopeexits) with scenery exits and [look-only exits](#removelookonlyexits) filtered out.

## ListVisibleFor
```quest
ListVisibleFor (object character)
```

Returns an [object list](/reference/attributes/types#objectlist) containing all the items worn by the character that are visible, i.e., not covered by another garment. For the current player, pass `game.pov`.

For more about wearable objects, see [Wearable items](/howto/objects/clothing).

## RemoveDarkObjects
```quest
RemoveDarkObjects (objectlist)
```

Returns an [objectlist](/reference/attributes/types#objectlist) with only the objects from the given list that the player can see in the dark. These are light sources, and the objects that the player holds directly. Core uses it to make a dark room's list of visible objects.

## RemoveLookOnlyExits
```quest
RemoveLookOnlyExits (objectlist)
```

Returns an [objectlist](/reference/attributes/types#objectlist): the given list of exits with any exits flagged [lookonly](/reference/attributes/all#lookonly) filtered out. Used by [GetExitsList](#getexitslist) so look-only exits are excluded from the exit list shown to the player.

## ScopeCommands
```quest
ScopeCommands ()
```

Returns an [objectlist](/reference/attributes/types#objectlist) containing all the commands which are available to the player.

## ScopeExits
```quest
ScopeExits ()
```

Returns an [objectlist](/reference/attributes/types#objectlist) containing all the exits which are available to the player (whether locked or not) from the current room.

## ScopeExitsForRoom
```quest
ScopeExitsForRoom(room)
```

Returns an [objectlist](/reference/attributes/types#objectlist) containing all the exits which are available to the player (whether locked or not) in the specified room.

## ScopeInventory
```quest
ScopeInventory ()
```

Returns an [objectlist](/reference/attributes/types#objectlist) containing all the visible objects which the player has in their inventory.

This is the parser's scope for held objects, so it includes objects flagged [hidefrominventory](/reference/attributes/all#hidefrominventory). The "Inventory" pane uses [GetInventoryObjectsList](/reference/functions/internal-core#getinventoryobjectslist) instead, which leaves them out.

## ScopeReachable
```quest
ScopeReachable ()
```

Returns an [objectlist](/reference/attributes/types#objectlist) containing all the objects which the player can currently reach.

All objects in this scope can be interacted with directly by the player.

It has all the objects from two lists:

- [ScopeReachableNotHeld](#scopereachablenotheld): the objects that the player can reach in the current room, but not in the inventory
- [ScopeReachableInventory](#scopereachableinventory): the objects that the player can reach in the inventory

It also has the player object, so that commands can apply to the player.

## ScopeReachableForRoom
```quest
ScopeReachableForRoom (room)
```

Returns an [objectlist](/reference/attributes/types#objectlist) containing all the objects which are reachable in the specific room.

All objects in this scope can be interacted with directly by the player.

If the player is in the specified room, it has all the objects from two lists:

- [ScopeReachableNotHeldForRoom](#scopereachablenotheldforroom): the objects that the player can reach in the room, but not in the inventory
- [ScopeReachableInventory](#scopereachableinventory): the objects that the player can reach in the inventory

It also has the player object. If the player is not in the room, it returns [ScopeReachableNotHeldForRoom](#scopereachablenotheldforroom), without the player object.

## ScopeReachableInventory
```quest
ScopeReachableInventory ()
```

Returns an [objectlist](/reference/attributes/types#objectlist) containing all the objects in the player's inventory that are in reach.

## ScopeReachableNotHeld
```quest
ScopeReachableNotHeld ()
```

Returns an [objectlist](/reference/attributes/types#objectlist) with all the objects that the player can reach in the current room. It does not include the objects in the player's inventory.

These objects are in the current room and can be interacted with, but they are not in the player's inventory.

## ScopeReachableNotHeldForRoom
```quest
ScopeReachableNotHeldForRoom (room)
```

Returns an [objectlist](/reference/attributes/types#objectlist) with all the objects that the player can reach in the specified room. It does not include the objects in the player's inventory.

These objects are in the specified room and can be interacted with, but they are not in the player's inventory.

## ScopeUnlockedExitsForRoom
```quest
ScopeUnlockedExitsForRoom(room)
```

Returns an [objectlist](/reference/attributes/types#objectlist) containing all the unlocked exits which are available to the player in the specified room.

## ScopeVisible
```quest
ScopeVisible ()
```

Returns an [objectlist](/reference/attributes/types#objectlist) containing all the objects which the player can currently see.

These objects can be looked at.

It has all the objects from two lists:

- [ScopeVisibleNotHeld](#scopevisiblenotheld): the objects that the player can see, but not in the inventory
- [ScopeInventory](#scopeinventory): the visible objects in the inventory

## ScopeVisibleForRoom
```quest
ScopeVisibleForRoom (room)
```

Returns an [objectlist](/reference/attributes/types#objectlist) containing all the objects in the specified room which the player could see.

These objects can be looked at.

If the player is in the specified room, it has all the objects from two lists:

- [ScopeVisibleNotHeldForRoom](#scopevisiblenotheldforroom): the objects that the player can see, but not in the inventory
- [ScopeInventory](#scopeinventory): the visible objects in the inventory

If the player is not in the room, it returns [ScopeVisibleNotHeldForRoom](#scopevisiblenotheldforroom).

## ScopeVisibleLightsource
```quest
ScopeVisibleLightsource (string light strength)
```

Returns an [objectlist](/reference/attributes/types#objectlist) with the visible objects and exits that are light sources with the given strength. The objects and exits come from [ScopeVisible](#scopevisible) and [ScopeExits](#scopeexits). The strength is "weak" or "strong" - see [SetObjectLightstrength](/reference/functions/core#setobjectlightstrength). Used by [CheckDarkness](/reference/functions/core#checkdarkness) to decide whether a dark room is lit.

## ScopeVisibleNotHeld
```quest
ScopeVisibleNotHeld ()
```

Returns an [objectlist](/reference/attributes/types#objectlist) containing all the visible objects which are not in the player's inventory.

## ScopeVisibleNotHeldForRoom
```quest
ScopeVisibleNotHeldForRoom (room)
```

Returns an [objectlist](/reference/attributes/types#objectlist) containing all the visible objects of the specified room which are not in the player's inventory.

## ScopeVisibleNotHeldNotScenery
```quest
ScopeVisibleNotHeldNotScenery ()
```

Returns an [objectlist](/reference/attributes/types#objectlist) with all the visible objects that are not in the player's inventory. It does not include scenery, which is an object with its "scenery" attribute set to "true".

Used to populate the "Objects" part of the "Places and Objects" list.

## ScopeVisibleNotHeldNotSceneryForRoom
```quest
ScopeVisibleNotHeldNotSceneryForRoom (room)
```

Returns an [objectlist](/reference/attributes/types#objectlist) with all the visible objects in the specified room that are not in the player's inventory. It does not include scenery, which is an object with its "scenery" attribute set to "true".

## ScopeVisibleNotReachable
```quest
ScopeVisibleNotReachable ()
```

Returns an [objectlist](/reference/attributes/types#objectlist) containing all the objects which the player can see but cannot reach.

All objects in this scope can be seen, but cannot be interacted with as they are either "far away" or inside a transparent container.

## ScopeVisibleNotReachableForRoom
```quest
ScopeVisibleNotReachableForRoom (room)
```

Returns an [objectlist](/reference/attributes/types#objectlist) containing all the objects in the specified room which the player can see but cannot reach.

All objects in this scope can be seen, but cannot be interacted with as they are either "far away" or inside a transparent container.
