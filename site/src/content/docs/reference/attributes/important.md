---
title: Important attributes
sidebar:
  order: 2
---

Attributes make each object (including each room) what it is, and decide what it does. Attributes say where an object is, whether the player can pick it up, and what it looks like. They also say whether it can be locked, worn or eaten. Attributes are the only things that change during the game.

You can add your own attributes to an object. This page is about the built-in attributes that are important when you make your game.

Quest Viva has several ways to name things.


## The name attribute

Quest Viva identifies each thing by its name attribute. It is like the ID of a database record. So each thing must have a name, and each name must be different. Some things, such as exits, get names automatically.

You also use the name to refer to the object in code. So you cannot use some characters in it, such as most punctuation. The name can contain:

- spaces, but not at the start or end, and not two spaces together
- digits, but not at the start
- underscores
- upper and lower case letters

Some people do not like spaces in names, because they look strange in code. No word of the name can be `and`, `or`, `xor`, `not`, `if` or `in`, because those are expression keywords.

When you refer to an object by its name, the name is case-sensitive.

It is good to name things in the same way each time, for example, always in lower case. Then it is easier to remember the names later.

The name attribute is the only one of these attributes that is necessary. The others are optional.


## The alias attribute (and others)

The alias attribute is what the player sees when Quest Viva mentions the object, for example in the list of objects in the room. If there is no alias, Quest Viva uses the name. When it matches the player's command to objects, Quest Viva also uses the alias if there is one. If there is an alias, it does not try to match the name.

The alias can contain any characters. So you can use it for things with punctuation in their names, such as "Dave's ball".


### The listalias attribute

The listalias attribute is a string. It is what the player sees in the _Inventory_ and _Places and Objects_ panes. You set it on the _Object_ tab. If there is no listalias, Quest Viva uses the alias. If there is no alias, it uses the name.

Like the alias attribute, this can contain any characters. 

Use the listalias if you want capital letters in the Inventory pane, but not in the room descriptions. You can also put HTML in the listalias, to change how the item shows in the pane. If you put HTML in the alias, it also shows in the room descriptions.

```xml
<span style="background-color:yellow;">Ball</span>
```

### The alt attribute

The alt attribute is a string list of other names. It is also on the _Object_ tab. When Quest Viva matches the player's command to an object, it uses this list and the alias or name. Put all the other names for the object here.

Quest Viva matches parts of names. If the alias is "Dave's ball", and "blue orb" is in the alt list, it matches all these:

> X BALL

> X DAVE

> X BLUE

> X BLUE ORB

If there is also a person called "dave" in the room, X DAVE matches the person, not the ball.

You can also use the alt list in the text processor. The `rndalt` directive chooses a random entry from the alt list.

```
You see a {rndalt:ball}
```


## The parent attribute

The parent attribute is an object that says where a thing is. If the parent is a room, then the object is in that room. If it is the player, then the player is carrying it. If the parent is a container, then the object is in the container.

The parent attribute also decides where the object shows in the editor's tree. So an object in a room in the tree is in that room at the start of the game.

To change an object's parent:

1. In the tree, click the "⋯" button next to the object.
2. Select **Move to…**.
3. Select the new parent.

For example, to give the player an object at the start, move the object to the player.

Objects change their parent during the game. When the player picks up an item and then drops it, its parent changes to the player, and then to the room. When the player goes to a different room, the player's parent changes to the new room. So the player's parent is always the current room.

You can change the parent attribute directly in code, or use the helper functions. All three of these will move the object `ball` to the current room:

```quest
ball.parent = player.parent
MoveObject (ball, player.parent)
MoveObjectHere (ball)
```

The `RemoveObject` function sets the parent attribute to `null`. Then the item still exists, but it is not in a room, so the player cannot get to it.

Commands and turn scripts can also have a parent attribute. If they have one, they apply only when the player is in that room.


## The look and description attributes

These are the descriptions that the player sees. The player sees the "look" attribute when they examine an object. They see the "description" when they enter a room. Both can be a string or a script.




## The visible and scenery attributes

You set these on the _Setup_ tab. Both are flags (Booleans), and both apply to exits and objects.

If an object is not visible, it is as if it does not exist. The player cannot see it, and cannot do anything with it.

So this is a good way to keep objects "off-stage". Put the object in the room, but set visible to false (untick the box). When the player does the necessary thing, make the object visible, and it is there. This is especially useful for exits. For example, a hole in the wall can appear. Or you can make an exit invisible when something blocks it.

You can also use the scenery attribute to hide objects. For this, set scenery to true (tick the box). A scenery item is not in the room's list of objects, but the player can still use it. The player can examine it, and pick it up if the _Inventory_ tab allows this. Use it for objects that the room description mentions. Then the player knows that they exist, and can try to use them.

When the player picks up an object, its scenery attribute changes to false. So if the player drops it in another room, it is in the list of objects for that room. When the player has the object, it is strange if the room description still mentions it. You can use the text processor with the scenery attribute to fix this.

For example:

> This is an empty room, dominated by a marble fireplace{if ornament.scenery:, with a bizarre ornament on the mantelpiece}.

The player will see:

> This is an empty room, dominated by a marble fireplace, with a bizarre ornament on the mantelpiece.

But when the player picks up the ornament, scenery changes to false. After that, the player sees:

> This is an empty room, dominated by a marble fireplace.

Scenery is useful for an exit that the player can use in two ways. For example, stairs go down to the east. Both EAST and DOWN must go to the same place. But set one of them to scenery, so that only one shows on the compass. If not, the player can think that there are exits to two different places.


## The visited attribute

The visited attribute changes to true when the player visits a room. Quest Viva uses it to decide whether to run the scripts for the player's first visit to a room. Your own scripts can also use it to follow the player's progress.



## The to attribute

The to attribute of an exit is an object. It is where the exit goes. The parent attribute is where it comes from.



## The locked and isopen attributes

These say whether something is locked or open. The "open" verb uses the "open" attribute, so Quest Viva uses "isopen". Exits can be locked. Containers can be opened or locked. An openable/closeable item can be opened.

When the player opens or closes a container or an openable item, Quest Viva sets "isopen". But if you give the object its own script to run when it opens or closes, your script must set "isopen". You can use [HelperOpenObject](/reference/functions/core#helperopenobject) and [HelperCloseObject](/reference/functions/core#helpercloseobject) for this. If you make a container lockable on the _Container_ tab, Quest Viva also sets the "locked" attribute for you.



## Various verb attributes

Quest Viva uses these attributes to decide how the object responds to commands:

> take, drop, use, open, close, lock, unlock