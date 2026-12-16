---
title: Attributes
sidebar:
  order: 7
---

Attributes describe an object. You can add attributes to an [object](/reference/attributes/types#object), and they can be of any type that Quest Viva supports.

Your game code can read an object's attributes, and use them to make things happen, such as telling the player something or unlocking a door.

See the [Custom attributes](/tutorial/custom-attributes) tutorial for more information.

## What attributes do

Most things in Quest Viva are objects. There are five types of objects:

- Rooms, objects and player objects are objects of the object type.
- Commands and verbs are objects of the command type.
- Exits are objects of the exit type.
- Turn scripts are objects of the turnscript type. Timers are not objects.
- The game object is an object of the game type.

You can use the `GetObject` function to get any of these, and `TypeOf` says that all of them are objects.

So what makes a turnscript different to a room or the player? The answer is: attributes.

Attributes are values on an object. Each object has:

- a "name" attribute, which is different for each object
- an "elementtype" attribute, which is "object"
- a "type" attribute, which is the type of the object: "object", "command", "exit", "turnscript" or "game"

Quest Viva uses these to keep track of what each thing is. You can't change them during play, and in the editor you can only change the "name" attribute.

You cannot give anything an attribute with these names: "object", "command", "turnscript", "game", "exit", "type" or "finish".

You can add, change or remove any other attribute as you like, both in the editor and during play, and this is what makes up your game world.


## Built-in attributes

Lots of things in Quest Viva have built-in attributes, which you set on an object's tabs. The _Features_ tab shows more of them. See [Important attributes](/reference/attributes/important). This page is mostly about custom attributes.


## Setting up custom attributes

You set up attributes on the _Attributes_ tab. The **Attributes** list has all the attributes of the object. An inherited attribute shows the type that it comes from. **Inherited types** lists those types.

To add an attribute:

1. Type its name in the **Add attribute...** box below the list.
2. Click **Add**. The new attribute is a string.
3. If necessary, select a different type.
4. Give it a starting value.


## Status attributes

[Status attributes](/reference/attributes/status) are just ordinary attributes that you tell Quest Viva to show. There's nothing special about the attribute itself.


## Change scripts

A [change script](/reference/attributes/change-scripts) is a special attribute. It is a script that runs each time another attribute changes. For example, the [status attributes](/reference/attributes/status#advanced-options) page updates `player.ammonote` each time `player.ammo` or `player.ammomax` changes.




## Attribute names to avoid

Quest Viva uses "name", "type" and "elementtype" to keep track of what each thing is. You can't change them during a game, and in the editor you can only change "name".

Some [important attributes](/reference/attributes/important) already have a meaning in Quest Viva. It's best not to use their names for other things, to avoid confusion.

Quest 5 couldn't save some attributes correctly:

- attributes with the name of an XML element, such as **function**, **template**, **timer** or **verb**
- list and dictionary attributes with spaces in their names

Quest Viva saves these correctly.
