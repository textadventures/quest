---
title: Troubleshooting
description: Find where an error came from, and fix the most common problems - games that won't load, objects the player can't see, commands that aren't recognised and script errors
---

This page helps you work out why your game isn't doing what you expect, and how to fix it. Start with what you see:

| What happens | See |
|---|---|
| The game won't start at all | [The game won't load](#the-game-wont-load) |
| "I can't see that." | [I can't see that](#i-cant-see-that) |
| "I don't understand your command." | [Command not recognised](#command-not-recognised) |
| A message starting "Error running script" | [Script error messages](#script-error-messages) |
| Something just happens wrongly, with no error | [Finding where a problem comes from](#finding-where-a-problem-comes-from) |

## Finding where a problem comes from

### Check the game

**Check game**, in the **File** menu, looks through every script in your game without playing it. It lists the problems that would cause an error when a player got to them:

- a script command or function that doesn't exist, often because the name is spelt wrong
- an expression that's empty or that Quest Viva can't read, such as one with a missing bracket
- a function that's given more values than it takes
- two elements with the same name, where Quest Viva only uses the last one

The problems show in a panel at the bottom of the editor. To fix one:

1. Click the problem. The editor opens the tab with that script, and highlights the script.
2. Fix the problem.
3. Click **Check again** to update the list.

The check looks at your game as it is now, so you don't need to save first.

It can't find everything:

- It doesn't know whether an object or variable in an expression will exist when the script runs, so a misspelt object name only shows up when the game gets to it.
- It checks your game and any libraries that you've added, but not the libraries built into Quest Viva.
- It only finds two elements with the same name when you open the game, or when you apply a change in "Raw XML code view".

[`qv check`](/howto/testing/command-line#checking-a-game-for-problems) does the same check from the command line.

### Read the error message

When a script goes wrong while the game is running, the player shows "[Sorry, an error occurred]", followed by a line like this:

```
Error running script: Error evaluating expression 'game.count + 1': 'game.count' is null (it has not been set) and cannot be used in this calculation.
```

Most messages have two parts:

- The text in single quotes after "Error evaluating expression" is the code that Quest Viva couldn't work out. Here, it's `game.count + 1`.
- The part after the colon tells you what went wrong.

[Script error messages](#script-error-messages) below lists the common ones.

When you test with **Preview** in the editor, the next line tells you where the error happened. It gives the element and the attribute that the script is in, and the statement that failed:

```
In AddPoint › script, at: game.count = game.count + 1 · Show in editor
```

Click "Show in editor" to go to that element in the editor, with the script highlighted. If an object gets the script from a type, the line gives both the type and the object, such as "In talker › speak (for Cindy)", and the type is where to fix it.

A published game doesn't show this line, so players only see the error itself. To find the code from a player's bug report:

1. On the editor toolbar, click "Raw XML code view".
2. Press Ctrl+F (Cmd+F on a Mac).
3. Search for the text in quotes.

The same code can be in more than one place, so check each one.

### Use the Debugger

When there's no error but something still goes wrong, such as a door that won't open or a score that doesn't go up, the Debugger usually shows why. Preview the game, open the Debugger, and look at the attributes of the objects involved while you play. You can also change an attribute there to try a fix. See [Debugging your game](/howto/testing/debugging).

### Print what's happening

To see whether a script runs at all, or what a value is at a certain point, add a temporary `msg`:

```quest
msg ("DEBUG: box is in " + box.parent.name + ", count is " + game.count)
```

If you'd rather not clutter the game text, `Log ("some text")` writes to the browser's developer console instead. Remove these lines once you've found the problem.

## The game won't load

If the player can't start the game, it shows "This game couldn't be started", followed by the problem. If the editor can't open the game, it opens it in Safe Mode, which shows the error above the game's raw XML, so you can fix it there.

Most load errors are typos in scripts. The message names the element and the attribute that have the broken script:

```
Error: Error adding script attribute 'script' to element 'jump': Function not found: 'msg2'
Error: Error adding script attribute 'script' to element 'jump': Missing quote character in msg ("some text)
Error: Error adding script attribute 'script' to element 'jump': Missing '}'
```

- **Function not found** means that a line starts with a function name that Quest Viva doesn't know. Either the name is spelt wrong, or it's a function that returns a value (such as `GetBoolean`) on a line of its own, where nothing uses the value.
- **Missing quote character** means that a string doesn't have its closing `"`.
- **Missing '}'** means that a `{` has no matching `}`, for example at the end of an `if` block.

A missing `)` doesn't stop the game from loading. Instead, you get `Error running script: Missing ')'` when that script runs.

```
Error: Cannot add object '': Invalid object name
```

This one usually means that an attribute has one of the names that Quest Viva reserves for elements in the game file. See [Names to avoid](#names-to-avoid).

## I can't see that

"I can't see that." means that the player typed a command that needs an object, but Quest Viva couldn't find a matching object that the player can see. Check these things:

- The object is in the same room as the player, or in something that the player is carrying, not in another room or in a closed container.
- The object's "Visible" box on the _Setup_ tab is selected.
- The room isn't dark. See [Handling light and dark](/howto/rooms/light-and-darkness).
- The word that the player typed is part of the object's name or alias. Players type all sorts of words, so add the likely ones to "Other names" on the object's _Object_ tab. For example, an object with the alias "red ball" matches BALL and RED, but it doesn't match RUBBER BALL unless you add it.

This message can also come from one of your commands whose pattern matches more than you meant. For example, the pattern `push #object#` matches PUSH ON BUTTON, and Quest Viva then looks for an object called "on button". Add the longer wording as another pattern, before the shorter one: `push on #object#; push #object#`. Quest Viva tries the patterns in order, so if you put them the other way round, `push #object#` still matches PUSH ON BUTTON first.

## Command not recognised

"I don't understand your command." means that nothing matched what the player typed: no built-in command, no command of yours, and no verb. If you've added a command that Quest Viva doesn't recognise:

- Check that its pattern matches what you're typing, word for word.
- If the command is inside a room in the tree, it only works in that room. For example, a WAVE command in a room gives "I don't understand your command." everywhere else.

For more about patterns, see [How to use commands](/howto/commands/how-commands-work).

## Script error messages

These are the messages that you're most likely to see after "Error running script:", and what to do about them.

```
'[something]' is null (it has not been set) and cannot be used in this calculation.
```

You're doing arithmetic with an attribute that doesn't exist, usually because its name is spelt wrong, or you never gave it a starting value. Set it on the object's _Attributes_ tab, or in the game's start script. See [Null](/understanding/values-and-types).

```
Cannot convert this value to a string because it has not been set - check whether an attribute or variable has been assigned a value before using it.
```

This is the same problem when you print the value, for example with `msg (game.nosuch)`.

```
Error evaluating expression 'foo': Unknown object or variable 'foo'
```

Quest Viva doesn't know what `foo` is. It might be:

- an object name that's spelt wrong
- a string without its quotes
- a local variable that you haven't set yet in this script

Local variables only last until the end of the script that sets them, so to keep a value from one turn to the next, put it in an attribute, such as `game.foo`.

```
Error evaluating expression 'game.nosuch': Object reference not set to an instance of an object.
Error evaluating expression 'game.s': Specified cast is not valid.
```

These come from an `if` whose condition isn't `true` or `false`. The first means that the condition was null, usually because an attribute is missing or spelt wrong. The second means that it was something else, such as a string or a number, so make sure that you wrote a comparison, such as `if (game.s = "hello")`.

```
Error evaluating expression 'msg2("some text")': Unknown function 'msg2'
```

A function name in an expression is spelt wrong. (On a line of its own, the same mistake stops the game from loading, as above.)

```
Expected 1 parameter(s) in script 'msg ("some text", "more text")'
Too many parameters passed to OutputText function - 2 passed, but only 1 expected
```

The number of parameters is wrong. The first message is for script commands such as `msg`, and the second is for functions.

```
GetBoolean function expected object parameter but was passed 'other text'
```

A parameter has the wrong type. Here, it's a string where the function needs an object. Make sure that object names don't have quotes around them.

```
Error evaluating expression 'msg("some text")': Unknown function 'msg'
Function did not return a value
```

You've used the result of something that doesn't give one, as in `x = msg("some text")`. The first message is for a script command. The second is for a function: it happens when the function gets to its end without a `return`, and only when you use its result. Calling the same function on a line of its own is fine. By the time you see the error, the function has already run.

```
'hat' has no action called 'flatten'
```

A `do` asked for a script or message that the object doesn't have. Check the attribute's name (for a verb, the Verbs tab shows "stored as ..." when the name is different from the verb), or check first with `HasAttribute (hat, "flatten")`. If the message goes on to say that it's a verb used with another object, the verb's Behaviour is "Require another object", and `do` can't run it.

```
Error evaluating expression '... game.pov.parent ...': Value cannot be null. (Parameter 'obj')
```

This comes in a burst of similar messages after the player moves, and it means that the player has been moved to `null`, which is nowhere. It happens when you move the player to an attribute or variable that isn't set, such as `MoveObject (player, game.target)` before you set `game.target`. Make sure that you set it first.

```
Cannot modify the contents of this list as it is defined by an inherited type. Clone it before attempting to modify.
```

You're changing a list that the object gets from its type, with a line such as `list add (hat.displayverbs, "Flatten")`. Give the object its own list first, for example:

```quest
hat.displayverbs = Split("Look at;Take;Flatten", ";")
```

## Other common problems

### A room description appears twice

If a room's "After entering the room" script, on the _Scripts_ tab, moves the player somewhere else, they see two descriptions: the room that they walked into, then the room that they were moved to. To turn the player back, don't let them in at all:

1. Select the exit.
2. Select "Run a script (instead of moving the player automatically)".
3. In that script, print a message.

### Names to avoid

The editor catches most bad names, but not all of them:

- Do not give attributes the names `object`, `command`, `exit`, `turnscript`, `game`, `type` or `elementtype`. These mean something special in the game file, and a game with an attribute called `object` won't load again after you save it.
- Attributes such as `name`, `parent` and `alias` already have a job, so only use them for that.
- Don't call local variables `e` or `pi`. They're maths constants, and if you set them, Quest Viva ignores it without giving an error: after `e = game.pov`, `e` is still 2.718... You can use them as attribute names.
