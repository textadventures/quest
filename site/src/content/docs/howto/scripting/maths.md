---
title: Maths
description: Arithmetic, whole numbers and decimals, rounding, the if function, the in operator and other maths functions
---

Most games only need to add and subtract, for example for a score, a health bar or a number of coins. This page tells you about these, and about the other maths that Quest Viva can do.

## Whole numbers and decimals

Quest Viva has two types of number. Whole numbers (`int`) are numbers such as 3 or -250. Decimals (`double`) are numbers such as 2.5. Use whole numbers when you can:

- When you divide a whole number by a whole number, the result is a whole number, and Quest Viva ignores the remainder. So `7 / 2` is 3. If one of the numbers is a decimal, the result is a decimal: `7 / 2.0` is 3.5.
- Decimals are not exact. `0.1 + 0.2` gives 0.30000000000000004. `Cos(pi / 2)` gives 6.123233995736766E-17, not 0. This is near enough for a calculation, but it does not look correct when you print it.

For money, keep the amount in pennies (or cents) as a whole number. Change it to money only when you print it. `DisplayMoney` does this with the format in `game.moneyformat`:

```quest
game.moneyformat = "£!1.2!"
msg ("That will be " + DisplayMoney(299) + ", please.")
```

This prints "That will be £2.99, please." You can do the same for other quantities. For example, to keep a temperature to a tenth of a degree, keep it in tenths. Then print it with `DisplayNumber (temperature, "1.1")`, which shows 215 as 21.5. For the format, see [DisplayMoney](/reference/functions/string#displaymoney).

## Arithmetic

You can use `+`, `-`, `*` and `/`. You can also use `%` for the remainder after a division, and `^` for a power:

```quest
msg ("13 mod 3 is " + (13 % 3))
msg ("2 to the 3 is " + (2^3))
```

This prints "13 mod 3 is 1" and "2 to the 3 is 8". Use `%` to find if one number divides exactly into a different number. For example, `n % 2 = 0` is true when `n` is even.

## Rounding

There are four functions that round a decimal:

| Value | `Floor` | `Ceiling` | `Round` | `Truncate` |
|---|---|---|---|---|
| 3.14 | 3 | 4 | 3 | 3 |
| 3.6 | 3 | 4 | 4 | 3 |
| -3.14 | -4 | -3 | -3 | -3 |
| -3.6 | -4 | -3 | -4 | -3 |

- `Floor` always rounds down.
- `Ceiling` always rounds up.
- `Round` goes to the nearest whole number. When a number is exactly halfway, `Round` goes to the nearest even number. So `Round(2.5)` is 2, and `Round(3.5)` is 4.
- `Truncate` removes the decimal part.

`Round` can also round to a number of decimal places:

```quest
msg ("The ship is " + Round(distance, 2) + " km away.")
```

When `distance` is 12.345678, this prints "The ship is 12.35 km away."

All four functions give a decimal, also when there is no decimal part. `Round(4.56)` is 5, but it is the decimal 5. To change it to a whole number, use `cast`. Do not put quotes around `int`:

```quest
whole = cast(Round(4.56), int)
```

## Minimum and maximum

`Min` gives the smaller of two numbers, and `Max` gives the larger. Use them to keep a value between limits:

```quest
player.health = Min(player.health + 20, 100)
```

This adds 20 to the player's health, but the health never goes above 100.

## Choosing a value with if

You can also use `if` as a function. It takes a condition and two values. If the condition is true, it gives the first value. If the condition is false, it gives the second value:

```quest
msg ("The lamp is " + if (lamp.switchedon, "on", "off") + ".")
```

This does the same as this script:

```quest
if (lamp.switchedon) {
  s = "on"
}
else {
  s = "off"
}
msg ("The lamp is " + s + ".")
```

## Checking a list with in

`in` is true if the value on the left is in the list on the right:

```quest
colours = Split("red;green;blue", ";")
msg ("green" in colours)
msg ("pink" in colours)
```

This prints "True" and then "False". You do not have to make a list first. You can put the values in brackets:

```quest
if (game.pov.parent.name in ("kitchen", "larder", "scullery")) {
  msg ("You can smell baking.")
}
```

## Getting items from lists and dictionaries

To get an item from a list or a dictionary, you can use square brackets. The first item in a list is at position 0:

```quest
colours = Split("red;green;blue", ";")
msg (colours[1])
```

This prints "green". `colours[1]` does the same as `ListItem(colours, 1)`. `prices["apple"]` does the same as `DictionaryItem(prices, "apple")`.

## Other functions

Quest Viva has these other maths functions. It also has the constants `e` and `pi`.

| Function | Gives |
|---|---|
| `Abs(-2)` | The value without its sign: 2 |
| `Sign(-2)` | -1 for a negative number, 1 for a positive number, 0 for zero |
| `Sqrt(2)` | The square root: 1.4142135623730951 |
| `Pow(2, 3)` | 2 to the power of 3: 8 |
| `Exp(7)` | `e` to the power of 7 |
| `Log(7)`, `Log10(7)` | The natural logarithm, and the logarithm to base 10 |
| `Sin`, `Cos`, `Tan`, `Asin`, `Acos`, `Atan`, `Sinh`, `Cosh`, `Tanh` | Trigonometry |

The trigonometry functions use radians, not degrees. To use degrees, first multiply by `pi / 180`:

```quest
msg (Sin(30 * pi / 180))
```

This prints 0.49999999999999994. As you saw above, decimals are not exact.

Do not use `e` or `pi` as the names of local variables. If you set them, Quest Viva ignores this and gives no error. They keep their values of 2.718... and 3.141....

## Bitwise operations

`and`, `or` and `xor` also work on whole numbers. They compare the numbers one binary digit at a time. `<<` moves the digits to the left, and `>>` moves them to the right:

```quest
msg (20 and 4)
msg (20 or 4)
msg (20 xor 4)
msg (3 << 3)
msg (24 >> 3)
```

These print 4, 20, 16, 24 and 3. In binary, 20 is 10100 and 4 is 100:

- `and` keeps the digits that are in both numbers. The result is 100, which is 4.
- `or` keeps the digits that are in one or both numbers. The result is 10100, which is 20.
- `xor` keeps the digits that are in only one of the numbers. The result is 10000, which is 16.

A move to the left by 3 multiplies by 8. A move to the right by 3 divides by 8.
