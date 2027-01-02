---
title: Functions
description: Write your own functions with parameters and return values, call them from scripts and expressions, and override the built-in ones
---

A function is a script with a name. Once you've written one, you can run it from anywhere in your game, such as a command, a verb, a room's entry script or another function. That saves you building the same script again in each place. This page shows you how to write your own functions, give them parameters and a return value, and replace the ones that come with Quest Viva.

Quest Viva already has lots of functions built in, listed in the [function reference](/reference/functions/). It also has [script commands](/reference/script-commands/), which look similar, but they're written in lower case (`msg`, `list add`, `firsttime`) and can't be used in an expression. When you select "Print a message" in the script editor, you're adding the `msg` script command.

## When to write one

Write a function when the same work has to happen in more than one place, or when part of a script gets so long that the script around it is hard to read.

| You want | Use |
|---|---|
| The same script in several commands, verbs or rooms | A function |
| A calculation whose answer you need in several places | A function with a return value |
| Different behaviour on each of several objects | A [verb](/howto/commands/verbs) or script attribute on each object |
| The same behaviour on every object of a kind | A [type](/customise/object-types) with the script on it |

Often the player can reach the same action in several ways. If there's a chair that the player can sit on, they might type SIT, or SIT ON CHAIR, or click the chair's "Sit on" verb. Those are three different places in the editor, but they should all do the same thing, so put the script in one function and call it from all three.

## Creating a function

1. In the tree, select **Advanced**.
2. Click **+ Add Function**.

Once your game has a function, *Functions* also shows below Advanced, and its "⋯" button has **Add Function**.

The function's tab has four things:

