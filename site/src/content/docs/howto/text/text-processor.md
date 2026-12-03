---
title: Text processor
description: The full list of curly-brace directives, and where in your game they work
sidebar:
  order: 1
---

With the text processor, you can put commands in your game's text, in curly braces. They let text change. For example, text can show something only once, vary at random, or change with an object's state. It can also become a link that the player can click.

```quest
msg ("You can {command:go to shop:go into the shop}. {if player.coins>10:You have {player.coins} coins, which is more than enough.}")
```

This page is the full reference. The engine registers every directive below. Each one works in text adventures and in gamebooks, unless the table says that it does not.

## Where it runs

The text processor runs on everything that the game **prints**. This includes:

- Room, object and in-room descriptions.
- Everything that a script prints with "Print a message" (`msg`).
- [Templates and dynamic templates](/howto/text/messages). The built-in messages use directives themselves.
- An object's alias, when it shows in printed text, such as "You can see a big settee".
- Page text and page option captions, in a gamebook and in text adventure [Pages](/tutorial/using-pages).
- The captions and options of `ShowMenu` and `Ask`.

It does **not** run on:

- Names and aliases in the _Places and Objects_ and _Inventory_ panes. The player sees the raw `{i:big} settee`. A list alias is the same: the text processor does not process it.
- The status bar. Quest Viva shows `game.statusattributes` formats as you wrote them.
- The copy of the command that the player typed.
- An object's **name**, which can only contain letters, numbers, spaces and underscores.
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

For a directive that is not in the menu, type it yourself. You do not need anything more, because a directive is only text.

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

```quest
An old chest. {either chest.isopen:The lid is open.|The lid is shut.}
The beach is long, and the sand almost white. {here mary:You can see Mary {random:paddling in the sea:building a sand castle}.}
```

`{if}` and `{either}` do some of the same things. Use `{if}` for a simple flag or number. Use `{either}` when you want an "else" part, or anything that an expression can do:

```quest
{either player.coins > 10 and not shop.closed:You could afford this.|Better keep walking.}
```

`{select}` is for a value that moves through some states. Usually, use the form `{select:jacket.multistate:open:buttoned:zipped}`. If an option must contain a colon, separate the options with `|`. Then the full directive uses `|` as its separator.

`{once}` and `{notfirst}` record what they showed for **the exact text that they are in**, not for the object. Sometimes two objects have descriptions that are exactly the same. Then they share the same record, so a `{once:}` in both shows its text only one time in total. If this is important, make the text different.

## Showing values

| Directive | What it does |
|---|---|
| `{object.attribute}` | Prints the value of an attribute |
| `{counter:name}` | Prints an integer attribute of the game object, or `0` if there isn't one |
| `{rndalt:object}` | Prints a name picked at random from the object's [alt](/reference/attributes/all#alt) list |
| `{eval:expression}` | Works out the expression and prints the result |
| `{=expression}` | The same thing, written shorter |

`{object.attribute}` takes only one dot. The part before the dot is an object name, and the part after it is the attribute. `{game.pov.alias}` does not work, because "game.pov" is not an object name. For this, use `{=game.pov.alias}`.

If the object does not have the attribute, the directive shows nothing. If the object does not exist, the directive stays on the screen as you wrote it. A true/false attribute shows as "true" or "false". A list or dictionary shows as "(stringlist)", which is not usually what you want.

```quest
'Hi, {player.alias},' says Mary, 'I've not seen you in a while!'
```

This is the usual way to use the name that the player chose. But until you set it, `player.alias` is "me". This is because the player object uses its own point-of-view alias while it is the player. Set the alias, usually from [`GetInput()`](/howto/scripting/asking-the-player). After that, `{player.alias}` shows the value that you set.

`{=...}` lets you do anything that an expression can do. But it is less forgiving than the other directives. If it has a mistake, you get an error when the game runs, not text left as you wrote it. If the expression contains only letters, digits and spaces, Quest Viva calls it as a function. So `{=LookOutWindow}` calls your `LookOutWindow` function.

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

The colour can be a [named colour](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value), or a hex value such as `#dedede`. To highlight text, use the two together:

```quest
msg ("{colour:white:{back:black:Some highlighted text}}")
```

