---
title: Wearable items
description: The Wearable feature - layers and slots, advanced options, clothing with several states, and the functions for dressing the player from a script
sidebar:
  order: 6
---

Clothing is a built-in feature. To make an object wearable:

1. Open the object's [_Features_ tab](/howto/objects/features#object-features).
2. Select "Wearable: object can be put on and taken off".
3. Open the _Wearable_ tab.
4. In the dropdown, select "Can be worn".

Then `WEAR` and `REMOVE` work on the object. "Wear" and "Remove" also show as verbs in the inventory pane when they apply. Quest Viva adds "(worn)" to a worn garment's name. The player cannot drop a garment until the player removes it.

```
> wear trousers
You put them on.
> i
You are carrying trousers (worn).
```

Sometimes a garment shows as "a trousers" and "You put **it** on". This is not a clothing setting. To correct it:

1. Open the object's _Setup_ tab.
2. Set the type to "Inanimate objects (plural)".
3. Clear "Use default prefix and suffix".

## The Wearable tab

| Option | What it does |
| --- | --- |
| Can be worn? | Turns the feature on for this object. |
| Wear Layer | The garment's layer. Default 2. |
| Wear Slot | Where the player wears it on the body. This is a list of strings that you choose, such as "lower" or "head". |
| Message to print when wearing | Replaces "You put it on." |
| Message to print when removing or trying to remove | Replaces "You take it off." |
| Adapting the inventory verbs to the states | Selected by default. Quest Viva shows "Wear" only when the player can wear the garment, and "Remove" only when the player can remove it. Clear it to set the verb lists yourself. |

## Layers and slots

Slots are where the player wears a garment, and you choose them. For example, you can use feet, lower, upper and head. Put "lower" in the trousers' Wear Slot list. Also put "lower" on a pair of underpants, but give the underpants a Wear Layer of 1, not 2:

```
> wear trousers
You put them on.
> wear underpants
You cannot wear that over trousers.
```

These rules apply to garments in the same slot:

- The player can only put on a garment with a **higher** layer than the worn garments in that slot.
- The player can only remove the garment with the highest layer.

A garment can have more than one slot. For example, overalls can be "lower" and "upper". The player can always wear a garment with no slots.

Layer zero is special. It counts as all layers. The player cannot wear shorts at layer 0 below trousers or above underpants.

Slot names are case-sensitive, and Quest Viva never checks them. So the player can wear jeans in "Lower" and trousers in "lower" at the same time. To find this error:

1. While you build the game, put `msg (Slots())` in the game's start script.
2. In the list that it shows, look for names that are almost the same.
3. Remove the line before you publish.

## Advanced options

On the game object's [_Features_ tab](/howto/objects/features#game-features), select "Show advanced options for wearables". The _Wearable_ tab then has these options:

| Option | What it does |
| --- | --- |
| Removeable? | Clear it for a cursed garment or a garment that the player can never remove. For a custom refusal message, add a string attribute `notremoveablemessage` on the _Attributes_ tab. |
| Protection (if implemented!) | The `armour` attribute, for a game with its own combat system. See [RPG games](/howto/rpg/designing-an-rpg). |
| Wearing gives a bonus to these attributes | Attributes on the player that change while the player wears the garment, with a semicolon between them. For example, `protection;charisma+2;agility-1`. The default is +1. Quest Viva removes the bonuses when the player removes the garment. NPCs are not affected. |
| Additional display verbs: Inventory / Worn | More verbs while the player carries the garment, and while the player wears it as the outer garment. Put a semicolon between them. |
| After wearing / After removing | Text or a script that runs after the player puts on or removes the garment. |
| Multistate? | Shows the multi-state lists. See below. |

To change the extra verbs during the game, set `invverbs` or `wornverbs` and call `SetVerbs`:

```quest
pink_hat.wornverbs = "Activate;Show off"
pink_hat.invverbs = "Activate"
SetVerbs
```

## Clothing with several states

The player can wear a garment in more than one way. For example, a jacket can be open, half-buttoned or fastened. When you select "Multistate?", four lists appear. Each row across the four lists gives one state. So all of the lists must have the same number of entries. A garment always starts in the first state when the player puts it on.

| List | For our jacket |
| --- | --- |
| Descriptor for each state (or * for none) | `unfastened`, `half-buttoned`, `*` |
| Wear slots for each state (or * for none) | `*`, `*`, `*` |
| Additional verbs for each state (or * for none) | `Fasten`, `Fasten;Unfasten`, `Unfasten` |
| Bonus to attributes (or * for default) | `*`, `*`, `warm+2` |

