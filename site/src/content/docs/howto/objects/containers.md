---
title: Containers and surfaces
description: Make an object hold other objects - a box, a chest, a table, a backpack with a limit - and control what the player can see, reach and put inside
---

Any object can hold other objects. A container is an object whose children the player can see and reach, such as a box they can open, a table they can put things on, or a backpack with a limit. This page is about the _Container_ tab, and the scripts that let a container decide what it will accept.

| You want | Container type |
|---|---|
| A box, chest or bag the player opens and closes | **Container** or **Closed container** |
| A table, shelf or hook - things sit on it, always in view | **Surface** |
| A bag that only holds so much | **Limited container** |
| A door or window - it opens and closes but holds nothing | **Openable/Closable** |

Locks and keys work the same way on a container as on a door, so they're covered in [Doors, locks and keys](/howto/rooms/doors).

## Turning an object into a container

Containers are a [feature](/howto/objects/features), so they're hidden until you ask for them. To make an object a container:

1. Select the object.
2. Open its _Features_ tab.
3. Select "Container: object is a container or surface, or can be opened and closed". A _Container_ tab appears.
4. On the _Container_ tab, change "Container type" from "Not a container". The other options on the tab appear.

![](/images/container2.png)

### Container types

**Container** is the general type. The player can open and close it, and it is open at the start.

**Closed container** is the same, but it starts closed. The player can't see, refer to or take the objects in it until they open it.

**Surface** holds things *on* it rather than *in* it. A surface is always open and transparent, so the room description lists its contents before the player has touched it ("a table, on which there is a newspaper"), and it can't be opened, closed or locked. Tables, shelves, desks and hooks are all surfaces. Most of the options on the tab disappear when you select this type, because they don't apply.

