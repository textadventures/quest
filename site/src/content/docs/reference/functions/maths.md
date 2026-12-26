---
title: "Mathematical functions"
sidebar:
  order: 15
---

Most games don't need these functions. Quest Viva has them because it's built on the .NET framework, which has them, and they're listed here for completeness, without further documentation. For examples, see [Maths](/howto/scripting/maths).

Quest Viva has `e` and `pi` as built-in constants.

These functions take one floating point number, and give a floating point number. The trigonometric functions use radians, not degrees.

* Abs
* Acos
* Acosh
* Asin
* Asinh
* Atan
* Atanh
* Cbrt
* Cos
* Cosh
* Exp
* Log
* Log10
* Log2
* Sin
* Sinh
* Sqrt
* Tan
* Tanh

These functions take a floating point number and give a whole number, but as a floating point value. So `TypeOf(Floor(2.9))` is `double`, not `int`. If you need an `int`, use `ToInt(Floor(2.9))`. See [Values and types](/understanding/values-and-types).

* Ceiling
* Floor
* Round
* Truncate

When a number is exactly halfway, `Round` goes to the nearest even number. So `Round(2.5)` is 2, and `Round(3.5)` is 4.

This function takes a floating point number and gives an `int`:

* Sign

These two functions take two parameters. The parameters can be floating point numbers or integers, and the result has the same type.

* Max
* Min

These functions take two floating point numbers, and give a floating point number:

* Atan2(y, x)
* Log(number, base)
* Pow(number, power)

This function takes a number, a minimum and a maximum. It gives the number, or the nearest limit if the number is outside them:

* Clamp

If your game has its own function called Acosh, Asinh, Atanh, Cbrt, Clamp or Log2, Quest Viva calls that one. You can't replace the other functions on this page.
