---
title: Text processor
description: The full list of curly-brace directives, and where in your game they work
sidebar:
  order: 1
---

The text processor lets you put commands inside your game's text, in curly braces. Text that would otherwise always be the same can then show something only once, vary at random, change with an object's state, or become a link that the player can click.

```quest
msg ("You can {command:go to shop:go into the shop}. {if player.coins>10:You have {player.coins} coins, which is more than enough.}")
```

This page is the full reference. Every directive below is one that the engine actually registers, and each one works in both text adventures and gamebooks, unless the table says otherwise.

## Where it runs

The text processor runs on everything that the game **prints**. This includes:

- Room, object and in-room descriptions.
- Everything that a script prints with "Print a message" (`msg`).
- [Templates and dynamic templates](/howto/text/messages). The built-in messages use directives themselves.
- An object's alias, when it shows in printed text, such as "You can see a big settee".
- Page text and page option captions, in a gamebook and in text adventure [Pages](/tutorial/using-pages).
- The captions and options of `ShowMenu` and `Ask`.

It does **not** run on:

- Names and aliases in the _Places and Objects_ and _Inventory_ panes. The player sees the raw `{i:big} settee`. A list alias is no different: it isn't processed either.
- The status bar. Quest Viva shows `game.statusattributes` formats as you wrote them.
- The copy of the command that the player typed.
- An object's **name**, which can only contain letters, numbers, spaces and underscores anyway.
- Anything that you send to the browser yourself with a `JS.` function.

## Using a directive in the editor

Every large text box in the editor has a toolbar above it. Examples are a description, a verb's message and a page's text. The toolbar has these buttons:

- **Bold**, **Italic** and **Underline** put tags around the selected text. They add the HTML tags `<b>`, `<i>` and `<u>`, not the `{b:}` directives. Both work.
- **Page** adds a link to a page that you select from a list.
- **Insert** opens a menu of the other directives, in three groups. The link and image directives ask you to select the target from a list.

The groups in the **Insert** menu are:

- _Links_: Object Link, Command Link and Exit Link.
- _Conditions_: If..., If not..., If in room and If not in room.
- _Other_: Once, Random text and Image.

A gamebook has no objects or exits, so it shows only Once, If..., Random text and Image.

If a directive isn't in the menu, just type it yourself: a directive is only text.

## Showing text conditionally

