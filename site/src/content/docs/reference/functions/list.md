---
title: "List functions"
sidebar:
  order: 6
---

Functions that work with lists. For how to use lists, see [Using lists](/howto/scripting/lists).

## Contains
```quest
Contains (object parent, object child)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [boolean](/reference/attributes/types#boolean) - **true** if the child object is contained by the parent. The parent does not have to be the direct parent. For example, if object A has parent B, and B has parent C, then

```quest
Contains(C, A)
```

will return **true**.

## FilterByAttribute
```quest
FilterByAttribute (objectlist list, string attribute name, any value)
```

Returns a new object list. It has only the objects in the given list where the named attribute has the given value. The value can be of any type.

Note that if the value is `null` this effectively filters for objects without the named attribute.

See also [FilterByNotAttribute](#filterbynotattribute).

Omit the value to get the objects that **have** the attribute set to anything: with no value, this function returns `FilterByNotAttribute(list, name, null)`.

## FilterByNotAttribute
```quest
FilterByNotAttribute (objectlist list, string attribute name, any value)
```

Returns a new object list. It has only the objects in the given list where the named attribute does _not_ have the given value. The value can be of any type.

Note that if the value is `null` this effectively filters for objects with the named attribute, whatever the value.

See also [FilterByAttribute](#filterbyattribute).

Omit the value to get the objects that do **not** have the attribute set at all: with no value, this function returns `FilterByAttribute(list, name, null)`.

## FilterByType
```quest
FilterByType (objectlist list, string typename)
```

Returns a new object list containing only the objects in the given list that are of the given type.

## IndexOf
```quest
IndexOf (list, anything)
```

Returns an [int](/reference/attributes/types#int) - the position of the given element in the list, or -1 if it isn't in the list. Note that lists count from zero.

```quest
list = Split("One;Two;Three;Four")
msg(IndexOf(list, "One"))
// -> 0
msg(IndexOf(list, "Four"))
// -> 3
msg(IndexOf(list, "Five"))
// -> -1
```

## ListCombine
```quest
ListCombine (list, list)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Combines two [stringlists](/reference/attributes/types#stringlist) or two [objectlists](/reference/attributes/types#objectlist) or two generic lists (you cannot add a list of one type to another).

## ListCompact
```quest
ListCompact (any list list)
```

Returns a [list](/reference/attributes/types#list), based on the given list, but with any repeated entries removed and any entries that are null removed. The canonical use is when combining two lists that might have some entries in common:

```quest
combinedlist = ListCompact (list1 + list2)
```

## ListContains
```quest
ListContains (list, any type item)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [boolean](/reference/attributes/types#boolean) - **true** if the list contains the item.

## ListCount
```quest
ListCount (list)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an [int](/reference/attributes/types#int) - the number of items in the list.

## ListExclude
```quest
ListExclude (list, any type item or list)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a copy of the [stringlist](/reference/attributes/types#stringlist) or [objectlist](/reference/attributes/types#objectlist), without the specified item. If the second parameter is a list, the copy is without all of its items.

Note that this is different to the [list remove](/reference/script-commands#list-remove) script command, as that removes the item from the original list. ListExclude by contrast returns a copy of the list - the original list is unaffected.

## ListItem
```quest
ListItem (list, int index)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) or an [object](/reference/attributes/types#object), depending on whether the list is a [stringlist](/reference/attributes/types#stringlist) or an [objectlist](/reference/attributes/types#objectlist). Gets an item from the list by index. The index is zero-based. (The first item is at index 0, the second is at index 1, etc.)

Usually you'll know the type of list that you're passing in, so you should use the [StringListItem](#stringlistitem) or [ObjectListItem](#objectlistitem) functions instead.

## NewList
```quest
NewList ()
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an empty [list](/reference/attributes/types#list). The list can contain any type of data, or a mixture - for example, both objects and strings.

If the list will only contain one type of data (as will usually be the case), you should use [NewStringList](#newstringlist) or [NewObjectList](#newobjectlist) instead.

## NewObjectList
```quest
NewObjectList ()
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an empty [objectlist](/reference/attributes/types#objectlist).

## NewStringList
```quest
NewStringList ()
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an empty [stringlist](/reference/attributes/types#stringlist).

## ObjectListCompact
```quest
ObjectListCompact (objectlist list)
```

Returns an [objectlist](/reference/attributes/types#objectlist), based on the given list, but with any repeated entries removed and any entries that are null removed. The canonical use is when combining two lists that might have some entries in common:

```quest
combinedlist = ObjectListCompact (list1 + list2)
```

## ObjectListItem
```quest
ObjectListItem (objectlist, int index)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns the [object](/reference/attributes/types#object) from the list by the specified index. The index is zero-based. (The first item is at index 0, the second is at index 1, etc.)

You can use the [ListItem](#listitem) function if you don't know the type of the list.

### Example
For example, to show the name of an object from a list, first make an [objectlist](/reference/attributes/types#objectlist) called myList. In this example, it is the list of objects that the player can see now, from [ScopeVisibleNotHeld](/reference/functions/scope#scopevisiblenotheld).

```quest
myList = ScopeVisibleNotHeld()
```

Now show the name of the second item in the list. Note that the second object is at index 1.

```quest
msg ("myList item 2 is " + ObjectListItem(myList, 1).name)
```

You can use this with [GetRandomInt](/reference/functions/random#getrandomint) to choose an item from the player's inventory ([ScopeInventory](/reference/functions/scope#scopeinventory)). Then you can move it into the current room, for example if you're making a poltergeist or a thief.

## ObjectListSort
```quest
ObjectListSort (objectlist list, string attributes ...)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an [objectlist](/reference/attributes/types#objectlist) - a copy of the input objectlist, sorted by the values of the first attribute. Objects with the same value are then sorted by the next attribute, if you give one.

For example, to return a list of objects sorted by name:

```quest
sortedlist = ObjectListSort(list, "name")
```

To return a list sorted by weight, with equivalent weight objects sorted by name:

```quest
sortedlist = ObjectListSort(list, "weight", "name")
```

All the objects in the list must have the same type of attribute. For example, if some objects have an integer weight and some have a double weight, you get an error:

> Error evaluating expression 'ObjectListSort(l, "weight")': Object must be of type Double.

On the other hand, if an object doesn't have the attribute, it goes first in the list, which might not be what you're expecting.

If you sort by a string attribute, the list is in alphabetical order. Nothing comes first, then spaces, then underscores and punctuation, then numbers, then letters. Letters are sorted by the letter first. So "a" is first, whatever its case or accents. For one letter, lower case comes first, then upper case, then accented. The order within punctuation comes from .NET's culture-aware comparison, so don't rely on it.

So if we have a set of objects with string attributes, they would be sorted in this order:

> null, "T", "T ", "T_", "T!", "T.", "T2", "Ta", "TA", "Tá", "Tb"

When sorting Booleans, false comes before true.

If you try to sort by object, script, list or dictionary attribute you will get an error:

> Error evaluating expression 'ObjectListSort(l, "weight")': At least one object must implement IComparable.
     
To return the values in reverse order, use [ObjectListSortDescending](#objectlistsortdescending).

## ObjectListSortDescending
```quest
ObjectListSortDescending (objectlist list, string attributes ...)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns the reversed version of [ObjectListSort](#objectlistsort) - see that page for usage.

## ObjectListToStringList
```quest
ObjectListToStringList (objectlist list, string attribute name)
```

Returns a new string list containing the value of the named attribute for each object in the given list. If an object doesn't have that attribute, or it isn't a string, the object has no item in the list, so the string list can be shorter than the object list.

## RemoveInventoryHiddenObjects
```quest
RemoveInventoryHiddenObjects(objectlist)
```

Returns a list where any objects flagged [hidefrominventory](/reference/attributes/all#hidefrominventory) are removed from the list **objectlist**. Used when building the "inventory" list.

## RemoveInvisibleObjects
```quest
RemoveInvisibleObjects(objectlist)
```

Returns a list where the player object and any objects flagged not [visible](/reference/attributes/all#visible) are removed from the list **objectlist**. Unlike [RemoveSceneryObjects](#removesceneryobjects), scenery objects are kept - used when building the "inventory" list, where scenery should still show as carried.

## RemoveSceneryObjects
```quest
RemoveSceneryObjects(objectlist)
```

Returns a list where all scenery objects are removed from the list **objectlist**

## SortListedObjects
```quest
SortListedObjects(objectlist)
```

Returns **objectlist** in the order that the game's [objectlistorder](/reference/attributes/all#objectlistorder) chooses: the order it's in already, alphabetical, or custom. Use it for objects that all have the same parent, such as the objects in one room. Lists of objects in the text, such as the "inventory" command's, use it. See [Lists of objects](/customise/look-and-feel#lists-of-objects).

## SortListedObjectTree
```quest
SortListedObjectTree(objectlist)
```

Like [SortListedObjects](#sortlistedobjects), for a list that also has the objects inside some of its objects, as a pane's list does. It sorts each object's contents among themselves, and keeps them straight after it. An object inside a container that isn't in the list goes with the nearest container that is. The Inventory and Places and Objects panes use it. To list the objects in [a pane of your own](/customise/panes#a-pane-that-lists-objects) in the same order, return your list through this function.

## StringListCompact
```quest
StringListCompact (stringlist list)
```

Returns a [stringlist](/reference/attributes/types#stringlist), based on the given list, but with any repeated entries removed and any entries that are null removed. The canonical use is when combining two lists that might have some entries in common:

```quest
combinedlist = StringListCompact (list1 + list2)
```

## StringListItem
```quest
StringListItem (stringlist, int index)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns the [string](/reference/attributes/types#string) from the list by the specified index. The index is zero-based. (The first item is at index 0, the second is at index 1, etc.)

You can use the [ListItem](#listitem) function if you don't know the type of the list.

## StringListSort
```quest
StringListSort (stringlist list)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [stringlist](/reference/attributes/types#stringlist) - a copy of the input stringlist, sorted alphabetically.

To return the values in reverse order, use [StringListSortDescending](#stringlistsortdescending).

## StringListSortDescending
```quest
StringListSortDescending (stringlist list)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [stringlist](/reference/attributes/types#stringlist) - a copy of the input stringlist, reverse sorted alphabetically.

To return the values in ascending order, use [StringListSort](#stringlistsort).