For the descriptor, `*` means "nothing". For the other three lists, it means "the garment's own setting". Fill in all four lists, also if all entries are `*`. If a multi-state garment's bonuses list is empty, an error happens when the player wears it.

When the player wears the jacket now, it shows as "a jacket (worn unfastened)", with a "Fasten" verb. Do not use "Open" as the verb name, because the container system uses it.

The verbs in the third list only *show*. You must still write them. To write the "fasten" verb:

1. On the _Verbs_ tab, add a verb "fasten".
2. Set it to run a script.
3. In the script, change the state with `SetMultistate (object, state)`.

States start at 1. A state number that is not in the list causes an error.

```quest
if (not this.worn) {
  msg ("You're not wearing it.")
}
else if (this.multistate_status = 3) {
  msg ("It is already fastened.")
}
else {
  msg ("You button up the jacket.")
  SetMultistate (this, this.multistate_status + 1)
}
```

All verbs that change the state have the same structure:

1. Make sure that the player wears the garment.
2. Make sure that the garment is not already in that state.
3. Change the state.

"fasten" moves up one state at a time. So it goes to half-buttoned first and to fastened second.

The player can remove the jacket only when it is unfastened. To do this, set the `removeable` flag when you change the state. Then call `SetVerbs` to update the verb lists. In "fasten", after `SetMultistate`:

```quest
this.removeable = false
SetVerbs
```

"unfasten" calls `SetMultistate (this, this.multistate_status - 1)`. Immediately after this call, add:

```quest
if (this.multistate_status = 1) {
  this.removeable = true
}
else {
  this.removeable = false
}
SetVerbs
```

## Dressing the player from a script

`WearGarment (object)` puts on a garment. If the object is not in the player's inventory, it moves the object there. It sets up the garment and shows no message. Use it in the game's start script for the clothes that the player wears at the start. Put the outer garment last:

```quest
WearGarment (underpants)
WearGarment (trousers)
WearGarment (shirt)
```

`RemoveGarment (object)` does the opposite. To remove all clothes from the player:

```quest
foreach (o, GetAllChildObjects(game.pov)) {
  if (GetBoolean(o, "worn")) {
    RemoveGarment (o)
  }
}
```

These functions give information about clothes:

- `ListClothes()` returns a string such as "underpants, trousers and a hat", or "nothing".
- `GetOuter (slot)` returns the outer garment in a slot, or null. So `GetOuter("feet")` tells you if the player has bare feet.
- `ListWornFor`, `ListVisibleFor` and `GetOuterFor` do the same for a different character. The character is their first parameter.

See the [clothing functions](/reference/functions/clothing) for the full list.

## Checking before wearing or removing

To refuse a garment when the player puts it on, [override](/customise/overriding) `TestGarment`. It takes the garment and returns a boolean. To refuse, show a message and return false:

```quest
if (GetBoolean(object, "toosmall")) {
  msg ("That is too small for you!")
  return (false)
}
return (true)
```

Quest Viva calls it only after it finds that the object is wearable, held and not already worn. So you do not have to check these things.

`TestRemove` does the same when the player removes a garment. This example stops the player from removing clothes in public. Rooms where it is acceptable have a boolean attribute `private`:

```quest
if (GetBoolean(game.pov.parent, "private")) {
  return (true)
}
// Hypothetically, what would be left if this came off?
object.worn = false
covered = GetOuter("lower")
object.worn = true
if (covered = null) {
  msg ("You can't take that off out here!")
  return (false)
}
return (true)
```

The script clears `worn` and then sets it again immediately. This tells you what the player would wear without this garment. Quest Viva does not remove the garment until `TestRemove` returns true.

## Renaming a garment

Quest Viva changes a worn garment's alias to add "(worn)" and the state descriptor. So if you set `alias` directly on a worn garment, the name becomes incorrect. Use `SetAlias (object, alias)`. If the object pane needs a different name, use `SetListAlias (object, alias, listalias)`:

```quest
SetListAlias (trendy_jacket, "unfashionable jacket", "Unfashionable jacket")
```

The two functions work on all objects, not only clothing.

## Worn clothing and the inventory

If you use [inventory limits](/howto/objects/taking-and-dropping#inventory-limits), a worn garment increases the player's limit by one. Removing it decreases the limit again. So worn items do not count. Volume limits do not change, because the player still carries the weight.

To keep worn clothes out of the main inventory list:

1. Make a [container](/howto/objects/containers) on the player object.
2. Give it a boolean attribute `wornclothinglocation`, set to true.
3. On its _Inventory_ tab, clear "Drop".

Worn garments go into this container. When the container is closed, the clothes do not show in the list.