- **Name** - by convention, each word starts with a capital letter and there are no spaces, so `SitOnChair` rather than `sit on chair`. No other function in your game or its libraries can have the same name.
- **Return type** - leave it as *None*, unless the function works something out and gives it back. See [Returning a value](#returning-a-value).
- **Parameters** - the values that the function is given when it's called. See [Parameters](#parameters).
- **Script** - the script itself, built in the same way as any other script.

## Calling a function

In the script editor, use **Call function** from the *Scripts* category, select the function from the list, and fill in the parameters. In code, that's just the function's name followed by its parameters in brackets:

```quest
SitOnChair (chair)
```

You can call a function that has no parameters with empty brackets, or with none at all, as long as it's on a line of its own:

```quest
ResetPuzzle ()
ResetPuzzle
```

You can use a function that returns a value anywhere that an expression can go, such as inside another function call, inside a condition, or in the [text processor](/howto/text/text-processor):

```quest
msg ("You have " + ScoreForRank(player.rank) + " points.")
if (ScoreForRank(player.rank) > 100) {
  msg ("Well done.")
}
```

```
Your rank is worth {=ScoreForRank(player.rank)} points.
```

You can't use a function with the return type *None* like that. If you try, the script stops with "Function did not return a value".

## Parameters

Parameters let one function handle several situations. Add each one to the **Parameters** list on the function's tab, then use it in the script by the name that you gave it, as though it were a local variable.

```quest
// SitOnChair, with one parameter named "seat"
msg ("You sit on the " + GetDisplayAlias(seat) + ".")
player.sat = true
```

The names in the function have nothing to do with the names where you call it: only the order matters. The first value goes into the first parameter, the second into the second, and so on. If you pass the wrong number of values, the script stops with an error that says so, such as "Too few parameters passed to … function - only 1 passed, but 2 expected".

So the SIT ON #object# command passes its `object` variable, and a `siton` verb on the chair passes `this`, the object that the script is on:

```quest
// In the command
SitOnChair (object)
```

```quest
// In the chair's "sit on" verb
SitOnChair (this)
```

That leaves a decision: who checks that the thing really can be sat on? The verb doesn't need to, because it's only on things that can. The command does, because the player can type SIT ON ANYTHING. Checking in the caller keeps the function simple:

```quest
if (not GetBoolean(object, "cansiton")) {
  msg ("That's not something you can sit on.")
}
else {
  SitOnChair (object)
}
```

Whichever you choose, be clear about what the function expects: that it's given an object, that the object is there, and that it has the attributes that the script reads. It's worth putting a comment that says so at the top of the function. Calling the parameter `seat` doesn't guarantee that it is one.

## Returning a value

1. Set the function's **Return type** to the type of value that it returns.
   The type can be string, boolean, integer, double, object, or one of the list or dictionary types.
2. End the script with the `return` script command. In the *Scripts* category, this is "Set this function's return value".

```quest
// Sittables, return type "object list"
seats = NewObjectList()
foreach (o, ScopeVisible()) {
  if (GetBoolean(o, "cansiton")) {
    list add (seats, o)
  }
}
return (seats)
```

A function can have as many parameters as you like, but only one return value.

`return` also stops the function there and then, so nothing after it runs. That's often what you want. To find only the first object that matches, for example, return it as soon as you find it:

```quest
// FirstSittable, return type "object"
foreach (o, ScopeVisible()) {
  if (GetBoolean(o, "cansiton")) {
    return (o)
  }
}
return (null)
```

The last line matters. Every path through the script has to end at a `return`, or the call fails with "Function did not return a value". Pick a sensible default, such as `null` for an object, an empty list for a list, or `0` or `-1` for a number. Then make sure that every script that calls the function can cope with it.

Games last saved in Quest 5.4 or earlier work differently: in them, `return` sets the value, but the script carries on.

## Variables inside a function

A function's script runs separately. It can't see the local variables that you set before the call, and the local variables that the function sets are gone when it finishes:

```quest
seat = chair
SitOnChair (seat)
// Inside SitOnChair, "seat" is only there because it is a parameter
```

`this` isn't available either, even when an object's script called the function. If the function needs to know which object to work on, pass it in as a parameter, as `SitOnChair (this)` does above.

Anything that a function needs to share with the rest of the game has to go somewhere that lasts beyond the call, such as an attribute on an object, or on `game`.

```quest
// Called several times during a turn
game.damagethisturn = game.damagethisturn + n
```

## Recursion

A function can call itself. Each call gets its own copies of the parameters, so this works as you expect:

```quest
// Factorial, one parameter "n", return type "integer"
if (n <= 1) {
  return (1)
}
return (n * Factorial(n - 1))
```

`Factorial(5)` gives 120. The first two lines are the important part: something has to stop the recursion, or the function calls itself again and again until the game stops with an error. Recursion is a natural fit for looking through a tree of objects, such as a container inside a container inside a room, where you don't know in advance how deep it goes.

## Organising functions into folders

Once your game has lots of functions, you can put them in groups:

1. In the tree, click the "⋯" button next to a function.
2. Select **Move to folder…**.
3. Select a folder, or type a name to make a new one.

To take a function out of a folder, select *(top level)*.

A folder's own "⋯" menu moves the whole folder up or down, and its **Add Function here** makes a new function inside it.

Folders only change how the tree looks. You still call a function by its name, whichever folder it's in.

## Overriding a built-in function

Almost everything that Quest Viva does is itself a function in the Core library, and you can replace these with your own versions. For example, to change how room descriptions look:

1. Click the tree view options button above the tree, and select **Show Library Elements**. The library's functions, commands and types show in grey.
2. In the filter box above the tree, type the function's name, such as `ShowRoomDescription`.
3. Select the function. A message tells you that it comes from a library, so you can't edit it directly.
4. Click **Copy into your game**. Now you have your own copy, which you can edit.

Keep the name, the return type and the parameters exactly as they were. The rest of Core still calls the function and expects the original ones, so changing them breaks things a long way from where you made the change.

You can't override script commands, or the functions that are part of the engine itself, such as `GetBoolean`. If your function has the same name as one of these, the editor warns you.

Overriding is powerful, but it's easy to get wrong, so change as little as you can, and test it.

## Testing a function

The quickest way to test a new function is to call it a few times from the game's start script with different values, and print the results. Run the game, then take those lines out again. Test the awkward cases as well as the obvious ones, such as an empty list, a missing attribute, or an object that isn't there.

If you'll want to check something more than once, use a [walkthrough](/howto/testing/walkthroughs) with `assert:` lines, which does the same checks every time you run it. The [Debugger](/howto/testing/debugging) also lets you watch attributes change as you play.

## See also

- [Script commands](/reference/script-commands/) and the [function reference](/reference/functions/)
- [Introduction to coding](/howto/scripting/writing-code)
- [Using delegates](/customise/delegates), for storing a script on an object and calling it like a function
