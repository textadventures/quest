---
title: Attributes and types
description: What an attribute is, what a value can be, and how an object type shares attributes between objects
---

Everything in a Quest Viva game is an element: a room, an object, an exit, a command, and the game itself. An element is nothing more than a set of named values, called **attributes**, and the editor's tabs are a friendly way of setting them. When you tick "Object can be taken" on the _Inventory_ tab, for example, you're setting a boolean attribute called `take`.

An **object type** is a named set of attributes that any number of objects can share. This page explains how the two fit together. It covers where an attribute's value comes from, what happens when an object and its type both have the same attribute, and why lists on a type behave differently.

For types in scripts, such as testing a value's type, converting between types, and what an unset attribute does in a condition, see [Values and types](/understanding/values-and-types). To make your own types in the editor and give them to objects, see [Creating and using object types](/customise/object-types).

## Attributes

An attribute has a name and a value, and it belongs to one element. In a script, you read an attribute with a dot:

```quest
msg ("The hat costs " + hat.price + " gold.")
```

In the [text processor](/howto/text/text-processor), you use braces: `The hat costs {hat.price} gold.`

A few attribute names are reserved, because Quest Viva uses them to keep track of what things are. You can't change `name`, `type` or `elementtype` during play, and `name` is the only one of them that you can change in the editor. All the other attributes are yours, and you can add, change and remove them, both in the editor and while the game is running.

The _Attributes_ tab shows an element's attributes exactly as the engine sees them, with an _Inherited types_ list at the top and the attributes below it. Attributes that the object gets from a type are grey, and the **Source** column, or the "Inherited from..." line beside the value, names the type that each one came from.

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

On the _Attributes_ tab, a new attribute starts as a string, and you change its type with the dropdown beside its value. [Values and types](/understanding/values-and-types) covers each type, how null behaves, and how to find a value's type with `TypeOf`.

## Object types

A type is a `<type>` element that holds attributes, written in the same way as an object's attributes. Objects, and other types, inherit from it:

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

An object that inherits `fruit` has a `health` of 10 and the `eat` message from `food`, without either attribute being written on the object.

The attributes aren't copied. The object keeps a reference to the type and looks up the value when it needs it, which is why you have to be careful with lists and dictionaries on a type (see below).

A type isn't an object, so a script can't get at it the way it can an object: `spell.learnmsg = "..."` fails with "Unknown object or variable 'spell'". You set up types in the editor, and read them through the objects that inherit them.

### Types you are already using

You're using types even if you never write one, because several of the editor's dropdowns choose types:

- The _Setup_ tab's **Type** dropdown chooses between `editor_room` and `editor_object`, which is the only difference between a room and an object.
- The character dropdown on the same tab, with options such as "Male character", "Female character (named)" and "Inanimate objects (plural)", sets types such as `male`, `namedfemale` and `plural`. These carry the right gender, article and possessive words.
- The _Container_ tab's **Container type** sets `container_open`, `container_closed`, `surface` or `openable`.
- The _Switchable_ and _Edible_ tabs, which show once you tick those options on the object's _Features_ tab, set the `switchable` and `edible` types.

## Where a value comes from

When a script asks for `hat.price`, Quest Viva looks in this order:

1. The object's own attributes.
2. Each of the object's inherited types, with the most recently added first. It looks in the types that a type inherits before it moves on to the next one.

The first attribute that it finds wins, so an attribute on the object always hides the type's value, for that object only:

```quest
ball.colour = "blue"      // ball now has its own colour; other objects of the type are unaffected
```

Setting it back to `null` doesn't leave the object with no colour. It removes the object's own copy, so the lookup goes to the type again:

```quest
ball.colour = null
msg (ball.colour)         // prints the type's colour once more
```

The same is true of removing the attribute on the _Attributes_ tab. `HasAttribute` and `GetAttributeNames(obj, true)` include inherited attributes, while `GetAttributeNames(obj, false)` lists only the object's own.

If two types have the same attribute, the type that was added to the object last wins. There's no need to guess which that is, because the **Source** column on the _Attributes_ tab names the type that the object's value came from.

### Default attributes for every object

If a type is called [`defaultobject`](/reference/attributes/all#defaultobject), it applies to every object in the game without any object inheriting it. Core.aslx uses it to set the defaults that you never have to think about:

- `displayverbs` and `inventoryverbs`, which give the buttons on the panes beside the game ("Look at" and "Take" in the objects list, and "Look at", "Use" and "Drop" in the inventory).
- `drop`, so that the player can drop objects.
- The neutral `gender`, `article` and `possessive` ("it", "it", "its").
- Container attributes such as `isopen` and `container`, which are set to false instead of being left unset, to keep the container code simple.

There are also `defaultexit`, `defaultcommand`, `defaultturnscript` and `defaultgame` types. You can override any of these defaults on one object in the usual way, or on the default type itself. See [Overriding Core library functions](/customise/overriding).

## Mutable attributes on inherited types

When you assign a value, Quest Viva replaces the old one completely, so inheritance causes no trouble for most values. Lists and dictionaries are different, because commands such as [list add](/reference/script-commands#list-add) change them in place, and the object is pointing at the type's list, not at a copy of it.

Suppose that a type `spell` has a list attribute `words`, and `fireball` inherits `spell`. Then `list add (fireball.words, "zap")` would be adding to the list on the type, changing it for every spell in the game. To stop that happening by accident, Quest Viva locks mutable attributes that are on a type, so that script gives an error:

> Cannot modify the contents of this list as it is defined by an inherited type. Clone it before attempting to modify.

The fix is to give the object its own copy first. Quest Viva clones lists and dictionaries when you assign them, so `objectA.list = objectB.list` gives objectA a clone that it can change freely without touching objectB. The same trick works on an inherited attribute:

```quest
fireball.words = fireball.words
list add (fireball.words, "zap")
```

That looks like assigning something to itself, but the right-hand side reads the type's list, and the assignment puts a clone of it on the object. From then on, `fireball` has its own `words`.

If a list on a type will never change during play, such as a set of valid answers, it's fine to leave it on the type, and that saves memory. If it'll change from one object to another, either clone it as above or set it up on each object instead.

## Seeing attributes while you play

The Debugger shows every attribute of every object while the game is running, with a Source column that says where each value comes from. To open it, click **Debug** at the top of the player while you preview your game. Inherited attributes are grey, just as in the editor.

![](/images/Debugger.png)

See [Debugging your game](/howto/testing/debugging) for the rest of what it does.

## See also

- [Creating and using object types](/customise/object-types) - making your own
- [Values and types](/understanding/values-and-types) - types in scripts, and null
- [type element](/reference/elements#type) and [attribute reference](/reference/attributes/all/)
- [Change scripts](/reference/attributes/change-scripts) - running a script whenever an attribute changes
