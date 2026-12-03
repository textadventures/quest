---
title: How commands work
description: Write command patterns, understand how the parser chooses between them and resolves objects, and change the commands Quest Viva already provides
---

A **command** is a script that runs when the player types text that matches a pattern. You choose the pattern. `SAY HELLO`, `ATTACK THE ZOMBIE`, `CLIMB` and `CHEAT SET score 100` are all commands.

The [tutorial](/tutorial/custom-commands) shows how to add a command. This page tells you about the rest:

- what a pattern can contain
- how Quest Viva decides which command the player meant
- what happens when it cannot find the object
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
- **Name** - the command's internal name. Leave it empty, unless a script must refer to the command, or you want to replace a built-in command with the same name.
- **Unresolved object text** - what to say when the player names an object that the command cannot find. "Default" gives the standard "I can't see that." You can also select "Text" or "Run script".
- **Scope** - where the command looks for objects. If it is empty, the command looks at everything that the player can see. See [Scope for commands](/howto/commands/scope).
- **Script** - what the command does.

## Patterns

Usually, a pattern is only the words that you expect. Capital letters are not important, so the pattern `help` matches `help`, `HELP` and `Help`.

Put semicolons between alternatives. In interactive fiction, a question mark often means the same as HELP. So:

```quest
help;?
```

Add as many synonyms as you can. For each one that you do not add, a player can type something sensible and see "I don't understand your command."

### Placeholders

To let the player name something, put a placeholder in the pattern. There are three types. The name of each placeholder becomes a variable in your script:

| Placeholder | Matches | Your script gets |
|---|---|---|
| `#object#` | an object the player can see | the object |
| `#exit#` | an exit leading out of the room | the exit |
| `#text#` | anything at all | a string |

So you do not have to put each zombie in the pattern:

```quest
attack #object#;strike #object#;hit #object#
```

Now `HIT UNDEAD` matches the pattern. Quest Viva finds the object that "undead" refers to here, and your script gets it in a variable called `object`.

A pattern can have more than one placeholder, but each must have a different name. The name must only *start* with `object`, `exit` or `text`. This tells Quest Viva what to look for:

```quest
say #text_greeting# to #object_listener#
```

If you use a different name, such as `#whatever#`, the command fails when it runs. The error says "command variable names must begin with 'object', 'exit' or 'text'".

The first placeholder takes as much of the text as possible. For example, the pattern is `greet #text1# for #text2#`, and the player types `GREET ANNA FOR BOB FOR CAROL`. Then `text1` is "anna for bob", and `text2` is "carol".

### Punctuation in a pattern

Full stops, question marks and brackets match only themselves. So `what?` matches "what" followed by a question mark. Some other characters have a special meaning in a [regular expression](/howto/commands/regular-expressions): `*`, `+`, `[`, `]`, `|`, `^`, `$` and `\`. In a pattern, these keep their special meaning. To match one of these characters itself, set the dropdown to "Regular expression", and write the full regular expression.

## How Quest Viva picks a command

Each time the player types something, Quest Viva compares it with each command in scope. This includes [verbs](/howto/commands/verbs). A verb is a type of command, with a pattern that Quest Viva makes from the verb's name.

These commands are in scope:

- each command directly below _game_
- the commands in the player's current room
- the commands in each room that contains that room

Quest Viva ignores commands in all other places.

If more than one command matches, Quest Viva uses these rules, in this order:

1. **The strongest match wins.** The match strength is the number of characters that match *outside* the placeholders. For `ATTACK ZOMBIE`, the pattern `attack zombie` gets 13, and `attack #object#` gets 7. So the more specific pattern wins.
2. **If two commands have the same strength, a command in the room wins over a general command.** But a general command with a higher strength still wins.
3. **If not, the command that is defined last wins.** Quest Viva loads your game's commands after the built-in commands. So your command wins over a built-in command with the same pattern.

With the last rule, you can replace a built-in behaviour without changing it. A command with the pattern `help;?` wins over the built-in HELP. A command with the pattern `hit #object#` wins over the built-in HIT verb. In both cases, the strength is the same, and your command is defined later.

### When nothing matches

If no command matches, Quest Viva shows the `UnrecognisedCommand` message. By default, this is "I don't understand your command." You can [change this message](/howto/text/messages) like the other messages.

Nothing else happens. The turn does not count, so turn scripts do not run.

For more control, use the game's `unresolvedcommandhandler` script:

1. On the game's _Features_ tab, select "Show advanced scripts for the game object".
2. Open the game's _Advanced Scripts_ tab.
3. Set "Unresolved command script".

The script gets the player's text in a string variable called `command`:

```quest
msg ("I have no idea what '" + command + "' means.")
```

With this script, you can reply in your game's own style, or keep a list of what players tried. You can also try to understand the text yourself. You do not have to suppress turn scripts in it, because they do not run.

## Matching the object

Quest Viva first chooses the command, and then it finds the object. It never goes back. When it has the best command, that command runs. If it cannot find the object, it says so. It does not try the next best command.

To match a word to an object, Quest Viva looks at each object in scope. It compares the word with the object's display name, and with each of its other names on the _Object_ tab:

- It prefers a word that matches all of the name.
- If there is no such match, a word that matches the start of the name, or the start of a word in it, is enough.

