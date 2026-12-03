---
title: Commands with two objects
description: Handle TIE CORD TO HOOK, BURN PAPER WITH MATCH and other actions that involve two objects
sidebar:
  order: 3
---

Some actions need two objects, such as `TIE CORD TO HOOK`, `CUT ROPE WITH KNIFE`, `IGNITE FIREWORK WITH MATCH` and `GET HOT COAL WITH TONGS`. There are three ways to handle them. Before you write a command, look at the first two.

| You want | Use |
|---|---|
| USE X ON Y or GIVE X TO Y, for a few specific pairs | The object's _Use/Give_ tab - no code needed |
| Your own joining word ("with", "using") on one object | A [two-object verb](/howto/commands/verbs#two-object-verbs) |
| Your own wording, or objects in either order, or many pairs handled by one rule | A command |

## USE and GIVE

Quest Viva already understands `USE KNIFE ON DOOR`, or WITH in place of ON. It also understands `GIVE SPOON TO MARY`. To set them up:

1. Select the object.
2. On its _Features_ tab, select "Use/Give".
3. Open the _Use/Give_ tab.

The tab has sections. These are the most useful:

- **Use (other object) on this** - what happens when the player uses something on this object. Set **Action** to "Handle objects individually", and you get a list. Add an entry for each object, and write a script for each. "Use any other object on this" handles all other objects.
- **Give (other object) to this** - the same, for when the player gives something to this object. Usually this object is a character.

There are also "Use this on (other object)" and "Give this to (other object)" sections. These are advanced. Use them when it is easier to put the response on the object that the player carries, not on the target. Quest Viva tries the target's list first, and then the carried object's list.

Two more sections, **Use (on its own)** and **Give (on its own)**, handle only `USE LAMP` and `GIVE SPOON`. Set **Action** to "Default behaviour". Then select "Display menu of objects this can be used on" (or "given to"). Quest Viva then asks the player which object to use it on.

When nothing matches, the player gets "You can't use it that way." or "She does not want it."

## The command pattern

If USE and GIVE are not correct for your action, add a command. The pattern needs two placeholders, and both must start with `object`:

```
tie #object1# to #object2#
```

Quest Viva matches each placeholder with the objects near the player. This includes each object's other names on the _Object_ tab. So if "thread" is one of the cord's other names, `TIE THREAD TO HOOK` also works. To add other wordings, put semicolons between them:

```
tie #object1# to #object2#; attach #object1# to #object2#; fasten #object1# to #object2#
```

If the joining word also changes, this becomes too long. Then change the Pattern dropdown from "Command pattern" to "Regular expression". With a regular expression, you can write all of the wordings together. See [Pattern matching](/howto/commands/regular-expressions).

You can use more than two objects, with `#object3#` and more. But the player must type such a command very exactly, so it is not often useful.

## Which object is which

In the script, each placeholder becomes a variable with the same name. The variable holds the object that the placeholder matched. With `tie #object1# to #object2#`, `object1` is the thing that the player ties, and `object2` is the thing that they tie it to. The names come from the pattern, not from the order of the player's words. So if your pattern also has an alternative in the other order, `#object1#` is still the thing that the player ties.

Quest Viva matches only objects that the player can see. So the script does not have to check that each object is there. But it must check that this pair of objects is sensible. Usually the script tests each requirement in turn, and stops at the first one that fails:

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

Use `game.pov`, not `player`. Then the command still works if your game lets the player change character.

Copy the method of the third check. It does not name the hook. It tests an `attachable` attribute. So the player can tie the cord to each object that has this attribute.

Add the attribute on each object's _Attributes_ tab, as a Boolean set to true. If an object does not have the attribute, `GetBoolean` gives false. It does not fail.

The script keeps `object2` in `cord.attachedto`, to record what happened. An UNTIE command needs this:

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

If two objects in the room match the player's text, Quest Viva asks which one the player means, before it runs the command. You do not have to do anything:

```
> tie ball to hook

Please choose which 'ball' you mean:
1: red ball
2: blue ball
```

If one of the words matches nothing, the command does not run. The player gets "I can't see that.", and the word that failed, in brackets. So the player knows which of the two words was the problem. To show a message in your game's own style, set **Unresolved object text** on the _Command_ tab:

- **Text** - your own message. When the pattern has more than one placeholder, Quest Viva still adds the words that did not match, in brackets.
- **Run a script** - the script gets `object`, the text that the player typed, as a string. It also gets `key`, the placeholder that failed, such as `"object2"`.

```quest
msg ("You look around for " + object + ", but there's nothing like that here.")
```

The **Scope** box on the same tab changes where Quest Viva looks first for each placeholder, for example `object1=inventory|object2=notheld`. It is a preference, not a limit. If nothing in that scope matches, Quest Viva also looks at everything that the player can see. See [Advanced scope](/howto/commands/scope).

## Filling in the second object yourself

Sometimes the player must not have to name the second object. For example, `BURN PAPER` is sensible if there is an obvious fire in the room:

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

The dictionary gives the other command's script the variables that it needs. All the checks and all the messages are in one place. So `BURN PAPER` and `BURN PAPER IN FIREPLACE` always work in the same way. If there is more than one fire in the room, this script uses the first one. If this is a problem, show a [menu](/howto/scripting/asking-the-player#menus).
