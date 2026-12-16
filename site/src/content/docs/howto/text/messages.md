---
title: Changing the game's messages
description: Find and change Quest Viva's built-in responses, vary them at random, and rename the compass directions
---

When the player types something that Quest Viva doesn't recognise, it says "I don't understand your command." If they mistype an object's name, they get "I can't see that." Messages like these can break the flow of your game if they don't match the rest of your writing, but you can change every one of them.

| You want to | Do this |
|---|---|
| Change a built-in message everywhere in your game | [Copy its template into your game](#changing-a-template) and edit it |
| Change what one object says for one verb | Set that verb on the object instead - see [Using verbs](/howto/commands/verbs) |
| Pick a response at random each time | [Vary the template's text](#varying-default-responses) |
| Use different direction names, like port and starboard | [Change the compass templates](#custom-directions) |

## Where the messages come from

None of Quest Viva's game text is built into the engine. Every standard response is a **template** in the language library that you selected when you created the game. For an English game, this is `English.aslx`, which has more than 300 templates. Templates are what let you [write games in other languages](/customise/other-languages).

When you copy a template into your game and change it, your copy replaces the library's version for your game only. The library itself doesn't change.

There are two kinds of template:

- A **template** is text, such as `UnrecognisedCommand`: "I don't understand your command."
- A **dynamic template** is an [expression](/howto/scripting/writing-code#expressions-and-operators), for messages that depend on an object. The object is in a variable called `object`. For example, Quest Viva uses `TakeSuccessful` when the player picks something up:

  ```quest
  WriteVerb(game.pov, "pick") + " " + object.article + " up."
  ```

  This shows "You pick it up." for one object, and "You pick them up." for a plural object. [Using neutral language](/howto/text/neutral-language) explains `WriteVerb` and `article`. A few dynamic templates involve two objects, such as `DefaultGive`, and use `object1` and `object2` instead.

Both kinds go through the [text processor](/howto/text/text-processor) when Quest Viva shows them, and several of the built-in ones already use it.

## Finding the template for a message

Templates are named after what they're for, not what they say, so you'll usually need to search for the text of the message:

1. Click "Raw XML code view" on the toolbar. On a narrow screen, it is in the "More" menu.
2. In the "File:" list, select `English.aslx` below "Included libraries". It opens read-only.
3. Click in the text, and press Ctrl+F (Cmd+F on a Mac).
4. Search for part of the message, such as `understand your`.

The match is in a line like this, which tells you the template's name:

```xml
<template name="UnrecognisedCommand">I don't understand your command.</template>
```

When you're done, close the code view.

## Changing a template

1. At the top of the tree, next to the "Filter..." box, click the "Tree view options" button.
2. Select "Show Library Elements".
3. In the tree, expand "Advanced", then expand "Templates" or "Dynamic Templates". To find a template quickly, type part of its name in the "Filter..." box.
4. Select the template. A message tells you that it comes from a library, so you can't edit it directly.
5. Click "Copy into your game".
6. Change the "Text" field.

You can turn off "Show Library Elements" again afterwards, because your copy stays in the tree, below "Templates" or "Dynamic Templates".

In code view, a changed template is just a `template` or `dynamictemplate` element in your game file, with the same name as the one that it replaces:

```xml
<template name="UnrecognisedCommand">Sorry, I don't know how to do that.</template>
<dynamictemplate name="DefaultKiss">"You'd rather not kiss " + object.article + "."</dynamictemplate>
```

Adding these lines yourself does the same job as copying the template in the tree, which is handy when you want to change several at once. It's also the only way in a gamebook, because the gamebook editor's tree has no Templates section.

You can use a template in your own scripts too. `Template("UnresolvedObject")` gives a template's text, and `DynamicTemplate("TakeSuccessful", lamp)` gives a dynamic template's text for the `lamp` object.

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

`DefaultObjectDescription` is worth changing early. It's what every object that you haven't described yet falls back on, and a line with more character makes an unfinished game feel less unfinished.

## Varying default responses

Seeing "I don't understand your command." every time gets dull. The simplest way to vary a message is the text processor's `{random:...}` command. Set the text of the `UnrecognisedCommand` template to:

```
{random:Eh?:Come again?:Try something else.}
```

Each time, Quest Viva picks one of the three at random.

For a dynamic template, put the same command in the text of the expression. This `DefaultHit` still names the object in one of its responses:

```quest
"{random:You'd rather not.:" + WriteVerb(game.pov, "can't") + " hit " + object.article + ".}"
```

This shows "You'd rather not." or "You can't hit it." Because colons separate the options, no option can contain one. If you need a colon, pick from a list with `PickOneString` instead:

```quest
PickOneString(Split("That would not be nice.;No: you won't do that.", ";"))
```

## Custom directions

On a ship, north and south don't make much sense. This example replaces them with forward, aft, port and starboard. You'll need to change the templates for the direction names, their short forms, and the commands that recognise them. It's easier to paste these into code view than to copy them one at a time.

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

3. Click "Apply", and confirm. This reloads the game from your changed text, so the editor picks up the new names straight away. It also clears your undo history.

The `go` template is the pattern for moving: it lets the player type a direction on its own, such as `forward` or `f`, as well as `go forward`. `lookdir` does the same for `look forward`. Both are [regular expressions](/howto/commands/regular-expressions), so if you add or rename directions, add them to both lists.

Now the compass on each room's _Exits_ tab shows the new names, and exits that you make with it use them. In the game, room descriptions say "You can go forward or aft.", and the compass buttons on the player's screen show the new names too.

**Exits that you made before you changed the templates keep their old names.** Each exit stores its own direction name as its alias. Either change the "Alias" of each one (under "Advanced" on the _Exit_ tab), or, in code view, replace `alias="north"` with `alias="forward"`, and so on.

With only four directions, there's nothing sensible to call the diagonal ones, so leave them off your map.

Players will still try `north`, so it helps to explain. Add a command to your game with this pattern:

```
n;e;w;ne;nw;se;sw;north;south;east;west;northeast;northwest;southeast;southwest
```

Give it a "Print a message" script, for example:

```quest
msg ("On board ship, directions are forward, aft, port and starboard. Port is on the left when you face forward.")
```

`s` isn't in the list, because it's now short for starboard.

You might also want to change the `DefaultHelp` template, which is the text of the HELP command and tells players to type GO NORTH.

## Printing square brackets

When Quest Viva loads a game, it replaces any template name in square brackets, such as `[CompassN]`, with the template's text. This happens everywhere: in descriptions, in messages, even in scripts. Square brackets around anything else, such as "[here]", are left alone.

If you really do want to show a template's name in square brackets, type the HTML code `&#91;` in place of the opening bracket:

```
&#91;CompassN]
```

This shows "[CompassN]". In code view, the `&` itself has to be written as `&amp;`, so it's `&amp;#91;CompassN]`.

## What happens when you publish

When you publish, Quest Viva copies the whole language library into the published game file, including every template that you didn't change. A published game keeps its own copy of the messages as they were when you published it. It keeps working the same way in later versions of Quest Viva, even if the standard wording changes.

That also means that a template change only reaches players when you publish again. It has no effect on a game file that they already have.

## See also

- [Text processor](/howto/text/text-processor) - the directives you can use in a template's text
- [Using neutral language](/howto/text/neutral-language) for writing messages that work for any object
- [Writing a game in another language](/customise/other-languages)
- [template](/reference/elements#template) and [dynamictemplate](/reference/elements#dynamictemplate) in the XML elements reference
- [Template](/reference/functions/string#template) and [DynamicTemplate](/reference/functions/string#dynamictemplate) functions
