---
title: Containers and surfaces
description: Make an object hold other objects - a box, a chest, a table, a backpack with a limit - and control what the player can see, reach and put inside
---

All objects can hold other objects. A container is an object whose children the player can see and reach. Examples are a box that the player can open, a table to put things on, and a backpack with a limit. This page describes the _Container_ tab. It also describes the scripts that let a container choose what it accepts.

| You want | Container type |
|---|---|
| A box, chest or bag the player opens and closes | **Container** or **Closed container** |
| A table, shelf or hook - things sit on it, always in view | **Surface** |
| A bag that only holds so much | **Limited container** |
| A door or window - it opens and closes but holds nothing | **Openable/Closable** |

Locks and keys work in the same way on a container and on a door. See [Doors, locks and keys](/howto/rooms/doors).

## Turning an object into a container

Containers are a [feature](/howto/objects/features), so they are hidden until you ask for them. To make an object a container:

1. Select the object.
2. Open its _Features_ tab.
3. Select "Container: object is a container or surface, or can be opened and closed". A _Container_ tab appears.
4. On the _Container_ tab, change "Container type" from "Not a container". The other options on the tab appear.

![](/images/container2.png)

### Container types

**Container** is the general type. The player can open and close it, and it is open at the start.

**Closed container** is the same, but it is closed at the start. While it is closed, the player cannot see, refer to or take the objects in it.

**Surface** holds things *on* it, not *in* it. A surface is always open and transparent. The room description lists its contents before the player touches it ("a table, on which there is a newspaper"). The player cannot open, close or lock it. Tables, shelves, desks and hooks are surfaces. When you select this type, most of the options on the tab disappear, because they do not apply.

