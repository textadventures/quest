---
title: Regular expressions in commands
description: Write a command pattern as a regular expression when the simple form isn't enough, and capture what the player typed into named variables
---

Most commands do not need a regular expression. The simple "Command pattern" form, such as `attack #object#;strike #object#`, can do alternatives, objects, exits and free text. [How commands work](/howto/commands/how-commands-work) describes it. Use a regular expression when you need something that the simple form cannot do:

- a set of alternative words in the middle of a pattern, without all the combinations
- a limit on what the player can type, such as only digits
- optional words, so that one pattern accepts `ASK MAN ABOUT THE SWORD` and `ASK MAN ABOUT SWORD`
- a pattern where `*`, `+`, `[`, `]`, `|`, `^`, `$` or `\` must match only itself. The simple form escapes only `.`, `?`, `(` and `)`.

To use a regular expression, open the command's _Command_ tab. Change the dropdown next to the Pattern box from "Command pattern" to "Regular expression".

## What a command's regular expression looks like

A **capture group** holds the text that the player types, as `#object#` does in a simple pattern. You write it as `(?<name>...)`. This is an open bracket, a question mark, the group's name in angle brackets, the pattern to match, and a close bracket.

In a command, a group's name must start with `object`, `exit` or `text`. This tells Quest Viva what to look for. If you use a different name, the command fails when it runs, with "command variable names must begin with 'object', 'exit' or 'text'". These names become the variables that your script gets, as with a simple pattern.

A simple pattern is only a short form of a regular expression. Quest Viva changes it to a regular expression when the game loads. So these two are the same command:

```quest
put #object1# on #object2#
```

```quest
^put (?<object1>.*) on (?<object2>.*)$
```

In a simple pattern, each alternative between semicolons becomes one `^...$` section. Then Quest Viva joins the sections with `|`. So `help;?` becomes `^help$|^\?$`.

Capital letters are not important. `PUT HAT ON TABLE` matches the pattern above. So you do not have to allow for capital letters yourself.

### Anchors and greediness

`^` matches the start of the text, and `$` matches the end. Without them, your pattern can match only part of the player's text. So start and end each command pattern with them. `\b` matches a boundary between a word character and a character that is not a word character.

`.*` takes as much text as possible, if the rest of the pattern still matches. For example, with `^greet (?<text1>.*) for (?<text2>.*)$`, the player types `GREET ANNA FOR BOB FOR CAROL`. Then `text1` is "anna for bob", and `text2` is "carol". To make a group take as little text as possible, use `.*?`.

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

So `^set dial to (?<text>\d+\.?\d*)$` accepts `SET DIAL TO 42.5`, but not `SET DIAL TO ABC`. `\.` is an escaped full stop. It matches only a `.`, not "any character".

### Alternatives

Round brackets with `|` in them give a choice of words. If you want to know which word the player used, put the choice in a named group:

```quest
^cheat (?<text1>move|set|get) (?<text2>.+)$
```

`CHEAT SET score 100` gives `text1` = "set" and `text2` = "score 100".

:::caution
When you put words in a capture group, the command's [match strength](/howto/commands/how-commands-work#how-quest-viva-picks-a-command) becomes lower. This is because the strength counts only the characters that match *outside* the groups. For example, you want to catch violent commands and refuse them. This pattern gets only 1 for `HIT BORIS`. Only the space counts, because "hit" and "boris" are both in groups. So the built-in HIT verb, which gets 4, wins:

```quest
^(?<text>hit|slap|kick) (?<object>.+)$
```

Write the alternatives as separate `^...$` sections, with the verb word outside the group. Then the score is 4 again. This is the same as the verb, and when two commands have the same score, the command that is defined later wins. Your command is defined later:

```quest
^hit (?<object>.+)$|^slap (?<object>.+)$|^kick (?<object>.+)$
```

The simple pattern `hit #object#;slap #object#;kick #object#` becomes the same regular expression, and wins over the verb for the same reason. Use the group form only when your script must know which word the player used.
:::

### Backslashes

Quest Viva uses .NET's regular expressions. Microsoft's [quick reference](https://learn.microsoft.com/en-us/dotnet/standard/base-types/regular-expression-language-quick-reference) has the full list of what you can write.

In a command's Pattern box, type the backslashes exactly as the regular expression needs them: `^set dial to (?<text>\d+)$`.

In a Quest script, a regular expression is a usual string, and the backslash is the string escape character. So you must type each backslash two times:

```quest
if (IsRegexMatch("^\\d+$", answer)) {
  msg ("That's a number.")
}
```

If you write `"^\d+$"` there, you get the error "Invalid token in expression".

## Trying a regular expression out

Three functions check a regular expression against a string. This is the quickest way to find out why a pattern does not do what you expect. Add a temporary command that shows the results. Then play the game, and try some strings.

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
- [`GetMatchStrength`](/reference/functions/string#getmatchstrength) gives the number of characters that match outside the capture groups. Here these are "put " and " on ", so it gives 8. Quest Viva compares this number when it [chooses between commands](/howto/commands/how-commands-work#how-quest-viva-picks-a-command).
- [`Populate`](/reference/functions/internal-core#populate) gives a string dictionary of the capture groups and the text that each one matched.

If the string does not match, `GetMatchStrength` and `Populate` give an error. So test with `IsRegexMatch` first.

All three functions look only at the text, not at the objects that are there. Quest Viva matches words to objects later, and only for the command that it chose.

### The cache ID

Each of the three functions has an optional third argument, a cache ID:

- The first call with an ID compiles the regular expression, and keeps it with that name.
- A later call with the same ID and the same regular expression uses the kept one again.
- A call with the same ID and a different regular expression compiles the new one, and replaces the kept one.

A game saved before Quest Viva 6.2 ([ASL 620](/reference/asl-versions)) works differently. It always uses the first regular expression kept with an ID, and ignores a different one that you give later.

This is how the parser stays fast. Each turn, it tests the player's text against each command's pattern. It uses each command's name as the cache ID. A changed regular expression replaces the kept one. So when a script sets `cmd.pattern` during the game, the change applies from the next command (in ASL 620 and later).

In other cases, a cache ID is not often useful. Do not give the argument.

## Using a regular expression elsewhere

You can also use regular expressions outside commands. This script takes a string such as `player.health = 60`. It checks the format, gets the three parts, and uses them. You can make a cheat command for testing from it:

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

To accept the answer to a riddle, check the player's answer against a regular expression, not an exact string. This is more reliable. See [Asking the player](/howto/scripting/asking-the-player#checking-the-answer).

## See also

- [How commands work](/howto/commands/how-commands-work) - simple patterns, and how the parser chooses between commands
- [String functions](/reference/functions/string) - the full signatures for `IsRegexMatch` and `GetMatchStrength`
