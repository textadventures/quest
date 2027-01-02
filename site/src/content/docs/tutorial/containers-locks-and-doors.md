---
title: Containers, locks and doors
sidebar:
  order: 12
---

Our kitchen has flour, eggs and sugar lying about on the floor, which is not how most kitchens work. In this section we'll put them in a cupboard the player has to open, and then use the same machinery to lock the back door and give the player a key to find.

## Making a container

Create an object called "cupboard" in the kitchen, with a description like "A chipboard cupboard above the worktop."

Containers are a feature, like Switchable was, so go to the cupboard's _Features_ tab and tick "Container: object is a container or surface, or can be opened and closed". A _Container_ tab appears.

On the _Container_ tab, "Container type" starts at "Not a container". Change it to **Closed container** - a container the player can open and close, which starts closed. The rest of the tab appears once you've chosen.

![](/images/TutorialCupboard.png)

There's one more setting worth having. Open the _Advanced_ section at the bottom of the tab and tick "List children when object is looked at or opened". Without it, the player is told what's inside in brackets after the cupboard's name; with it, they get a sentence of its own when they open it, which reads much better.

![](/images/TutorialListChildren.png)

## Putting things in it

The flour, eggs and sugar already exist, so we just need to move them:

1. In the tree, click the "⋯" button next to "flour".
2. Choose "Move to…".
3. Pick "cupboard".

Do the same for the eggs and the sugar.

Play the game and go to the kitchen. The three objects have gone - `LOOK AT FLOUR` gets "I can't see that". Open the cupboard, and there they are:

```
> open cupboard
You open it.
It contains some flour, some eggs and some sugar.
```

(If yours says "a flour, an eggs and a sugar", set each object's prefix to "some": untick "Use default prefix and suffix" on the _Setup_ tab, and type `some` in the prefix box. We looked at prefixes back when we created Bob.)

A **Closed container** is only one of the choices on that tab. A **Surface** is a table or a shelf - things sit on it in plain view, and it can't be opened or closed. A **Limited container** is a bag that only holds so much. And **Openable/Closable** is for something that opens and closes but never holds anything, like a door - we'll use that one in the next section. [Containers and surfaces](/howto/objects/containers) covers all of them, and everything else on the tab.

## A locked exit

Now for a way out of the house, into a garden. This time we'll make the room and the exit to it in one go, on the map:

1. Click the kitchen on the map.
2. Click the **+** below it, for south.
3. Leave "A new room" chosen, and type `garden`.
4. Leave "Also create the return exit" ticked.
5. Click "Create exit".

The garden appears on the map below the kitchen, and in the tree, with an exit north back to the kitchen. The map selects the garden for you, ready to carry on from there. (If you've hidden the map, the kitchen's _Exits_ tab does the same job: click "South" and choose "A new room".)

Select the garden and give it a description, like "Fresh air at last. The grass needs cutting, but it is a beautiful afternoon."

Now lock it:

1. Select that new south exit in the tree.
2. On its _Exit_ tab, tick **Locked**.
3. In "Print message when locked", type "The back door is locked."

A locked exit still shows up in the room description and on the compass - the player can see there's a way south - but they can't use it:

```
> south
The back door is locked.
```

![](/images/TutorialLockedExit.png)

The exit also needs a **name**, so that a script can refer to it later. Exits don't normally have one, and the editor reminds you when you tick "Locked". Type `garden exit` into the Name box.

## A key to unlock it

Add an object called "brass key" inside the cupboard, and tick "Object can be taken" on its _Inventory_ tab. Now the player has a reason to open the cupboard.

The key needs something to unlock. Quest Viva's built-in key handling works on objects rather than exits, so add an object called "back door" to the kitchen, and tick "Scenery" on its _Setup_ tab so that it isn't listed separately in the room description - we've already mentioned the back door in the kitchen's description.

1. Go to the back door's _Verbs_ tab.
2. Click "Add" and type "unlock".
3. Set its **Behaviour** to "Run a script".
4. Switch the script to Code view, and type:

```quest
if (Got(brass key)) {
  msg ("You unlock the back door with the brass key.")
  UnlockExit (garden exit)
}
else {
  msg ("It is locked, and you do not have the key.")
}
```

`Got` is true if the player is carrying the object. `UnlockExit` unlocks an exit by name - which is why the exit needed one. (There's a matching `LockExit` if you ever want to lock it again.)

Play the game through and check the whole sequence works:

```
> south
The back door is locked.

> unlock door
It is locked, and you do not have the key.

> north
...

> open cupboard
You open it.
It contains some flour, some eggs, some sugar and a brass key.

> take key
You pick it up.

> unlock door
You unlock the back door with the brass key.

> south
You are in a garden.
```

## Real doors

What we've built is the simplest thing that works: a locked way through, and something the player can unlock. The door itself isn't really there - the player can't open it, close it, or see it from the garden side.

If you want a door the player can open, close, lock and unlock from either side, make the door an "Openable/Closable" object with a key of its own, and have the exits on both sides check whether it's open. [Doors, locks and keys](/howto/rooms/doors) shows how, along with combination locks and other ways of blocking a way through.

## Exercise

The cupboard door is a little too easy to spot. Give the cupboard a lock as well. On its _Container_ tab, under "Locking":

1. Set "Lock type" to "Lockable".
2. Set "Number of keys to unlock container" to 1.
3. Choose an object for the key.
4. Tick "Locked".

Then hide that key somewhere - under the sofa cushions, perhaps, using what we learned about scenery objects and descriptions.

This time you don't need a script at all. `UNLOCK CUPBOARD` and `OPEN CUPBOARD` are handled for you, including telling the player when they haven't got the key.
