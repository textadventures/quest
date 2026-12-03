---
title: Attributes and types
description: What an attribute is, what a value can be, and how an object type shares attributes between objects
---

Each thing in a Quest Viva game is an element: a room, an object, an exit, a command, and the game itself. An element is only a set of named values, called **attributes**. The editor's tabs are an easy way to set those attributes. For example, when you tick "Object can be taken" on the _Inventory_ tab, you set a boolean attribute called `take`.

An **object type** is a named set of attributes that many objects can share. This page tells you how the two work together. It shows where an attribute's value comes from, and what happens when an object and its type both have the same attribute. It also tells you why lists on a type are different from other values.

For types in scripts, see [Values and types](/understanding/values-and-types). It tells you how to test a value's type, how to convert between types, and what an unset attribute does in a condition. To make your own types in the editor and give them to objects, see [Creating and using object types](/customise/object-types).

## Attributes

An attribute has a name and a value, and it belongs to one element. In a script, you read an attribute with a dot:

```quest
msg ("The hat costs " + hat.price + " gold.")
```

In the [text processor](/howto/text/text-processor), you use braces: `The hat costs {hat.price} gold.`

Quest Viva uses some attribute names to keep track of what things are. You cannot change `name`, `type` and `elementtype` during play, and you can change only `name` in the editor. All other attributes are yours. You can add, change and remove them in the editor and while the game runs.

The _Attributes_ tab shows an element's attributes as the engine sees them. An _Inherited types_ list is at the top, and the attributes are below it. Attributes that the object gets from a type are grey. The **Source** column, or the "Inherited from..." line beside the value, names the type that each one came from.

### What a value can be

| Type | Example |
|---|---|
| String | `"a bowler hat"` |
| Integer | `12` |
| Double | `0.4` |
| Boolean | `true` |
| Object | `hat` |
| List | `Split("a;b", ";")` |
| Dictionary | `NewStringDictionary()` |
| Script | a block of script commands |
| Null | no value - the attribute is not set |

On the _Attributes_ tab, a new attribute starts as a string. To change its type, use the dropdown beside its value. [Values and types](/understanding/values-and-types) tells you about each type, and how null works. It also shows how to find a value's type with `TypeOf`.

## Object types

A type is a `<type>` element that holds attributes. You write them in the same way as an object's attributes. Objects, and other types, inherit from it:

```xml
<type name="food">
  <health type="int">0</health>
  <eat>It looks tasty, but you're not hungry right now.</eat>
</type>

<type name="fruit">
  <inherit name="food"/>
  <health>10</health>
</type>
```

An object that inherits `fruit` has a `health` of 10, and the `eat` message from `food`. Neither attribute is written on the object.

Quest Viva does not copy the attributes. The object keeps a reference to the type, and looks up the value when it needs it. So you must be careful with lists and dictionaries on a type (see below).

A type is not an object, so a script cannot use it as it uses an object. `spell.learnmsg = "..."` fails with "Unknown object or variable 'spell'". You set up types in the editor, and read them through the objects that inherit them.

### Types you are already using

You use types even if you do not write one. Some of the editor's dropdowns choose types:

- The _Setup_ tab's **Type** dropdown chooses between `editor_room` and `editor_object`. This is the only difference between a room and an object.
- The character dropdown on the same tab sets types such as `male`, `namedfemale` and `plural`. Its options include "Male character", "Female character (named)" and "Inanimate objects (plural)". These types have the correct gender, article and possessive words.
- The _Container_ tab's **Container type** sets `container_open`, `container_closed`, `surface` or `openable`.
- The _Switchable_ and _Edible_ tabs set the `switchable` and `edible` types. These tabs show when you tick those options on the object's _Features_ tab.

## Where a value comes from

When a script asks for `hat.price`, Quest Viva looks in this order:

1. The object's own attributes.
2. Each of the object's inherited types, with the newest first. For each type, it looks in the types that this type inherits before the next type.

Quest Viva uses the first attribute that it finds. So an attribute on the object always hides the type's value, but only for that object:

```quest
ball.colour = "blue"      // ball now has its own colour; other objects of the type are unaffected
```

If you set it back to `null`, the object does not have no colour. Quest Viva removes the object's own copy, so the lookup goes to the type again:

```quest
ball.colour = null
msg (ball.colour)         // prints the type's colour once more
```

It is the same when you remove the attribute on the _Attributes_ tab. `HasAttribute` and `GetAttributeNames(obj, true)` include inherited attributes. `GetAttributeNames(obj, false)` lists only the object's own attributes.

If two types have the same attribute, the object uses the type that was added to it last. You do not need to guess which. The **Source** column on the _Attributes_ tab names the type that the object's value came from.

### Default attributes for every object

If a type is called [`defaultobject`](/reference/attributes/all#defaultobject), it applies to each object in the game. No object needs to inherit it. Core.aslx uses it to set defaults that you never need to think about:

- `displayverbs` and `inventoryverbs`, which give the buttons on the panes beside the game. These are "Look at" and "Take" in the objects list, and "Look at", "Use" and "Drop" in the inventory.
- `drop`, so that the player can drop objects.
- The neutral `gender`, `article` and `possessive` ("it", "it", "its").
- Container attributes such as `isopen` and `container`. These are set to false, not left unset, which keeps the container code simple.

There are also `defaultexit`, `defaultcommand`, `defaultturnscript` and `defaultgame` types. You can override any of these defaults on one object, as usual. Or you can override them on the default type itself. See [Overriding Core library functions](/customise/overriding).

## Mutable attributes on inherited types

When you assign a value, Quest Viva replaces the old value completely, so inheritance causes no problems for most values. Lists and dictionaries are different. Commands such as [list add](/reference/script-commands#list-add) change them in place. And the object points to the type's list, not to a copy of it.

For example, a type `spell` has a list attribute `words`, and `fireball` inherits `spell`. Then `list add (fireball.words, "zap")` adds to the list on the type, and so changes it for each spell in the game. To stop this mistake, Quest Viva locks mutable attributes on a type. That script gives an error:

> Cannot modify the contents of this list as it is defined by an inherited type. Clone it before attempting to modify.

To fix this, first give the object its own copy. Quest Viva clones lists and dictionaries when you assign them. So `objectA.list = objectB.list` gives objectA a clone that it can change, and objectB does not change. This also works on an inherited attribute:

```quest
fireball.words = fireball.words
list add (fireball.words, "zap")
```

This looks like it assigns something to itself. But the right side reads the type's list, and the assignment puts a clone of it on the object. After this, `fireball` has its own `words`.

Some lists on a type never change during play, such as a set of correct answers. You can leave these on the type, which uses less memory. If a list changes for each object, clone it as above, or set it up on each object.

## Seeing attributes while you play

While the game runs, the Debugger shows each attribute of each object. Its Source column tells you where each value comes from. To open it, click **Debug** at the top of the player while you preview your game. Inherited attributes are grey, as in the editor.

![](/images/Debugger.png)

See [Debugging your game](/howto/testing/debugging) for the other things that it does.

## See also

- [Creating and using object types](/customise/object-types) - making your own
- [Values and types](/understanding/values-and-types) - types in scripts, and null
- [type element](/reference/elements#type) and [attribute reference](/reference/attributes/all/)
- [Change scripts](/reference/attributes/change-scripts) - running a script whenever an attribute changes
