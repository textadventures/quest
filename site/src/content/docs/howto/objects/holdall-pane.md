---
title: A hold-all with its own pane
description: Give a bag or hold-all a pane of its own that lists what's in it, with each object's verbs, as the Inventory pane does
sidebar:
  order: 8
---

A game where the player carries a lot can give a bag or hold-all its own pane. The pane lists what's in the bag, and each object in it has the same verb buttons as in the Inventory pane. The player clicks an object to show its verbs, then clicks a verb to use it.

The pane is a pane of your own, added with "Add a pane that lists objects". You give it a function that returns the objects to list. Quest Viva calls the function after every turn and after a timer, and updates the pane when the objects change.

## Making the hold-all

1. Add an object called `holdall`, inside the `player` object.
2. On its _Features_ tab, select "Container: object is a container or surface, or can be opened and closed".
3. On its _Container_ tab, set "Container type" to "Container".
4. Select "Is open".
5. Put the objects that the hold-all starts with inside it.

The objects inside must be where the player can reach them, because the verb buttons send ordinary commands, such as `drop comb`. An open hold-all that the player carries does this. If the hold-all is closed, the player can't see its objects, and the verbs say so.

## The function that lists its objects

1. Add a function called `HoldallObjects`.
2. Set its "Return type" to "object list".
3. Give it this script:

```quest
return (GetDirectChildren(holdall))
```

[GetDirectChildren](/reference/functions/scope#getdirectchildren) gives the objects directly inside the hold-all, and not the objects inside those. To list them all, use [GetAllChildObjects](/reference/functions/scope#getallchildobjects) instead.

The pane lists the objects in the order the function returns them. If you've chosen an **Order of objects** on the game's _Interface_ tab (see [Lists of objects](/customise/look-and-feel#lists-of-objects)), use this script instead, so that the hold-all's pane uses the same order as the Inventory pane:

```quest
return (SortListedObjectTree(GetDirectChildren(holdall)))
```

## Adding the pane

Add this to the game's start script, on its _Scripts_ tab. "Add a pane that lists objects" is in the Interface category:

```quest
AddObjectPane ("holdall", "Hold-all", "HoldallObjects")
```

The first value is the pane's ID, which you use with "Show/hide part of the interface" and in a stylesheet, as for [your own panes](/customise/panes#adding-your-own-panes). The second is its heading, and the third is the name of the function.

Don't use "Set the content of a pane" on this pane, because it would replace the list. The pane ignores it. The game keeps the pane, so it's still there after the player loads a saved game. When the hold-all is empty, the pane shows "(empty)". In the classic interface, it's empty, as the classic Inventory pane is.

## Keeping its objects out of the Inventory pane

The Inventory pane lists everything that the player carries, including what's in the hold-all, under it. To list the hold-all's objects only in their own pane, select "Hide from inventory (still carried, but not listed)" on the hold-all's _Inventory_ tab, or set its `hidefrominventory` attribute to true in code. The hold-all and everything in it then leave the Inventory pane and the INVENTORY command's list. The player can still use them, and drop them, because they're still carried.

## In the classic interface

The [classic interface](/customise/classic/) lists each object in the pane as a link. Clicking it opens the object's verb menu, as an object link in the game text does.

## See also

- [AddObjectPane](/reference/functions/user-interface#addobjectpane)
- [Panes](/customise/panes)
- [Containers and surfaces](/howto/objects/containers)
- [Scope](/howto/commands/scope)
