---
title: Using neutral language
description: Write command responses that read correctly whatever object the player chose - singular, plural or a named character
---

When you write a command, you often do not know which object the player will use it on. For example, you have an ATTACK command with this pattern:

```
attack #object#;strike #object#;hit #object#
```

The command's script gets the object in a variable called `object`, but it can be any object. The response must be correct when the player types ATTACK ZOMBIE, ATTACK CROWD or ATTACK MARY. If all three show "You attack it. It looks angry.", the player will not be impressed.

Quest Viva has attributes and functions for this. This page uses them in an [expression](/howto/scripting/writing-code#expressions-and-operators). In the editor, add a "Print a message" script, and change its dropdown from "message" to "expression".

You can also use these functions in the text processor, with `{=...}`. In a command's script, the text processor's `this` is the command's object. For example, `{=GetDefiniteName(this)}` gives "the crowd". Quest Viva's own templates use this method. See [The text processor](/howto/text/text-processor).

## Set up your objects

The functions below need each object to have the correct type. On the object's _Setup_ tab, set the "Type" dropdown. For this example, set Mary to "Female character (named)", and the crowd to "Inanimate objects (plural)". The zombie can keep the default type, "Inanimate object".

The type sets three attributes. You can see them below "Advanced" on the same tab:

| Attribute | Zombie | Crowd | Mary |
|---|---|---|---|
| `gender` ("Gender") | it | they | she |
| `article` ("Article") | it | them | her |
| `possessive` ("Possessive") | its | their | her |

So this script:

```quest
msg ("You attack " + object.article + "; " + object.gender + " looks angry.")
```

shows "You attack them; they looks angry." for the crowd. This is almost correct, but the verb is wrong. The [Conjugation](#conjugation) section shows how to correct it.

## Names

To refer to an object by its name, do not use `object.name`. Use one of these functions. They all use the object's alias if it has one, and its name if it does not:

- `GetDisplayAlias` gives only the alias.
- `GetDisplayName` adds the prefix. By default, this is "a" or "an", or nothing for a named character. If you set the object's "Prefix", it uses that.
- `GetDefiniteName` adds "the", but not for named characters.

Here are four objects. For the shoes, "Use default prefix and suffix" is clear, and their "Prefix" is "some". Zoë's name is `zoe`, which your scripts use. Her alias is "Zoë", which the player sees.

| | teapot | shoes | Mary | zoe |
|---|---|---|---|---|
| Type | Inanimate object | Inanimate objects (plural) | Female character (named) | Female character (named) |
| Alias | | | | Zoë |
| `GetDisplayAlias` | teapot | shoes | Mary | Zoë |
| `GetDisplayName` | a teapot | some shoes | Mary | Zoë |
| `GetDefiniteName` | the teapot | the shoes | Mary | Zoë |

Now use these for the crowd and Mary:

```quest
msg ("You can see " + GetDisplayName(object) + ".")
msg ("You attack " + GetDefiniteName(object) + ". " + object.gender + " look angry.")
```

For the crowd, this shows:

```
You can see a crowd.
You attack the crowd. they look angry.
```

For Mary, it shows:

```
You can see Mary.
You attack Mary. she look angry.
```

## Capitalisation

The second sentence must start with a capital letter. `CapFirst` changes the first letter of a string to a capital letter:

```quest
msg ("You attack " + GetDefiniteName(object) + ". " + CapFirst(object.gender) + " look angry.")
```

This gives "They look angry." for the crowd, but it still gives "She look angry." for Mary.

## Conjugation

The verb must agree with the object. `Conjugate` takes the object that does the action and the verb, and gives the correct form. It gives "look" for the crowd, and "looks" for Mary and the zombie. For the verb "to be", use "be", which gives "is" or "are".

```quest
msg ("You attack " + GetDefiniteName(object) + ". " + CapFirst(object.gender) + " " + Conjugate(object, "look") + " angry.")
```

```
You attack the crowd. They look angry.
You attack Mary. She looks angry.
You attack the zombie. It looks angry.
```

Sentences that start with the object doing something are very common. So `WriteVerb` does all of this in one step. It takes the object's `gender`, changes its first letter to a capital, and adds the conjugated verb. This gives the same result as the last example:

```quest
msg ("You attack " + GetDefiniteName(object) + ". " + WriteVerb(object, "look") + " angry.")
```

Here are all of them together:

```quest
msg (WriteVerb(object, "be") + " not amused. " + CapFirst(object.possessive) + " face says it all.")
```

This shows "It is not amused. Its face says it all." for the zombie, and "She is not amused. Her face says it all." for Mary.

Quest Viva's own messages use this method. For example, `WriteVerb(game.pov, "can't")` gives "You can't". To change these messages, see [Changing the game's messages](/howto/text/messages).
