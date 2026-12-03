---
title: Scope
description: Control which objects a command can find - backdrop scenery present in every room, commands that reach into another room, and objects the player can see but not touch
---

When the player types LOOK AT WALL, Quest Viva must find the object that "wall" means. The objects that it looks at are that command's **scope**. By default, this is everything that the player can see in their room, and everything that they carry. For anything else, the player gets "I can't see that."

Usually this default is correct. But sometimes it is not. For example:

- walls and a sky that must be in every room
- a barmaid behind a counter, which you made as a separate room
- spells that are in a spellbook
- things for sale in a shop's back room

| You want | Use |
|---|---|
| Objects present in every room - walls, floor, sky | The game's [Backdrop scope script](#objects-present-in-every-room) |
| One command to look somewhere else - CAST, BUY, PHONE | The command's [Scope field](#setting-the-scope-on-a-command) |
| A command to prefer what the player is holding, or what they are not | The command's Scope field: `inventory` or `notheld` |
| Scope that depends on the room, or on what has happened | A [`changecommandscope` script](#scope-that-changes-as-the-game-goes-on) |
| To ask, in a script of your own, what the player can see or touch | The [scope functions](#the-scope-functions) |

## Visible and reachable

Quest Viva asks two different questions. Can the player *see* an object? And can they *touch* it?

- An object is **visible** if nothing opaque is between it and the player. The contents of an open container are visible. The contents of a closed transparent container, such as a glass case, are also visible.
- An object is **reachable** if nothing closed is in the way. The contents of the glass case are visible, but they are not reachable until the player opens it.

If you set an object's `visible` attribute to false, it is not visible and not reachable. In a dark room, the player can see only themselves, the objects that they carry, and light sources.

Scenery does not change this. You can select **Scenery (do not display in room description)** on an object's _Setup_ tab. Then the room description and the Places and Objects pane do not show it. But it is still in scope. This is correct for a mural that the player can look at.

## What a command looks at by default

An `#object#` in a command pattern matches anything **visible**. An `#exit#` matches the exits that the player can use. A command does only this. When it matches an object, this does not mean that the player can touch it.

For example, a pearl is in a closed glass showcase. LOOK AT PEARL works. But a command that moves the pearl must check. The built-in commands do it like this, and your commands must too:

```quest
if (not ListContains(ScopeReachable(), object)) {
  msg (BlockingMessage(object, ""))
}
else {
  msg ("You polish the " + GetDisplayAlias(object) + ".")
}
```

`BlockingMessage` finds the thing that is in the way, and gives "The showcase is not open." If you set a `blockingmessage` on the showcase, it gives that text.

Some built-in commands make their scope smaller:

| Command | Scope |
|---|---|
| TAKE | `notheld` |
| DROP, WEAR, REMOVE | `inventory` |
| PUT X IN/ON Y | `object1=inventory\|object2=container` |
| TAKE X FROM Y | `object1=contents\|object2=container` |

All other commands, and all verbs, use the default.

## Setting the scope on a command

Select the command in the tree. Its _Command_ tab has a box called **Scope ("inventory", "notheld", room name or object attribute, Blank for everywhere)**. Verbs have the same box on their _Verb_ tab. It accepts one of these values:

| Value | What it matches |
|---|---|
| *(blank)* | Everything visible - the default |
| `inventory` | Everything the player is carrying |
| `notheld` or `room` | Everything visible that the player is not carrying, and not the player |
| `container` | The visible containers |
| `contents` | Everything inside a visible container |
| `world` | Every object in the game |
| `none` | Nothing, so that a `changecommandscope` script can supply the list |
| an object name | Everything inside that object, however deeply nested |
| an attribute name | See below |

Sometimes the text is not a keyword, and not the name of an object. Then Quest Viva looks for an attribute with that name on the player's room:

- If the attribute holds an object, it uses the contents of that object.
- If the attribute holds an object list, it uses the objects in the list.

If the room does not have the attribute, Quest Viva looks on the player. On the player, the attribute must be an object list.

You can use this for a list of spells:

1. Keep the spell objects in a room that the player never goes to.
2. Give the player an object list attribute called `knownspells`, with the spells that they learned.
3. Give a command with the pattern `cast #object#` the scope `knownspells`.

Now CAST FIREBALL works if the player knows fireball. CAST ICEBOLT gets "I can't see that." A shop works in the same way, with an attribute on the room. Give the shop an object attribute `stock` that points to the storeroom. Then set the BUY command's scope to `stock`.

To use more than one value, put semicolons between them. For example, `contents;storeroom` matches anything in a container that the player can see, and anything in the storeroom. The order is not important. For a command with more than one object, give each variable its own scope. Put a vertical bar between them:

```
object1=inventory|object2=notheld
```

### Scope is a preference, not a restriction

If nothing in the scope matches the player's text, Quest Viva tries again with everything visible. So `inventory` on WEAR means: "if the player holds a hat, use that hat, not the hat on the floor". It does not stop the player from wearing the hat on the floor. Even `none` uses everything visible in this way.

To refuse an object, test it in the command's script:

```quest
if (not ListContains(ScopeInventory(), object)) {
  msg ("You are not carrying that.")
}
```

Be careful with `world`. It is every object in the game. It ignores darkness, containers and the `visible` attribute. So a command with the scope `world` can match an object that you wanted to keep hidden.

## Objects present in every room

Some objects are in many rooms, such as walls, a floor, a ceiling, the sky, or a river that goes past several rooms. You do not want a copy of these in each room, but the player will still type LOOK AT WALLS. The game's backdrop scope script adds objects to each scope, wherever the player is.

1. On the game object's _Features_ tab, select **Show advanced scripts for the game object**.
2. Open the _Advanced Scripts_ tab.
3. Find the last box, **Backdrop scope script (add objects to the "items" object list variable)**.

Put the objects in a room that the player can never get to, for example `backdrops`. Make each one scenery on its _Setup_ tab. Then write:

```quest
foreach (obj, GetDirectChildren(backdrops)) {
  list add (items, obj)
}
```

There are three things to know:

- **Add to the list that you get.** `items = ListCombine(items, ...)` makes a new list, and then does not use it. So nothing happens, and there is no error to tell you.
- **A room description never shows backdrops**, because it looks only at the room's own children. But the Places and Objects pane shows them. So make them scenery, unless you want "sky" in the pane in every room.
- **This script runs several times each turn**, so keep it short.

To use different backdrops in different places, test `room`. This holds the room whose objects Quest Viva is finding:

```quest
list add (items, walls)
if (GetBoolean(room, "outdoors")) {
  list add (items, sky)
}
```

Use `room`, not `game.pov.parent`. Usually they are the same. But sometimes a script asks what is in a different room, for example with `ScopeVisibleForRoom`. Then `room` is that other room.

To add something only when a different object is there, test `items`. It already has each object in the room that the player can reach, except the objects that they carry:

```quest
if (ListContains (items, car)) {
  list add (items, car_door)
  list add (items, car_window)
}
```

Do not call a scope function, such as `ScopeReachable`, in this script. It does not work. This script runs because Quest Viva is finding the scope. So the scope function gives the objects without your backdrops.

## Scope that changes as the game goes on

Sometimes the Scope field cannot do what you need. For example, the scope depends on the player's room, or on what the player did. Then add a `changecommandscope` script. There is no control for it. So add it on the _Attributes_ tab of the command, the room or the game object:

1. Click **Add attribute...**.
2. Call it `changecommandscope`.
3. Set its type to **Script**.

The script runs after Quest Viva uses the Scope field, so it adds to that result. Quest Viva runs each of these scripts that it finds, in this order:

1. the command or verb itself
2. the player
3. the room that the player is in
4. each room that contains that room
5. the game object

In the script, you have these variables:

| Variable | Holds |
|---|---|
| `items` | The object list to add to |
| `command` | The command or verb being matched |
| `variable` | Which part of the pattern is being resolved - `object`, `object1`, `object2` |
| `objtype` | `object` or `exit` |
| `matched` | A dictionary of the object variables already resolved for this command |

For the barmaid behind the counter, use a room script. Put this on the bar:

```quest
foreach (obj, GetDirectChildren(behind_the_counter)) {
  list add (items, obj)
}
```

Now a command that the player types in the bar can find the barmaid. The same command in other places cannot.

Use `command` when only one command must find more objects. This script on the game object lets BUY see the storeroom from anywhere:

```quest
if (command.name = "cmd_buy") {
  foreach (obj, GetDirectChildren(storeroom)) {
    list add (items, obj)
  }
}
```

Use `variable` to give each object of a two-object command a different scope. Use `matched` when the second object depends on the first. For example, offer only the keys that fit the lock that the player already named.

## The scope functions

These functions give an object list of what the player can see or touch now. The list can be empty. Use them in your scripts. Do not search through the objects yourself.

The `...ForRoom` functions take a room. The other functions use the player's room. For all the details, see the [scope function reference](/reference/functions/scope).

**What the player can touch**

| Function | Returns |
|---|---|
| [`ScopeReachable`](/reference/functions/scope#scopereachable) | Everything reachable in the room, plus what the player is carrying, plus the player |
| [`ScopeReachableNotHeld`](/reference/functions/scope#scopereachablenotheld) | The same, without the player or anything they are carrying |
| [`ScopeReachableInventory`](/reference/functions/scope#scopereachableinventory) | Carried objects that are reachable - not what is inside a bag they have closed |
| [`ScopeReachableForRoom`](/reference/functions/scope#scopereachableforroom), [`ScopeReachableNotHeldForRoom`](/reference/functions/scope#scopereachablenotheldforroom) | As above, for a room you name |

**What the player can see**

| Function | Returns |
|---|---|
| [`ScopeVisible`](/reference/functions/scope#scopevisible) | Everything visible in the room, plus the inventory, plus the player |
| [`ScopeVisibleNotHeld`](/reference/functions/scope#scopevisiblenotheld) | Everything visible the player is not carrying - but still including the player object itself |
| [`ScopeVisibleNotHeldNotScenery`](/reference/functions/scope#scopevisiblenotheldnotscenery) | The same, minus scenery and minus the player - this is what the Places and Objects pane lists |
| [`ScopeInventory`](/reference/functions/scope#scopeinventory) | Everything visible that the player is carrying |
| [`ScopeVisibleNotReachable`](/reference/functions/scope#scopevisiblenotreachable) | Visible but out of reach - what is inside the glass case |
| [`ScopeVisibleLightsource`](/reference/functions/scope#scopevisiblelightsource) | Visible light sources of a given strength |
| [`ScopeVisibleForRoom`](/reference/functions/scope#scopevisibleforroom) and the other `...ForRoom` forms | As above, for a room you name |

**Exits, commands and everything else**

| Function | Returns |
|---|---|
| [`ScopeExits`](/reference/functions/scope#scopeexits) | Exits the player can use from here, locked or not |
| [`ScopeExitsForRoom`](/reference/functions/scope#scopeexitsforroom), [`ScopeUnlockedExitsForRoom`](/reference/functions/scope#scopeunlockedexitsforroom) | Exits of a room you name, all of them or only the unlocked ones |
| [`ScopeCommands`](/reference/functions/scope#scopecommands) | Global commands plus the ones local to this room |
| [`AllObjects`](/reference/functions/scope#allobjects), [`AllRooms`](/reference/functions/scope#allrooms), [`AllExits`](/reference/functions/scope#allexits), [`AllCommands`](/reference/functions/scope#allcommands), [`AllTurnScripts`](/reference/functions/scope#allturnscripts) | Everything of that kind in the game, present or not |
| [`GetDirectChildren`](/reference/functions/scope#getdirectchildren), [`GetAllChildObjects`](/reference/functions/scope#getallchildobjects) | What an object contains, one level down or all the way down |

## See also

- [Advanced game scripts](/howto/scripting/advanced-game-scripts) - the rest of the _Advanced Scripts_ tab
- [Containers and surfaces](/howto/objects/containers) - open, closed and transparent, and what that does to reach
- [Handling multiple items (and all)](/howto/commands/multiple-items) - what TAKE ALL picks up
