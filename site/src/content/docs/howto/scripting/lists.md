---
title: Using lists
description: Store several values in one place, and read, iterate, filter, combine and sort them
sidebar:
  order: 4
---

A list holds any number of values, in order. Each value has a position, counting from zero, so the first item is at position 0, the second at position 1, and so on.

There are three types:

| Kind | Holds | Create with |
|---|---|---|
| String list | Strings only | `NewStringList()`, or `Split(...)` |
| Object list | Objects only | `NewObjectList()`, or a [scope function](/reference/functions/scope) |
| List | Anything, including a mixture | `NewList()` |

Use a string list or an object list whenever you can. Their functions give the right type, so you can pass the result straight into the next function, and Quest Viva can tell you when something's gone wrong.

In the editor, select an object, open the _Attributes_ tab, and add an attribute of type "String List". You can then add and remove items with the "Add item…" box. That's the only type of list that the editor can store as an attribute. Object lists and general lists are usually built in a script and kept in a local variable.

## Adding and removing items

Use the `list add` and `list remove` script commands. In the editor, they're "Add a value to a list" and "Remove a value from a list", in the Variables category.

```quest
verbs = NewStringList()
list add (verbs, "Poke")
list add (verbs, "Prod")
list remove (verbs, "Poke")
```

If you add something that's already in the list, the list then has it twice. Removing something that isn't in the list does nothing, and there's no error. If a value is in the list more than once, `list remove` only removes the first one.

Both commands change the list itself, so you can use them directly on an attribute:

```quest
list add (hat.inventoryverbs, "Poke")
```

### "Cannot modify the contents of this list"

If the attribute is on a type that the object inherits, rather than on the object itself, you get this error:

> Error running script: Cannot modify the contents of this list as it is defined by an inherited type. Clone it before attempting to modify.

The object needs its own copy of the list first. To make one, set the attribute on the object:

```quest
hat.inventoryverbs = hat.inventoryverbs + "Poke"
```

After that, `list add` and `list remove` work on `hat.inventoryverbs` as usual. In the editor, you can also add the attribute on the object's own _Attributes_ tab.

## Getting items out

`StringListItem` and `ObjectListItem` take the list and a position:

```quest
msg (StringListItem(verbs, 0))
msg (ObjectListItem(ScopeInventory(), 1).name)
```

`ListItem` does the same for a general list. Asking for a position that doesn't exist is an error:

> StringListItem: index 7 is out of range for this list (3 items, last index is 2)

Removing an item moves all the items after it down by one, so a position is only worth storing if nothing is ever removed from the list.

## Going through a list

`foreach` runs a script once for each item, with the item in a variable that you name. In the editor, it's "For each…" in the Scripts category.

```quest
foreach (obj, ScopeInventory()) {
  msg ("You are carrying " + GetDisplayName(obj) + ".")
}
```

Adding to a list or removing from it while `foreach` is going through it is an error:

> Error running script: Collection was modified; enumeration operation may not execute.

So collect the items that you want to remove as you go, and remove them after the loop:

```quest
dead = NewObjectList()
foreach (monster, game.monsters) {
  if (monster.health <= 0) {
    list add (dead, monster)
  }
}
foreach (monster, dead) {
  list remove (game.monsters, monster)
}
```

## Printing a list

`msg` prints a list as `List: one; two; three;`. Joining a list to a string might not do what you expect: `+` with a list means "add an item", so `"You have: " + l` puts the string at the *front of the list*. Use `Join` instead, which turns a string list into a string:

```quest
msg ("You have: " + Join(l, ", "))
```

`Join` needs a string list. For an object list, use `FormatList`, which uses each object's display name and lets you set the word before the last item:

```quest
msg ("You are carrying " + FormatList(ScopeInventory(), ",", "and", "nothing") + ".")
```

`Split` goes the other way, and it's the quickest way to write out a whole string list. The separator is optional, and by default it's a semicolon:

```quest
flowers = Split("roses;lavender;lilies")
colours = Split("red|blue|green", "|")
```

## Lists of objects

Most object lists come from a function rather than being built item by item. `ScopeVisible`, `ScopeReachable` and `ScopeInventory` are the common ones, and [Scope functions](/reference/functions/scope) lists them all. `GetDirectChildren(room)` gives the objects directly inside a room or container, and `GetAllChildObjects(room)` also looks inside the containers in it.

### Filtering

`FilterByType` gives only the objects of a type:

```quest
characters = FilterByType(ScopeReachable(), "npc_type")
```

