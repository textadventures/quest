---
title: Changing the game's messages
description: Find and change Quest Viva's built-in responses, vary them at random, and rename the compass directions
---

When the player types something that Quest Viva does not recognise, it says "I don't understand your command." If the player types an object's name incorrectly, they see "I can't see that." If messages like these do not match the rest of your writing, they can interrupt the flow of your game. You can change all of them.

| You want to | Do this |
|---|---|
| Change a built-in message everywhere in your game | [Copy its template into your game](#changing-a-template) and edit it |
| Change what one object says for one verb | Set that verb on the object instead - see [Using verbs](/howto/commands/verbs) |
| Pick a response at random each time | [Vary the template's text](#varying-default-responses) |
| Use different direction names, like port and starboard | [Change the compass templates](#custom-directions) |

## Where the messages come from

None of Quest Viva's game text is in the engine. Each standard response is a **template** in the language library that you selected when you made the game. For an English game, this is `English.aslx`, which has more than 300 templates. Templates are what let you [write games in other languages](/customise/other-languages).

When you copy a template into your game and change it, your copy replaces the library's version, but only for your game. The library does not change.

There are two kinds of template:

- A **template** is text, such as `UnrecognisedCommand`: "I don't understand your command."
- A **dynamic template** is an [expression](/howto/scripting/writing-code#expressions-and-operators), for messages that depend on an object. The object is in a variable called `object`. For example, Quest Viva uses `TakeSuccessful` when the player picks something up:

  ```quest
  WriteVerb(game.pov, "pick") + " " + object.article + " up."
  ```

  This shows "You pick it up." for one object, and "You pick them up." for a plural object. [Using neutral language](/howto/text/neutral-language) explains `WriteVerb` and `article`. Some dynamic templates are about two objects, such as `DefaultGive`. These use `object1` and `object2`.

Quest Viva sends both kinds through the [text processor](/howto/text/text-processor) when it shows them. Some of the built-in templates already use it.

## Finding the template for a message

A template's name tells you what it is for, not what it says. So usually you must search for the text of the message:

1. Click "Raw XML code view" on the toolbar. On a narrow screen, it is in the "More" menu.
2. In the "File:" list, select `English.aslx` below "Included libraries". It opens read-only.
3. Click in the text, and press Ctrl+F (Cmd+F on a Mac).
4. Search for part of the message, such as `understand your`.

The match is in a line like this, which gives the template's name:

```xml
<template name="UnrecognisedCommand">I don't understand your command.</template>
```

When you finish, close the code view.

## Changing a template

1. At the top of the tree, next to the "Filter..." box, click the "Tree view options" button.
2. Select "Show Library Elements".
3. In the tree, expand "Advanced", then expand "Templates" or "Dynamic Templates". To find a template quickly, type part of its name in the "Filter..." box.
4. Select the template. A message tells you that it comes from a library, so you cannot edit it directly.
5. Click "Copy into your game".
6. Change the "Text" field.

After this, you can turn off "Show Library Elements" again. Your copy stays in the tree, below "Templates" or "Dynamic Templates".

In code view, a changed template is a `template` or `dynamictemplate` element in your game file. It has the same name as the template that it replaces:

```xml
<template name="UnrecognisedCommand">Sorry, I don't know how to do that.</template>
<dynamictemplate name="DefaultKiss">"You'd rather not kiss " + object.article + "."</dynamictemplate>
```

If you add these lines yourself, the result is the same as when you copy the template in the tree. This is useful when you want to change many templates at the same time. It is also the only way in a gamebook, because the gamebook editor's tree has no Templates section.

You can also use a template in your own scripts. `Template("UnresolvedObject")` gives a template's text. `DynamicTemplate("TakeSuccessful", lamp)` gives a dynamic template's text for the `lamp` object.

## The ones most games change

| Name | Kind | Default text |
|---|---|---|
| `UnrecognisedCommand` | template | "I don't understand your command." |
| `UnresolvedObject` | template | "I can't see that." |
| `UnresolvedLocation` | template | "You can't go there." |
| `DefaultObjectDescription` | template | "Nothing out of the ordinary." |
| `DefaultSelfDescription` | template | "Looking good." (what LOOK AT ME says) |
| `NotCarryingAnything` | template | "You are not carrying anything." |
| `NoKey` | template | "You do not have the key." |
| `DefaultHelp` | template | the whole text of the HELP command |
| `TakeUnsuccessful` | dynamic | "You can't take it." |
| `DefaultSpeakTo` | dynamic | "He says nothing." |
| `LookAtDarkness` | dynamic | "It is too dark to make anything out." |
| `PronounResolved` | dynamic | "(the lamp)": shown when the player types IT, HIM, HER or THEM, to say which object that meant. Set it to `""` to show nothing |

It is a good idea to change `DefaultObjectDescription` early. Every object that you did not describe yet uses it. So a line with more character makes an unfinished game seem less unfinished.

## Varying default responses

It is boring to see "I don't understand your command." every time. The easiest way to vary a message is the text processor's `{random:...}` command. Set the text of the `UnrecognisedCommand` template to:

```
{random:Eh?:Come again?:Try something else.}
```

Each time, Quest Viva selects one of the three at random.

For a dynamic template, put the same command in the text of the expression. This `DefaultHit` still names the object in one of its responses:

```quest
"{random:You'd rather not.:" + WriteVerb(game.pov, "can't") + " hit " + object.article + ".}"
```

This shows "You'd rather not." or "You can't hit it." Colons separate the options, so no option can contain a colon. If you need a colon, use `PickOneString` to select from a list:

```quest
PickOneString(Split("That would not be nice.;No: you won't do that.", ";"))
```

## Custom directions

On a ship, north and south do not make much sense. This example replaces them with forward, aft, port and starboard. You must change the templates for the direction names, their short forms, and the commands that recognise them. It is easier to paste these into code view than to copy them one at a time.

1. Click "Raw XML code view" on the toolbar.
2. Paste these lines on a new line after `<include ref="Core.aslx" />`:

   ```xml
   <template name="CompassN">forward</template>
   <template name="CompassS">aft</template>
   <template name="CompassW">port</template>
   <template name="CompassE">starboard</template>
   <template name="CompassNShort">f</template>
   <template name="CompassSShort">a</template>
   <template name="CompassWShort">p</template>
   <template name="CompassEShort">s</template>
   <template templatetype="command" name="go"><![CDATA[^go to (?<exit>.*)$|^go (?<exit>.*)$|^(?<exit>forward|aft|port|starboard|in|out|up|down|f|a|p|s|o|u|d)$]]></template>
   <template templatetype="command" name="lookdir"><![CDATA[^look (?<exit>forward|aft|port|starboard|in|out|up|down|f|a|p|s|o|u|d)$]]></template>
   ```

3. Click "Apply", and confirm. This loads the game again from the text that you changed, so the editor uses the new names immediately. But it also clears your undo history.

The `go` template is the pattern for moving. With it, the player can type a direction alone, such as `forward` or `f`, or `go forward`. `lookdir` does the same for `look forward`. Both are [regular expressions](/howto/commands/regular-expressions). So if you add or rename directions, add them to both lists.

Now the compass on each room's _Exits_ tab shows the new names, and exits that you make with it use them. In the game, room descriptions say "You can go forward or aft." The compass buttons on the player's screen also show the new names.

**Exits that you made before you changed the templates keep their old names.** Each exit keeps its own direction name as its alias. Change the "Alias" of each one, below "Advanced" on the _Exit_ tab. Or, in code view, replace `alias="north"` with `alias="forward"`, and do the same for the other directions.

With only four directions, there are no good names for the diagonal directions. Do not use them on your map.

Players still try `north`, so it helps to explain. Add a command to your game with this pattern:

```
n;e;w;ne;nw;se;sw;north;south;east;west;northeast;northwest;southeast;southwest
```

Give it a "Print a message" script, for example:

```quest
msg ("On board ship, directions are forward, aft, port and starboard. Port is on the left when you face forward.")
```

`s` is not in the list, because it is now short for starboard.

You possibly also want to change the `DefaultHelp` template. This is the text of the HELP command, which tells players to type GO NORTH.

## Printing square brackets

When Quest Viva loads a game, it replaces each template name in square brackets, such as `[CompassN]`, with the template's text. This happens everywhere: in descriptions, in messages, and also in scripts. Square brackets around other text, such as "[here]", do not change.

To show a template's name in square brackets, type the HTML code `&#91;` in place of the opening bracket:

```
&#91;CompassN]
```

This shows "[CompassN]". In code view, you must write the `&` as `&amp;`, so it is `&amp;#91;CompassN]`.

## What happens when you publish

When you publish, Quest Viva copies the full language library into the published game file. This includes every template that you did not change. A published game keeps its own copy of the messages as they were when you published it. So it continues to work in the same way in later versions of Quest Viva, even if the standard text changes.

This also means that a template change gets to players only when you publish again. It does not change a game file that they already have.

## See also

- [Text processor](/howto/text/text-processor) - the directives you can use in a template's text
- [Using neutral language](/howto/text/neutral-language) for writing messages that work for any object
- [Writing a game in another language](/customise/other-languages)
- [template](/reference/elements#template) and [dynamictemplate](/reference/elements#dynamictemplate) in the XML elements reference
- [Template](/reference/functions/string#template) and [DynamicTemplate](/reference/functions/string#dynamictemplate) functions