You can also use HTML tags directly in any text. For example, use `<b>bold</b>`, `<i>italic</i>`, or a `<span style="color:red">` for anything that the directives do not do. This is why the editor's Bold, Italic and Underline buttons add HTML tags.

## Links

Four directives change text into something that the player can click.

| Directive | What clicking it does | Example |
|---|---|---|
| `{object:name}`<br/>`{object:name:text}` | Shows a menu of the object's verbs (Look at, Take and so on), and runs the one the player picks | `{object:torch:the old torch}` |
| `{command:command}`<br/>`{command:command:text}` | Runs the command, just as if the player had typed it | `{command:wait:wait a moment}` |
| `{exit:name}` | Goes through the exit | `{exit:north_exit}` |
| `{page:page}`<br/>`{page:page:text}` | Goes to the page | `{page:guard_intro:talk to the guard}` |

In each directive, the optional last part is the text that the player sees. If you do not include it, the link shows one of these:

- For an object, the object's display alias.
- For a command, the command.
- For an exit, the exit's alias, such as "north".
- For a page, the page's name.

More information about each type of link:

- **Object links** use the object's name, not its alias. The menu shows the same verbs as the _Places and Objects_ pane.
- **Command links** go through the parser, as typed commands do. So they can run any command that your game understands, including your own: `{command:jump up and down:jump about}`.
- **Exit links** need the exit's name. By default, exits have no name, so type one in the _Name_ box on the exit's _Exit_ tab. When the player clicks the link, Quest Viva sends "go" and the exit's alias, for example "go north".
- **Page links** work in both kinds of game. In a gamebook, `{page:...}` and `{command:...}` do the same thing: they go to the page. In a text adventure, `{page:...}` links to a [Pages](/tutorial/using-pages) dialogue. Clicking it starts the conversation at that page, as the "Show page" script command does.

To link to a web page, use an ordinary HTML link:

```quest
msg ("Read more on <a href=\"https://questviva.com\">the Quest Viva website</a>.")
```

### Hyperlink settings

The game object's _Interface_ tab has a _Links and menus_ section. The _Appearance_ tab has the links' colour and underlining:

- **Make objects and exits in the text into links**: on by default. If you clear it, `{object:...}` shows ordinary text. The objects and exits in room descriptions also show as ordinary text. `{command:...}`, `{exit:...}` and `{page:...}` links still show.
- **Link colour** and **Underline links** (on the _Appearance_ tab): how links look.
- **Deactivate a command link once it's been clicked**: each command link stops working after the player clicks it.

In code, these are `game.enablehyperlinks`, `game.defaultlinkforeground`, `game.underlinehyperlinks` and `game.deactivatecommandlinks`.

### Building links in code

These functions make the directive text for you, so you can add it to a message:

