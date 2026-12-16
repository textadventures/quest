---
title: Values and types
description: The types a value can have, how to test for them, what an unset attribute does, and how to convert between types
---

Each value in a Quest Viva game has a type. Usually you do not need to think about it. You set `hat.price` to 12, and it is an integer. But types are important when a condition is never true, or when a calculation stops with an error. They are also important when you want to know if an attribute is set.

This page tells you which types there are, and how to find the type of a value. It also tells you what happens when you read an attribute that is not set, and how to convert between types.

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

These are the same types that you choose from when you add an attribute on the _Attributes_ tab. See also [Lists](/howto/scripting/lists) and [Dictionaries](/howto/scripting/dictionaries). For the difference between `int` and `double`, see [Maths](/howto/scripting/maths).

## Finding out what type a value is

`TypeOf` takes a value, or an object and an attribute name. It returns one of the names in the table above as a string:

```quest
msg (TypeOf(hat.price))         // int
msg (TypeOf(hat, "price"))      // int
msg (TypeOf(hat, "take"))       // boolean
```

The form with two arguments is safer. If the attribute is not set, it returns `"null"`, and does not fail.

```quest
if (TypeOf(obj, "description") = "script") {
  do (obj, "description")
}
else {
  msg (obj.description)
}
```

## Unset attributes

If an attribute was never set, it does not exist. When you read it, you get `null`. What happens next depends on what you do with it:

```quest
msg ("Price: " + hat.nosuchattribute)
```

This prints `Price: `, because when you add null to a string, it adds nothing. But this:

```quest
msg ("Price: " + (hat.nosuchattribute + 1))
```

stops with `'hat.nosuchattribute' is null (it has not been set) and cannot be used in this calculation`. And this:

```quest
if (hat.nosuchattribute) {
```

stops with `'hat.nosuchattribute' is null (it has not been set) and cannot be used as true or false`.

So the string example does the wrong thing with no error, and the other two stop the turn. The fix is the same for all three: make sure that an attribute is set before you read it.

### Testing whether an attribute is set

`HasAttribute` tells you if an attribute is set:

```quest
if (HasAttribute(hat, "price")) {
  msg ("It costs " + hat.price + " gold.")
}
```

`and` and `or` stop when they know the answer. So `if (HasAttribute(hat, "price") and hat.price > 10)` is safe, because the second part never runs when the first part is false.

There are also functions for each type: `HasString`, `HasInt`, `HasDouble`, `HasBoolean`, `HasObject` and `HasScript`. They are true only when the attribute exists *and* has that type. For an integer `price`, `HasAttribute(hat, "price")` is true, but `HasString(hat, "price")` is false.

`HasAttribute` includes attributes that the object gets from its [types](/customise/object-types), and also its own attributes. To find out if this object has its own copy, use `GetAttributeNames(obj, false)`. It lists only an object's own attributes. `GetAttributeNames(obj, true)` includes inherited attributes.

### Reading with a default

The `Get` functions read an attribute. If the attribute is not set, they give a default value and do not fail. Usually, this is what you want:

| Function | When the attribute is not set |
|---|---|
| `GetString(obj, "name")` | An empty string |
| `GetInt(obj, "name")` | `0` |
| `GetDouble(obj, "name")` | `0` |
| `GetBoolean(obj, "name")` | `false` |
| `GetAttribute(obj, "name")` | `null` |

With these, counters and flags are easy to write, and need no setup:

```quest
game.beetlescaught = GetInt(game, "beetlescaught") + 1
if (GetBoolean(npc, "hasbeenbribed")) {
  msg ("He nods you through.")
}
```

But these functions are strict about type, and a value of the wrong type looks the same as an unset attribute. If `hat.weight` is the double `0.4`, then `GetInt(hat, "weight")` returns `0`. It does not convert the value. If a `Get` function always returns zero, first check the attribute's type on the _Attributes_ tab.

Use `GetBoolean`, not a plain attribute, to read a flag. If you never ticked a flag in the editor, or never set it in a script, it is not stored as `false`. It is not there. `GetBoolean` changes this to the `false` that you expect.

## Setting an attribute to null

When you assign `null`, Quest Viva does not store an empty value. It removes the attribute:

```quest
hat.colour = "red"
msg (HasAttribute(hat, "colour"))   // True
hat.colour = null
msg (HasAttribute(hat, "colour"))   // False
```

This is the only way to remove an attribute, and it is very useful. If an object's type gives a value, removing the object's own copy shows the type's value again:

```quest
// bob is of type "male", which sets gender to "he"
msg (bob.gender)        // he
bob.gender = "she"
msg (bob.gender)        // she
bob.gender = null
msg (bob.gender)        // he
```

This also works for scripts. For example, give a cursed object its own `take` script while the curse is on it. When the curse ends, set that attribute to `null`. The object then works like each other object that the player can take, and your code needs no special case.

`HasAttribute(bob, "gender")` is still `True` after you set it to `null`, because the type still gives one.

## Comparing with null

You can compare any value with `null`, and also an attribute that was never set:

```quest
if (hat.colour = null) {
  msg ("No colour set.")
}
```

Each value that *is* set is not equal to `null`, whatever its type.

`=` compares different number types as numbers, so `3 = 3.0` is `true`. `Equal` compares the type first, so `Equal(3, 3.0)` is `false`. Use `=` for usual comparisons. Use `Equal` when you do not know the types of the two values, because it never gives an error.

But if you give `null` to a function that needs an object, it fails immediately:

```quest
obj = null
msg (HasString(obj, "name"))
```

gives `Value cannot be null. (Parameter 'obj')`.

## Converting between types

| Function | Does |
|---|---|
| `ToString(value)` | Converts any value to a string |
| `ToInt(value)` | Converts a string or double to an integer, and removes all after the decimal point. An integer does not change |
| `ToDouble(value)` | Converts a string or integer to a double |
| `cast(value, "int")` | Converts a double or string to an integer, and removes all after the decimal point |
| `cast(value, "double")` | Converts an integer or string to a double |
| `IsInt(value)` | Tells you if a value is a whole number: an int, or a string that is a whole number |
| `IsDouble(value)` | Tells you if `ToDouble` accepts a value |
| `IsNumeric(string)` | Tells you if a string is a number |

`ToInt(4.9)` gives `4`, but `ToInt("4.9")` is an error. `ToInt` converts a number, but text must be a whole number. `IsInt(4.9)` is false, because 4.9 is not a whole number, but `ToInt` accepts it.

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

`ToString` on an object gives `Object: hat`. Do not use this in text for the player. Use `GetDisplayName` or `GetDisplayAlias`.

## See also

- [Writing code](/howto/scripting/writing-code) - expressions, operators and the common mistakes
- [Attribute functions](/reference/functions/attributes) - the full `Get`/`Has`/`Set` reference
- [Maths](/howto/scripting/maths) - rounding, and choosing between `int` and `double`
- [Using inherited types](/customise/object-types) - where an attribute's fallback value comes from
- [The Debugger](/howto/testing/debugging) - see what every attribute actually holds while the game runs
