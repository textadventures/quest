---
title: "Mathematical functions"
sidebar:
  order: 15
---

Most games do not need these functions. Quest Viva has them because the .NET framework, which Quest Viva uses, has them. They are here so that the list is complete. There is no more documentation for them. For examples, see [Maths](/howto/scripting/maths).

Quest Viva has `e` and `pi` as built-in constants.

These functions take one floating point number, and give a floating point number. The trigonometric functions use radians, not degrees.

* Abs
* Acos
* Asin
* Atan
* Cos
* Exp
* Log
* Log10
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
