---
title: Important attributes
sidebar:
  order: 2
---

Attributes make each object (including each room) what it is, and decide what it does. Where an object is, whether the player can pick it up, what it looks like, and whether it can be locked, worn or eaten are all handled with attributes. They're also the only things that change during the game.

You can add your own attributes to an object, but this page is about the built-in ones that matter when you're making your game.

Quest Viva has several ways to name things.


## The name attribute

Quest Viva identifies everything by its name attribute, which is like the ID of a database record. So everything must have a name, and each name must be unique. Some things, such as exits, get names automatically.

You also use the name to refer to the object in code, so you can't use some characters in it, such as most punctuation. The name can contain:

- spaces, but not at the start or end, and not two spaces together
- digits, but not at the start
- underscores
- upper and lower case letters

Some people don't like spaces in names, because they look odd in code. No word of the name can be `and`, `or`, `xor`, `not`, `if` or `in`, because those are expression keywords.

When you refer to an object by its name, the name is case-sensitive.

It's a good idea to name things consistently, for example always in lower case, so that the names are easier to remember later.

The name attribute is the only one of these attributes that's required. The others are optional.


## The alias attribute (and others)

The alias attribute is what the player sees when Quest Viva mentions the object, for example in the list of objects in the room. If there is no alias, Quest Viva uses the name. Quest Viva also uses the alias, if there is one, when it matches the player's command to objects. If there's an alias, it doesn't even try to match the name.

The alias can contain any characters, so you can use it for things with punctuation in their names, such as "Dave's ball".


### The listalias attribute

The listalias attribute is a string. It is what the player sees in the _Inventory_ and _Places and Objects_ panes. You set it on the _Object_ tab. If there's no listalias, Quest Viva uses the alias, and if there's no alias, the name.

Like the alias attribute, this can contain any characters. 

Use the listalias if you want capital letters in the Inventory pane, but not in the room descriptions. You can also put HTML in the listalias, to change how the item shows in the pane. (If you put HTML in the alias, it shows in the room descriptions too.)

```xml
<span style="background-color:yellow;">Ball</span>
```

### The alt attribute

The alt attribute is a string list of other names. It is also on the _Object_ tab. When Quest Viva matches the player's command to an object, it uses this list as well as the alias or name. Put all the object's synonyms here.

Quest Viva matches parts of names. If the alias is "Dave's ball", and "blue orb" is in the alt list, it matches all these:

> X BALL

> X DAVE

> X BLUE

> X BLUE ORB

If there's also someone called "dave" in the room, X DAVE matches that person rather than the ball.

You can also use the alt list in the text processor. The `rndalt` directive chooses a random entry from the alt list.

```
You see a {rndalt:ball}
```


## The parent attribute

The parent attribute is an object that says where a thing is. If the parent is a room, then the object is in that room. If it is the player, then the player is carrying it. If the parent is a container, then the object is in the container.

The parent attribute also decides where the object shows in the editor's tree, so an object that's in a room in the tree is in that room at the start of the game.

To change an object's parent:

1. In the tree, click the "⋯" button next to the object.
2. Select **Move to…**.
3. Select the new parent.

For example, to give the player an object at the start, move the object to the player.

Objects change their parent during the game. When the player picks up an item and then drops it, its parent changes to the player, and then to the room. When the player goes to a different room, their parent changes to the new room, so the player's parent is always the current room.

You can change the parent attribute directly in code, or use the helper functions. All three of these will move the object `ball` to the current room:

```quest
ball.parent = player.parent
MoveObject (ball, player.parent)
MoveObjectHere (ball)
```

The `RemoveObject` function sets the parent attribute to `null`. The item still exists, but it isn't in a room, so the player can't get to it.

Even commands and turn scripts can have a parent attribute. If they have one, they only apply when the player is in that room.


## The look and description attributes

These are the descriptions that the player sees. The player sees the "look" attribute when they examine an object, and the "description" when they enter a room. Both can be a string or a script.




## The visible and scenery attributes

You set these on the _Setup_ tab. Both are flags (Booleans), and both apply to exits and objects.

If an object isn't visible, it's as if it doesn't exist. The player can't see it, and can't do anything with it.

That makes this a good way to keep objects "off-stage". Put the object in the room, but set visible to false (untick the box). When the player does whatever it is, make the object visible, and there it is. This is especially useful for exits: a hole in the wall might suddenly appear, or you might make an exit invisible when something blocks it.

You can also use the scenery attribute to hide objects, by setting scenery to true (tick the box). A scenery item isn't in the room's list of objects, but the player can still use it. They can examine it, and pick it up if the _Inventory_ tab allows. It's best for objects that the room description mentions, so that the player knows they exist and might try using them.

When the player picks up an object, its scenery attribute changes to false, so if they drop it in another room, it appears in the list of objects for that room. Once the player has the object, it would be odd for the room description to still mention it. You can use the text processor with the scenery attribute to handle that.

For example:

> This is an empty room, dominated by a marble fireplace{if ornament.scenery:, with a bizarre ornament on the mantelpiece}.

The player will see:

> This is an empty room, dominated by a marble fireplace, with a bizarre ornament on the mantelpiece.

But when the player picks up the ornament, scenery changes to false, and from then on they see:

> This is an empty room, dominated by a marble fireplace.

Scenery is useful for an exit that the player can use in two ways. For example, if stairs go down to the east, you'd want both EAST and DOWN to go to the same place. Set one of them to scenery, so that only one shows on the compass. Otherwise, the player might think there are exits to two different places.


## The visited attribute

The visited attribute changes to true when the player visits a room. Quest Viva uses it to decide whether to run the scripts for the player's first visit to a room, and your own scripts can use it to keep track of the player's progress.



## The to attribute

The to attribute of an exit is an object. It's where the exit goes to. The parent attribute is where it comes from.



## The locked and isopen attributes

These say whether something is locked or open. The "open" verb uses the "open" attribute, so Quest Viva had to use "isopen" instead. Exits can be locked, containers can be opened or locked, and an openable/closeable item can be opened.

When the player opens or closes a container or an openable item, Quest Viva sets "isopen". But if you give the object its own script to run when it opens or closes, your script must set "isopen" itself. You can use [HelperOpenObject](/reference/functions/core#helperopenobject) and [HelperCloseObject](/reference/functions/core#helpercloseobject) for this. If you make a container lockable on the _Container_ tab, Quest Viva also sets the "locked" attribute for you.



## Various verb attributes

Quest Viva uses these attributes to decide how the object responds to commands:

> take, drop, use, open, close, lock, unlock