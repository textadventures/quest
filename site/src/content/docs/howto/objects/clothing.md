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

That's enough for `WEAR` and `REMOVE` to work, and for "Wear" and "Remove" to show as verbs in the inventory pane when they apply. Quest Viva adds "(worn)" to a worn garment's name, and the player can't drop a garment until they take it off.

```
> wear trousers
You put them on.
> i
You are carrying trousers (worn).
```

If your garment comes out as "a trousers" and "You put **it** on", that's not a clothing setting. To correct it:

1. Open the object's _Setup_ tab.
2. Set the type to "Inanimate objects (plural)".
3. Clear "Use default prefix and suffix".

## The Wearable tab

| Option | What it does |
| --- | --- |
| Can be worn? | Turns the feature on for this object. |
| Wear Layer | The garment's layer. Default 2. |
| Wear Slot | Where the player wears it on the body. This is a list of strings that you make up, such as "lower" or "head". |
| Message to print when wearing | Replaces "You put it on." |
| Message to print when removing or trying to remove | Replaces "You take it off." |
| Adapting the inventory verbs to the states | Selected by default: Quest Viva shows "Wear" only when the player can wear the garment, and "Remove" only when they can remove it. Clear it to manage the verb lists yourself. |

## Layers and slots

Slots are where the player wears a garment, and you decide what they are. A simple set might be feet, lower, upper and head. Put "lower" in the trousers' Wear Slot list. Also put "lower" on a pair of underpants, but give the underpants a Wear Layer of 1, not 2:

```
> wear trousers
You put them on.
> wear underpants
You cannot wear that over trousers.
```

For garments that share a slot:

- The player can only put on a garment with a **higher** layer than what they're already wearing there.
- They can only take off the garment with the highest layer.

A garment can have more than one slot (overalls could be both "lower" and "upper"), and the player can always wear a garment with no slots.

Layer zero is special, as it counts as every layer. The player can't wear shorts at layer 0 either under trousers or over underpants.

Slot names are case-sensitive, and Quest Viva never checks them, so the player can wear jeans in "Lower" and trousers in "lower" at the same time. To catch that:

1. While you build the game, put `msg (Slots())` in the game's start script.
2. In the list that it shows, look for names that are almost the same.
3. Remove the line before you publish.

## Advanced options

On the game object's [_Features_ tab](/howto/objects/features#game-features), select "Show advanced options for wearables". The _Wearable_ tab then has these options:

| Option | What it does |
| --- | --- |
| Removeable? | Clear it for a cursed garment, or one that the player can never take off. For a custom refusal message, add a string attribute `notremoveablemessage` on the _Attributes_ tab. |
| Protection (if implemented!) | The `armour` attribute, for a game with its own combat system. See [RPG games](/howto/rpg/designing-an-rpg). |
| Wearing gives a bonus to these attributes | Attributes on the player that change while they wear the garment, with semicolons between them. For example, `protection;charisma+2;agility-1`. The default is +1. Quest Viva removes the bonuses when the player removes the garment. NPCs are not affected. |
| Additional display verbs: Inventory / Worn | Extra verbs while the player carries the garment, and while they wear it as the outer garment. Put semicolons between them. |
| After wearing / After removing | Text or a script that runs after the player puts on or removes the garment. |
| Multistate? | Shows the multi-state lists. See below. |

To change the extra verbs during the game, set `invverbs` or `wornverbs` and call `SetVerbs`:

```quest
pink_hat.wornverbs = "Activate;Show off"
pink_hat.invverbs = "Activate"
SetVerbs
```

## Clothing with several states

A garment can be worn in more than one way, such as a jacket that's open, half-buttoned or fastened. When you select "Multistate?", four lists appear. Each row across the four lists describes one state, so all of the lists must have the same number of entries. A garment always starts in the first state when the player puts it on.

| List | For our jacket |
| --- | --- |
| Descriptor for each state (or * for none) | `unfastened`, `half-buttoned`, `*` |
| Wear slots for each state (or * for none) | `*`, `*`, `*` |
| Additional verbs for each state (or * for none) | `Fasten`, `Fasten;Unfasten`, `Unfasten` |
| Bonus to attributes (or * for default) | `*`, `*`, `warm+2` |