| Directive | What it does |
|---|---|
| `{if object.attribute:text}` | Shows the text if the attribute is true |
| `{if not object.attribute:text}` | Shows the text if the attribute is false or unset |
| `{if object.attribute=value:text}`<br/>`{if object.attribute<>value:text}` | Compares the attribute with the value as text, so it works for a string or a number. No spaces around the operator, and no quotes around the value |
| `{if object.attribute>value:text}` | Compares as numbers. Also `>=`, `<` and `<=` |
| `{if attribute:text}`<br/>`{if not attribute:text}` | The same, for an attribute on the **game** object. `{if brave:...}` and `{if game.brave:...}` are the same thing |
| `{if counter>value:text}` | A bare name on the left of a comparison works only if the game has an **integer** attribute of that name |
| `{either condition:text}`<br/>`{either condition:text if true\|text if false}`<br/>`{either condition:text if true:text if false}` | Like `{if}`, but the condition is a full [expression](/howto/scripting/writing-code#expressions-and-operators), so it can use functions, `and`, `or` and `not`, and compare strings with double quotes |
| `{select:object.attribute:text 0:text 1:text 2}` | Picks one option by number. The attribute must be a whole number, and options count from zero |
| `{here object:text}` | Shows the text if the object is directly in the player's current room - not if it's carried, and not if it's inside something |
| `{nothere object:text}` | Shows the text if it isn't |
| `{once:text}` | Shows the text the first time only |
| `{notfirst:text}` | Shows the text every time except the first |
| `{random:text 1:text 2:text 3}` | Picks one at random. As many options as you like |

An `{either}` condition ends at the first colon, so you can't use `? :` in it. Use the [`if` function](/reference/functions/variables#if) there instead.

```quest
An old chest. {either chest.isopen:The lid is open.|The lid is shut.}
The beach is long, and the sand almost white. {here mary:You can see Mary {random:paddling in the sea:building a sand castle}.}
```

`{if}` and `{either}` overlap. Use `{if}` for a simple flag or number, and `{either}` when you want an "else" part, or anything that an expression can do:

```quest
{either player.coins > 10 and not shop.closed:You could afford this.|Better keep walking.}
```

`{select}` is for a value that steps through a few states. The `{select:jacket.multistate:open:buttoned:zipped}` form is the usual one. If an option needs to contain a colon, separate the options with `|` instead, and the whole directive uses `|` as its separator.

`{once}` and `{notfirst}` record what they've shown against **the exact text that they appear in**, not against the object. So if two objects have descriptions that are exactly the same, they share the same record, and a `{once:}` in both only shows its text once between them. If that matters, vary the wording.

## Showing values

| Directive | What it does |
|---|---|
| `{object.attribute}` | Prints the value of an attribute |
| `{counter:name}` | Prints an integer attribute of the game object, or `0` if there isn't one |
| `{rndalt:object}` | Prints a name picked at random from the object's [alt](/reference/attributes/all#alt) list |
| `{eval:expression}` | Works out the expression and prints the result |
| `{=expression}` | The same thing, written shorter |

`{object.attribute}` takes only one dot: the part before it is an object name, and the part after it is the attribute. `{game.pov.alias}` doesn't work, because "game.pov" isn't an object name. Use `{=game.pov.alias}` for that.

If the object doesn't have the attribute, the directive shows nothing. If the object doesn't exist, the directive stays on the screen as you wrote it. A true/false attribute shows as "true" or "false", and a list or dictionary shows as "(stringlist)", which is rarely what you want.

```quest
'Hi, {player.alias},' says Mary, 'I've not seen you in a while!'
```

This is the usual way to use the name that the player chose. Note that until you set it, `player.alias` is "me", because the player object uses its own point-of-view alias while it's the one being played. Once you've set it, usually from [`GetInput()`](/howto/scripting/asking-the-player), `{player.alias}` shows what you set.

`{=...}` lets you do anything that an expression can do, but it's less forgiving than the other directives. A mistake in it gives an error when the game runs, rather than leaving the text as you wrote it. If the expression contains nothing but letters, digits and spaces, Quest Viva calls it as a function, so `{=LookOutWindow}` calls your `LookOutWindow` function.

```quest
You are in the {=CapFirst(game.pov.parent.name)}. There are {=ListCount(AllObjects())} objects.
```

## Formatting

| Directive | What it does |
|---|---|
| `{i:text}` | Italic |
| `{b:text}` | Bold |
| `{u:text}` | Underlined |
| `{s:text}` | Struck through |
| `{colour:colour:text}` | Coloured text. `{color:...}` is accepted too |
| `{back:colour:text}` | Coloured background |
| `{img:filename.png}` | Inserts an image |
| `{popup:link text:pop-up text}` | A link that shows the longer text in a pop-up when clicked. Clicking the pop-up closes it |

The colour can be a [named colour](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value), or a hex value such as `#dedede`. Combine the two to highlight text:

```quest
msg ("{colour:white:{back:black:Some highlighted text}}")
```

You can also use HTML tags directly in any text, such as `<b>bold</b>`, `<i>italic</i>`, or a `<span style="color:red">` for anything that the directives don't cover. That's why the editor's Bold, Italic and Underline buttons add HTML tags.

## Links

Four directives turn text into something that the player can click.

| Directive | What clicking it does | Example |
|---|---|---|
| `{object:name}`<br/>`{object:name:text}` | Shows a menu of the object's verbs (Look at, Take and so on), and runs the one the player picks | `{object:torch:the old torch}` |
| `{command:command}`<br/>`{command:command:text}` | Runs the command, just as if the player had typed it | `{command:wait:wait a moment}` |
| `{exit:name}` | Goes through the exit | `{exit:north_exit}` |
| `{page:page}`<br/>`{page:page:text}` | Goes to the page | `{page:guard_intro:talk to the guard}` |

In each directive, the optional last part is the text that the player sees. If you leave it out, the link shows one of these:

- For an object, the object's display alias.
- For a command, the command.
- For an exit, the exit's alias, such as "north".
- For a page, the page's name.

More information about each type of link:

- **Object links** use the object's name, not its alias. The menu shows the same verbs as the _Places and Objects_ pane.
- **Command links** go through the parser like anything typed, so they can run any command that your game understands, including your own: `{command:jump up and down:jump about}`.
- **Exit links** need the exit's name. Exits don't have one by default, so type one in the _Name_ box on the exit's _Exit_ tab. When the player clicks the link, Quest Viva sends "go" and the exit's alias, for example "go north".
- **Page links** work in both kinds of game. In a gamebook, `{page:...}` and `{command:...}` do the same thing: they go to the page. In a text adventure, `{page:...}` links to a [Pages](/tutorial/using-pages) dialogue, and clicking it starts the conversation at that page, as the "Show page" script command does.

To link to a web page, use an ordinary HTML link:

```quest
msg ("Read more on <a href=\"https://questviva.com\">the Quest Viva website</a>.")
```

### Hyperlink settings

The game object's _Interface_ tab has a _Links and menus_ section. The _Appearance_ tab has the links' colour and underlining:

- **Make objects and exits in the text into links**: on by default. If you clear it, `{object:...}` shows ordinary text, and so do the objects and exits in room descriptions. `{command:...}`, `{exit:...}` and `{page:...}` links still show.
- **Link colour** and **Underline links** (on the _Appearance_ tab): how links look.
- **Deactivate a command link once it's been clicked**: each command link stops working after the player clicks it.

In code, these are `game.enablehyperlinks`, `game.defaultlinkforeground`, `game.underlinehyperlinks` and `game.deactivatecommandlinks`.

### Building links in code

These functions build the directive text for you, so you can join it into a message:

- [`ObjectLink(object)`](/reference/functions/internal-core#objectlink) gives `{object:name}`.
- [`CommandLink(command, text)`](/reference/functions/internal-core#commandlink) gives `{command:command:text}`.
- [`GetDisplayNameLink(object, type)`](/reference/functions/core#getdisplaynamelink) gives the object's name with its article, as a link when `type` is `"object"`: "a torch", with "torch" as the link.

```quest
msg ("You could " + CommandLink("wait", "wait here") + ", or pick up " + GetDisplayNameLink(torch, "object") + ".")
```

Two more functions show a link straight away:

- [`DisplayHttpLink(text, url, https)`](/reference/functions/internal-core#displayhttplink) shows a link to a web page. When the third parameter is `true`, it uses `https://`.
- [`DisplayMailtoLink(text, email)`](/reference/functions/user-interface#displaymailtolink) shows an email link.

```quest
DisplayHttpLink ("Quest Viva", "questviva.com", true)
DisplayMailtoLink ("Email the author", "author@example.com")
```

## Nesting, colons and braces

You can put directives inside other directives, as deeply as you like. Quest Viva works out the inner ones after the outer one has chosen its text:

```quest
{if chest.isopen:The lid is open, {random:and the chest is {i:empty}:and something glints inside}.}
```

The colon separates the parts of a directive, so a colon in your own text can split an option in two. `{random:}` and `{select:}` are the ones that catch people out: `{random:He said: hello:She said hi}` has three options, not two. Change the text, or use the `|` separator, which `{select:}` and `{either}` accept.

`{colour:}`, `{command:}`, `{object:}`, `{page:}` and `{popup:}` only split at their first colons, so their last part can contain as many colons as you like.

To show a real curly brace, you usually don't have to do anything. Quest Viva leaves anything that it doesn't recognise as a directive, such as `{brace}` or a `{` with no `}`, just as you wrote it. When it guesses wrong, use `@@@open@@@` and `@@@close@@@`:

```quest
msg ("player.count = @@@open@@@player.count@@@close@@@")
```

This shows `player.count = {player.count}`.

## Errors

If the text processor can't make sense of a directive, it generally leaves it on the screen as you wrote it, rather than giving an error. If `{select:chest.mood:a:b:c}` is showing up word for word, `chest.mood` doesn't exist, isn't a whole number, or is outside the range of the options.

The same goes for an `{if}` comparison with an attribute that the object doesn't have, and for `{object:}`, `{exit:}` and `{rndalt:}` with a name that doesn't exist. If you see your own directive in the game text, check the name.

## What `this` means

In a script, `this` is the object that the script belongs to. In the text processor, `{this.attribute}` is the object of the command that the player has just typed. That's the teapot in X TEAPOT, the lamp in SWITCH ON LAMP, or the first object in PUT BALL IN BOX. That makes it useful in an object's description, and in the messages that its verbs show:

```quest
The {this.alias} is {if this.switchedon:on}{if not this.switchedon:off}.
```

If the object has no alias, `{this.alias}` shows nothing. `{=GetDisplayAlias(this)}` always shows the name that the player sees.

Quest Viva doesn't clear `this` at the end of a turn, so don't rely on it anywhere else. In a room description, or after a command with no object, it still refers to the object from the last command that had one.

To choose what `this` means yourself, set `game.text_processor_this` before you show the text:

```quest
game.text_processor_this = teapot
msg ("The {this.alias} is {if this.capacity<5:not }big enough.")
```

## Your own names for objects

You can give the text processor other names for objects. Put them in a dictionary in `game.text_processor_variables`, with the name as the key and the object as the value:

```quest
game.text_processor_variables = NewDictionary()
dictionary add (game.text_processor_variables, "animal", tiger)
msg ("You can see {object:animal}. {if animal.asleep:It is asleep.}")
```

The names last until you change the dictionary, and they work in `{object.attribute}`, `{if}`, `{either}`, `{object:}`, `{select:}`, `{rndalt:}`, `{here}` and `{nothere}`. While `game.text_processor_this` is set, Quest Viva ignores a `this` item in the dictionary.

## Gamebooks

Everything above works in a gamebook except the directives that need objects and rooms: `{object:}`, `{exit:}`, `{rndalt:}`, `{here}`, `{nothere}` and `{popup:}`. In a gamebook they give an error, because they use functions from the text adventure library. For links, use `{page:}` and `{command:}`, which do the same thing in a gamebook.

In a gamebook, you'll mostly use `{counter:}` and the `{if flag:...}` form with no object name, because a gamebook's counters and flags are just attributes on the game object. For example, `{counter:gold}` reads the value that `SetCounter("gold", 7)` sets.

## Adding your own directives

You can add directives of your own. Do this in the "start" script of the game object, at the top of the _Scripts_ tab.

First, copy the script dictionary onto the game object. That line looks as if it does nothing, but without it you get the error "Cannot modify the contents of this dictionary...".

```quest
game.textprocessorcommands = game.textprocessorcommands
scr => {
  game.textprocessorcommandresult = "<span style=\"color:blue\">" + Mid(section, 6) + "</span>"
}
dictionary add (game.textprocessorcommands, "blue:", scr)
```

`{blue:like this}` now shows in blue. The script gets a local variable, `section`, which holds everything in the braces, including the directive's name, so `Mid(section, 6)` skips past "blue:" to the text. Set `game.textprocessorcommandresult` to whatever should replace the directive.

Quest Viva matches the key that you add against the start of the section, which is why the built-in keys end with a colon. The exceptions are `{if }`, `{either }`, `{here }` and `{nothere }`, which end with a space.

## See also

- [Changing the game's messages](/howto/text/messages) - the built-in text, which is written with these directives
- [Expressions and operators](/reference/expressions) - what you can put in `{either}` and `{=}`
- [Pictures](/howto/media/pictures) - more on `{img:}` and the picture frame
