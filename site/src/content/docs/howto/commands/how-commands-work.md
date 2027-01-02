---
title: How commands work
description: Write command patterns, understand how the parser chooses between them and resolves objects, and change the commands Quest Viva already provides
---

A **command** is a script that runs when the player types text that matches a pattern. You choose the pattern. `SAY HELLO`, `ATTACK THE ZOMBIE`, `CLIMB` and `CHEAT SET score 100` are all commands.

The [tutorial](/tutorial/custom-commands) shows how to add a command. This page explains the rest:

- what a pattern can contain
- how Quest Viva decides which command the player meant
- what happens when it can't find the object
- how to make a command work in only one room
- how to change or turn off the standard commands

| You want | Use |
|---|---|
| One script that works for any object, or for no object at all | A **command** |
| A different response for each object | A [verb](/howto/commands/verbs) |
| Two objects in a fixed relationship, like TIE X TO Y | A [command with two objects](/howto/commands/two-objects) |

## The Command tab

1. In the tree, select _Commands_ (below _game_).
2. Click "+ Add Command".

To add a command that works in only one room, see [Commands for one room](#commands-for-one-room).

![](/images/CommandHelp.png)

The tab has five fields:

- **Pattern** - what the player types. The dropdown next to it has two options. "Command pattern" is the simple form that this page describes. For "Regular expression", see [Regular expressions in commands](/howto/commands/regular-expressions).
- **Name** - the command's internal name. Leave it empty, unless you need to refer to the command from a script, or you want to replace a built-in command with the same name.
- **Unresolved object text** - what to say when the player names an object that the command can't find. "Default" gives the standard "I can't see that." You can also select "Text" or "Run script".
- **Scope** - where the command looks for objects. If it's empty, the command looks at everything that the player can see. See [Scope for commands](/howto/commands/scope).
- **Script** - what the command does.

## Patterns

A pattern is usually just the words that you expect. Capital letters don't matter, so the pattern `help` matches `help`, `HELP` and `Help`.

Put semicolons between alternatives. In interactive fiction, a question mark often means the same as HELP, so:

```quest
help;?
```

Add as many synonyms as you can think of. Every one that you leave out is a player typing something sensible and being told "I don't understand your command."

### Placeholders

To let the player name something, put a placeholder in the pattern. There are three types, and the name of each placeholder becomes a variable in your script:

| Placeholder | Matches | Your script gets |
|---|---|---|
| `#object#` | an object the player can see | the object |
| `#exit#` | an exit leading out of the room | the exit |
| `#text#` | anything at all | a string |

So you don't have to list every zombie in the pattern:

```quest
attack #object#;strike #object#;hit #object#
```

Now `HIT UNDEAD` matches the pattern, Quest Viva works out which object "undead" refers to here, and your script gets it in a variable called `object`.

A pattern can have more than one placeholder, as long as each has a different name. A name only has to *start* with `object`, `exit` or `text`, which is how Quest Viva knows what to match it against:

```quest
say #text_greeting# to #object_listener#
```

If you use a different name, such as `#whatever#`, the command fails when it runs. The error says "command variable names must begin with 'object', 'exit' or 'text'".

The first placeholder takes as much of the text as it can. For example, if the pattern is `greet #text1# for #text2#` and the player types `GREET ANNA FOR BOB FOR CAROL`, then `text1` is "anna for bob" and `text2` is "carol".

### Punctuation in a pattern

Full stops, question marks and brackets match only themselves. So `what?` matches "what" followed by a question mark. Some other characters have a special meaning in a [regular expression](/howto/commands/regular-expressions): `*`, `+`, `[`, `]`, `|`, `^`, `$` and `\`. In a pattern, these keep their special meaning. To match one of these characters itself, set the dropdown to "Regular expression", and write the full regular expression.

## How Quest Viva picks a command

Each time the player types something, Quest Viva compares it with every command in scope. That includes [verbs](/howto/commands/verbs), because a verb is a type of command, with a pattern that Quest Viva makes from the verb's name.

These commands are in scope:

- every command directly below _game_
- the commands in the player's current room
- the commands in every room that contains that room

Quest Viva ignores commands anywhere else.

If more than one command matches, Quest Viva uses these rules, in this order:

1. **The strongest match wins.** Match strength is the number of characters that match *outside* the placeholders. For `ATTACK ZOMBIE`, the pattern `attack zombie` gets 13, and `attack #object#` gets 7. So the more specific pattern wins.
2. **If two commands match equally strongly, a command in the room wins over a general one.** A general command with a higher strength still wins.
3. **Otherwise, the command that's defined last wins.** Quest Viva loads your game's commands after the built-in ones. So your command wins over a built-in command with the same pattern.

That last rule is how you replace a built-in behaviour without changing it. A command with the pattern `help;?` wins over the built-in HELP, and a command with the pattern `hit #object#` wins over the built-in HIT verb. In both cases the strength is the same, and yours is defined later.

### When nothing matches

If no command matches, Quest Viva shows the `UnrecognisedCommand` message, which is "I don't understand your command." by default. You can [change this message](/howto/text/messages) like any other.

Nothing else happens. The turn doesn't count, so turn scripts don't run.

For more control, use the game's `unresolvedcommandhandler` script:

1. On the game's _Features_ tab, select "Show advanced scripts for the game object".
2. Open the game's _Advanced Scripts_ tab.
3. Set "Unresolved command script".

The script gets the player's text in a string variable called `command`:

```quest
msg ("I have no idea what '" + command + "' means.")
```

With this script, you can reply in your game's own voice, keep a list of what players tried, or have one last go at understanding the text yourself. You don't need to suppress turn scripts in it, because they weren't going to run.

## Matching the object

Quest Viva first chooses the command, then finds the object, and it never goes back. Once it has picked the best command, that's the one that runs. If it can't find the object, it says so rather than trying the next best command.

To match a word to an object, Quest Viva looks at every object in scope. It compares the word with the object's display name, and with each of its other names on the _Object_ tab:

- It prefers a word that matches all of the name.
- If there is no such match, a word that matches the start of the name, or the start of a word in it, is enough.

So a "rusty sword" matches `sword` and `rus`. Quest Viva ignores "the", "a" and "an" at the start.

**If nothing matches**, Quest Viva shows the command's "Unresolved object text", or "I can't see that." if you left it on "Default". As with an unrecognised command, the turn doesn't count. When the pattern has more than one placeholder, the word that failed is added in brackets, so the player can tell which word was wrong: "I can't see that. (fred)". The player can then type `OOPS` followed by the right word, such as `OOPS FRED`, and Quest Viva tries the command again with it.

If you set the unresolved text to "Run script", your script gets two variables: `object`, the text that the player typed, and `key`, the name of the placeholder that failed.

```quest
msg ("You cannot find any '" + object + "' to dig up.")
```

**If more than one object matches**, Quest Viva asks the player which one they mean, and carries on with their answer:

```
> attack rusty
Please choose which 'rusty' you mean:
1: rusty sword
2: rusty shield
```

**If exactly one object matches**, your script runs.

## Writing the script

A good way to write a command's script is as a list of the things that would stop it working, each with its own response, and the success at the end. Work out your checklist first. For an attack command, the target must be an enemy, it must still be alive, and the player must have a weapon. Then turn each one into an `else if`:

```quest
if (not GetBoolean(object, "enemy")) {
  msg ("You should not attack " + GetDisplayName(object) + ".")
}
else if (not GetBoolean(object, "alive")) {
  msg ("It is already dead.")
}
else if (ListCount(FilterByAttribute(ScopeInventory(), "weapon", true)) = 0) {
  msg ("Not advisable without a weapon.")
}
else {
  msg ("You attack the " + GetDisplayAlias(object) + " with all your might.")
  object.alive = false
}
```

It's all one `if`, so the player only sees the message for the first check that fails. Put the checks in the order that gives the most helpful answer: "you have no weapon" is more useful than "it's already dead".

You don't need to check that the object is here, because Quest Viva only found it since it *is* in scope. That changes if you set the command's Scope to a place where the player isn't. See [Scope for commands](/howto/commands/scope).

In text that the player sees, use `GetDisplayAlias` or `GetDisplayName`, not `object.name`. An object's name is its internal name, which is often not what you want to show. To make your responses read correctly for any object, see [Using neutral language](/howto/text/neutral-language).

## Commands for one room

Some commands only make sense in one place, such as `CLIMB` in the room with the drainpipe, or `SWIM` at the river. Rather than testing the player's location in the script, make two commands with the same pattern: a general one, and one in the room.

To add the room command, open the room's _Scripts_ tab. The _Commands_ list at the bottom has its own "+ Add Command" button. The new command shows in the tree below the room. If you made a command in the wrong place, use "Move to…" in its "..." menu in the tree.

Give both commands the pattern `climb`. The room command does the work:

```quest
msg ("You climb the drainpipe and go in through the window.")
MoveObject (game.pov, bedroom)
```

Add the general command below _Commands_, as usual. It handles everywhere else:

```quest
msg ("There is nothing to climb here.")
```

While the player is in the room, the room command wins. For a second room where the player can climb, just add a second room command. You don't need an `if` anywhere.

A command in a room that *contains* other rooms works in all of those rooms, which is an easy way to give a whole area its own words.

## Commands that shouldn't use up a turn

By default, a command's script ends the turn, so turn scripts run. Some commands aren't actions in the game world, such as a HINTS command or a command that lists the player's achievements. In those, call `SuppressTurnscripts`:

```quest
SuppressTurnscripts
msg ("Try looking under things.")
```

The built-in HELP, SAVE, UNDO and transcript commands all do this.

## Changing the commands Quest Viva provides

Quest Viva already understands many commands before you add any:

- movement: `GO NORTH`, `N`, `IN` and `UP`
- `LOOK`, `LOOK AT`, `TAKE`, `DROP`, `INVENTORY`, `OPEN`, `CLOSE` and `WAIT`
- `PUT X IN Y`, `TAKE X FROM Y`, `GIVE X TO Y`, `USE X ON Y`, `ASK X ABOUT Y` and `TELL X ABOUT Y`
- `XYZZY`
- the commands that control the game: `HELP`, `SAVE`, `UNDO`, `QUIT`, `OOPS`, `AGAIN`, `RESTART`, `VERSION` and `TRANSCRIPT`
- about thirty [verbs](/howto/commands/verbs), such as EAT, DRINK, CLIMB, PUSH, PULL, READ and SEARCH

To see all of them:

1. At the top of the tree, click the tree view options button, next to the "Filter..." box.
2. Select "Show Library Elements".
3. Look below _Commands_ and _Verbs_.

Library elements are grey, and you can't edit them.

There are three ways to change one:

- **Change only the text.** If you just want different wording, change the [template](/howto/text/messages) that the command shows, not the command.
- **Add your own version.** Your command with the same pattern wins over the built-in command, because it's defined later. You don't need to do anything else.
- **Replace it completely.** Select the built-in command in the tree, and click "Copy into your game" at the top. Now you have your own copy with the same name. It replaces the library's version completely, and you can change its pattern and script.

  This is also how you turn off a command. Copy it into your game, set the Pattern dropdown to "Regular expression", and type `(?!)`, which is a regular expression that never matches anything.

  You can turn off a built-in verb in the same way. You rarely need to, because your own command with the same pattern usually wins. But a regular expression that puts the verb word in a capture group doesn't win, because [this makes its match strength lower](/howto/commands/regular-expressions#alternatives).

For more about copying library elements into your game, see [Overriding functions](/customise/overriding).

:::note
A script can set `cmd.pattern` during the game. In a game saved in Quest Viva 6.2 or later ([ASL 620](/reference/asl-versions)), the new pattern applies from the next command. In an older game, it has no effect once the command has been matched.

Quest Viva uses the new value as a [regular expression](/howto/commands/regular-expressions). It doesn't convert it the way it converts a simple pattern when the game loads, so write `cmd.pattern = "^frob$"`, not `"frob"`, and `(?<object>.*)`, not `#object#`. To turn off a command during the game, it's usually easier to put a test in its script.
:::

## See also

- [Verbs](/howto/commands/verbs) - when a per-object response is a better fit than a command
- [Before command scripts](/howto/commands/before-command) - letting an object, room or the player step in on any command
- [Commands with two objects](/howto/commands/two-objects) - TIE X TO Y and friends
- [Handling multiple items (and all)](/howto/commands/multiple-items) - letting your command accept `ALL`
- [Scope for commands](/howto/commands/scope) - reaching objects that aren't in the room
- [Regular expressions in commands](/howto/commands/regular-expressions) - patterns the simple form can't express
- [Changing the game's messages](/howto/text/messages) - the parser's own wording
