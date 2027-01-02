---
title: Using neutral language
description: Write command responses that read correctly whatever object the player chose - singular, plural or a named character
---

When you write a command, you often don't know which object the player will use it on. Say you have an ATTACK command with this pattern:

```
attack #object#;strike #object#;hit #object#
```

The command's script gets the object in a variable called `object`, but it could be anything. The response has to read properly whether the player typed ATTACK ZOMBIE, ATTACK CROWD or ATTACK MARY. If all three show "You attack it. It looks angry.", the player won't be impressed.

Quest Viva has attributes and functions for exactly this. This page uses them in an [expression](/howto/scripting/writing-code#expressions-and-operators). In the editor, add a "Print a message" script, and change its dropdown from "message" to "expression".

You can also use these functions in the text processor, with `{=...}`. In a command's script, the text processor's `this` is the command's object. For example, `{=GetDefiniteName(this)}` gives "the crowd". Quest Viva's own templates use this method. See [The text processor](/howto/text/text-processor).

## Set up your objects

The functions below rely on each object having the right type. On the object's _Setup_ tab, set the "Type" dropdown. For this example, set Mary to "Female character (named)", and the crowd to "Inanimate objects (plural)". The zombie can keep the default type, "Inanimate object".

The type sets three attributes, which you can see below "Advanced" on the same tab:

| Attribute | Zombie | Crowd | Mary |
|---|---|---|---|
| `gender` ("Gender") | it | they | she |
| `article` ("Article") | it | them | her |
| `possessive` ("Possessive") | its | their | her |

So this:

```quest
msg ("You attack " + object.article + "; " + object.gender + " looks angry.")
```

shows "You attack them; they looks angry." for the crowd. That's nearly right, but the verb needs fixing, which [Conjugation](#conjugation) covers below.

## Names

To refer to an object by name, use one of these functions rather than `object.name`. They all use the object's alias if it has one, and its name if it doesn't:

- `GetDisplayAlias` gives just the alias.
- `GetDisplayName` adds the prefix. By default, this is "a" or "an", or nothing for a named character. If you set the object's "Prefix", it uses that instead.
- `GetDefiniteName` adds "the", except for named characters.

Here are four objects. For the shoes, "Use default prefix and suffix" is clear, and their "Prefix" is "some". Zoë's name is `zoe`, which is what your scripts use, and her alias is "Zoë", which is what the player sees.

| | teapot | shoes | Mary | zoe |
|---|---|---|---|---|
| Type | Inanimate object | Inanimate objects (plural) | Female character (named) | Female character (named) |
| Alias | | | | Zoë |
| `GetDisplayAlias` | teapot | shoes | Mary | Zoë |
| `GetDisplayName` | a teapot | some shoes | Mary | Zoë |
| `GetDefiniteName` | the teapot | the shoes | Mary | Zoë |

So, back to the crowd and Mary:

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

The second sentence needs a capital letter. `CapFirst` capitalises the first letter of a string:

```quest
msg ("You attack " + GetDefiniteName(object) + ". " + CapFirst(object.gender) + " look angry.")
```

This gives "They look angry." for the crowd, but it still gives "She look angry." for Mary.

## Conjugation

The verb has to agree with the object. `Conjugate` takes the object doing the action and the verb, and gives the right form: "look" for the crowd, and "looks" for Mary and the zombie. For the verb "to be", use "be", which gives "is" or "are".

```quest
msg ("You attack " + GetDefiniteName(object) + ". " + CapFirst(object.gender) + " " + Conjugate(object, "look") + " angry.")
```

```
You attack the crowd. They look angry.
You attack Mary. She looks angry.
You attack the zombie. It looks angry.
```

Starting a sentence with the object doing something is so common that `WriteVerb` does it all in one go. It takes the object's `gender`, capitalises it, and adds the conjugated verb. This gives exactly the same result as the last example:

```quest
msg ("You attack " + GetDefiniteName(object) + ". " + WriteVerb(object, "look") + " angry.")
```

Putting it all together:

```quest
msg (WriteVerb(object, "be") + " not amused. " + CapFirst(object.possessive) + " face says it all.")
```

This shows "It is not amused. Its face says it all." for the zombie, and "She is not amused. Her face says it all." for Mary.

Quest Viva's own messages are written this way. For example, `WriteVerb(game.pov, "can't")` gives "You can't". To change them, see [Changing the game's messages](/howto/text/messages).
