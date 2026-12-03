---
title: Troubleshooting
description: Find where an error came from, and fix the most common problems - games that won't load, objects the player can't see, commands that aren't recognised and script errors
---

This page helps you find why your game does not do what you expect, and how to fix it. Start with what you see:

| What happens | See |
|---|---|
| The game won't start at all | [The game won't load](#the-game-wont-load) |
| "I can't see that." | [I can't see that](#i-cant-see-that) |
| "I don't understand your command." | [Command not recognised](#command-not-recognised) |
| A message starting "Error running script" | [Script error messages](#script-error-messages) |
| Something just happens wrongly, with no error | [Finding where a problem comes from](#finding-where-a-problem-comes-from) |

## Finding where a problem comes from

### Check the game

**Check game**, in the **File** menu, looks through each script in your game, and does not play the game. It lists the problems that cause an error when a player gets to them:

- a script command or function that does not exist, often because the name is spelt wrong
- an expression that is empty or that Quest Viva cannot read, such as one with a missing bracket
- a function that gets more values than it takes
- two elements with the same name, where Quest Viva uses only the last one

The problems show in a panel at the bottom of the editor. To fix one:

1. Click the problem. The editor opens the tab with that script, and highlights the script.
2. Fix the problem.
3. Click **Check again** to update the list.

The check looks at your game as it is now, so you do not have to save first.

It cannot find everything:

- It does not know if an object or variable in an expression exists when the script runs. So you find a misspelt object name only when the game gets to it.
- It checks your game and the libraries that you added, but not the libraries that are part of Quest Viva.
- It finds two elements with the same name only when you open the game, or when you apply a change in "Raw XML code view".

[`qv check`](/howto/testing/command-line#checking-a-game-for-problems) does the same check from the command line.

### Read the error message

When a script goes wrong while the game runs, the player shows "[Sorry, an error occurred]". After this, there is a line like this:

```
Error running script: Error evaluating expression 'game.count + 1': 'game.count' is null (it has not been set) and cannot be used in this calculation.
```

Most messages have two parts:

- The text in single quotes after "Error evaluating expression" is the code that Quest Viva could not calculate. Here, it is `game.count + 1`.
- The part after the colon tells you what went wrong.

[Script error messages](#script-error-messages) below lists the usual messages.

When you test with **Preview** in the editor, the next line tells you where the error happened. It gives the element and the attribute that the script is in, and the statement that failed:

```
In AddPoint › script, at: game.count = game.count + 1 · Show in editor
```

Click "Show in editor" to go to that element in the editor. The editor highlights the script. Some scripts come from a type. For these, the line gives the type and the object, for example "In talker › speak (for Cindy)". Fix the script on the type.

A published game does not show this line. So players see only the error itself. To find the code from a player's bug report:

1. On the editor toolbar, click "Raw XML code view".
2. Press Ctrl+F (Cmd+F on a Mac).
3. Search for the text in quotes.

The same code can be in more than one place, so check each one.

If a game fails many times, it stops after 20 script errors in one session. So when you have fixed the problem, start the game again.

### Use the Debugger

Sometimes there is no error, but something still goes wrong. For example, a door does not open, or a score does not go up. Usually, the Debugger shows why. Preview the game, click "Debug", and look at the attributes of the objects while you play. You can also change an attribute there to try a fix. See [Debugging your game](/howto/testing/debugging).

### Print what's happening

You can add a temporary `msg`. It shows if a script runs, or what a value is at a specific point:

```quest
msg ("DEBUG: box is in " + box.parent.name + ", count is " + game.count)
```

If you do not want more text in the game, use `Log ("some text")`. It writes to the browser's developer console. When you have found the problem, remove these lines.

## The game won't load

If the player cannot start the game, it shows "This game couldn't be started", and then the problem. If the editor cannot open the game, it opens it in Safe Mode. Safe Mode shows the error above the game's raw XML, so you can fix it there.

Most load errors are typing mistakes in scripts. The message gives the element and the attribute that has the script with the mistake:

```
Error: Error adding script attribute 'script' to element 'jump': Function not found: 'msg2'
Error: Error adding script attribute 'script' to element 'jump': Missing quote character in msg ("some text)
Error: Error adding script attribute 'script' to element 'jump': Missing '}'
```

- **Function not found** means that a line starts with a function name that Quest Viva does not know. The name is spelt wrong, or the function gives a value (such as `GetBoolean`), but the line does nothing with the value.
- **Missing quote character** means that a string does not have its closing `"`.
- **Missing '}'** means that a `{` has no matching `}`, for example at the end of an `if` block.

A missing `)` does not stop the game from loading. You get `Error running script: Missing ')'` when that script runs.

```
Error: Cannot add object '': Invalid object name
```

Usually, this error means that an attribute has a name that Quest Viva keeps for elements in the game file. See [Names to avoid](#names-to-avoid).

## I can't see that

"I can't see that." means that the player typed a command that needs an object. But Quest Viva could not find a matching object that the player can see. Check these things:

- The object is in the same room as the player, or in something that the player carries. It is not in a different room, or in a closed container.
- The object's "Visible" box on the _Setup_ tab is selected.
- The room is not dark. See [Handling light and dark](/howto/rooms/light-and-darkness).
- The word that the player typed is part of the object's name or alias. Players type many different words, so add the probable ones to "Other names" on the object's _Object_ tab. For example, an object with the alias "red ball" matches BALL and RED. It does not match RUBBER BALL unless you add it.

This message can also come from one of your commands whose pattern matches more than you wanted. For example, the pattern `push #object#` matches PUSH ON BUTTON. Then Quest Viva looks for an object called "on button". Add the longer words as a different pattern, before the shorter one: `push on #object#; push #object#`. Quest Viva tries the patterns in order. So if you put them the other way, `push #object#` matches PUSH ON BUTTON first.

## Command not recognised

"I don't understand your command." means that nothing matched what the player typed. No command from Quest Viva, no command of yours, and no verb matched. If you added a command, but Quest Viva does not recognise it:

- Check that its pattern matches what you type, word for word.
- If the command is in a room in the tree, it works only in that room. For example, a WAVE command in a room gives "I don't understand your command." in all other places.

For more about patterns, see [How to use commands](/howto/commands/how-commands-work).

## Script error messages

These are the messages that you will most probably see after "Error running script:", and what to do about them.

```
'[something]' is null (it has not been set) and cannot be used in this calculation.
```

You do arithmetic with an attribute that does not exist. Usually, its name is spelt wrong, or you did not give it a start value. Set it on the object's _Attributes_ tab, or in the game's start script. See [Null](/understanding/values-and-types).

```
Cannot convert this value to a string because it has not been set - check whether an attribute or variable has been assigned a value before using it.
```

This is the same problem, when you print the value. For example, `msg (game.nosuch)`.

```
Error evaluating expression 'foo': Unknown object or variable 'foo'
```

Quest Viva does not know what `foo` is. It can be:

- an object name that is spelt wrong
- a string without its quotes
- a local variable that you did not set yet in this script

Local variables stay only until the end of the script that sets them. To keep a value from one turn to the next, put it in an attribute, such as `game.foo`.

```
Error evaluating expression 'game.nosuch': Object reference not set to an instance of an object.
Error evaluating expression 'game.s': Specified cast is not valid.
```

These come from an `if` whose condition is not `true` or `false`. The first means that the condition was null. Usually, the attribute is missing or spelt wrong. The second means that the condition was something different, such as a string or a number. Make sure that you wrote a comparison, such as `if (game.s = "hello")`.

```
Error evaluating expression 'msg2("some text")': Unknown function 'msg2'
```

A function name in an expression is spelt wrong. On a line of its own, the same mistake stops the game from loading. See above.

```
Expected 1 parameter(s) in script 'msg ("some text", "more text")'
Too many parameters passed to OutputText function - 2 passed, but only 1 expected
```

The number of parameters is wrong. The first message is for script commands such as `msg`. The second message is for functions.

```
GetBoolean function expected object parameter but was passed 'other text'
```

A parameter has the wrong type. Here, it is a string, but the function needs an object. Make sure that object names do not have quotes around them.

```
Error evaluating expression 'msg("some text")': Unknown function 'msg'
Function did not return a value
```

You used the result of something that does not give a result, such as `x = msg("some text")`. The first message is for a script command. The second message is for a function. It happens when the function gets to its end without a `return`, and only when you use its result. You can call the same function on a line of its own, and there is no error. When you see the error, the function has already run.

```
'hat' has no action called 'flatten'
```

A `do` asked for a script or message that the object does not have. Check the attribute's name. For a verb, the Verbs tab shows "stored as ..." when the name is different from the verb. You can also check first with `HasAttribute (hat, "flatten")`. The message can also say that it is a verb that the player uses with a different object. Then the verb's Behaviour is "Require another object", and `do` cannot run it.

```
Error evaluating expression '... game.pov.parent ...': Value cannot be null. (Parameter 'obj')
```

Many messages like this come after the player moves. They mean that the player was moved to `null`, which is nowhere. This happens when you move the player to an attribute or variable that is not set. An example is `MoveObject (player, game.target)` before you set `game.target`. Make sure that you set it first.

```
Cannot modify the contents of this list as it is defined by an inherited type. Clone it before attempting to modify.
```

You change a list that the object gets from its type, with a line such as `list add (hat.displayverbs, "Flatten")`. First, give the object its own list. For example:

```quest
hat.displayverbs = Split("Look at;Take;Flatten", ";")
```

## Other common problems

### A room description appears twice

A room's "After entering the room" script, on the _Scripts_ tab, can move the player to a different place. Then the player sees the description of the room that they went into, and then the description of the room that they were moved to. To send the player back, do not let them go into the room:

1. Select the exit.
2. Select "Run a script (instead of moving the player automatically)".
3. In that script, print a message.

### Names to avoid

The editor finds most bad names, but not all of them:

- Do not give attributes the names `object`, `command`, `exit`, `turnscript`, `game`, `type` or `elementtype`. These names have a special meaning in the game file. If a game has an attribute called `object`, it does not load again after you save it.
- Attributes such as `name`, `parent` and `alias` already have a purpose. Use them only for that purpose.
- Do not call local variables `e` or `pi`. They are maths constants. If you set them, Quest Viva ignores this and gives no error. After `e = game.pov`, `e` is still 2.718... You can use them as attribute names.
