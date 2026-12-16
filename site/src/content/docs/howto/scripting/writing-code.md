---
title: Writing code
description: Read and write Quest script directly - statements, attributes, conditions, loops and functions - and paste in code you were given
---

Each script in your game has two forms. One is the rows of boxes that you fill in with the script editor. The other is the code behind them. Both are the same script, and the editor is only one way to look at it. Anything that you make by clicking, you can also type. And anything that you type shows in the boxes when you go back to them.

This page shows how to read a script as code, and how to write one. It also shows where to paste code that someone gave you, for example on Discord or the forum.

| You want to | Use |
|---|---|
| Learn what commands exist, and what arguments they take | The script editor - the "+ Add script" list is the whole menu |
| Write a long or fiddly script quickly | Code view |
| Copy a script into a forum post, or paste one in | Code view |
| Rewrite a whole element, or several at once | [The raw XML view](/howto/scripting/raw-xml) |

## Switching between the two views

Wherever the editor shows a script, there is a "Code view" button below it. For example, this is true for a verb, a command, a function, or a room's "After entering the room" script. When you click the button, a text editor with the same script replaces the boxes. The button changes to "Visual editor". Click it again to go back.

![](/images/codeview_web.png)

If you usually work in code, select "Default scripts to code view" in Settings. Then each script opens as code.

This is a "watch" verb on a TV, as code:

```quest
if (GetBoolean(tv, "switchedon")) {
  msg ("A repeat of a quiz show you have already seen twice.")
}
else {
  msg ("The screen is blank.")
}
```

In the visual editor, this is the same four things in the same order. There is an "If" command with its condition, a message in it, an "Else", and a message in that.

## Statements

A script is a list of statements, one on each line. They run from the top down. There is no semicolon or other mark at the end of a line. The line break is enough.

```quest
msg ("You crawl through the dark tunnel for some time, and arrive at...")
MoveObject (game.pov, this.to)
```

Curly brackets go around blocks of script, and the lines in a block are indented by two spaces. When you go back to the visual editor, the editor indents the script again for you. But indent it yourself when you type, because this helps you find a missing bracket.

There are two types of statements:

- **Script commands**, such as `msg`, `foreach`, `set` and `list add`. These are part of the language. The [script command reference](/reference/script-commands/) lists all of them.
- **Functions**, such as `GetBoolean`, `MoveObject` and `Split`. These are usual functions. Quest Viva has hundreds of them, and you can write your own. See the [function reference](/reference/functions/) and [Functions](/howto/scripting/functions).

A function that gives a value goes in an expression. A function that does not give a value, such as `MoveObject`, goes on its own line.

## Attributes and variables

An attribute is a value with a name, on an object. Your game uses attributes to remember things. To read or write an attribute, use a dot:

```quest
hat.worn = true
player.strength = player.strength + 1
msg (hat.alias)
```

Each box on each tab in the editor is an attribute with a fixed name. You can add your own attributes on the [Attributes tab](/tutorial/custom-attributes). The game saves attributes.

A **variable** has no dot, and is part of the script that it is in. You do not declare it. When you set it, it exists. When the script ends, it goes:

```quest
count = 0
foreach (obj, ScopeInventory()) {
  count = count + 1
}
msg ("You are carrying " + count + " things.")
```

If a value must still be there next turn, it must be an attribute. Usually, a value that is not about one object goes on `game`, as `game.something`.

Two names are important:

- **`this`** is the object that the running script is part of. In the tunnel example above, it is the exit. For a verb, it is the object that has the verb. If you use `this`, not the object's name, the same script works when you copy it to a different object.
- **`game.pov`** is the current player object. Quest Viva can [change the player character](/howto/player/player-object) during the game. So library code always uses `game.pov`, not `player`. In your own game, `player` is correct until you add a second player character.

## Expressions and operators

Wherever a value is necessary, you can write an expression. Expressions are the same everywhere, for example in an `if`, in a `msg`, or as a function argument.

| Operator | Does |
|---|---|
| `+` | Adds numbers, joins strings, joins two lists |
| `-` `*` `/` | The usual arithmetic. Two integers divide to an integer: `7 / 2` is `3` |
| `%` | Remainder: `7 % 2` is `1` |
| `=` `<>` | Equal, not equal |
| `<` `>` `<=` `>=` | Comparison - also works on strings, alphabetically |
| `and` `or` `not` | Combine conditions |
| `in` | Whether a list contains an item, or a dictionary contains a key |

Multiplication happens before addition, and brackets change this. So `2 + 3 * 4` is `14`, and `(2 + 3) * 4` is `20`. `not` happens after a comparison, so `not x = 3` means `not (x = 3)`. When a condition has more than two parts, use brackets. They make the condition easier to read.

`and` and `or` stop when they know the answer. So this is safe, even if the object does not have a `wet` attribute:

```quest
if (HasAttribute(obj, "wet") and obj.wet) {
  msg ("It is soaking.")
}
```

## Strings

Strings go in double quotes. To put a double quote in a string, type a backslash before it. To put a backslash in a string, type two backslashes:

```quest
msg ("The scarecrow looks at you. \"Howdy!\" he says.")
```