- [`ObjectLink(object)`](/reference/functions/internal-core#objectlink) gives `{object:name}`.
- [`CommandLink(command, text)`](/reference/functions/internal-core#commandlink) gives `{command:command:text}`.
- [`GetDisplayNameLink(object, type)`](/reference/functions/core#getdisplaynamelink) gives the object's name with its article. When `type` is `"object"`, it is a link: "a torch", with "torch" as the link.

```quest
msg ("You could " + CommandLink("wait", "wait here") + ", or pick up " + GetDisplayNameLink(torch, "object") + ".")
```

Two more functions show a link immediately:

- [`DisplayHttpLink(text, url, https)`](/reference/functions/internal-core#displayhttplink) shows a link to a web page. When the third parameter is `true`, it uses `https://`.
- [`DisplayMailtoLink(text, email)`](/reference/functions/user-interface#displaymailtolink) shows an email link.

```quest
DisplayHttpLink ("Quest Viva", "questviva.com", true)
DisplayMailtoLink ("Email the author", "author@example.com")
```

## Nesting, colons and braces

You can put directives inside other directives, as deep as you want. Quest Viva works out the inner directives after the outer one selects its text:

```quest
{if chest.isopen:The lid is open, {random:and the chest is {i:empty}:and something glints inside}.}
```

The colon separates the parts of a directive. So a colon in your own text can split an option in two. This is a problem mostly in `{random:}` and `{select:}`. For example, `{random:He said: hello:She said hi}` has three options, not two. Change the text, or use the `|` separator, which `{select:}` and `{either}` accept.

`{colour:}`, `{command:}`, `{object:}`, `{page:}` and `{popup:}` split only at their first colons. So their last part can contain as many colons as you want.

To show a real curly brace, you usually do not have to do anything. If Quest Viva does not recognise something as a directive, it leaves it as you wrote it. Examples are `{brace}` and a `{` with no `}`. When Quest Viva gets it wrong, use `@@@open@@@` and `@@@close@@@`:

```quest
msg ("player.count = @@@open@@@player.count@@@close@@@")
```

This shows `player.count = {player.count}`.

## Errors

Usually, if the text processor cannot understand a directive, it leaves the directive on the screen as you wrote it. It does not give an error. For example, if `{select:chest.mood:a:b:c}` shows as you wrote it, there are three possible causes. `chest.mood` does not exist, is not a whole number, or is outside the range of the options.

This is also true for an `{if}` comparison with an attribute that the object does not have. It is also true for `{object:}`, `{exit:}` and `{rndalt:}` with a name that does not exist. If you see your own directive in the game text, check the name.

## What `this` means

In a script, `this` is the object that the script belongs to. In the text processor, `{this.attribute}` is the object of the command that the player typed last. For example, it is the teapot in X TEAPOT, the lamp in SWITCH ON LAMP, and the first object in PUT BALL IN BOX. So it is useful in an object's description, and in the messages that its verbs show:

```quest
The {this.alias} is {if this.switchedon:on}{if not this.switchedon:off}.
```

If the object has no alias, `{this.alias}` shows nothing. `{=GetDisplayAlias(this)}` always shows the name that the player sees.

Quest Viva does not clear `this` at the end of a turn. So do not use it in other places, such as a room description. There, or after a command with no object, it still refers to the object from the last command that had one.

To choose what `this` means yourself, set `game.text_processor_this` before you show the text:

```quest
game.text_processor_this = teapot
msg ("The {this.alias} is {if this.capacity<5:not }big enough.")
```

## Your own names for objects

You can give the text processor other names for objects. Put them in a dictionary in `game.text_processor_variables`. The key is the name, and the value is the object:

```quest
game.text_processor_variables = NewDictionary()
dictionary add (game.text_processor_variables, "animal", tiger)
msg ("You can see {object:animal}. {if animal.asleep:It is asleep.}")
```

The names stay until you change the dictionary. They work in `{object.attribute}`, `{if}`, `{either}`, `{object:}`, `{select:}`, `{rndalt:}`, `{here}` and `{nothere}`. While `game.text_processor_this` is set, Quest Viva ignores a `this` item in the dictionary.

## Gamebooks

Everything above works in a gamebook, except the directives that need objects and rooms. These are `{object:}`, `{exit:}`, `{rndalt:}`, `{here}`, `{nothere}` and `{popup:}`. In a gamebook they give an error, because they use functions from the text adventure library. For links, use `{page:}` and `{command:}`, which are the same in a gamebook.

In a gamebook, you will mostly use `{counter:}` and the `{if flag:...}` form with no object name. This is because a gamebook's counters and flags are attributes on the game object. For example, `{counter:gold}` reads the value that `SetCounter("gold", 7)` sets.

## Adding your own directives

You can add your own directives. Do this in the "start" script of the game object, at the top of the _Scripts_ tab.

First, copy the script dictionary onto the game object. This line seems to do nothing. But without it, you get the error "Cannot modify the contents of this dictionary...".

```quest
game.textprocessorcommands = game.textprocessorcommands
scr => {
  game.textprocessorcommandresult = "<span style=\"color:blue\">" + Mid(section, 6) + "</span>"
}
dictionary add (game.textprocessorcommands, "blue:", scr)
```

`{blue:like this}` now shows in blue. The script gets a local variable, `section`, which holds everything in the braces, including the directive's name. So `Mid(section, 6)` skips "blue:" and gets the text. Set `game.textprocessorcommandresult` to the text that replaces the directive.

Quest Viva compares the key that you add with the start of the section. This is why the built-in keys end with a colon. The exceptions are `{if }`, `{either }`, `{here }` and `{nothere }`, which end with a space.

## See also

- [Changing the game's messages](/howto/text/messages) - the built-in text, which is written with these directives
- [Expressions](/howto/scripting/writing-code#expressions-and-operators) - what you can put in `{either}` and `{=}`
- [Pictures](/howto/media/pictures) - more on `{img:}` and the picture frame