`*` means "nothing" for the descriptor, and "the garment's own setting" for the other three lists. Fill in all four lists, even if every entry is `*`, because a multi-state garment with an empty bonuses list causes an error as soon as the player wears it.

If the player wears the jacket now, it shows as "a jacket (worn unfastened)", with a "Fasten" verb. Don't use "Open" as the verb name, because the container system uses it.

The verbs in the third list only *show*, so you still have to write them. To write the "fasten" verb:

1. On the _Verbs_ tab, add a verb "fasten".
2. Set it to run a script.
3. In the script, change the state with `SetMultistate (object, state)`.

States are numbered from 1, and a state number that isn't in the list causes an error.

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

All the verbs that change state follow the same pattern:

1. Make sure that the player wears the garment.
2. Make sure that the garment is not already in that state.
3. Change the state.

Note that "fasten" moves up one state at a time, so it goes to half-buttoned first and fastened second.

You might want the player to be able to take the jacket off only when it's unfastened. To do this, set the `removeable` flag when you change the state, and call `SetVerbs` so that the verb lists catch up. In "fasten", after `SetMultistate`:

```quest
this.removeable = false
SetVerbs
```

"unfasten" calls `SetMultistate (this, this.multistate_status - 1)`. Straight after this call, add:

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

`WearGarment (object)` puts on a garment. It moves the object into the player's inventory if it isn't there already, sets everything up and shows no message. Use it in the game's start script for the clothes that the player begins in, with the outer garments last:

```quest
WearGarment (underpants)
WearGarment (trousers)
WearGarment (shirt)
```

`RemoveGarment (object)` does the opposite. To strip the player completely:

```quest
foreach (o, GetAllChildObjects(game.pov)) {
  if (GetBoolean(o, "worn")) {
    RemoveGarment (o)
  }
}
```

These functions give information about clothes:

- `ListClothes()` returns a string such as "underpants, trousers and a hat", or "nothing".
- `GetOuter (slot)` returns the outer garment in a slot, or null, so `GetOuter("feet")` tells you whether the player is barefoot.
- `ListWornFor`, `ListVisibleFor` and `GetOuterFor` do the same for any other character, which they take as their first parameter.

See the [clothing functions](/reference/functions/clothing) for the full list.

## Checking before wearing or removing

To stop the player putting something on, [override](/customise/overriding) `TestGarment`. It takes the garment and returns a boolean. To refuse, show a message and return false:

```quest
if (GetBoolean(object, "toosmall")) {
  msg ("That is too small for you!")
  return (false)
}
return (true)
```

Quest Viva only calls it once it has established that the object is wearable, held and not already worn, so you don't need to check any of that.

`TestRemove` does the same for taking a garment off. This example keeps the player decent in public. Rooms where undressing is acceptable have a boolean attribute `private`:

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

Clearing `worn` and putting it straight back is how you ask "what would the player be wearing without this?" Quest Viva doesn't actually remove the garment until `TestRemove` returns true.

## Renaming a garment

Quest Viva keeps rewriting a worn garment's alias to add "(worn)" and any state descriptor, so setting `alias` directly on a worn garment makes the name wrong. Use `SetAlias (object, alias)`, or `SetListAlias (object, alias, listalias)` if the object pane needs a different name:

```quest
SetListAlias (trendy_jacket, "unfashionable jacket", "Unfashionable jacket")
```

Both functions work on any object, not just clothing.

## Worn clothing and the inventory

If you use [inventory limits](/howto/objects/taking-and-dropping#inventory-limits), wearing something raises the player's limit by one and removing it lowers it again, so worn items effectively don't count. Volume limits don't change, because the player is still carrying the weight.

To keep worn clothes out of the main inventory list:

1. Make a [container](/howto/objects/containers) on the player object.
2. Give it a boolean attribute `wornclothinglocation`, set to true.
3. On its _Inventory_ tab, clear "Drop".

Anything worn goes into this container, and closing the container hides the clothes from the list.
