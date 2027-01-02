---
title: Regular expressions in commands
description: Write a command pattern as a regular expression when the simple form isn't enough, and capture what the player typed into named variables
---

Most commands don't need a regular expression. The simple "Command pattern" form, such as `attack #object#;strike #object#`, covers alternatives, objects, exits and free text, and is described in [How commands work](/howto/commands/how-commands-work). Use a regular expression when you need something that the simple form can't do:

- a set of alternative words in the middle of a pattern, without writing out every combination
- a limit on what the player can type, such as only digits
- optional words, so that one pattern accepts `ASK MAN ABOUT THE SWORD` and `ASK MAN ABOUT SWORD`
- a pattern where `*`, `+`, `[`, `]`, `|`, `^`, `$` or `\` must match only itself. The simple form escapes only `.`, `?`, `(` and `)`.

To use a regular expression, open the command's _Command_ tab. Change the dropdown next to the Pattern box from "Command pattern" to "Regular expression".

## What a command's regular expression looks like

A **capture group** stands in for what the player types, as `#object#` does in a simple pattern. It's written `(?<name>...)`: an open bracket, a question mark, the group's name in angle brackets, the pattern to match, and a close bracket.

In a command, a group's name must start with `object`, `exit` or `text`, so that Quest Viva knows what to match it against. Any other name makes the command fail when it runs, with "command variable names must begin with 'object', 'exit' or 'text'". These names become the variables that your script gets, just as with a simple pattern.

In fact, a simple pattern is only a short form of a regular expression, which Quest Viva converts when the game loads. These two are the same command:

```quest
put #object1# on #object2#
```

```quest
^put (?<object1>.*) on (?<object2>.*)$
```

In a simple pattern, each alternative between semicolons becomes one `^...$` section, and the sections are joined with `|`, so `help;?` becomes `^help$|^\?$`.

Capital letters don't matter (`PUT HAT ON TABLE` matches the pattern above), so you don't need to allow for them yourself.

### Anchors and greediness

`^` matches the start of the text, and `$` matches the end. Without them, your pattern can match just part of what the player typed, so start and end every command pattern with them. `\b` matches a boundary between a word character and a character that isn't a word character.

`.*` takes as much text as it can while still letting the rest of the pattern match. For example, with `^greet (?<text1>.*) for (?<text2>.*)$`, if the player types `GREET ANNA FOR BOB FOR CAROL`, then `text1` is "anna for bob" and `text2` is "carol". To make a group take as little as possible instead, use `.*?`.

### Character classes

```
\d    Any digit
\D    Any non-digit
\w    Any word character (digit or letter)
\W    Any non-word character
\s    Any white space (space, tab, return)
\S    Anything that is not white space
.     Anything except a line break
```

Square brackets make your own class:

```
[aeiou]     Any single character in the group aeiou
[^aeiou]    Any single character not in the group aeiou
[a-mA-M]    Any letter from A to M, upper or lower case
```

### Quantifiers

`?` means zero or one, `+` means one or more, and `*` means zero or more. Curly brackets give an exact number or a range:

```
\d{2,5}      Between 2 and 5 digits
[aeiou]{4}   Exactly 4 vowels
```

So `^set dial to (?<text>\d+\.?\d*)$` accepts `SET DIAL TO 42.5`, but not `SET DIAL TO ABC`. The `\.` is an escaped full stop, which matches only a `.`, not "any character".

### Alternatives

Round brackets with `|` in them give a choice of words. If you want to know which word the player used, put the choice in a named group:

```quest
^cheat (?<text1>move|set|get) (?<text2>.+)$
```

`CHEAT SET score 100` gives `text1` = "set" and `text2` = "score 100".

:::caution
Putting words in a capture group lowers the command's [match strength](/howto/commands/how-commands-work#how-quest-viva-picks-a-command), because strength only counts the characters that match *outside* the groups. Say you want to catch violent commands and refuse them. This pattern scores only 1 for `HIT BORIS` (just the space, because "hit" and "boris" are both in groups), so the built-in HIT verb, which scores 4, wins:

```quest
^(?<text>hit|slap|kick) (?<object>.+)$
```

