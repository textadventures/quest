---
title: Clones
description: Copy an object at runtime to make many of the same thing, and refer to the copies afterwards
sidebar:
  order: 8
---

A clone is a copy of an object that your game makes while it runs. Make one goblin in the editor, and you can put a dozen into the game without making a dozen goblins. Or sell the player a copy of a cake, and the original stays in the stockroom, so the baker never runs out.

The object that you copy is called the *prototype*. Keep your prototypes somewhere that the player can never go, so they never meet the original. The usual place is a room called `offstage`, with no exits leading to it.

| You want | Use |
|---|---|
| A copy, which you put somewhere yourself | `CloneObject(prototype)` |
| A copy in a specific room or container | `CloneObjectAndMove(prototype, parent)` |
| A copy in the room that the player is in | `CloneObjectAndMoveHere(prototype)` |
| A copy that runs its initialisation script | `CloneObjectAndInitialise(prototype)` |

All of them return the new clone, so you can set it up straight away:

```quest
newgoblin = CloneObjectAndMoveHere(goblin)
newgoblin.look = "This goblin has a wooden leg."
```

In the editor, these are "Clone object" and "Clone object and move", in the Objects category. If you want to do something else with the clone, use "Set a variable or attribute" instead, and choose the function there. That puts the clone in a variable, which you can use in the rest of the script.

## Names and aliases

Every object in a game has a unique name, so a clone can't have the same name as its prototype. Quest Viva gives it the prototype's name with a number on the end, such as `goblin1` or `goblin2`. You can't choose the name yourself.

`CloneObject` and the functions like it then set two attributes:

- `alias` is set to the prototype's name, if the prototype doesn't already have an alias. The alias is what the player sees, so all clones of `goblin` show as "goblin".
- `prototype` is the object that was cloned. If you clone a clone, this is still the original prototype, not the clone that you copied.

There's also a `Clone` function, which doesn't set either of these. Use `CloneObject` instead.

Clones that all have the same alias are awkward for the player. If there are three goblins and the player types `X GOBLIN`, the game asks "Please choose which 'goblin' you mean", and lists three entries that look exactly the same. So give each clone its own alias when you make it. One way to keep them all different is to pick an adjective from a list, and remove it from the list once it's used:

```quest
z = CloneObjectAndMove(goblin, room)
adjective = PickOneString(goblin.adjectives)
list remove (goblin.adjectives, adjective)
z.alias = adjective + " goblin"
```

This gives you "a fat goblin", "a tall goblin" and so on. Put more adjectives in the list than you'll ever have goblins.

## Cloning something with contents

When you clone an object, you also clone everything inside it, at every level. Each copy gets its own `alias` and `prototype` in the same way. So if you clone a chest with a coin in it, you get a new chest with a new coin, and the original chest keeps its own.

## Writing scripts that work on clones

A clone gets copies of the prototype's verbs and scripts. Be careful here: if a script uses the prototype's name, every clone will act on the original instead of itself:

```quest
// Wrong - always reports the prototype's health
msg ("The goblin has " + goblin.health + " hit points.")
```

Use `this` instead. In an object's script, `this` is the object that the script is running on, which is the clone, not the prototype:

```quest
msg ("The goblin has " + this.health + " hit points.")
```

The same goes for verbs, and for attribute change scripts.

`this` also works in text that goes through the [text processor](/howto/text/text-processor), so an ordinary text description can use it:

```quest
The goblin has {this.health} hit points, and looks {this.mood}.
```

In text, `this` is the object in the command that the player just typed. That's the one you want when the player looks at the clone, takes it, or does something else to it. If you need it anywhere else, such as in text from a turn script, set `game.text_processor_this` to the clone first. [Descriptions that don't change](/howto/scripting/randomness#descriptions-that-dont-change) shows how.

You might want a random description for each clone that then stays the same. To do that, use `ProcessText` when you make the clone, and store the result:

```quest
z = CloneObjectAndMoveHere(goblin)
z.look = ProcessText("This goblin has a {random:red:green:yellow} tunic.")
```

## Finding a clone again

The variable that you put the clone in is a local variable, so it only lasts until the end of the script. The clone is still in the game, but your other scripts have no name for it. There are three ways to find it again.

**From a command.** A command with `#object#` in its pattern gives you a local variable called `object`. This is the clone that the player meant. A verb's script gets `this`. Most of the time, that's all you need:

```quest
object.health = object.health - 5
```

**With `GetClone`.** This returns the first clone of a prototype that's directly inside the parent you give, or `null` if there isn't one. If you leave out the parent, it looks at what the player is carrying:

```quest
key = GetClone(rusty key, game.pov.parent)
if (not key = null) {
  msg ("A rusty key is lying here.")
}
```

**With a filter on `prototype`.** This gives you all the clones, not just the first:

```quest
goblins = FilterByAttribute(ScopeVisible(), "prototype", goblin)
msg ("There are " + ListCount(goblins) + " goblins here.")
```

The first argument can be `ScopeVisible`, `ScopeReachable`, `ScopeInventory` or `GetDirectChildren(room)`. See [Using lists](/howto/scripting/lists#filtering). To test a single object, check the attribute directly. Use `HasObject` first, because objects that aren't clones don't have the attribute at all:

```quest
if (HasObject(object, "prototype") and object.prototype = stick) {
  msg ("That's one of your sticks.")
}
```

`GetClone` and a `prototype` filter never find the prototype itself, because it doesn't have a `prototype` attribute.

Here's a command that needs four sticks, and uses them up. Remember that the first position in a list is 0:

```quest
sticks = FilterByAttribute(ScopeInventory(), "prototype", stick)
if (ListCount(sticks) < 4) {
  msg ("You need at least four sticks to do that.")
}
else {
  for (i, 0, 3) {
    destroy (ObjectListItem(sticks, i).name)
  }
  msg ("You lash four sticks together into a raft.")
}
```

## Getting rid of clones

`RemoveObject` only moves an object out of the game world. It still exists, and it's still in every saved game from then on. These objects can build up if your game keeps making clones and never destroys them, such as in a shop that the player visits a hundred times, or a place where new monsters keep appearing.

`destroy` removes the object completely. It takes the object's *name*, not the object itself, and it destroys everything inside the object too:

```quest
destroy (object.name)
```

Only destroy a clone when you're sure that the player can't get to it again. If they might come back to it, such as a dead monster that they could still search, it's safer to use `RemoveObject`, or to leave the object where it is.

## See also

- [Monsters](/howto/rpg/combat#monsters) - clones used for a whole population of enemies, with health, attacks and loot
- [Shops that never run out](/howto/score/shop#variation-shops-that-never-run-out) - selling clones from a stockroom
- [Randomness](/howto/scripting/randomness#descriptions-that-dont-change) - giving each clone its own fixed description
- [Object functions](/reference/functions/objects) - the full reference
