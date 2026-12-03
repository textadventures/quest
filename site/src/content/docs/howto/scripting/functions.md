---
title: Functions
description: Write your own functions with parameters and return values, call them from scripts and expressions, and override the built-in ones
---

A function is a script with a name. You can run it from anywhere in your game. For example, you can run it from a command, a verb, a room's entry script or a different function. So you do not have to make the same script again in each place. This page shows how to write your own functions, give them parameters and a return value, and replace the functions that come with Quest Viva.

Quest Viva already has many functions. The [function reference](/reference/functions/) lists them. It also has [script commands](/reference/script-commands/), which look similar. But script commands are in lower case (`msg`, `list add`, `firsttime`), and you cannot use them in an expression. When you select "Print a message" in the script editor, you add the `msg` script command.

## When to write one

Write a function when the same work must happen in more than one place. Also write one when a part of a script becomes so long that the script around it is difficult to read.

| You want | Use |
|---|---|
| The same script in several commands, verbs or rooms | A function |
| A calculation whose answer you need in several places | A function with a return value |
| Different behaviour on each of several objects | A [verb](/howto/commands/verbs) or script attribute on each object |
| The same behaviour on every object of a kind | A [type](/customise/object-types) with the script on it |

Often, the player can get to one action in several ways. For example, there is a chair. The player can type SIT, or SIT ON CHAIR, or click the chair's "Sit on" verb. These are three different places in the editor, but they must all do the same thing. So put the script in one function, and call it from all three places.

## Creating a function

1. In the tree, select **Advanced**.
2. Click **+ Add Function**.

When your game has a function, *Functions* also shows below Advanced. Its "⋯" button has **Add Function**.

The function's tab has four things:

