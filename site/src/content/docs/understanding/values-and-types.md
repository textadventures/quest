---
title: Values and types
description: The types a value can have, how to test for them, what an unset attribute does, and how to convert between types
---

Every value in a Quest Viva game has a type. Most of the time you don't have to think about it: you set `hat.price` to 12, and it's an integer. It starts to matter when a condition is never true, when a calculation stops with an error, or when you want to know whether an attribute has been set at all.

This page covers which types there are, how to find out what type a value is, what happens when you read an attribute that isn't set, and how to convert between types.

## The types

| Type | `TypeOf` gives | Example |
|---|---|---|
| Text | `string` | `"a bowler hat"` |
| Whole number | `int` | `12` |
| Number with a fractional part | `double` | `0.4` |
| True or false | `boolean` | `true` |
| An object, room, exit or any other element | `object` | `hat` |
| A list | `stringlist`, `objectlist`, `list` | `Split("a;b", ";")` |
| A dictionary | `stringdictionary`, `objectdictionary`, `scriptdictionary`, `dictionary` | `NewStringDictionary()` |
| A block of script | `script` | `hat.take => { ... }` |
| No value | `null` | `null` |

These are the same types that you choose from when you add an attribute on the _Attributes_ tab. See also [Lists](/howto/scripting/lists), [Dictionaries](/howto/scripting/dictionaries) and, for the difference between `int` and `double`, [Maths](/howto/scripting/maths).

## Finding out what type a value is

`TypeOf` takes either a value, or an object and an attribute name, and returns one of the names in the table above as a string:

```quest
msg (TypeOf(hat.price))         // int
msg (TypeOf(hat, "price"))      // int
msg (TypeOf(hat, "take"))       // boolean
```

The form with two arguments is safer, because it also works when the attribute isn't set: it returns `"null"` instead of failing.

```quest
if (TypeOf(obj, "description") = "script") {
  do (obj, "description")
}
else {
  msg (obj.description)
}
```

## Unset attributes

An attribute that was never set doesn't exist, and reading it gives you `null`. What happens next depends on what you do with it:

```quest
msg ("Price: " + hat.nosuchattribute)
```

This prints `Price: `, because adding null to a string adds nothing. But this:

```quest
msg ("Price: " + (hat.nosuchattribute + 1))
```

stops with `'hat.nosuchattribute' is null (it has not been set) and cannot be used in this calculation`. And this:

```quest
if (hat.nosuchattribute) {
```

stops with `'hat.nosuchattribute' is null (it has not been set) and cannot be used as true or false`.

So the string example quietly does the wrong thing, and the other two stop the turn. The fix is the same for all three: don't read an attribute unless you're sure that it's set.

### Testing whether an attribute is set

`HasAttribute` tells you if an attribute is set:

```quest
if (HasAttribute(hat, "price")) {
  msg ("It costs " + hat.price + " gold.")
}
```

`and` and `or` stop as soon as they know the answer, so `if (HasAttribute(hat, "price") and hat.price > 10)` is safe: the second part never runs when the first part is false.

There are also functions for particular types: `HasString`, `HasInt`, `HasDouble`, `HasBoolean`, `HasObject` and `HasScript`. They're true only when the attribute exists *and* has that type. For an integer `price`, `HasAttribute(hat, "price")` is true, but `HasString(hat, "price")` is false.

`HasAttribute` counts attributes that the object gets from its [types](/customise/object-types) as well as its own. To find out whether this particular object has its own copy, use `GetAttributeNames(obj, false)`, which lists only an object's own attributes. `GetAttributeNames(obj, true)` includes inherited ones.

### Reading with a default

The `Get` functions read an attribute, and if it isn't set, they give a sensible default instead of failing, which is usually what you want:

| Function | When the attribute is not set |
|---|---|
| `GetString(obj, "name")` | An empty string |
| `GetInt(obj, "name")` | `0` |
| `GetDouble(obj, "name")` | `0` |
| `GetBoolean(obj, "name")` | `false` |
| `GetAttribute(obj, "name")` | `null` |

