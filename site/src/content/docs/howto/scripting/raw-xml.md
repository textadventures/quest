---
title: Editing the raw XML
description: Edit your whole game file, and its libraries, as XML - what it's good for, and how to do it safely
---

A Quest Viva game file is XML. Every room, object, verb, function and script in your game is an element in that file, and the editor is a way of filling in those elements without having to look at the XML. The "Raw XML code view" button on the toolbar shows you the file itself.

Don't confuse this with the "Code view" button below a script. That button shows a single script as [Quest script code](/howto/scripting/writing-code), and you'll use it every day. The raw XML view edits the whole file at once, and it's for the jobs that the editor can't do.

## When to use it

- **To find the line that caused an error.** In Preview, an error tells you which script it's in, and has a link to it. A published game doesn't, so when a player reports an error, search for the expression that the message quotes:
  1. Open the raw XML view.
  2. Press Ctrl+F (Cmd+F on a Mac).
  3. Paste the code from the message into the search box.

  Bear in mind that the same text might be in more than one place.
- **To edit a library.** Select the library in the "File:" list at the top of the panel, not your game file. See [Editing a library](/customise/libraries#editing-a-library). The list also has the built-in libraries that come with the engine, marked "read-only". You can read them to see how something works, but you can't change them. To change one, copy the parts that you need into your own game.
- **To make the same change in many places.** Renaming an attribute on two dozen objects, or moving a group of objects into a new room, is much quicker as a find-and-replace than as two dozen changes in the editor.
- **To move or copy whole elements,** including from one game to another.

You can make objects, functions and other elements here by hand, but it's almost never worth it. Let the editor do that.

## Applying changes, and what happens if you make a mistake

Editing the text doesn't change anything until you click "Apply". The editor asks you to confirm first, because applying loads the whole game again from your text, so your undo history is lost.

If the XML has mistakes, or Quest Viva can't load it as a game, the editor doesn't apply the change:

- The error shows in a red bar at the top of the panel.
- Your text stays as you left it, so you can fix it.
- The game that's open doesn't change.

So you can't damage a loaded game by typing something wrong here.

You can still leave your game in a state that fails to load the *next* time you open it, so make a backup before a large change: click File, and then "Backup…". If a game file doesn't load, the editor shows a "Fix in Safe Mode" option, which opens the same raw XML editor on the file so that you can repair it.

## Moving, copying and deleting elements

In XML, every start tag must have a matching end tag, and an element can be hundreds of lines long. Rather than trying to select one by eye, fold it first:

1. Find the fold marker on the left of the line that starts the element.
2. Click the fold marker. The whole element becomes one line.
3. Cut, copy or delete that line.

That way, you know that you've got all of the element, and nothing else.

## Finding XML errors

Folding is also the quickest way to find a tag that has no matching tag. If you can fold the `asl` element at the top of the file (or the `library` element, in a library file), the XML is well formed. If you can't, work down the file, folding everything that will fold. The problem is in whatever won't, and once you've fixed it, that will fold too.

This only tells you about the XML. A mistake in a script, such as a missing bracket in an expression, is perfectly valid XML, and you won't find it until that line runs in the game.

## Using an external code editor

For bigger jobs, you might prefer a general code editor, such as [Visual Studio Code](https://code.visualstudio.com/). There are lots of them, and most are free. This works best when your game is a file in a folder, as it is in the desktop app. Close the game in Quest Viva before you edit the file in another editor, so that one doesn't write over the other's changes.

When you open a Quest Viva game or library, set the file's language to XML if the editor doesn't do that itself. The colours then help you to see what's XML and what's the text that your players read, and you can fold elements, as above.

### Find and replace

If your game uses libraries, use "find in files", which searches all the files in the game folder at once.

Most code editors, and the raw XML view too, support regular expressions in find and replace, which can turn a long, tedious change into a single step.

Suppose that two dozen objects each have a `look` script that prints a description and then some statistics, and you'd rather have a type that prints a `desc` attribute and then the statistics. With one regular expression replace, you can take the description text out of each `look` script and write it as a `desc` attribute. You won't need this often, but when you do, it saves you hours.

In the raw XML view, and in any other code view in the editor, you can use these keys:

| Keys | Mac | Does |
|---|---|---|
| Ctrl+F | Cmd+F | Opens Find. It has buttons to match case, match whole words, and use regular expressions |
| Ctrl+H | Cmd+Option+F | Opens Find, with the Replace row |
| Ctrl+Alt+G | Cmd+Option+G | Goes to a line. Type `12`, or `12:5` for line 12, column 5 |

### Spell checking

Many code editors have a spell checker, either built in or as an extension. Running one on your game file is a quick way to catch typos in room and object descriptions.

### Comparing files

If you end up with two versions of a file, each with changes that the other doesn't have, most code editors can show them side by side with the differences highlighted. Some need an extension for this.

## See also

- [Writing code](/howto/scripting/writing-code) - editing a single script as code
- [Editing a library](/customise/libraries#editing-a-library)
- [The anatomy of a Quest Viva game](/tutorial/anatomy-of-a-quest-viva-game) - what the elements in the file are