- **Name** - usually, each word starts with a capital letter, and there are no spaces. So use `SitOnChair`, not `sit on chair`. No other function in your game or its libraries can have the same name.
- **Return type** - leave it as *None*, unless the function calculates something and gives it back. See [Returning a value](#returning-a-value).
- **Parameters** - the values that the function gets when it is called. See [Parameters](#parameters).
- **Script** - the script itself. You make it in the same way as any other script.

## Calling a function

In the script editor, use **Call function** from the *Scripts* category. Select the function from the list, and set the parameters. In code, type the function's name, and then its parameters in brackets:

```quest
SitOnChair (chair)
```

You can call a function that has no parameters with empty brackets, or with no brackets. But it must be on its own line:

```quest
ResetPuzzle ()
ResetPuzzle
```

You can use a function that gives a value anywhere that an expression can go. For example, you can use it in a different function call, in a condition, or in the [text processor](/howto/text/text-processor):

```quest
msg ("You have " + ScoreForRank(player.rank) + " points.")
if (ScoreForRank(player.rank) > 100) {
  msg ("Well done.")
}
```

```
Your rank is worth {=ScoreForRank(player.rank)} points.
```

You cannot use a function with the return type *None* in this way. If you do, the script stops with "Function did not return a value".

## Parameters

With parameters, one function can handle several situations. Add each parameter to the **Parameters** list on the function's tab. Then, in the script, use the name that you gave it, as you use a local variable.

```quest
// SitOnChair, with one parameter named "seat"
msg ("You sit on the " + GetDisplayAlias(seat) + ".")
player.sat = true
```

The names in the function are not related to the names where you call it. Only the order is important. The first value goes into the first parameter, the second value into the second parameter, and so on. If you give the wrong number of values, the script stops with an error. For example: "Too few parameters passed to … function - only 1 passed, but 2 expected".

So the SIT ON #object# command gives its `object` variable. A `siton` verb on the chair gives `this`, the object that has the script:

```quest
// In the command
SitOnChair (object)
```

```quest
// In the chair's "sit on" verb
SitOnChair (this)
```

You must decide which script checks that the player can sit on the thing. The verb does not have to check, because it is only on things that the player can sit on. The command must check, because the player can type SIT ON ANYTHING. When the caller checks, the function stays simple:

```quest
if (not GetBoolean(object, "cansiton")) {
  msg ("That's not something you can sit on.")
}
else {
  SitOnChair (object)
}
```

Whichever you choose, be clear about what the function expects. For example, it expects an object, the object is there, and the object has the attributes that the script reads. Put a comment at the top of the function that says this. If you call the parameter `seat`, this does not make sure that it is a seat.

## Returning a value

1. Set the function's **Return type** to the type of value that it gives. This can be string, boolean, integer, double, object, or one of the list or dictionary types.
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

A function can have as many parameters as you want, but only one return value.

`return` also stops the function immediately. Nothing after it runs. This is often what you want. For example, to find only the first object that matches, give it back as soon as you find it:

```quest
// FirstSittable, return type "object"
foreach (o, ScopeVisible()) {
  if (GetBoolean(o, "cansiton")) {
    return (o)
  }
}
return (null)
```

The last line is important. Each path through the script must end at a `return`. If one does not, the call fails with "Function did not return a value". Select a sensible default, such as `null` for an object, an empty list for a list, or `0` or `-1` for a number. Then make sure that each script that calls the function can handle this value.

Games last saved in Quest 5.4 or earlier work differently. In them, `return` sets the value, but the script continues.

## Variables inside a function

A function's script runs separately. It cannot see the local variables that you set before the call. And the local variables that the function sets go when it ends:

```quest
seat = chair
SitOnChair (seat)
// Inside SitOnChair, "seat" is only there because it is a parameter
```

`this` is also not available, even when an object's script called the function. If the function must know which object to work on, give the object as a parameter. `SitOnChair (this)` above does this.

If a function must share something with the rest of the game, keep it in a place that stays after the call. This is an attribute on an object, or on `game`.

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

`Factorial(5)` gives 120. The first two lines are the important part. Something must stop the recursion. If nothing does, the function calls itself again and again, and the game stops with an error. Recursion is useful when you look through a tree of objects, and you do not know how deep it is. An example is a container in a container in a room.

## Organising functions into folders

When your game has many functions, you can put them in groups:

1. In the tree, click the "⋯" button next to a function.
2. Select **Move to folder…**.
3. Select a folder, or type a name to make a new one.

To take a function out of a folder, select *(top level)*.

A folder's own "⋯" menu moves the full folder up or down. Its **Add Function here** makes a new function in the folder.

Folders change only how the tree looks. You still call a function by its name, in whichever folder it is.

## Overriding a built-in function

Almost everything that Quest Viva does is a function in the Core library. You can replace these functions with your own versions. For example, to change how room descriptions look:

1. Click the tree view options button above the tree, and select **Show Library Elements**. The library's functions, commands and types show in grey.
2. In the filter box above the tree, type the function's name, such as `ShowRoomDescription`.
3. Select the function. A message tells you that it comes from a library, so you cannot edit it directly.
4. Click **Copy into your game**. Now you have your own copy, which you can edit.

Keep the name, the return type and the parameters exactly the same. All other parts of Core still call the function, and they expect the original parameters and return type. If you change them, things stop working in places far from your change.

You cannot override script commands. You also cannot override the functions that are part of the engine itself, such as `GetBoolean`. If your function has the same name as one of these, the editor warns you.

Overriding is powerful, but it is easy to make mistakes. So change as little as possible, and test it.

## Testing a function

The quickest way to test a new function is from the game's start script. Call it some times with different values, print the results, and run the game. Then remove those lines. Test the difficult cases, and also the usual cases. For example, test an empty list, an attribute that is not set, and an object that is not there.

If you want to check something more than one time, use a [walkthrough](/howto/testing/walkthroughs) with `assert:` lines. It does the same checks each time that you run it. And the [Debugger](/howto/testing/debugging) shows the attributes change while you play.

## See also

- [Script commands](/reference/script-commands/) and the [function reference](/reference/functions/)
- [Introduction to coding](/howto/scripting/writing-code)
- [Using delegates](/customise/delegates), for storing a script on an object and calling it like a function
