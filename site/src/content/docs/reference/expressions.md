---
title: Expressions and operators
description: Every operator you can use in an expression, how to write each type of value, and the order that Quest Viva works things out in
sidebar:
  order: 5
---

An expression is anything that gives a value, such as `3`, `player.health + 1` or `GetDisplayName(hat)`. You can use one wherever a script needs a value, and in the text processor's [`{=...}`](/howto/text/text-processor#showing-values).

This page lists everything that you can put in an expression. For an introduction, see [Writing code](/howto/scripting/writing-code#expressions-and-operators).

## Values

| Value | How to write it |
|---|---|
| Text | `"a bowler hat"`. Inside the quotes, write `\"` for a double quote, and `\\` for a backslash |
| Whole number | `12`, up to 2147483647. A number in hexadecimal starts with `0x`, so `0xFF` is 255 |
| Decimal number | `0.4` or `.4`. You can also write a power of ten after an `e`: `1.5e3` is 1500 |
| True or false | `true`, `false` |
| No value | `null` |
| An object or other element | Its name, with no quotes: `hat`, or `bowler hat` |
| An attribute | `hat.price`. You can use more than one dot: `game.pov.parent.name` |
| An item in a list or dictionary | `colours[0]`, `prices["apple"]` |
| The result of a function | `GetDisplayName(hat)` |
| Two or more values, to use with `in` | `("kitchen", "larder")` |

Use double quotes for text, not single quotes. Some expressions accept `'hat'`, but a script can misread text in single quotes. For example, it can put `___SPACE___` in place of a space.

## Arithmetic

| Operator | Does | Example |
|---|---|---|
| `+` | Adds two numbers | `2 + 3` is 5 |
| `-` | Subtracts, or changes the sign of a number | `2 - 3` is -1 |
| `*` | Multiplies | `2 * 3` is 6 |
| `/` | Divides. Two whole numbers give a whole number | `7 / 2` is 3, `7 / 2.0` is 3.5 |
| `%` | Gives the remainder after a division | `7 % 2` is 1 |
| `^` | Raises to a power, and gives a decimal number | `2 ^ 3` is 8 |

See [Maths](/howto/scripting/maths) for rounding, and for the difference between whole numbers and decimals.

## Text and lists

`+` joins text. If only one side is text, Quest Viva turns the other side into text first, so `"Score: " + 5` is "Score: 5". A list is the exception: `"Colours: " + colours` gives a list with one more item. To put a list in a message, use [Join](/reference/functions/string#join): `"Colours: " + Join(colours, ", ")`.

`+` also joins two lists, or adds an item to a list, and `-` removes an item. The result is a new list, so the original doesn't change. See [Lists](/howto/scripting/lists).

## Comparisons

| Operator | True when |
|---|---|
| `=` | The values are equal |
| `<>` | The values are not equal |
| `<` `>` | The first value is less than, or greater than, the second |
| `<=` `>=` | The same, or when they're equal |
| `in` | The second value contains the first |
| `not in` | The second value doesn't contain the first |

When you compare text, `=` treats capital letters as different, so `"Hat" = "hat"` is false. `<` and `>` compare text alphabetically.

What `in` looks for depends on the value on the right:

| On the right | `in` looks for | Example that is true |
|---|---|---|
| A list, or two or more values in brackets | An item | `"red" in ("red", "green")` |
| A dictionary | A key | `"apple" in prices` |
| Text | Part of the text, with the same capital letters | `"owl" in "bowler"` |

Brackets around a single value don't make a list, so `"hall" in ("small hall")` looks for part of the text, and is true. To compare with one value, use `=`.

## Combining conditions

| Operator | True when |
|---|---|
| `and` | Both conditions are true |
| `or` | At least one condition is true |
| `xor` | Exactly one condition is true |
| `not` | The condition after it is false |

Write these words in lower case. `and` and `or` stop as soon as they know the answer, so the second condition only runs when it's needed.

With whole numbers, these operators work on the binary digits instead. See [Bitwise operations](/howto/scripting/maths#bitwise-operations), which also covers `<<` and `>>`.

## Choosing between two values

Write a condition, then `?`, the value to use if the condition is true, `:`, and the value to use if it's false:

```quest
msg ("The lamp is " + (lamp.switchedon ? "on" : "off") + ".")
```

The [`if` function](/reference/functions/variables#if) makes the same choice, so you can use whichever you find easier to read:

```quest
msg ("The lamp is " + if (lamp.switchedon, "on", "off") + ".")
```

Both of them only work out the value that they need. That makes it safe to check for an attribute and use it in the same expression:

```quest
msg ("Hello, " + (HasString(game.pov, "enteredname") ? game.pov.enteredname : "Adventurer") + "!")
```

If the condition is an attribute that isn't set, you get the second value. In an [`if` script command](/reference/script-commands#if), an unset attribute is an error.

If the condition is a number, compare it with something, as in `(flags and 4) <> 0`. `? :` counts any number except 0 as true, but the `if` function counts every number as false.

`? :` needs brackets in two places:

- Put brackets around the whole choice when it's part of a longer expression, as in the examples above. Quest Viva works out everything else first, so without them the condition would be `"The lamp is " + lamp.switchedon`.
- Put brackets around a choice inside another choice. Without them, the expression is an error:

```quest
size = (n > 10 ? "big" : (n > 5 ? "medium" : "small"))
```

## Other ways to write an operator

If you know another programming language, you might be used to different symbols. These work too:

| Instead of | You can write |
|---|---|
| `=` | `==` |
| `<>` | `!=` |
| `and` | `&&` |
| `or` | `\|\|` |
| `not` | `!` |

They mean exactly the same. These pages use the forms on the left.

Don't use a single `&` or `|` to combine conditions. They give a number, not true or false, so an `if` with one of them stops with an error.

## The order of operators

Quest Viva works out the operators at the top of this table first. Operators in the same row go from left to right, except for `^`, which goes from right to left.

| Order | Operators |
|---|---|
| 1 | `.` `[ ]`, and calling a function |
| 2 | `^` |
| 3 | `-` in front of a number |
| 4 | `*` `/` `%` |
| 5 | `+` `-` |
| 6 | `<<` `>>` |
| 7 | `<` `>` `<=` `>=` `in` `not in` |
| 8 | `=` `<>` |
| 9 | `not` |
| 10 | `and` |
| 11 | `or` |
| 12 | `xor` |
| 13 | `? :` |

Use brackets to change the order: `2 + 3 * 4` is 14, and `(2 + 3) * 4` is 20. These cases can be surprising:

- `not` comes after a comparison, so `not x = 3` means `not (x = 3)`.
- `and` comes before `or`, so `a or b and c` means `a or (b and c)`.
- `^` comes before a minus sign, so `-2 ^ 2` is -4.

## See also

- [Values and types](/understanding/values-and-types) - what a value can be, and what an unset attribute does
- [Maths](/howto/scripting/maths) - arithmetic, rounding and bitwise operations
- [Functions](/reference/functions/) - every function that you can use in an expression
