---
title: Commands with two objects
description: Handle TIE CORD TO HOOK, BURN PAPER WITH MATCH and other actions that involve two objects
sidebar:
  order: 3
---

Some actions need two objects, such as `TIE CORD TO HOOK`, `CUT ROPE WITH KNIFE`, `IGNITE FIREWORK WITH MATCH` and `GET HOT COAL WITH TONGS`. There are three ways to handle them, and it's worth checking the first two before writing a command.

| You want | Use |
|---|---|
| USE X ON Y or GIVE X TO Y, for a few specific pairs | The object's _Use/Give_ tab - no code needed |
| Your own joining word ("with", "using") on one object | A [two-object verb](/howto/commands/verbs#two-object-verbs) |
| Your own wording, or objects in either order, or many pairs handled by one rule | A command |

## USE and GIVE

Quest Viva already understands `USE KNIFE ON DOOR` (or WITH instead of ON) and `GIVE SPOON TO MARY`. To set them up:

1. Select the object.
2. On its _Features_ tab, select "Use/Give".
3. Open the _Use/Give_ tab.

The tab is in sections. These are the ones you'll want most:

- **Use (other object) on this** - what happens when the player uses something on this object. Set **Action** to "Handle objects individually", and you get a list. Add an entry for each object, and write a script for each. "Use any other object on this" catches everything else.
- **Give (other object) to this** - the same, for when the player gives something to this object, which is usually a character.

There are matching "Use this on (other object)" and "Give this to (other object)" sections, marked as advanced, for when it's easier to put the response on the object being carried than on the target. Quest Viva tries the target's list first, then the carried object's.

Two more sections, **Use (on its own)** and **Give (on its own)**, handle plain `USE LAMP` and `GIVE SPOON`. Set **Action** to "Default behaviour". Then select "Display menu of objects this can be used on" (or "given to"), to have Quest Viva ask the player which object to use it on.

When nothing matches, the player gets "You can't use it that way." or "She does not want it."

The player must be carrying an object to give it to someone. If they aren't, they get "You are not carrying it." and your give scripts don't run. USE doesn't check this, so that the player can use things that are fixed in place.

## The command pattern

If USE and GIVE don't fit your action, add a command. The pattern needs two placeholders, and both must start with `object`:

```
tie #object1# to #object2#
```

Quest Viva matches each placeholder against the objects near the player, including any other names that you've given them on the _Object_ tab. So if "thread" is one of the cord's other names, `TIE THREAD TO HOOK` works too. To add other wordings, separate them with semicolons:

```
tie #object1# to #object2#; attach #object1# to #object2#; fasten #object1# to #object2#
```

That gets unwieldy if the joining word varies as well. Change the Pattern dropdown from "Command pattern" to "Regular expression", and you can write all the variations at once. See [Pattern matching](/howto/commands/regular-expressions).

You can use more than two objects (`#object3#` and so on), but a command that the player has to phrase that precisely is rarely worth having.

## Which object is which

In the script, each placeholder becomes a variable with the same name, holding the object that it matched. With `tie #object1# to #object2#`, `object1` is the thing that the player is tying, and `object2` is what they're tying it to. The names come from the pattern, not from the order of the player's words, so if your pattern also has an alternative in the other order, `#object1#` is still the thing being tied.

Quest Viva only matches objects that the player can see, so the script doesn't need to check that either object is there. What it does need to check is whether this pair of objects makes sense. The usual approach is to test each requirement in turn, and stop at the first one that fails:

```quest
if (not object1.parent = game.pov) {
  msg ("You are not holding " + GetDisplayAlias(object1) + ".")
}
else if (not object1 = cord) {
  msg ("You can't tie " + object1.article + " to anything.")
}
else if (not GetBoolean(object2, "attachable")) {
  msg ("You can't tie anything to " + object2.article + ".")
}
else {
  msg ("You tie the cord to the " + GetDisplayAlias(object2) + ".")
  cord.take = false
  cord.parent = game.pov.parent
  cord.attachedto = object2
}
```

Use `game.pov`, not `player`, so that the command still works if your game lets the player change character.

The third check is the one to copy. Instead of naming the hook, it tests an `attachable` attribute, so the player can tie the cord to any object that has it.

Add the attribute on each object's _Attributes_ tab, as a Boolean set to true. If an object doesn't have the attribute at all, `GetBoolean` just gives false.

The script stores `object2` in `cord.attachedto` to record what happened, which is what an UNTIE command needs:

```quest
if (not HasObject(object, "attachedto")) {
  msg (CapFirst(GetDisplayName(object)) + " " + Conjugate(object, "be") + "n't tied to anything.")
}
else {
  msg ("You untie the cord from the " + GetDisplayAlias(object.attachedto) + ".")
  object.attachedto = null
  object.take = true
  object.parent = game.pov
}
```

## When the player is vague

If two objects in the room match what the player typed, Quest Viva asks which one they mean before it runs the command. You don't need to do anything:

```
> tie ball to hook

Please choose which 'ball' you mean:
1: red ball
2: blue ball
```

If one of the words matches nothing, the command doesn't run. The player gets "I can't see that.", followed by the word that failed in brackets, so they know which of the two was the problem. To show a message in your game's own voice instead, set **Unresolved object text** on the _Command_ tab:

- **Text** - your own message. When the pattern has more than one placeholder, Quest Viva still adds the words that didn't match, in brackets.
- **Run a script** - the script gets `object`, the text that the player typed, as a string, and `key`, the placeholder that failed, such as `"object2"`.

```quest
msg ("You look around for " + object + ", but there's nothing like that here.")
```

The **Scope** box on the same tab changes where Quest Viva looks first for each placeholder, for example `object1=inventory|object2=notheld`. It's a preference, not a restriction: if nothing in that scope matches, Quest Viva still looks at everything that the player can see. See [Advanced scope](/howto/commands/scope).

## Filling in the second object yourself

Sometimes the player shouldn't have to name the second object at all. For example, `BURN PAPER` is reasonable if there's an obvious fire in the room:

1. Give the two-object command a **Name** on the _Command_ tab, for example `cmd_burn_with`.
2. Write a second command, with one object. It finds the missing object, and calls the first command's script:

```quest
fires = FilterByAttribute(ScopeReachable(), "fire", true)
if (ListCount(fires) = 0) {
  msg ("There is no fire here.")
}
else {
  params = NewDictionary()
  dictionary add (params, "object1", object)
  dictionary add (params, "object2", ObjectListItem(fires, 0))
  do (cmd_burn_with, "script", params)
}
```

The dictionary gives the other command's script the variables that it expects. All the checks and messages stay in one place, so `BURN PAPER` and `BURN PAPER IN FIREPLACE` always work in the same way. If there's more than one fire in the room, this script uses the first one. If that matters, show a [menu](/howto/scripting/asking-the-player#menus) instead.