So a "rusty sword" matches `sword` and `rus`. Quest Viva ignores "the", "a" and "an" at the start.

**If nothing matches**, Quest Viva shows the command's "Unresolved object text". If you left it on "Default", it shows "I can't see that." As with an unrecognised command, the turn does not count. When the pattern has more than one placeholder, the word that failed is added in brackets, for example "I can't see that. (fred)". This tells the player which word was wrong. The player can then type `OOPS FRED`, and Quest Viva tries the command again with the new word.

If you set the unresolved text to "Run script", your script gets two variables. `object` is the text that the player typed. `key` is the name of the placeholder that failed.

```quest
msg ("You cannot find any '" + object + "' to dig up.")
```

**If more than one object matches**, Quest Viva asks the player which one they mean. Then it continues with their answer:

```
> attack rusty
Please choose which 'rusty' you mean:
1: rusty sword
2: rusty shield
```

**If exactly one object matches**, your script runs.

## Writing the script

A good way to write a command's script is as a list of the things that stop it. Give each one its own response, and put the success at the end. First, make your list. For an attack command, the target must be an enemy, it must be alive, and the player must have a weapon. Then make each item an `else if`:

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

It is all one `if`, so the player sees only the message of the first check that fails. Put the checks in the order that gives the most useful answer. For example, "you have no weapon" is more useful than "it's already dead".

You do not have to check that the object is here. Quest Viva found the object only because it *is* in scope. This is not true if you set the command's Scope to a place where the player is not. See [Scope for commands](/howto/commands/scope).

In text that the player sees, use `GetDisplayAlias` or `GetDisplayName`, not `object.name`. An object's name is its internal name, which is often not what you want to show. To make your responses correct for any object, see [Using neutral language](/howto/text/neutral-language).

## Commands for one room

Some commands are useful in only one place. Examples are `CLIMB` in the room with the drainpipe, and `SWIM` at the river. Do not test the player's location in the script. Make two commands with the same pattern: a general command, and a command in the room.

To add the room command, open the room's _Scripts_ tab. The _Commands_ list at the bottom has its own "+ Add Command" button. The new command shows in the tree below the room. If you made a command in the wrong place, use "Move to…" in its "..." menu in the tree.

Give both commands the pattern `climb`. The room command does the work:

```quest
msg ("You climb the drainpipe and go in through the window.")
MoveObject (game.pov, bedroom)
```

Add the general command below _Commands_, as usual. It handles all the other places:

```quest
msg ("There is nothing to climb here.")
```

While the player is in the room, the room command wins. For a second room where the player can climb, add a second room command. You do not need an `if` anywhere.

A command in a room that *contains* other rooms works in all of those rooms. This is an easy way to give a full area its own words.

## Commands that shouldn't use up a turn

By default, a command's script ends the turn, so turn scripts run. Some commands are not actions in the game world, for example a HINTS command or a command that lists the player's achievements. In these commands, call `SuppressTurnscripts`:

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
- approximately thirty [verbs](/howto/commands/verbs), such as EAT, DRINK, CLIMB, PUSH, PULL, READ and SEARCH

To see all of them:

1. At the top of the tree, click the tree view options button, next to the "Filter..." box.
2. Select "Show Library Elements".
3. Look below _Commands_ and _Verbs_.

Library elements are grey, and you cannot edit them.

There are three ways to change one:

- **Change only the text.** If you want only different text, change the [template](/howto/text/messages) that the command shows, not the command.
- **Add your own version.** Your command with the same pattern wins over the built-in command, because it is defined later. You do not have to do anything more.
- **Replace it completely.** Select the built-in command in the tree, and click "Copy into your game" at the top. Now you have your own copy with the same name. It replaces the library's version completely, and you can change its pattern and script.

  You can also use this to turn off a command. Copy it into your game, and set the Pattern dropdown to "Regular expression". Then type `(?!)`. This regular expression never matches anything.

  You can turn off a built-in verb in the same way. Usually you do not have to, because your own command with the same pattern wins. But a regular expression that puts the verb word in a capture group does not win, because [this makes its match strength lower](/howto/commands/regular-expressions#alternatives).

For more about copying library elements into your game, see [Overriding functions](/customise/overriding).

:::note
A script can set `cmd.pattern` during the game. In a game saved in Quest Viva 6.2 or later ([ASL 620](/reference/asl-versions)), the new pattern applies from the next command. In an older game, it has no effect when the command has matched.

Quest Viva uses the new value as a [regular expression](/howto/commands/regular-expressions). It does not change it as it does a simple pattern when the game loads. So write `cmd.pattern = "^frob$"`, not `"frob"`, and `(?<object>.*)`, not `#object#`. To turn off a command during the game, it is usually easier to put a test in its script.
:::

## See also

- [Verbs](/howto/commands/verbs) - when a per-object response is a better fit than a command
- [Before command scripts](/howto/commands/before-command) - letting an object, room or the player step in on any command
- [Commands with two objects](/howto/commands/two-objects) - TIE X TO Y and friends
- [Handling multiple items (and all)](/howto/commands/multiple-items) - letting your command accept `ALL`
- [Scope for commands](/howto/commands/scope) - reaching objects that aren't in the room
- [Regular expressions in commands](/howto/commands/regular-expressions) - patterns the simple form can't express
- [Changing the game's messages](/howto/text/messages) - the parser's own wording