**Limited container** is a container with a limit. See [Limited containers](#limited-containers).

**Openable/Closable** isn't a container at all. It's an object that opens and closes but never holds anything, such as a door or a window. See [Doors, locks and keys](/howto/rooms/doors#a-door-between-two-rooms).

## The _Container_ tab

**Contents prefix** comes before the contents when Quest Viva lists the object with them, in the room description or the inventory. It's "containing" for a container and "on which there is" for a surface:

```
You are carrying a machine (with a button).
```

**Can be opened** and **Can be closed** set whether `OPEN` and `CLOSE` work. Clear both for something that's always open, such as the inside of a machine. **Is open** is the object's state at the start. It's just the `isopen` attribute, and "Closed container" clears it for you.

**Transparent** lets the player see the contents of a closed container. Quest Viva lists them as usual, but the player can't take them or put anything in until the container is open.

**Hide children until object is looked at** keeps the contents completely hidden, neither listed nor reachable, until the player examines the object or looks in it. After that, they stay visible. It's useful for a drawer full of clutter that you don't want the room description to give away.

**List children when object is looked at or opened** shows the contents as a separate sentence when the player opens or examines the object. Without it, the contents only show in parentheses after the object's name. **List prefix** sets the wording, and the default is "It contains":

```
> open fridge
You open it.
It contains some milk and some cheese.
```

These two options are in the _Advanced_ section at the bottom of the tab.

**Message to print when opening** and **Message to print when closing** replace the default "You open it." and "You close it." for this object.

**After opening the object** and **After closing the object** are scripts. They run once the object has opened or closed, so they're the place for a trap, a smell or a noise. See [Scripts on a container](#scripts-on-a-container).

**Script to run when trying to add an object** runs instead of the standard "Done." when the player puts something in the container. If you write one, it has to move the object and tell the player. See [A fussy container](#a-fussy-container).

Below **Locking**, set "Lock type" to "Lockable". The key settings then appear:

- The number of keys, up to five.
- The objects that are the keys.
- "Require all keys", if there is more than one key.
- "Locked", if the container is locked at the start.
- Messages for locking, unlocking and not having the key.

"Automatically unlock if player has the key(s)" and "Automatically open when unlocked" are both on by default, which saves the player some tedious steps:

```
> open box
It is locked.

> unlock box
You do not have the key.

> take key
You pick it up.

> unlock box
Unlocked.
You open it.
It contains a defibrillator.
```

Once the player has the key, `OPEN BOX` on its own does all of that. The player can also name the key, as in `UNLOCK BOX WITH KEY`. If you want them to type each step, clear the two options. A lockable door uses the same system, which [Doors, locks and keys](/howto/rooms/doors) explains in full.

## A fridge in the kitchen

Here's an example that puts the settings together. The fridge starts closed, and Quest Viva shows its contents when the player opens it.

1. In the kitchen, make a "fridge" object. Give it a description, such as "A big old refrigerator sits in the corner, humming quietly."
2. On the _Features_ tab, select "Container".
3. On the _Container_ tab, set "Container type" to "Closed container".
4. In the _Advanced_ section, select "List children when object is looked at or opened".
5. On the fridge's _Objects_ tab, add the contents: milk, cheese and beer. You can also make them somewhere else and use "Move to..." in the tree.
6. On each item's _Setup_ tab, set the prefix to "some".
7. On each item's _Inventory_ tab, select "Object can be taken".

Play the game, and the milk isn't there until the fridge is open: `LOOK AT MILK` gives "I can't see that." When the player opens the fridge, Quest Viva lists the contents:

```
> open fridge
You open it.
It contains some milk, some cheese and some beer.
```

You can use "List prefix" to change the "It contains" wording to anything you like, such as "The cupboard is bare except for".

To make the fridge's description change with its state, use the [text processor](/howto/text/text-processor) in its "Look at" description:

```
The fridge is {either fridge.isopen:open, casting its light out into the gloomy kitchen|humming quietly in the corner}.
```

## Looking inside

`LOOK IN` and `LOOK INSIDE` list the contents of a container, even if "List children when object is looked at or opened" isn't selected, because the player has asked:

```
> look in chest
It is closed.

> open chest
You open it.

> look in chest
It contains a sword and a shield.

> look in bucket
It is empty.
```

A closed transparent container lists its contents too. For anything that isn't a container, the player sees "You can't see inside it.", and in the dark they see "It is too dark to make anything out." "List prefix" changes the "It contains" wording here as well.

You might want to give an object its own response, such as a mirror that the player can look into, or a container that should say something different. To do that, add a "look in" verb on its _Verbs_ tab, which replaces the standard list for that object. A "look in" command that you write also takes priority over the standard one.

`LOOK IN` with no object is a direction. It looks through an "in" exit, if the room has one.

## Limited containers

A limited container refuses things once it's full. It needs a game feature as well as the object setting: on the `game` object's _Features_ tab, select "Inventory limits". Until you do, the _Container_ tab shows a note instead of the limit fields.

Quest Viva can limit a container in two ways, and it applies both:

- **Maximum number of objects**: a simple count.
- **Maximum volume of objects**: Quest Viva adds each object's `volume` attribute. The new object must fit in the volume that is left.

Each limit has its own message box directly below it: Quest Viva uses "Too many objects message" when the count is full, and "Too much volume message" when the volume is. Leave a box empty for the default message.

For a backpack that just holds five things, set "Maximum number of objects" to 5 and don't bother with volumes.

For a volume limit:

1. Set "Maximum number of objects" to a large number, so that the count never stops the player.
2. Set "Maximum volume of objects".
3. Give a volume to all objects that the player can carry.

When "Inventory limits" is on, every object's _Inventory_ tab has a "Volume" box. Objects have no volume by default, so anything you forget takes up no space.

![](/images/limitbyvolume.png)

The units are up to you, as long as you use the same ones for every object. A container inside another one counts as its own volume plus the volume of everything in it, so Quest Viva treats containers as bags that bulge, not boxes with a fixed size.

The player object has a separate carrying limit on its _Inventory_ tab. See [Taking and dropping objects](/howto/objects/taking-and-dropping#inventory-limits).

## Parts of an object

Sometimes an object has a part that the player needs to use, such as a button on a machine or a handle on a suitcase. If the object never moves, the part can simply be a scenery object in the same room. If the player can carry the object around, put the part inside it, and make the object a container that the player can reach into but not put things in:

1. On the machine's _Objects_ tab, add the button. Or, in the tree, use "Move to..." to move a button to "machine".
2. On the button's _Setup_ tab, select "Scenery (do not display in room description)".
3. On the button's _Inventory_ tab, keep "Object can be taken" clear.
4. On the machine's _Features_ tab, select "Container: object is a container or surface, or can be opened and closed".
5. On the _Container_ tab, set the type to "Container".
6. Clear "Can be opened" and "Can be closed". Keep "Is open" selected.
7. Set "Contents prefix" to "with".
8. Set "Script to run when trying to add an object" to show a refusal:

```quest
msg ("You can't put anything in the machine.")
```

Mention the button in the machine's description, since Quest Viva won't list it. The player can now PUSH BUTTON whether the machine is on the floor or in their hands, and the machine gives these responses:

- TAKE BUTTON gives "You can't take it."
- OPEN MACHINE and CLOSE MACHINE give "You can't open it." and "You can't close it."
- PUT something IN or ON the machine gives your message.

The button stays out of room descriptions and TAKE ALL. While the player is carrying the machine, though, the button does show below it in the _Inventory_ pane, and INVENTORY says "a machine (with a button)", which is why the contents prefix is worth changing.

Don't use a surface for this. When the player carries a surface, it lists its scenery children ("a machine (on which there is a button)"), and it lets them put things on the machine.

What lets the player reach the button is the machine's `isopen` attribute: the children of any object whose `isopen` is true are within reach. So an object that isn't a container at all works too, if you give it an `isopen` attribute set to true on the _Attributes_ tab. PUT then gives the standard "You can't do that.", and you don't need a script.

## Scripts on a container

### A trapped chest

"After opening the object" runs once the chest is open. In this example, the trap only fires the first time, and only if the player hasn't disarmed it:

```quest
firsttime {
  if (not GetBoolean(this, "disarmed")) {
    msg ("As you open the chest, there is a sudden explosion! It was trapped.")
    DecreaseHealth (20)
  }
}
```

`this` is the object that the script is on. `DecreaseHealth` needs the "Health" game feature.

### A fussy container

In "Script to run when trying to add an object", the variable `object` is the object that the player is adding. The script is now in charge, so it has to move the object and show a message, or refuse. This chest only accepts clothing:

```quest
if (DoesInherit(object, "wearable")) {
  MoveObject (object, this)
  msg ("You put " + object.article + " in the chest.")
}
else {
  msg ("You can't put " + object.article + " in the chest; it only likes clothing!")
}
```

`object.article` gives "it", or "them" for an object that's set as plural on its _Setup_ tab, so the message reads properly for a pair of trousers without you writing two of them.

If all you want is a nicer message than "Done.", the script only needs the `MoveObject` and `msg` lines, with no test around them.

The two scripts in the visual editor:

![](/images/containerfussy.png)

### Counting what goes in

The same script can react to how full the container is. This one ends the game once the chest holds three things:

```quest
MoveObject (object, this)
msg ("You put " + object.article + " in the chest.")
if (ListCount(GetAllChildObjects(this)) > 2) {
  msg ("Congratulations, you filled the chest, and completed your quest.")
  finish
}
```

`GetAllChildObjects` counts what's nested inside too, so if the player puts three coins in a bag and then puts the bag in the chest, the game still ends. The script tests for "more than two" rather than "exactly three". It's a good habit to write tests like this, because the player can always reach a number that you didn't expect.

## See also

- [Doors, locks and keys](/howto/rooms/doors) - locking a container, keys, and openable objects
- [Taking and dropping objects](/howto/objects/taking-and-dropping) - the _Inventory_ tab and the player's own carrying limit
- [Objects and rooms](/howto/rooms/objects-and-rooms) - the _Objects_ tab, and what "children" means
