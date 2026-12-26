---
title: "Functions for variables"
sidebar:
  order: 2
---

Functions that check or change the values of variables (and can be used on attributes too).

## cast
```quest
cast (value, type name)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Converts **value** to the named type and returns it. The type name can be quoted or bare - `cast(x, "int")` and `cast(x, int)` both work - and the useful ones are `int`, `double`, `string` and `boolean`.

```quest
cast (4.9, "int")
-> 4
cast (7, "double")
-> 7 (as a double)
```

Converting to `int` **truncates** towards zero rather than rounding, so `cast(4.9, "int")` is 4 and `cast(-4.9, "int")` is -4.

To turn a double into an integer, [ToInt](#toint) does the same thing and is easier to find - see [Values and types](/understanding/values-and-types#converting-between-types).

`cast` is neither a library function nor one of the hard-coded functions. The expression evaluator handles it itself, which is why it isn't in the editor's function list. It's there so that expressions from older versions of Quest keep working.

## Equal
```quest
Equal (value, value)
```

Returns a [boolean](/reference/attributes/types#boolean) - **true** if the two values are the same, **false** otherwise.

The equals sign is usually easier, but `Equal` first compares the types, and only compares the values if the types match. The equals sign can convert one value to the type of the other, so `3 = "3"` is true, but `Equal(3, "3")` is false.

This means you can test an attribute that might have a different type, or might be missing, in one step. Instead of this:

```quest
if (HasInt(object, "status")) {
  if (object.status = 1) {
    msg("This has been done.")
  }
  else {
    msg ("Not done yet.")
  }
}
else {
  msg ("Not done yet.")
}
```

You can do:

```quest
if (Equal(object.status, 1)) {
  msg("This has been done.")
}
else {
  msg ("Not done yet.")
}
```

## if
```quest
if (boolean condition, value if true, value if false)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns one of two values depending on the condition. This is the expression form - for the [if](/reference/script-commands#if) script command, which runs one of two *scripts*, see the script commands page.

```quest
msg ("The lamp is " + if (lamp.switchedon, "on", "off") + ".")
```

Only the branch that is taken is evaluated, so the other one is safe to write even if it would fail.

The condition has to be true or false. If it's a number, compare it with something, as in `if (n <> 0, "some", "none")`, because a number on its own always gives the second value.

You can also write this as `lamp.switchedon ? "on" : "off"`. See [Choosing between two values](/reference/expressions#choosing-between-two-values).

Like [cast](#cast), the expression evaluator handles it itself, so it isn't in the editor's function list.

## IsDefined
```quest
IsDefined (string variable name)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [boolean](/reference/attributes/types#boolean) indicating whether the specified variable name is defined in the current scope.

## IsDouble
```quest
IsDouble (value)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [boolean](/reference/attributes/types#boolean) that tells you if [ToDouble](#todouble) accepts **value**. It is true for an int, a double, or a string that is a number. It is false for all other values.

## IsInt
```quest
IsInt (value)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [boolean](/reference/attributes/types#boolean) that tells you if **value** is a whole number. It is true for an int, or a string that is an integer. It is false for all other values, including a double, even a whole one such as `5.0`.

When it returns true, [ToInt](#toint) accepts the same value. (`ToInt` also takes a double, and removes the part after the point. But `IsInt(4.9)` is false.)

Because it takes any value, it can check a variable that might hold either a number or a string, such as one set from what the player typed:

```quest
if (IsInt(count)) {
  game.count = ToInt(count)
}
```

To ask what type a value is, rather than whether it will convert, use [TypeOf](#typeof): `TypeOf(count) = "int"`.

## ToDouble
```quest
ToDouble (value)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [double](/reference/attributes/types#double) - converts a string, int or double to a double.

Note: It is an error if a string is not a number. Use [IsDouble](#isdouble) to check first.

See also [HasDouble](/reference/functions/attributes#hasdouble) and [GetDouble](/reference/functions/attributes#getdouble)

## ToInt
```quest
ToInt (value)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an [int](/reference/attributes/types#int) - converts a string or a double to an integer. Given an int, it returns it unchanged.

A double is **truncated** towards zero rather than rounded, the same as [cast](#cast): `ToInt(4.9)` is 4 and `ToInt(-4.9)` is -4. This is how to get an int from [Floor, Ceiling, Round or Truncate](/reference/functions/maths), which return a whole number but as a `double`:

```quest
game.groups = ToInt(Floor(game.total / 3))
```

To round to the nearest whole number instead, use `ToInt(Round(x))`. A double too big to fit in an int is an error.

Note: It is an error if a string is not an integer. A string with a decimal point, such as `"4.9"`, is an error too. Use [IsInt](#isint) to check first.

See also [GetInt](/reference/functions/attributes#getint) and [HasInt](/reference/functions/attributes#hasint)

## ToString
```quest
ToString (anything)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string). It is most useful for an integer or a double. It also converts an object, script, list or dictionary. Then the string starts with the type, for example "Object: player" or "List: one; two; three;". A string gives the same string.

See also [GetString](/reference/functions/attributes#getstring) and [HasString](/reference/functions/attributes#hasstring)

## TypeOf
```quest
TypeOf (object, string attribute name)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) representing the name of the type of the specified object's attribute.

```quest
TypeOf (value)
```

Returns a [string](/reference/attributes/types#string) representing the name of the type of the specified value.

See [Attribute Types](/reference/attributes/types/) for a list of strings that may be returned.

