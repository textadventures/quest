---
title: Taking and dropping objects
sidebar:
  order: 10
---

Use an object's _Inventory_ tab to set these things:

- Whether the player can take the object.
- What Quest Viva tells the player when the player tries.
- What happens after that.

By default, the player cannot take a new object. Quest Viva tells the player that they cannot have it. To change this, select "Take". The other options on the tab then have an effect.

## Take

The "Take" option has two settings. It also has a checkbox that turns it on and off.

**Default behaviour** moves the object into the player's inventory and shows a message. If "Take message" is empty, the player sees the standard message for the language of your game ("You pick it up."). If you type a message, the player sees your text:

```
You wrestle the crowbar free from the rubble.
```

**Run a script** gives you full control. This is the important difference: when take is a script, Quest Viva does *not* move the object. If the player must hold the object after this, your script must move it:

```quest
if (player.hasgloves) {
  msg ("Protected by the gloves, you lift the shard of glass.")
  MoveObject (this, player)
}
else {
  msg ("It is far too sharp to pick up with bare hands.")
}
```

Use a script in these conditions:

- The take can fail, and the player must know why.
- The take must cause an event, such as a trap, a change in the room, or a reaction from a character.

### After taking the object

Sometimes the object must move as usual, and something else must also happen. For this, keep "Take" set to default behaviour. Then use the "After taking the object" script. It runs after Quest Viva shows the take message:

```quest
msg ("As you lift the idol, the floor begins to rumble.")
EnableTurnScript (templecollapse)
```

### Objects excluded from TAKE ALL

`TAKE ALL` takes all objects that the player can reach. You can exclude an object from `TAKE ALL`. For example, exclude an object that is very large, that belongs to a character, or that the player must take on purpose. To exclude an object:

1. Open the _Advanced_ section at the bottom of the tab.
2. Select "Object is excluded when entering TAKE ALL".

The player can still take the object by its name. It is only excluded from `ALL`. Scenery is always excluded, so you do not have to set this for scenery.

## Drop

Drop works in the same way as take. It has default behaviour with an optional message, or a script that must move the object.

There is one difference. Quest Viva gives a drop script a `destination` parameter. This is where the object goes. Usually, it is the player's current room, but it can be different (see [drop destinations](/howto/rooms/objects-and-rooms#the-room-tab)). Use `destination`, not `player.parent`:

```quest
MoveObject (this, destination)
msg ("You put the vase down very carefully.")
```

The "Run script after" script is the drop equivalent of "After taking the object". Quest Viva gives it a Boolean variable `successful`. It is true if the object moved:

```quest
if (successful) {
  msg ("The lamp goes out as it leaves your hand.")
  lamp.lightsource = false
}
```

## Scenery and taking

Sometimes the player takes an object that is [scenery](/howto/rooms/objects-and-rooms#the-setup-tab). If the take is successful, Quest Viva clears the scenery flag. An object that the player carries is not scenery. If it stays scenery, it does not show in the room description where the player drops it.

## Hiding carried objects

The `INVENTORY` command and the inventory pane show all objects that the player carries, including scenery. Some carried objects are not possessions, such as a full bladder or a sense of smell. To hide such an object:

1. Open the _Advanced_ section at the bottom of the tab.
2. Select **Hide from inventory**.

The object and its contents are not in the two lists. But the player still holds the object. Commands can refer to it, `Got` returns true for it, and `DROP` runs its drop script. If you clear **Visible**, the object is fully removed from the game. **Hide from inventory** does not do this.

## Price

When the "Money" game feature is on, a "Price" box appears on this tab. It holds the object's cost, for use in a shop. This box alone does not let the player buy the object. See [Setting up a shop](/howto/score/shop) for the other steps.

## Inventory limits

When the "Inventory limits" game feature is on, the player object's _Inventory_ tab has a section for limits. Also, every object has a "Volume" box.

There are two independent limits. You do not have to set either limit:

- **Maximum objects**: the number of things that the player can carry at one time. Set it to 0 for no limit.
- **Maximum volume of inventory**: the total volume that the player can carry. By default, objects have no volume, so give a volume to large objects.

The two limits count all objects that the player carries. This includes the contents of containers that the player carries. So a full rucksack does not let the player avoid a volume limit.

When a take would go over a limit, Quest Viva tells the player that the inventory is full. To change this message, use the "Too many objects message" and "Too much volume message" boxes below each limit.

Quest Viva checks the limits before the take. So the player never takes an object that does not fit, and the "after taking" script does not run.
