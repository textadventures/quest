---
title: Writing code
description: Read and write Quest script directly - statements, attributes, conditions, loops and functions - and paste in code you were given
---

Every script in your game has two forms: the rows of boxes that you fill in with the script editor, and the code behind them. Neither is the "real" one, because the editor is just a way of looking at the same script. Anything that you can build by clicking, you can also type, and anything that you type shows up in the boxes when you switch back.

This page shows you how to read a script as code, how to write one, and where to paste code that someone has given you, on Discord or the forum for example.

| You want to | Use |
|---|---|
| Learn what commands exist, and what arguments they take | The script editor - the "+ Add script" list is the whole menu |
| Write a long or fiddly script quickly | Code view |
| Share a script in a forum post | [Copy for forum](#sharing-a-script-on-the-forum) |
| Paste in a script from a forum post | Code view |
| Rewrite a whole element, or several at once | [The raw XML view](/howto/scripting/raw-xml) |

## Switching between the two views

Wherever the editor shows you a script, such as a verb, a command, a function or a room's "After entering the room" script, there's a "Code view" button below it. When you click it, a text editor with the same script replaces the boxes, and the button changes to "Visual editor". Click it again to go back.

![](/images/codeview_web.png)

If you mostly work in code, select "Default scripts to code view" in Settings, and every script opens as code.

Here's a "watch" verb on a TV, as code:

```quest
if (GetBoolean(tv, "switchedon")) {
  msg ("A repeat of a quiz show you have already seen twice.")
}
else {
  msg ("The screen is blank.")
}
```

In the visual editor, that's the same four things in the same order: an "If" command with its condition, a message inside it, an "Else", and a message inside that.

## Statements

A script is a list of statements, one on each line, which run from the top down. There's no semicolon or other mark at the end of a line, because the line break is enough.

```quest
msg ("You crawl through the dark tunnel for some time, and arrive at...")
MoveObject (game.pov, this.to)
```

Curly brackets go around blocks of script, and the lines in a block are indented by two spaces. The editor indents the script again for you when you go back to the visual editor, but indent it yourself as you type, because that's how you spot a missing bracket.

There are two types of statements:

- **Script commands**, such as `msg`, `foreach`, `set` and `list add`. These are built into the language, and the [script command reference](/reference/script-commands/) lists all of them.
- **Functions**, such as `GetBoolean`, `MoveObject` and `Split`. These are ordinary functions. Quest Viva has hundreds of them, and you can write your own. See the [function reference](/reference/functions/) and [Functions](/howto/scripting/functions).

A function that returns a value goes inside an expression. One that doesn't, such as `MoveObject`, goes on a line of its own.

## Attributes and variables

An attribute is a named value on an object, and it's how your game remembers things. To read or write an attribute, use a dot:

```quest
hat.worn = true
player.strength = player.strength + 1
msg (hat.alias)
```

Every box on every tab in the editor is an attribute with a fixed name, and you can add your own on the [Attributes tab](/tutorial/custom-attributes). Attributes are saved with the game.

A **variable** has no dot and belongs to the script that it's in. You don't declare it, because setting it is enough, and it's gone when the script ends:

```quest
count = 0
foreach (obj, ScopeInventory()) {
  count = count + 1
}
msg ("You are carrying " + count + " things.")
```

If a value has to still be there next turn, it must be an attribute. A value that isn't about any particular object usually goes on `game`, as `game.something`.

Two names are worth knowing:

- **`this`** is the object that the running script belongs to, such as the exit in the tunnel example above, or the object whose verb you're editing. If you use `this` instead of the object's name, the same script works when you copy it to another object.
- **`game.pov`** is the current player object. Quest Viva can [change the player character](/howto/player/player-object) during the game, so library code always says `game.pov` instead of `player`. In your own game, `player` is fine until the day you add a second player character.

## Expressions and operators

Anywhere that a value is expected, you can write an expression, and expressions are the same everywhere, whether that's in an `if`, in a `msg` or as a function argument.

| Operator | Does |
|---|---|
| `+` | Adds numbers, joins strings, joins two lists |
| `-` `*` `/` | The usual arithmetic. Two integers divide to an integer: `7 / 2` is `3` |
| `%` | Remainder: `7 % 2` is `1` |
| `=` `<>` | Equal, not equal |
| `<` `>` `<=` `>=` | Comparison - also works on strings, alphabetically |
| `and` `or` `not` | Combine conditions |
| `in` | Whether a list contains an item, a dictionary contains a key, or text contains other text |
| `? :` | Chooses between two values: `lamp.lit ? "on" : "off"` |

These are the ones that you'll use most. For all of them, see [Expressions and operators](/reference/expressions).

Multiplication happens before addition, as you'd expect, and brackets change that: `2 + 3 * 4` is `14`, and `(2 + 3) * 4` is `20`. `not` happens after a comparison, so `not x = 3` means `not (x = 3)`. When a condition has more than two parts, use brackets anyway, because they make it easier to read.

`and` and `or` stop as soon as they know the answer, so this is safe, even if the object doesn't have a `wet` attribute:

```quest
if (HasAttribute(obj, "wet") and obj.wet) {
  msg ("It is soaking.")
}
```

## Strings

Strings go in double quotes. To put a double quote inside a string, type a backslash before it, and to put a backslash in a string, type two backslashes:

```quest
msg ("The scarecrow looks at you. \"Howdy!\" he says.")
```

When you join a string and a number, Quest Viva turns the number into text, so `"You have " + 3 + " coins"` works. Joining a string and an *object* gives you something like `Object: hat`, which you never want the player to see. Use `GetDisplayName(hat)` ("a bowler hat") or `GetDisplayAlias(hat)` ("bowler hat") instead.

Text that you print also goes through the [text processor](/howto/text/text-processor), so you can put values directly in the text instead of joining strings:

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

This "fail first" shape is a good habit to get into. Test each thing that could stop the player, one at a time, each with its own message, and leave what actually happens for the last `else`. It's easier to read than one enormous condition, and the player gets told which part they got wrong.

When you're comparing one value with several others, `switch` is tidier:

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

`foreach` goes through a list or a dictionary, putting each item in the variable that you name:

```quest
foreach (obj, ScopeInventory()) {
  msg ("You dry out " + GetDisplayName(obj) + ".")
  obj.wet = false
}
```

`for` counts, and `while` repeats until a condition stops being true:

```quest
for (i, 1, 3) {
  msg ("Bell number " + i)
}
```

Make very sure that something inside a `while` will make its condition false in the end. If nothing does, the game stops.

`firsttime` runs its block only the first time that the script runs, and it has an optional `otherwise`:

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

## Sharing a script on the forum

To ask about a script on [the forum](https://textadventures.co.uk/forum/quest), copy it with **Copy for forum**. It copies the script as a code block that the forum shows as code, with a line that says where the script is and which version of Quest Viva you use. People who help often ask for both.

1. Click the ⋯ button below the script, next to "Code view".
2. Click **Copy for forum**.
3. Paste into your forum post.

To share only some of the commands, tick the box beside each of them. Then click the count in the toolbar, such as "2 selected", and click **Copy for forum**.

In code view, **Copy for forum** copies the code as you see it, even if it has an error. That's often the code you want to ask about.

Say what you expected the script to do and what it did instead, and include any error message.

## Pasting code you were given

Code from a forum post or from these pages is just text, so you can paste it straight into a code view. The only question is which one:

- **A function.**
  1. In the tree, select "Advanced", and click "+ Add Function".
  2. Give it exactly the name in the post. Capital letters are important.
  3. On the _Function_ tab, set _Return type_ if the post says that the function returns a value.
  4. Add each _Parameter_, with the exact name and in the same order.
  5. Click "Code view" below _Script_, and paste.
- **The start script.** Select "game", and open the _Scripts_ tab. Paste into the code view of the "Start" script. If it already has a script, paste below it.
- **A verb.** Select the object, and open the _Verbs_ tab. Add the verb, and change "Print a message" to "Run a script". Then use the code view.
- **A script attribute.** On the object's _Attributes_ tab, add an attribute. Set its type to Script, and use the code view.

Quest Viva checks the code when you leave the code view box. If it can't read the code, it shows an error below the box, and when you then leave the code view, a message tells you that your change wasn't applied. The old script stays, and your game isn't damaged. These are the usual causes:

- a missing closing bracket
- a line of text from the post that you copied with the code
- a curly "smart" quote where a plain `"` belongs, pasted from somewhere that changed the quotes automatically

Code that you write by hand often looks different from code that the editor writes, even when they do the same thing. The editor's "Move object to current room" is `MoveObjectHere (hat)`, while by hand you'd probably write `hat.parent = game.pov.parent`. Both are correct, and both show correctly in either view.

## When something goes wrong

Errors show up in the game when the line actually runs, not when you save. A script with a typo in an expression loads and plays happily until the player gets to that line.

| Message | Usually means |
|---|---|
| `Unknown object or variable '...'` | A misspelled object name, or a variable you set in a different script |
| `Unknown function '...'` | A misspelled function name, or one you meant to write and haven't yet |
| `'obj.att' is null (it has not been set) and cannot be used in this calculation` | Arithmetic on an attribute that was never set - see [Values and types](/understanding/values-and-types) |
| `Invalid token in expression at position (1:31)` | A quote or bracket problem inside a string or expression |
| `Expected 1 parameter(s) in script '...'` | Missing brackets round a script command's arguments |
| `Error adding script attribute 'script' to element '...': Missing '}'` | An unclosed block. This one stops the game loading at all |

One mistake gives no error at all, which makes it the worst of the lot. `player.parent.name` is a *string*, and `lounge` is an *object*, so this is always false, and nothing tells you:

```quest
if (player.parent.name = lounge) {
```

Compare the objects (`player.parent = lounge`) or the strings (`player.parent.name = "lounge"`), not one of each.

The [Debugger](/howto/testing/debugging) shows you what every attribute holds while the game is running, which is usually the quickest way to find out why a condition isn't working.

## See also

- [Script commands](/reference/script-commands/), [Expressions and operators](/reference/expressions) and [Functions](/reference/functions/) - the full reference
- [Values and types](/understanding/values-and-types) - what a value can be, and what happens when an attribute isn't set
- [Functions](/howto/scripting/functions) - writing your own
- [When scripts run](/understanding/when-scripts-run) - which script fires when
- [Editing the raw XML](/howto/scripting/raw-xml) - the whole game file as text