Writing the alternatives as separate `^...$` sections, with the verb word outside the group, brings the score back up to 4. That ties with the verb, and a tie goes to whichever command is defined later, which is yours:

```quest
^hit (?<object>.+)$|^slap (?<object>.+)$|^kick (?<object>.+)$
```

The simple pattern `hit #object#;slap #object#;kick #object#` becomes the same regular expression, and beats the verb for the same reason. Only use the group form when your script needs to know which word the player used.
:::

### Backslashes

Quest Viva uses .NET's regular expressions. Microsoft's [quick reference](https://learn.microsoft.com/en-us/dotnet/standard/base-types/regular-expression-language-quick-reference) has the full list of what you can write.

In a command's Pattern box, type the backslashes exactly as the regular expression needs them: `^set dial to (?<text>\d+)$`.

In a Quest script, a regular expression is an ordinary string, and the backslash is the string escape character, so you must type every backslash twice:

```quest
if (IsRegexMatch("^\\d+$", answer)) {
  msg ("That's a number.")
}
```

If you write `"^\d+$"` there, you get the error "Invalid token in expression".

## Trying a regular expression out

Three functions check a regular expression against a string, which is the quickest way to find out why a pattern isn't doing what you expect. Add a temporary command that shows the results, then play the game and try a few strings.

```quest
regex = "put (?<object1>.*) on (?<object2>.*)"
IsRegexMatch(regex, "put hat on table")
=> true
GetMatchStrength(regex, "put hat on table")
=> 8
Populate(regex, "put hat on table")
=> Dictionary: object1 = hat;object2 = table
```

- [`IsRegexMatch`](/reference/functions/string#isregexmatch) gives true or false.
- [`GetMatchStrength`](/reference/functions/string#getmatchstrength) gives the number of characters that match outside the capture groups: here that's "put " and " on ", so 8. This is the number that Quest Viva compares when it [chooses between commands](/howto/commands/how-commands-work#how-quest-viva-picks-a-command).
- [`Populate`](/reference/functions/internal-core#populate) gives a string dictionary of the capture groups and the text that each one matched.

If the string doesn't match, `GetMatchStrength` and `Populate` give an error, so test with `IsRegexMatch` first.

All three functions only look at the text, not at which objects are there. Quest Viva matches words to objects later, and only for the command that it has chosen.

### The cache ID

Each of the three functions has an optional third argument, a cache ID:

- The first call with an ID compiles the regular expression, and keeps it with that name.
- A later call with the same ID and the same regular expression reuses it.
- A call with the same ID and a different regular expression compiles the new one, and replaces the kept one.

A game saved before Quest Viva 6.2 ([ASL 620](/reference/asl-versions)) works differently: it always uses the first regular expression kept with an ID, and ignores a different one that you give later.

This is how the parser stays fast. Every turn, it tests what the player typed against every command's pattern, using each command's name as the cache ID. Because a changed regular expression replaces the kept one, a script that sets `cmd.pattern` during the game takes effect from the next command (in ASL 620 and later).

Otherwise, a cache ID is rarely worth it, so leave the argument out.

## Using a regular expression elsewhere

Regular expressions aren't only for commands. This script takes a string such as `player.health = 60`, checks the format, gets the three parts, and uses them. It could be the basis of a cheat command for testing:

```quest
regex = "^(?<object>.+)\\.(?<attribute>\\S+)\\s*=\\s*(?<value>.+)$"
if (not IsRegexMatch(regex, text)) {
  error ("Sorry, wrong format")
}
dict = Populate(regex, text)
obj = GetObject(StringDictionaryItem(dict, "object"))
if (obj = null) {
  error ("Sorry, object not recognised")
}
att = StringDictionaryItem(dict, "attribute")
value = Eval(StringDictionaryItem(dict, "value"))
set (obj, att, value)
```

Checking the player's answer against a regular expression, rather than an exact string, is also a more reliable way to accept the answer to a riddle. See [Asking the player](/howto/scripting/asking-the-player#checking-the-answer).

## See also

- [How commands work](/howto/commands/how-commands-work) - simple patterns, and how the parser chooses between commands
- [String functions](/reference/functions/string) - the full signatures for `IsRegexMatch` and `GetMatchStrength`
