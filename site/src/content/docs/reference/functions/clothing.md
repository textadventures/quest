---
title: "Clothing functions"
sidebar:
  order: 10
---

## AfterRemove
```quest
AfterRemove ()
```

Override hook: called at the end of [RemoveGarment](#removegarment), after any object-specific `onafterremove` script or message has run. The default implementation does nothing - override it in your game for effects that should happen whenever *any* garment is removed. See also [AfterWear](#afterwear).

## AfterWear
```quest
AfterWear ()
```

Override hook: called at the end of [WearGarment](#weargarment), after any object-specific `onafterwear` script or message has run. The default implementation does nothing - override it in your game for effects that should happen whenever *any* garment is worn. See also [AfterRemove](#afterremove).

## ClothingBonusMultiplier
```quest
ClothingBonusMultiplier ()
```

Override hook returning an [int](/reference/attributes/types#int), used by [SetBonuses](#setbonuses) to scale the attribute bonuses/penalties granted by worn `bonusatts`. The default implementation returns 1; override it to double or triple clothing effects in certain situations (e.g. a "buff" status). For more, see [Wearable items](/howto/objects/clothing).

## GetArmour
```quest
GetArmour ()
```

Returns an [int](/reference/attributes/types#int) giving an overall total for the armour for the player, based on protection values for items worn in specific slots.

For more on handling wearable objects, see [Wearable items](/howto/objects/clothing).

## GetArmourFor
```quest
GetArmourFor (object character)
```

Returns an [int](/reference/attributes/types#int) giving an overall total for the armour for the character, based on protection values for items worn in specific slots.

For more on handling wearable objects, see [Wearable items](/howto/objects/clothing).

## GetDisplayGarment
```quest
GetDisplayGarment (object)
```

Returns a [string](/reference/attributes/types#string): the object's name as it shows in a list of worn items. This is the object's prefix, its alias and its suffix. If `usedefaultprefix` is set, the prefix is "a" or "an", and there is no suffix. [ListClothes](#listclothes) uses this function.

## GetOuter
```quest
GetOuter (string slot)
```

Returns an [object](/reference/attributes/types#object), the outermost garment (i.e., with the highest layer attribute) in the given slot, for the player. Returns `null` if there is nothing in that slot.

For more on handling wearable objects, see [Wearable items](/howto/objects/clothing).

## GetOuterFor
```quest
GetOuterFor (object character, string slot)
```

Returns an [object](/reference/attributes/types#object), the outermost garment (i.e., with the highest layer attribute) in the given slot, for the character. Returns `null` if there is nothing in that slot.

For more on handling wearable objects, see [Wearable items](/howto/objects/clothing).

## ListClothes
```quest
ListClothes ()
```

Returns a [string](/reference/attributes/types#string) that lists all the items that the current player wears. It uses [GetDisplayGarment](#getdisplaygarment) for each item. The items are separated by commas, with "and" before the last item. If the player wears nothing, it returns "nothing".

## ListWornFor
```quest
ListWornFor (object character)
```

Returns an [object list](/reference/attributes/types#objectlist) containing all the items worn by the character.

## RemoveGarment
```quest
RemoveGarment (object)
```

The player stops wearing the given object. The object stays in the player's inventory. It is no longer marked as "worn", and its inventory verbs are updated. The REMOVE command uses this function. Use it each time that the player takes off a garment.

For more on handling wearable objects, see [Wearable items](/howto/objects/clothing).

## SetAlias
```quest
SetAlias (object, string alias)
```

Sets the [alias](/reference/attributes/all#alias) and the list alias of the object to the same value. It is a short form of [SetListAlias](#setlistalias), for when you do not need a different list alias. If the object is worn, its `display` is updated immediately.

## SetBonuses
```quest
SetBonuses (object garment, boolean wearing)
```

Applies or removes the bonuses and penalties in the garment's `bonusatts` attribute. If **wearing** is true, it applies them. If it is false, it removes them. `bonusatts` is a list of entries such as `strength+2` or `speed-1`, separated by semicolons. [ClothingBonusMultiplier](#clothingbonusmultiplier) scales each value. Quest Viva calls this function when a garment is worn or removed.

## SetListAlias
```quest
SetListAlias (object, string alias, string list alias)
```

Sets the object's [alias](/reference/attributes/all#alias) and a different list alias. The list alias is the name in the panes and the inventory. If the object is worn, its `display` is updated immediately. The new alias and list alias are also kept as `original_alias` and `original_listalias`. Then Quest Viva can use them again later, for example after a multistate change.

## SetMultistate
```quest
SetMultistate (object, integer state)
```

Sets a multistate garment's condition to the given state (a 1-based index into the object's `multistate_descriptors` list, e.g. to represent "pristine" vs "torn"). Reapplies [SetBonuses](#setbonuses) around the change so any attribute bonuses that depend on condition stay correct, and updates the garment's alias. Raises an error if **state** is out of range.

## SetVerbs
```quest
SetVerbs ()
```

Calculates again the text of the wear and remove verbs for some wearable objects that the player carries. These are the objects that have `wear_adjverbs` set to true, and have `wear_slots` and `wear_layer`. For example, when the player also has a clean shirt, the menu can show "wear the *tattered* shirt". Quest Viva calls this function when a garment is picked up, worn or removed.

## Slots
```quest
Slots ()
```

Returns a [stringlist](/reference/attributes/types#stringlist) of every distinct `wear_slots` value used by any object in the game (e.g. "head", "torso", "feet") - the full set of clothing slots your game defines, gathered by scanning all objects rather than being declared anywhere centrally.

## TestGarment
```quest
TestGarment (object)
```

Returns a [boolean](/reference/attributes/types#boolean). Quest Viva calls it before an object is worn, and you can override it. By default, it checks the `notallowedtodress` string attribute on the player. If it is set, the function prints it and returns false. Override the function for your own checks, for example to check that the garment fits.

## TestRemove
```quest
TestRemove (object)
```

Returns a [boolean](/reference/attributes/types#boolean). Quest Viva calls it before an object is removed, and you can override it. By default, it checks the `notallowedtoundress` string attribute on the player. If it is set, the function prints it and returns false. Override the function for your own checks.

## UpdateArmour
```quest
UpdateArmour ()
```

Override hook called whenever the player wears or removes a garment. The default implementation does nothing; override it to refresh a status display or store the player's current armour total (see [GetArmour](#getarmour)) on an attribute. For more, see [Wearable items](/howto/objects/clothing).

## WearGarment
```quest
WearGarment (object)
```

The player starts to wear the given object. If the object is not in the player's inventory, it moves there. It is marked as "worn", and its inventory verbs are updated. The WEAR command uses this function. Use it each time that the player puts on a garment, for example to start the game with an item worn.

For more on handling wearable objects, see [Wearable items](/howto/objects/clothing).

## WornCount
```quest
WornCount ()
```

Returns an [int](/reference/attributes/types#int): the number of items the current player is currently wearing.
