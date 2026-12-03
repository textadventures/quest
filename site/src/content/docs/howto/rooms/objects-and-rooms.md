---
title: Objects and rooms
sidebar:
  order: 1
---

Everything in a Quest Viva game is an object, and rooms are objects too. The only difference is how you use them. A room contains things, and the player can be in it. An ordinary object is in a room, in a container, or in the player's inventory.

The [tutorial](/tutorial/creating-a-simple-game) shows how to make both. This page describes what each field on the basic tabs does.

## The _Setup_ tab

Every object has a _Setup_ tab. It holds the object's identity: its name, whether the player can see it, and what the player sees when they look at it.

Rooms also have a _Setup_ tab, but it is shorter. A room is never hidden, scenery or a character, and its description is on its _Room_ tab. So a room's _Setup_ tab shows only the type, name, alias, prefix and suffix fields.

### Name and alias

The **name** identifies the object. It must be unique in the game, and you use it in scripts (`MoveObject (brass_key, player)`). The game cannot change it while it runs.

The **alias** is the name that the player sees. It can contain anything, such as spaces, punctuation and capitals, because no code depends on it. Set an alias when the natural name for something is not a good identifier:

| Name | Alias |
| --- | --- |
| `brass_key` | brass key |
| `oldman` | grizzled old man |
| `note1` | crumpled note |

The player can refer to the object by its alias, or by one of the other names on the _Object_ tab. A script can change an alias during the game. For example, a "stranger" can become "Mirren" after the player meets them.

### Visible and scenery

**Visible** sets whether the object exists for the player. If you clear it, Quest Viva does not list or mention the object, and the player cannot reach it. The object is still in the room, but the player cannot know that. To make the object appear, make it visible from a script.

**Scenery** is less obvious, and very useful. A scenery object is part of the room, not an item in it. The room description does not list it, and it does not appear in the objects pane. But the player can still examine it and interact with it. So a room description can mention a fireplace, a portrait and three windows. The player does not then see a list of four things to take.

As a rule, describe the object in the room description, mark it as scenery, and let a curious player find it. If the player takes a scenery object, Quest Viva clears the scenery flag automatically.

Scenery only hides an object in a room. The player's inventory lists all objects that the player carries, including scenery. To keep a carried object out of the inventory, see [hiding carried objects](/howto/objects/taking-and-dropping#hiding-carried-objects).

### Prefix and suffix

In a room description, Quest Viva writes an object as something like "a brass key". The **prefix** comes before the name ("a", "an", "some") and the **suffix** comes after it.

If "Use default prefix and suffix" is selected, Quest Viva chooses the prefix from the alias and the object type. Clear it for an irregular object, such as a proper name with no article, an object that is always "the", or a plural. Use the suffix for a phrase that belongs to the object wherever Quest Viva lists it:

> There is a brass key **hanging on a hook** here.

### Object type

The dropdown near the bottom of the tab sets the kind of object. It can be an inanimate thing, a male or female character, a named character, or a plural. This sets the pronouns that Quest Viva uses for the object, such as "it", "him", "her" or "them". It also sets the default prefix. If you set it correctly, you do not have to work around the wrong pronoun in every message.

The player can also type the pronoun for the last object that they referred to. After X LAMP, TAKE IT takes the lamp. Quest Viva shows "(the lamp)" first, so the player knows which object it chose.

### Descriptions

The **"Look at" object description** is what the player sees when they examine the object. It can be text, or a script if the description depends on the state of the game. Text descriptions can use the [text processor](/howto/text/text-processor), which is usually easier than a script:

```quest
A heavy brass key{if door.locked:. It must fit something around here}.
```

The **in-room description** is a separate, optional sentence. It appears only if the "In-room descriptions" [game feature](/howto/objects/features#game-features) is on. The player sees the "look at" description when they examine the object. But Quest Viva adds the in-room description to the description of the room that the object is in:

> You are in a dusty study. **A brass key glints on the desk.**

Use it for an object that the room's text must mention, not list below the text. Quest Viva does not show an object with an in-room description in the "You can see" list. It lists the visible objects on it or in it instead. The sentence goes with the object, so it appears in every room that the object moves to. So write it to make sense in every room, or change it when you move the object.

Quest Viva adds in-room descriptions only when the room's description is text. If it is a script, the script writes the room's description. Then Quest Viva adds nothing, and it lists the object as usual. The script can call [GetInRoomDescriptions](/reference/functions/core#getinroomdescriptions) to include the sentences itself.

## The _Room_ tab

Rooms have a _Room_ tab in place of the _Object_ tab of an object.

The **description** is the most important field. The player sees it when they arrive, and when they type `LOOK`. Like an object description, it can be text or a script, and text can use the text processor.

The game's [_Room Descriptions_ tab](/customise/look-and-feel#the-room-descriptions-tab) has the setting "Automatically generate room descriptions". It is on by default. When it is on, Quest Viva adds the list of objects and the list of exits, so your description only has to describe the place. When it is off, the player sees only the text that you write.

The other fields change parts of this:

- **Room picture**: an image in the picture frame while the player is in this room. You see this field only if the picture frame feature is on.
- **Description prefix**: replaces "You are in" for this room. Use it when "You are in" is not correct, for example "You are standing on a narrow ledge".
- **Objects list prefix**: replaces the text before the object list in this room, in the same way.
- **Objects dropped here go to**: sends objects that the player drops in this room to a different room. For example, objects dropped on a clifftop can fall to the beach below. Or they can go to a "lost property" room that the player cannot reach. Quest Viva gives this destination to a drop script. See [Taking and dropping objects](/howto/objects/taking-and-dropping#drop).

## The _Objects_ tab

The _Objects_ tab lists the objects in this object. You can add, edit and delete these children on the tab.

All objects contain other objects in the same way, and this is important to know. The objects in a room, in a box, in the inventory or in a coat's lining are all the same thing: an object's children. A room's _Objects_ tab shows the objects in the room. The player's _Objects_ tab shows the inventory at the start. A container's _Objects_ tab shows its contents.

The tree in the sidebar shows the same relationship. To move an object to a different parent, right-click it in the tree and select "Move to...". Use this tab to add new objects.

To give the player something at the start of the game, put it in the player object. Add it on the player's _Objects_ tab, or use "Move to..." to move an object to "player". It is in the player's inventory from the first turn.

The player cannot always see the children of an object that is not a room. The [_Container_ tab](/howto/objects/containers) sets this. If an object has children but it is not a container or a surface, its children stay hidden.
