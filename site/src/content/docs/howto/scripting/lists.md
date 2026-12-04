---
title: Using lists
description: Store several values in one place, and read, iterate, filter, combine and sort them
sidebar:
  order: 4
---

A list holds any number of values, in order. Each value has a position, which starts at zero. So the first item is at position 0, the second at position 1, and so on.

There are three types:

| Kind | Holds | Create with |
|---|---|---|
| String list | Strings only | `NewStringList()`, or `Split(...)` |
| Object list | Objects only | `NewObjectList()`, or a [scope function](/reference/functions/scope) |
| List | Anything, including a mixture | `NewList()` |

Use a string list or an object list when you can. Their functions give the correct type, so you can use the result in the next function. And Quest Viva can tell you when something is wrong.

In the editor, select an object, open the _Attributes_ tab, and add an attribute of type "String List". Then you can add and remove items with the "Add item…" box. This is the only type of list that the editor can keep as an attribute. Usually, you make object lists and general lists in a script, and keep them in a local variable.

## Adding and removing items

Use the `list add` and `list remove` script commands. In the editor, they are "Add a value to a list" and "Remove a value from a list", in the Variables category.

```quest
verbs = NewStringList()
list add (verbs, "Poke")
list add (verbs, "Prod")
list remove (verbs, "Poke")
```

If you add something that is already in the list, the list then has it two times. If you remove something that is not in the list, nothing happens, and there is no error. If a value is in the list more than one time, `list remove` removes only the first one.

Both commands change the list itself. So you can use them directly on an attribute:

```quest
list add (hat.inventoryverbs, "Poke")
```

### "Cannot modify the contents of this list"

Sometimes the attribute is on a type that the object inherits, not on the object itself. Then you get this error:

> Error running script: Cannot modify the contents of this list as it is defined by an inherited type. Clone it before attempting to modify.

First, the object needs its own copy of the list. To make one, set the attribute on the object:

```quest
hat.inventoryverbs = hat.inventoryverbs + "Poke"
```

After this, `list add` and `list remove` work on `hat.inventoryverbs` as usual. In the editor, you can also add the attribute on the object's own _Attributes_ tab.

## Getting items out

`StringListItem` and `ObjectListItem` take the list and a position:

```quest
msg (StringListItem(verbs, 0))
msg (ObjectListItem(ScopeInventory(), 1).name)
```

`ListItem` does the same for a general list. If you ask for a position that does not exist, you get an error:

> StringListItem: index 7 is out of range for this list (3 items, last index is 2)

When you remove an item, all the items after it move down by one. So keep a position only if nothing is ever removed from the list.

## Going through a list

`foreach` runs a script one time for each item. It puts the item in a variable that you name. In the editor, it is "For each…" in the Scripts category.

```quest
foreach (obj, ScopeInventory()) {
  msg ("You are carrying " + GetDisplayName(obj) + ".")
}
```

If you add items to a list, or remove items from it, while `foreach` goes through it, you get an error:

> Error running script: Collection was modified; enumeration operation may not execute.

So make a list of the items to remove while you go through the list. Then remove them after the loop:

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

`msg` prints a list as `List: one; two; three;`. If you join a list to a string, the result is not what you possibly expect. `+` with a list means "add an item", so `"You have: " + l` puts the string at the *front of the list*. Use `Join`, which changes a string list into a string:

```quest
msg ("You have: " + Join(l, ", "))
```

`Join` needs a string list. For an object list, use `FormatList`. It uses each object's display name, and you can set the word before the last item:

```quest
msg ("You are carrying " + FormatList(ScopeInventory(), ",", "and", "nothing") + ".")
```

`Split` does the opposite. It is the quickest way to write all of a string list. The separator is optional, and by default it is a semicolon:

```quest
flowers = Split("roses;lavender;lilies")
colours = Split("red|blue|green", "|")
```

## Lists of objects

Usually, an object list comes from a function. You do not often make one item by item. `ScopeVisible`, `ScopeReachable` and `ScopeInventory` are the usual functions. For all of them, see [Scope functions](/reference/functions/scope). `GetDirectChildren(room)` gives the objects directly in a room or container. `GetAllChildObjects(room)` also looks in the containers in it.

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

If you do not give a value, they filter on whether the object has the attribute. `FilterByAttribute(ScopeVisible(), "health")` gives everything that has a `health` attribute, with any value. `FilterByNotAttribute(ScopeVisible(), "health")` gives everything that does not have one.

All three functions give a new object list, and do not change the original list. So you can filter a list that you already filtered:

```quest
wounded = FilterByAttribute(FilterByType(ScopeVisible(), "npc_type"), "health")
```

## Counting and searching

`ListCount` gives the number of items. So the last position is always `ListCount(l) - 1`. `ListContains` and the `in` operator both test if an item is in a list. `IndexOf` gives the position of an item, or -1 if it is not in the list:

```quest
if (player in myList) {
  list remove (myList, player)
}
msg (IndexOf(flowers, "lilies"))
```

`in` works on anything that gives a list, including a function call: `if (hat in ScopeVisible())`.

## Combining, sorting and de-duplicating

None of these change the lists that you give them. Each one gives a new list:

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

`ListCombine` needs two lists of the same type. `ObjectListSort` can take more than one attribute name. It uses the next attribute when two objects have the same value: `ObjectListSort(l, "weight", "name")`.

## Picking at random

`PickOneString` and `PickOneObject` each give a random item. If the list is empty, they give an empty string or `null`. [Randomness](/howto/scripting/randomness) tells you about them and the functions like them. To pick several items, and not the same item two times, remove each item when you take it:

```quest
remaining = Split("Ann;Bob;Cath;Dai")
while (ListCount(remaining) > 0) {
  name = PickOneString(remaining)
  list remove (remaining, name)
  msg (name)
}
```

You can also use this to put a list in random order. Add each item to a second list, and do not print it.

## Lists in attributes

A list in an attribute works differently from a list in a local variable. It is good to know this before it surprises you.

**When you set an attribute to a list, the attribute gets a copy of it.** If you then change the original list, the attribute does not change:

```quest
l = NewStringList()
list add (l, "alpha")
game.flowers = l
list add (l, "beta")
msg (game.flowers)
// -> List: alpha;
```

This is also true when you copy one attribute to another. After `game.b = game.a`, `game.b` has its own list, and the two lists change separately.

**When you read an attribute, you get the real list, not a copy.** So this changes `game.flowers`:

```quest
l = game.flowers
list add (l, "gamma")
msg (game.flowers)
// -> List: alpha; gamma;
```

Usually, this is what you want. It is why `list add (hat.inventoryverbs, "Poke")` works. But if you need a list that you can change safely, make a copy first. Use `ListExclude(game.flowers, NewStringList())`, or set a different attribute to it.

When you set one local variable to another, Quest Viva never copies the list. After `l2 = l`, both names refer to the same list.

**An object list in an attribute cannot contain `null`.** A saved game cannot keep a `null` in an object list. So if you add `null` to an object list in an attribute, the script stops with an error. You also get an error if you set an attribute to an object list that contains `null`. In a game for a Quest version before 6.2 (ASL 620), the script does not stop. Instead, you get the error when the game saves.

An object list in a local variable can still contain `null`. Other lists and dictionaries can contain `null` in an attribute too.

## See also

- [List functions](/reference/functions/list) - the full reference
- [Using dictionaries](/howto/scripting/dictionaries) - for values looked up by name rather than by position
- [Scope functions](/reference/functions/scope) - the object lists the engine can give you
