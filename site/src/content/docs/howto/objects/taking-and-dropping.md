---
title: Taking and dropping objects
sidebar:
  order: 10
---

Use an object's _Inventory_ tab to set:

- Whether the player can take the object.
- What Quest Viva tells them when they try.
- What happens after that.

By default, the player can't take a new object at all: Quest Viva tells them they can't have it. Select "Take" to change that, and the rest of the tab's options start to matter.

## Take

The "Take" option has two settings. It also has a checkbox that turns it on and off.

**Default behaviour** moves the object into the player's inventory and shows a message. If you leave "Take message" empty, the player sees the standard message for your game's language ("You pick it up."), and if you type something, they see your text instead:

```
You wrestle the crowbar free from the rubble.
```

**Run a script** hands the whole thing over to you. This is the important difference: when take is a script, Quest Viva does *not* move the object. If the player should end up holding it, your script has to move it:

```quest
if (player.hasgloves) {
  msg ("Protected by the gloves, you lift the shard of glass.")
  MoveObject (this, player)
}
else {
  msg ("It is far too sharp to pick up with bare hands.")
}
```

A script is the right choice when:

- Taking the object can fail for a reason that the player should be told about.
- Taking it should set something off, such as a trap, a change in the room, or a reaction from a character.

### After taking the object

If you want the object to move as usual *and* something extra to happen, leave "Take" on default behaviour and use the "After taking the object" script instead. It runs after Quest Viva shows the take message:

```quest
msg ("As you lift the idol, the floor begins to rumble.")
EnableTurnScript (templecollapse)
```

### Objects excluded from TAKE ALL

`TAKE ALL` takes everything that the player can reach. You might want to leave something out of that, such as something enormous, something that belongs to a character, or something that the player should have to take on purpose. To exclude an object:

1. Open the _Advanced_ section at the bottom of the tab.
2. Select "Object is excluded when entering TAKE ALL".

The player can still take the object by name, as it's only excluded from `ALL`. Scenery is always excluded, so you don't need to set this for scenery.

## Drop

Drop works in the same way as take: there's default behaviour with an optional message, or a script that has to move the object itself.

There's one difference. Quest Viva gives a drop script a `destination` parameter, which is where the object is meant to go. That's usually the player's current room, but it can be somewhere else (see [drop destinations](/howto/rooms/objects-and-rooms#the-room-tab)), so use `destination`, not `player.parent`:

```quest
MoveObject (this, destination)
msg ("You put the vase down very carefully.")
```

The "Run script after" script is the drop equivalent of "After taking the object". Quest Viva gives it a Boolean variable, `successful`, which is true if the object moved:

```quest
if (successful) {
  msg ("The lamp goes out as it leaves your hand.")
  lamp.lightsource = false
}
```

## Scenery and taking

If the player takes an object that's marked as [scenery](/howto/rooms/objects-and-rooms#the-setup-tab), and the take succeeds, Quest Viva clears the scenery flag for you. Something that the player is carrying isn't scenery any more, and if it stayed scenery, it wouldn't show in the room description wherever they later dropped it.

## Hiding carried objects

The `INVENTORY` command and the inventory pane show everything that the player is carrying, including scenery. Some things that they carry shouldn't count as possessions, such as a full bladder or a sense of smell. To hide one:

1. Open the _Advanced_ section at the bottom of the tab.
2. Select **Hide from inventory**.

The object, and anything inside it, is left out of both lists, but the player is still holding it: commands can refer to it, `Got` returns true for it, and `DROP` runs its drop script. That's different from clearing **Visible**, which takes the object out of the game altogether.

## Price

When the "Money" game feature is on, a "Price" box appears on this tab. It holds the object's cost, for use in a shop. Setting it doesn't by itself make the object something the player can buy: see [Setting up a shop](/howto/score/shop) for the rest.

## Inventory limits

When the "Inventory limits" game feature is on, the player object's _Inventory_ tab has a section for limits, and every object has a "Volume" box.

There are two independent limits, and you don't have to set either of them:

- **Maximum objects**: how many things the player can carry at once. Set it to 0 for no limit.
- **Maximum volume of inventory**: the total volume that the player can carry. By default, objects have no volume, so give one to anything bulky.

Both limits count everything that the player is carrying, including what's inside containers, so filling a rucksack doesn't get around a volume limit.

When a take would go over a limit, Quest Viva tells the player that the inventory is full. You can change this message with the "Too many objects message" and "Too much volume message" boxes below each limit.

Quest Viva checks the limits before the take happens, so the player never picks up something that doesn't fit, and the "after taking" script doesn't run.