**Limited container** is a container with a limit. See [Limited containers](#limited-containers).

**Openable/Closable** is not a container. It is an object that opens and closes but never holds anything, such as a door or a window. See [Doors, locks and keys](/howto/rooms/doors#a-door-between-two-rooms).

## The _Container_ tab

**Contents prefix** comes before the contents when Quest Viva lists the object with them, in the room description or the inventory. It is "containing" for a container and "on which there is" for a surface:

```
You are carrying a machine (with a button).
```

**Can be opened** and **Can be closed** set whether `OPEN` and `CLOSE` work. Clear the two options for an object that is always open, such as the inside of a machine. **Is open** is the object's state at the start. It is the `isopen` attribute, and "Closed container" clears it for you.

**Transparent** lets the player see the contents of a closed container. Quest Viva lists them as usual. But the player cannot take them or put things in until the container is open.

**Hide children until object is looked at** fully hides the contents until the player examines the object or looks in it. Hidden contents are not listed, and the player cannot reach them. After the player examines the object or looks in it, the contents stay visible. Use this option for a drawer of small items that the room description must not list.

**List children when object is looked at or opened** shows the contents as a separate sentence when the player opens or examines the object. Without it, the contents show only in parentheses after the object's name. **List prefix** sets the text. The default is "It contains":

```
> open fridge
You open it.
It contains some milk and some cheese.
```

These two options are in the _Advanced_ section at the bottom of the tab.

**Message to print when opening** and **Message to print when closing** replace the default "You open it." and "You close it." for this object.

**After opening the object** and **After closing the object** are scripts. They run after the object opens or closes. Use them for a trap, a smell or a noise. See [Scripts on a container](#scripts-on-a-container).

**Script to run when trying to add an object** runs when the player puts something in the container. It replaces the standard "Done.". If you write this script, it must move the object and tell the player. See [A fussy container](#a-fussy-container).

Below **Locking**, set "Lock type" to "Lockable". The key settings then appear:

- The number of keys, up to five.
- The objects that are the keys.
- "Require all keys", if there is more than one key.
- "Locked", if the container is locked at the start.
- Messages for locking, unlocking and not having the key.

"Automatically unlock if player has the key(s)" and "Automatically open when unlocked" are on by default. They save the player unnecessary steps:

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

After the player has the key, `OPEN BOX` alone does all of these steps. If the player must type each step, clear the two options. A lockable door uses the same system. See [Doors, locks and keys](/howto/rooms/doors) for the full description.

## A fridge in the kitchen

This example uses the settings together. The fridge is closed at the start. When the player opens it, Quest Viva shows its contents.

1. In the kitchen, make a "fridge" object. Give it a description, such as "A big old refrigerator sits in the corner, humming quietly."
2. On the _Features_ tab, select "Container".
3. On the _Container_ tab, set "Container type" to "Closed container".
4. In the _Advanced_ section, select "List children when object is looked at or opened".
5. On the fridge's _Objects_ tab, add the contents: milk, cheese and beer. You can also make them in a different location and use "Move to..." in the tree.
6. On each item's _Setup_ tab, set the prefix to "some".
7. On each item's _Inventory_ tab, select "Object can be taken".

Play the game. The milk is not there until the fridge is open. `LOOK AT MILK` gives "I can't see that." When the player opens the fridge, Quest Viva lists the contents:

```
> open fridge
You open it.
It contains some milk, some cheese and some beer.
```

Use "List prefix" to change the "It contains" text. For example, use "The cupboard is bare except for".

To make the fridge's description change with its state, use the [text processor](/howto/text/text-processor) in its "Look at" description:

```
The fridge is {either fridge.isopen:open, casting its light out into the gloomy kitchen|humming quietly in the corner}.
```

## Looking inside

`LOOK IN` and `LOOK INSIDE` list the contents of a container. They do this also if "List children when object is looked at or opened" is not selected, because the player asked:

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

A closed transparent container also lists its contents. For an object that is not a container, the player sees "You can't see inside it.". In the dark, the player sees "It is too dark to make anything out." "List prefix" also changes the "It contains" text here.

You can give an object its own response. Examples are a mirror that the player can look into, or a container that must say something different. For this, add a "look in" verb on its _Verbs_ tab. That verb replaces the standard list for that object. A "look in" command that you write also has priority over the standard command.

`LOOK IN` with no object is a direction. It looks through an "in" exit, if the room has one.

## Limited containers

A limited container refuses objects when it is full. It needs a game feature and an object setting. On the `game` object's _Features_ tab, select "Inventory limits". Until you do this, the _Container_ tab shows a note, not the limit fields.

Quest Viva can limit a container in two ways, and it applies the two limits:

- **Maximum number of objects**: a count of objects.
- **Maximum volume of objects**: Quest Viva adds each object's `volume` attribute. The new object must fit in the volume that is left.

Each limit has a message box directly below it. Quest Viva uses "Too many objects message" when the count is full, and "Too much volume message" when the volume is full. To use the default text, keep the box empty.

For a backpack that holds five things, set "Maximum number of objects" to 5. Do not set volumes.

For a volume limit:

1. Set "Maximum number of objects" to a large number, so that the count never stops the player.
2. Set "Maximum volume of objects".
3. Give a volume to all objects that the player can carry.

When "Inventory limits" is on, every object's _Inventory_ tab has a "Volume" box. By default, objects have no volume. So if you forget an object, it has no volume.

![](/images/limitbyvolume.png)

You choose the units. Use the same units for all objects. The volume of a container in a different container is its own volume plus the volume of its contents. So Quest Viva treats containers as bags that become larger, not boxes with a fixed size.

The player object has a separate carrying limit on its _Inventory_ tab. See [Taking and dropping objects](/howto/objects/taking-and-dropping#inventory-limits).

## Parts of an object

Sometimes an object has a part that the player must use, such as a button on a machine or a handle on a suitcase. If the object never moves, the part can be a scenery object in the same room. If the player can carry the object, put the part in it. Then make the object a container that the player can reach into but not put things in:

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

Quest Viva does not list the button, so put it in the machine's description. The player can now PUSH BUTTON when the machine is on the floor or in the player's hands. The machine gives these responses:

- TAKE BUTTON gives "You can't take it.".
- OPEN MACHINE and CLOSE MACHINE give "You can't open it." and "You can't close it.".
- PUT something IN or ON the machine gives your message.

The button is not in room descriptions or in TAKE ALL. But while the player carries the machine, the button shows below it in the _Inventory_ pane. INVENTORY also says "a machine (with a button)". This is why you change the contents prefix.

Do not use a surface for this. When the player carries a surface, it lists its scenery children ("a machine (on which there is a button)"). A surface also lets the player put things on the machine.

The machine's `isopen` attribute lets the player reach the button. The player can reach the children of all objects whose `isopen` is true. So an object that is not a container also works, if it has an `isopen` attribute set to true on the _Attributes_ tab. PUT then gives the standard "You can't do that.", and you do not need a script.

## Scripts on a container

### A trapped chest

"After opening the object" runs after the chest opens. In this example, the trap works only the first time. It also works only if the player has not disarmed it:

```quest
firsttime {
  if (not GetBoolean(this, "disarmed")) {
    msg ("As you open the chest, there is a sudden explosion! It was trapped.")
    DecreaseHealth (20)
  }
}
```

`this` is the object that has the script. `DecreaseHealth` needs the "Health" game feature.

### A fussy container

Quest Viva gives the object that the player adds to "Script to run when trying to add an object" in a variable `object`. The script then has full control. It must move the object and show a message, or refuse. This chest accepts only clothing:

```quest
if (DoesInherit(object, "wearable")) {
  MoveObject (object, this)
  msg ("You put " + object.article + " in the chest.")
}
else {
  msg ("You can't put " + object.article + " in the chest; it only likes clothing!")
}
```

`object.article` gives "it". For an object that is set as plural on its _Setup_ tab, it gives "them". So the message is correct for a pair of trousers, and you do not have to write two messages.

If you only want a better message than "Done.", the script needs only the `MoveObject` and `msg` lines, with no test.

The two scripts in the visual editor:

![](/images/containerfussy.png)

### Counting what goes in

The same script can check how full the container is. This script ends the game when the chest holds three things:

```quest
MoveObject (object, this)
msg ("You put " + object.article + " in the chest.")
if (ListCount(GetAllChildObjects(this)) > 2) {
  msg ("Congratulations, you filled the chest, and completed your quest.")
  finish
}
```

`GetAllChildObjects` also counts the objects in containers in the chest. So the player can put three coins in a bag, then put the bag in the chest, and the game still ends. The script tests for "more than two", not "exactly three". Always write tests like this, because the player can get a number that you do not expect.

## See also

- [Doors, locks and keys](/howto/rooms/doors) - locking a container, keys, and openable objects
- [Taking and dropping objects](/howto/objects/taking-and-dropping) - the _Inventory_ tab and the player's own carrying limit
- [Objects and rooms](/howto/rooms/objects-and-rooms) - the _Objects_ tab, and what "children" means
