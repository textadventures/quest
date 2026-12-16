---
title: Objects and rooms
sidebar:
  order: 1
---

Everything in a Quest Viva game is an object, and rooms are objects too. The only difference is how you use them: a room contains things and the player can be in it, while an ordinary object sits in a room, in a container, or in the player's inventory.

The [tutorial](/tutorial/creating-a-simple-game) shows how to make both. This page describes what each field on the basic tabs actually does.

## The _Setup_ tab

Every object has a _Setup_ tab. It holds the object's identity: its name, whether the player can see it, and what the player sees when they look at it.

Rooms have one too, but it's shorter. A room is never hidden, scenery or a character, and its description is on its _Room_ tab, so a room's _Setup_ tab only shows the type, name, alias, prefix and suffix fields.

### Name and alias

The **name** identifies the object. It must be unique in the game, and it's what you use in scripts (`MoveObject (brass_key, player)`). The game can't change it while it's running.

The **alias** is what the player sees, and it can contain anything, such as spaces, punctuation and capitals, because no code depends on it. Set an alias whenever the natural name for something isn't a good identifier:

| Name | Alias |
| --- | --- |
| `brass_key` | brass key |
| `oldman` | grizzled old man |
| `note1` | crumpled note |

The player can refer to the object by its alias, or by one of the other names on the _Object_ tab. A script can change an alias during the game, so a "stranger" can become "Mirren" once the player has met them.

### Visible and scenery

**Visible** sets whether the object exists for the player at all. If you clear it, Quest Viva doesn't list or mention the object, and the player can't reach it. It's still in the room, but as far as the player is concerned it isn't there. To make it appear, make it visible from a script.

**Scenery** is subtler, and more useful than it looks. A scenery object is part of the room rather than an item in it. It isn't listed in the room description or the objects pane, but the player can still examine it and interact with it. So a room description can mention a fireplace, a portrait and three windows, without the player then being shown a list of things they can take.

As a rule, describe the object in the room description, mark it as scenery, and let the curious player find it. If the player does manage to take a scenery object, Quest Viva clears the scenery flag automatically.

Scenery only hides an object in a room: the player's inventory lists everything that they're carrying, including scenery. To keep a carried object out of the inventory, see [hiding carried objects](/howto/objects/taking-and-dropping#hiding-carried-objects).

### Prefix and suffix

In a room description, Quest Viva writes an object as something like "a brass key". The **prefix** comes before the name ("a", "an", "some") and the **suffix** comes after it.

With "Use default prefix and suffix" selected, Quest Viva works out the prefix from the alias and the object type. Clear it for anything irregular, such as a proper name with no article, an object that's always "the", or a plural. The suffix is the place for a phrase that belongs to the object wherever Quest Viva lists it:

> There is a brass key **hanging on a hook** here.

### Object type

The dropdown near the bottom of the tab sets whether the object is an inanimate thing, a male or female character, a named character, or a plural. This decides which pronouns Quest Viva uses for it, such as "it", "him", "her" or "them", and also the default prefix. Getting it right saves you writing around the wrong pronoun in every message.

The player can also type the pronoun for the last object that they referred to. After X LAMP, TAKE IT takes the lamp, and Quest Viva shows "(the lamp)" first so that they know which object it chose.

### Descriptions

The **"Look at" object description** is what the player sees when they examine the object. It can be plain text, or a script if the description depends on the state of the game. Text descriptions can use the [text processor](/howto/text/text-processor), which is usually simpler than a script:

```quest
A heavy brass key{if door.locked:. It must fit something around here}.
```

The **in-room description** is a separate, optional sentence, which only appears if the "In-room descriptions" [game feature](/howto/objects/features#game-features) is on. The "look at" description is what the player sees when they examine the object, but Quest Viva adds the in-room description to the description of the room that the object is in:

> You are in a dusty study. **A brass key glints on the desk.**

That makes it worth using for an object that should be written into the room's text rather than listed below it. Quest Viva leaves an object with an in-room description out of the "You can see" list, and lists anything visible on it or in it instead. The sentence goes with the object, so it appears in every room that the object moves to. Either write it so that it makes sense anywhere, or change it when you move the object.

Quest Viva only adds in-room descriptions when the room's description is text. If it's a script, the script writes the whole description, so Quest Viva adds nothing and lists the object as usual. The script can call [GetInRoomDescriptions](/reference/functions/core#getinroomdescriptions) to include the sentences itself.

## The _Room_ tab

Rooms have a _Room_ tab in place of the _Object_ tab of an object.

The **description** is the main thing: the player sees it when they arrive, and whenever they type `LOOK`. Like an object description, it can be text or a script, and text can use the text processor.

The game's [_Room Descriptions_ tab](/customise/look-and-feel#the-room-descriptions-tab) has the setting "Automatically generate room descriptions", which is on by default. With it on, Quest Viva adds the list of objects and the list of exits for you, so your description only has to cover the place itself. With it off, the player sees only the text that you write.

The other fields are refinements of this:

- **Room picture**: an image in the picture frame while the player is in this room. You only see this field if the picture frame feature is on.
- **Description prefix**: replaces "You are in" for this room, for places where that reads badly, such as "You are standing on a narrow ledge".
- **Objects list prefix**: replaces the text before the object list in this room, in the same way.
- **Objects dropped here go to**: sends anything that the player drops here to a different room. Objects dropped on a clifftop could fall to the beach below, say, or go to a "lost property" room that the player can't reach. Quest Viva gives this destination to a drop script. See [Taking and dropping objects](/howto/objects/taking-and-dropping#drop).

## The _Objects_ tab

The _Objects_ tab lists what's inside this object, and lets you add, edit and delete those children.

Containment works the same way for every kind of object, which is what makes it worth knowing about. The objects in a room, in a box, in the inventory or sewn into a coat are all the same thing: an object's children. A room's _Objects_ tab shows what's in the room, the player's shows their starting inventory, and a container's shows its contents.

The tree in the sidebar shows the same relationship. To move an existing object to a different parent, right-click it in the tree and select "Move to...". This tab is where you add new ones.

To give the player something at the start of the game, put it in the player object. Add it on the player's _Objects_ tab, or use "Move to..." to move an existing object to "player". It's in the player's inventory from the first turn.

Whether the player can see the children of an object that isn't a room is a separate question, which the [_Container_ tab](/howto/objects/containers) answers. An object that has children but isn't a container or a surface simply keeps them hidden.
