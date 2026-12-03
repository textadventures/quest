---
title: Hard-coded functions and library functions
sidebar:
  order: 28
---

There are two types of Quest Viva functions: hard-coded functions and library functions. Usually, when you make a text adventure, you see no difference. But sometimes the difference is important.

### Library Functions

Most Quest Viva functions are written in Quest Viva's own script language. These library functions are the same as functions that you make yourself. The only difference is that someone already wrote them for you.

To see their code:

1. Click the tree view options button above the tree.
2. Select **Show Library Elements**.

The library's functions show in grey in the tree. You can override these functions, and replace the library version with your own version. See [Overriding a built-in function](/howto/scripting/functions#overriding-a-built-in-function).

### Hard-coded Functions

There are also some dozens of hard-coded functions. These are written in a programming language called C#, and are part of the engine itself. Script commands are also written in C#. So technically, hard-coded functions are more like script commands than like library functions.

Hard-coded functions are not in `.aslx` files. They do not show in the tree when you show library elements. Quest Viva functions are usually strict about the number of parameters. But some hard-coded functions have optional parameters. Others are also strict, but give different error messages when the number of parameters is wrong.

You cannot override a hard-coded function. The editor lets you add a function with the same name. But an expression that uses the name, such as `x = GetBoolean(...)`, still calls the hard-coded function, not yours. **Check game** warns you about this.
