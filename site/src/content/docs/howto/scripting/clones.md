---
title: Clones
description: Copy an object at runtime to make many of the same thing, and refer to the copies afterwards
sidebar:
  order: 8
---

A clone is a copy of an object that your game makes while it runs. For example, make one goblin in the editor. Then you can put 12 goblins into the game, and you do not have to make 12 goblins. Or the player buys a copy of a cake. Then the original cake stays in the stockroom, so the baker always has more.

The object that you copy is the *prototype*. Put prototypes in a place that the player cannot go to. Usually, this is a room called `offstage`, with no exits that go to it. Then the player never sees the original.

| You want | Use |
|---|---|
| A copy, which you put somewhere yourself | `CloneObject(prototype)` |
| A copy in a specific room or container | `CloneObjectAndMove(prototype, parent)` |
| A copy in the room that the player is in | `CloneObjectAndMoveHere(prototype)` |
| A copy that runs its initialisation script | `CloneObjectAndInitialise(prototype)` |

All of them give the new clone. So you can set it up immediately:

```quest
newgoblin = CloneObjectAndMoveHere(goblin)
newgoblin.look = "This goblin has a wooden leg."
```

In the editor, these are "Clone object" and "Clone object and move", in the Objects category. To use the clone after this, use "Set a variable or attribute", and select the function there. Then the clone goes into a variable, and you can use it in the rest of the script.

## Names and aliases

Each object in a game has a different name. So a clone cannot have the same name as its prototype. Quest Viva gives it the prototype's name with a number at the end, such as `goblin1` or `goblin2`. You cannot select the name.

`CloneObject` and the functions like it then set two attributes:

- `alias` is set to the prototype's name, if the prototype does not have an alias. The player sees the alias. So all clones of `goblin` show as "goblin".
- `prototype` is the object that Quest Viva copied. When you clone a clone, `prototype` is still the original prototype, not the clone that you copied.

There is also a `Clone` function, which does not set these attributes. Use `CloneObject`.

When all the clones have the same alias, this is difficult for the player. When there are three goblins and the player types X GOBLIN, the game asks "Please choose which 'goblin' you mean". Then it shows a list of three entries that look the same. So give each clone its own alias when you make it. To make each alias different, pick an adjective from a list, and remove it from the list:

```quest
z = CloneObjectAndMove(goblin, room)
adjective = PickOneString(goblin.adjectives)
list remove (goblin.adjectives, adjective)
z.alias = adjective + " goblin"
```

This gives you "a fat goblin", "a tall goblin" and so on. Put more adjectives in the list than the number of goblins that you will ever have.

## Cloning something with contents

When you clone an object, Quest Viva also clones each object in it, at all levels. Each copy gets its own `alias` and `prototype` in the same way. For example, clone a chest with a coin in it. You get a new chest with a new coin in it, and the original chest keeps its own coin.

## Writing scripts that work on clones

A clone gets copies of the prototype's verbs and scripts. Be careful with a script that uses the prototype's name. Then each clone does the action on the original:

```quest
// Wrong - always reports the prototype's health
msg ("The goblin has " + goblin.health + " hit points.")
```

Use `this`. In a script on an object, `this` is the object that the script is on. This is the clone, not the prototype:

```quest
msg ("The goblin has " + this.health + " hit points.")
```

This is also true for verbs, and for attribute change scripts.

`this` also works in text that goes through the [text processor](/howto/text/text-processor). So a usual text description can use it:

```quest
The goblin has {this.health} hit points, and looks {this.mood}.
```

In text, `this` is the object in the command that the player typed. This is the correct object when the player looks at the clone, takes it, or does something else to it. In other places, such as text from a turn script, first set `game.text_processor_this` to the clone. [Descriptions that don't change](/howto/scripting/randomness#descriptions-that-dont-change) shows how.

Each clone can have a different description that does not change after that. To do this, use `ProcessText` when you make the clone, and keep the result:

```quest
z = CloneObjectAndMoveHere(goblin)
z.look = ProcessText("This goblin has a {random:red:green:yellow} tunic.")
```

## Finding a clone again

You put the clone in a local variable. The variable stays only until the end of the script. The clone stays in the game, but your scripts have nothing called `goblin1`. There are three ways to find the clone again.

**From a command.** A command with `#object#` in its pattern gives you a local variable called `object`. This is the clone that the player typed. A verb's script gets `this`. Usually, this is all that you need:

```quest
object.health = object.health - 5
```

**With `GetClone`.** This gives the first clone of a prototype that is directly in a parent that you give. If there is no clone, it gives `null`. If you do not give a parent, it looks in the player:

```quest
key = GetClone(rusty key, game.pov.parent)
if (not key = null) {
  msg ("A rusty key is lying here.")
}
```

**With a filter on `prototype`.** This gives all the clones, not only the first:

```quest
goblins = FilterByAttribute(ScopeVisible(), "prototype", goblin)
msg ("There are " + ListCount(goblins) + " goblins here.")
```

The first argument can be `ScopeVisible`, `ScopeReachable`, `ScopeInventory` or `GetDirectChildren(room)`. See [Using lists](/howto/scripting/lists#filtering). To test one object, check the attribute directly. Use `HasObject`, because objects that are not clones do not have the attribute:

```quest
if (HasObject(object, "prototype") and object.prototype = stick) {
  msg ("That's one of your sticks.")
}
```

`GetClone` and a `prototype` filter never find the prototype itself, because it has no `prototype` attribute.

This command needs four sticks, and uses them. Remember that the first position in a list is 0:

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

`RemoveObject` only moves an object out of the game world. The object still exists, and each saved game after that still has it. Some games make many clones, and never remove them. Examples are a shop that the player goes to 100 times, or a place where new monsters always come. These games get very many of these objects.

`destroy` removes the object completely. It takes the object's *name*, not the object. It also destroys all the objects in it:

```quest
destroy (object.name)
```

Destroy a clone only when you are sure that the player cannot get to it again. The player can possibly come back to something, such as a dead monster that they can still search. For this, it is safer to use `RemoveObject`, or to leave the object where it is.

## See also

- [Monsters](/howto/rpg/combat#monsters) - clones used for a whole population of enemies, with health, attacks and loot
- [Shops that never run out](/howto/score/shop#variation-shops-that-never-run-out) - selling clones from a stockroom
- [Randomness](/howto/scripting/randomness#descriptions-that-dont-change) - giving each clone its own fixed description
- [Object functions](/reference/functions/objects) - the full reference
