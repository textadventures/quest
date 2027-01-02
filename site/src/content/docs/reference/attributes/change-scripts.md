---
title: Change script
sidebar:
  order: 4
---

A change script is a script linked to an attribute. The script runs each time the attribute changes. Use one when an attribute can change in many different situations, and you want the same thing to happen in all of them.

A good example is an RPG-style game, where you want to check the player's hit points to see if they're dead. The hit points might change when the player is attacked, drinks a poison or sets off a trap, but you only need one change script to check whether the player is still alive.

Quest Viva has some change scripts built in already. When the player's parent attribute changes, a change script calls the OnEnterRoom function, so the function runs every time, without authors having to call it whenever the player moves. This change script is on all objects, because any object can be the player.

You can make change scripts for attributes on any object, not only the player.

For example, make an attribute called "hits" on the player object:

1. On the player object's _Attributes_ tab, type `hits` in the **Add attribute...** box below the list.
2. Click **Add**.
3. Set the type to **Integer**.
4. Click **Add Change Script**.

Quest Viva adds a new attribute, "changedhits".

Now make the script display the new hit points:
```quest
if (player.hits > 0) {
  msg ("Hits points now " + player.hits)
}
else {
  msg("You are dead!")
  finish
}
```

Quest Viva knows that an attribute is a change script if it's a script and its name starts with "changed". These are just ordinary scripts, and you can run them in the usual way:
```quest
do (player, "changedhits")
```


## Notes

### Lists

Changing the contents of a list doesn't run a change script, because Quest Viva sees it as the same list. For example, with an attribute called "listofstuff":
```quest
// This will not trigger a change script
list add (player.listofstuff, "item")
// These will
player.listofstuff = NewStringList()
player.listofstuff = Split("first item,item", ",")
```

### Ordering

The change script runs when the attribute changes, so be careful where you make the change in your code. In the hit points example, this is wrong:
```quest
player.hitpoints = player.hitpoints - 20
msg("You drink the liquid... and realise it was poison!")
```
If it kills the player, they'll see this:

```
You are dead!
You drink the liquid... and realise it was poison!
```

You need to adjust the hit points _after_ the message.


### Change inside change

Be careful when you change an attribute in its own change script. It's fine as long as the value settles. The capping
example below sets `this.purity` in the change script for `purity`, and the script runs one more time and then stops,
because the second time the value doesn't change. A script that always changes the value to something different
will loop forever.


### The "parent" attribute

You might want a change script for the "parent" attribute, which says where an object is, but you'll find that the object already has one. To change it, click **Make editable copy**.

Add your code to the end of the existing code. Do not delete the existing code. It moves the player when the object is the player, and it sets `hasbeenmoved` for all objects.


### The oldvalue variable

A special variable, "oldvalue", has the previous value of the attribute. For example, the change script on the "parent" attribute uses it:
```quest
if (game.pov = this) {
  if (IsDefined("oldvalue")) {
    OnEnterRoom (oldvalue)
  }
  else {
    OnEnterRoom (null)
  }
  if (game.gridmap) {
    MergePOVCoordinates
  }
}
this.hasbeenmoved = true
```
The first line means that the code in the block only runs if this object is the current player (point of view), which is usually the "player" object. If it is, then the player has moved. The script checks whether oldvalue exists, since there's no old value the first time the attribute is set. If it does exist, the script passes it to OnEnterRoom, which can then run the leaving script for the old room.


## When to use change scripts

Here are two examples.

### Capping an attribute with a change script

You'll often want to keep an attribute within a range, and a change script is a good way to do that. For example, purity is a percentage, so it must be from 0 to 100.

1. Go to the _Attributes_ tab, and select the `purity` attribute.
2. Click **Add Change Script**.
3. Paste in this code:
```quest
if (this.purity < 0) {
  this.purity = 0
}
if (this.purity > 100) {
  this.purity = 100
}
```

Now, whenever purity changes, this script runs and keeps it in range.


### Having an event fire when...

Sometimes you want something to happen when an attribute reaches a certain value. The classic example is that the player dies when their hits reach zero.

```quest
this.hits = 35
this.changedhits => {
  if (this.hits <= 0) {
    msg("You are dead!")
    finish
  }
}
```

Test whether the `hits` attribute is zero _or less_, because the player should also be dead if their hits are -5.

You can do the same for monsters, so that they die when they run out of hits, editing the script as needed.