`FilterByAttribute` and `FilterByNotAttribute` filter on the value of an attribute. The value can be of any type:

```quest
scenery = FilterByAttribute(ScopeVisible(), "scenery", true)
notgoblins = FilterByNotAttribute(ScopeVisible(), "alias", "goblin")
```

If you leave out the value, they filter on whether the object has the attribute at all. `FilterByAttribute(ScopeVisible(), "health")` gives everything that has a `health` attribute, whatever its value, and `FilterByNotAttribute(ScopeVisible(), "health")` gives everything that doesn't have one.

All three functions give a new object list and leave the original alone, so you can filter a list that you've already filtered:

```quest
wounded = FilterByAttribute(FilterByType(ScopeVisible(), "npc_type"), "health")
```

## Counting and searching

`ListCount` gives the number of items, so the last position is always `ListCount(l) - 1`. `ListContains` and the `in` operator both test whether an item is in a list, and `IndexOf` gives its position, or -1 if it isn't there:

```quest
if (player in myList) {
  list remove (myList, player)
}
msg (IndexOf(flowers, "lilies"))
```

`in` works on anything that gives a list, including a function call: `if (hat in ScopeVisible())`.

## Combining, sorting and de-duplicating

None of these change the lists that you give them. Each one gives a new list instead:

| | |
|---|---|
| `ListCombine(a, b)`, or `a + b` | Everything in `a`, then everything in `b` |
| `a * b` | The same, but without adding anything from `b` that's already in `a` |
| `ListExclude(a, b)` | `a` without any of the items in `b` - `b` can also be a single item |
| `a - item` | `a` without that item |
| `a + item` | `a` with that item added at the end |
| `ListCompact(a)` | `a` with repeats and `null` entries removed, as a general list |
| `StringListCompact(a)`, `ObjectListCompact(a)` | The same, keeping the string or object list type |
| `StringListSort(a)`, `StringListSortDescending(a)` | `a` sorted alphabetically |
| `ObjectListSort(a, "attribute")`, `ObjectListSortDescending(a, "attribute")` | `a` sorted by the value of an attribute |

`ListCombine` needs two lists of the same type. `ObjectListSort` can take more than one attribute name, and uses the next one when two objects have the same value: `ObjectListSort(l, "weight", "name")`.

## Picking at random

`PickOneString` and `PickOneObject` each give a random item, or an empty string or `null` if the list is empty. [Randomness](/howto/scripting/randomness) covers them and the functions like them. To pick several items without picking the same one twice, remove each one as you take it:

```quest
remaining = Split("Ann;Bob;Cath;Dai")
while (ListCount(remaining) > 0) {
  name = PickOneString(remaining)
  list remove (remaining, name)
  msg (name)
}
```

This also shuffles a list, if you add each pick to a second list instead of printing it.

## Lists in attributes

A list in an attribute behaves differently from one in a local variable, and it's worth knowing how before it surprises you.

**When you set an attribute to a list, the attribute gets a copy of it**, so changing the original afterwards doesn't change the attribute:

```quest
l = NewStringList()
list add (l, "alpha")
game.flowers = l
list add (l, "beta")
msg (game.flowers)
// -> List: alpha;
```

The same goes for copying one attribute to another: after `game.b = game.a`, `game.b` has its own list, and the two change independently.

**When you read an attribute, you get the real list, not a copy.** So this changes `game.flowers`:

```quest
l = game.flowers
list add (l, "gamma")
msg (game.flowers)
// -> List: alpha; gamma;
```

That's usually what you want, and it's why `list add (hat.inventoryverbs, "Poke")` works. But if you need a list that you can safely change, take a copy first, with `ListExclude(game.flowers, NewStringList())` or by setting another attribute to it.

Setting one local variable to another never copies the list: after `l2 = l`, both names refer to the same list.

**An object list in an attribute can't contain `null`**, because a saved game can't store one there. So if you add `null` to an object list in an attribute, or set an attribute to an object list that contains `null`, the script stops with an error. In a game for a Quest version before 6.2 (ASL 620), the script doesn't stop. Instead, you get the error when the game saves.

An object list in a local variable can still contain `null`, and so can other lists and dictionaries, even in an attribute.

## See also

- [List functions](/reference/functions/list) - the full reference
- [Using dictionaries](/howto/scripting/dictionaries) - for values looked up by name rather than by position
- [Scope functions](/reference/functions/scope) - the object lists the engine can give you