When you join a string and a number, Quest Viva changes the number to text. So `"You have " + 3 + " coins"` works. When you join a string and an *object*, you get text such as `Object: hat`. The player must not see this. Use `GetDisplayName(hat)` ("a bowler hat") or `GetDisplayAlias(hat)` ("bowler hat").

Text that you print also goes through the [text processor](/howto/text/text-processor). So you can put values directly in the text, and you do not have to join strings:

```quest
msg ("The {hat.alias} costs {hat.price} gold.")
```

## Making decisions

Use `if`, with any number of `else if` parts, and an optional `else`:

```quest
if (not chair.parent = game.pov.parent) {
  msg ("There's nowhere to sit here.")
}
else if (not hat.worn) {
  msg ("You sit down. Nothing happens.")
}
else {
  msg ("You sit down. A clown appears and knocks the hat off your head.")
  hat.worn = false
  MoveObject (hat, game.pov.parent)
}
```

This "fail first" method is a good habit. Test each thing that can stop the player, one at a time, each with its own message. Put the real result in the last `else`. This is easier to read than one very large condition. And the player sees which part was wrong.

When you compare one value with several values, `switch` is easier to read:

```quest
switch (game.weather) {
  case ("rain") {
    msg ("It is pouring.")
  }
  case ("fog", "mist") {
    msg ("You can barely see.")
  }
  default {
    msg ("The sky is clear.")
  }
}
```

## Repeating

`foreach` goes through a list or a dictionary. It puts each item in the variable that you name:

```quest
foreach (obj, ScopeInventory()) {
  msg ("You dry out " + GetDisplayName(obj) + ".")
  obj.wet = false
}
```

`for` counts. `while` repeats until a condition is not true:

```quest
for (i, 1, 3) {
  msg ("Bell number " + i)
}
```

Make sure that something in a `while` makes its condition false at some time. If not, the game stops.

`firsttime` runs its block only the first time that the script runs. It has an optional `otherwise`:

```quest
firsttime {
  msg ("The door creaks horribly as it opens.")
}
otherwise {
  msg ("You open the door.")
}
```

## Comments

Quest Viva ignores a line that starts with `//`:

```quest
// The clown only appears once the hat is on.
```

## Pasting code you were given

Code from a forum post or from these pages is only text. So you can paste it directly into a code view. You must only find the correct code view:

- **A function.**
  1. In the tree, select "Advanced", and click "+ Add Function".
  2. Give it exactly the name in the post. Capital letters are important.
  3. On the _Function_ tab, set _Return type_ if the post says that the function gives a value.
  4. Add each _Parameter_, with the exact name and in the same order.
  5. Click "Code view" below _Script_, and paste.
- **The start script.** Select "game", and open the _Scripts_ tab. Paste into the code view of the "Start" script. If it already has a script, paste below it.
- **A verb.** Select the object, and open the _Verbs_ tab. Add the verb, and change "Print a message" to "Run a script". Then use the code view.
- **A script attribute.** On the object's _Attributes_ tab, add an attribute. Set its type to Script, and use the code view.

Quest Viva checks the code when you leave the code view box. If it cannot read the code, it shows an error below the box. When you then leave the code view, a message tells you that it did not apply your change. The old script stays, and your game is not damaged. These are the usual causes:

- a missing closing bracket
- a line of text from the post that you copied with the code
- a curly "smart" quote in place of a plain `"`, from a place that changed the quotes automatically

Code that the editor writes and code that you write often look different, even when they do the same thing. For example, the editor's "Move object to current room" is `MoveObjectHere (hat)`. If you write the code yourself, you can write `hat.parent = game.pov.parent`. Both are correct, and both show correctly in the two views.

## When something goes wrong

Errors show in the game when the line runs, not when you save. If an expression has a typing mistake, the game loads and plays as usual until the player gets to that line.

| Message | Usually means |
|---|---|
| `Unknown object or variable '...'` | A misspelled object name, or a variable you set in a different script |
| `Unknown function '...'` | A misspelled function name, or one you meant to write and haven't yet |
| `'obj.att' is null (it has not been set) and cannot be used in this calculation` | Arithmetic on an attribute that was never set - see [Values and types](/understanding/values-and-types) |
| `Invalid token in expression at position (1:31)` | A quote or bracket problem inside a string or expression |
| `Expected 1 parameter(s) in script '...'` | Missing brackets round a script command's arguments |
| `Error adding script attribute 'script' to element '...': Missing '}'` | An unclosed block. This one stops the game loading at all |

One mistake gives no error, which makes it the worst mistake. `player.parent.name` is a *string*, and `lounge` is an *object*. So this is always false, and nothing tells you:

```quest
if (player.parent.name = lounge) {
```

Compare two objects (`player.parent = lounge`), or two strings (`player.parent.name = "lounge"`). Do not compare one of each.

The [Debugger](/howto/testing/debugging) shows the value of each attribute while the game runs. This is usually the quickest way to find out why a condition does not work.

## See also

- [Script commands](/reference/script-commands/) and [Functions](/reference/functions/) - the full reference
- [Values and types](/understanding/values-and-types) - what a value can be, and what happens when an attribute isn't set
- [Functions](/howto/scripting/functions) - writing your own
- [When scripts run](/understanding/when-scripts-run) - which script fires when
- [Editing the raw XML](/howto/scripting/raw-xml) - the whole game file as text