These make counters and flags easy to write, without any setup:

```quest
game.beetlescaught = GetInt(game, "beetlescaught") + 1
if (GetBoolean(npc, "hasbeenbribed")) {
  msg ("He nods you through.")
}
```

The catch is that these functions are strict about type, and a value of the wrong type looks exactly like an unset attribute. If `hat.weight` is the double `0.4`, then `GetInt(hat, "weight")` returns `0`, because it doesn't convert the value. If a `Get` function keeps returning zero, check the attribute's type on the _Attributes_ tab before anything else.

It's worth using `GetBoolean` to read a flag, instead of reading the attribute directly. A flag that you've never ticked in the editor, or set in a script, isn't stored as `false`. It just isn't there, and `GetBoolean` turns that into the `false` that you expect.

## Setting an attribute to null

Assigning `null` doesn't store an empty value. It removes the attribute:

```quest
hat.colour = "red"
msg (HasAttribute(hat, "colour"))   // True
hat.colour = null
msg (HasAttribute(hat, "colour"))   // False
```

That's the only way to remove an attribute, and it's very useful. If an object's type gives a value, removing the object's own copy makes the type's value show again:

```quest
// bob is of type "male", which sets gender to "he"
msg (bob.gender)        // he
bob.gender = "she"
msg (bob.gender)        // she
bob.gender = null
msg (bob.gender)        // he
```

The same trick works for scripts. Give a cursed object its own `take` script while the curse is on it, and set that attribute to `null` when the curse lifts. The object then behaves like any other object that the player can take, with no special case in your code.

`HasAttribute(bob, "gender")` is still `True` after you set it to `null`, because the type still gives one.

## Comparing with null

You can compare anything with `null`, including an attribute that was never set:

```quest
if (hat.colour = null) {
  msg ("No colour set.")
}
```

Any value that *is* set isn't equal to `null`, whatever its type.

`=` compares different number types as numbers, so `3 = 3.0` is `true`, while `Equal` compares the type first, so `Equal(3, 3.0)` is `false`. Use `=` for ordinary comparisons, and `Equal` when you don't know the types of the two values, because it never gives an error.

Passing `null` to a function that expects an object is a different matter, and fails straight away:

```quest
obj = null
msg (HasString(obj, "name"))
```

gives `Value cannot be null. (Parameter 'obj')`.

## Converting between types

| Function | Does |
|---|---|
| `ToString(value)` | Converts any value to a string |
| `ToInt(value)` | Converts a string or double to an integer, and removes everything after the decimal point. An integer doesn't change |
| `ToDouble(value)` | Converts a string or integer to a double |
| `cast(value, "int")` | Converts a double or string to an integer, and removes everything after the decimal point |
| `cast(value, "double")` | Converts an integer or string to a double |
| `IsInt(value)` | Tells you if a value is a whole number: an int, or a string that is a whole number |
| `IsDouble(value)` | Tells you if `ToDouble` accepts a value |
| `IsNumeric(string)` | Tells you if a string is a number |

`ToInt(4.9)` gives `4`, but `ToInt("4.9")` is an error: a number gets converted, but text has to be a whole number already. `IsInt(4.9)` is false, because 4.9 isn't a whole number, even though `ToInt` accepts it.

Always check what the player typed before you convert it:

```quest
msg ("How many do you want?")
answer = GetInput()
if (IsInt(answer)) {
  game.order = ToInt(answer)
}
else {
  msg ("That isn't a number.")
}
```

`ToString` on an object gives `Object: hat`, which you don't want the player to see. Use `GetDisplayName` or `GetDisplayAlias` instead.

## See also

- [Writing code](/howto/scripting/writing-code) - expressions, operators and the common mistakes
- [Attribute functions](/reference/functions/attributes) - the full `Get`/`Has`/`Set` reference
- [Maths](/howto/scripting/maths) - rounding, and choosing between `int` and `double`
- [Using inherited types](/customise/object-types) - where an attribute's fallback value comes from
- [The Debugger](/howto/testing/debugging) - see what every attribute actually holds while the game runs
