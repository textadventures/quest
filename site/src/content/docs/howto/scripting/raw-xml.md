---
title: Editing the raw XML
description: Edit your whole game file, and its libraries, as XML - what it's good for, and how to do it safely
---

A Quest Viva game file is XML. Each room, object, verb, function and script in your game is an element in that file. The editor lets you fill in these elements, and you do not have to look at the XML. The "Raw XML code view" button on the toolbar shows you the file itself.

This is different from the "Code view" button below a script. That button shows one script as [Quest script code](/howto/scripting/writing-code), and you use it every day. The raw XML view edits the full file at one time. Use it for the jobs that the editor cannot do.

## When to use it

- **To find the line that caused an error.** In Preview, an error tells you which script it is in, and has a link to it. A published game does not do this. So when a player tells you about an error, use the expression that the message shows:
  1. Open the raw XML view.
  2. Press Ctrl+F (Cmd+F on a Mac).
  3. Paste the code from the message into the search box.

  Remember that the same text can be in more than one place.
- **To edit a library.** Select the library in the "File:" list at the top of the panel, not your game file. See [Editing a library](/customise/libraries#editing-a-library). The list also has the built-in libraries that come with the engine, marked "read-only". You can read them to see how something works, but you cannot change them. To change one, copy the parts that you need into your own game.
- **To make the same change in many places.** For example, you want to change the name of an attribute on 24 objects, or move a group of objects into a new room. A find-and-replace is much quicker than 24 changes in the editor.
- **To move or copy full elements.** You can also copy them from one game to a different game.

You can make objects, functions and other elements here yourself. But it is almost never worth it. Let the editor make them.

## Applying changes, and what happens if you make a mistake

When you edit the text, nothing changes yet. Click "Apply". The editor asks you to confirm first, because it loads the full game again from your text. Then your undo history is lost.

Sometimes the text is not correct. The XML can have mistakes, or Quest Viva cannot load it as a game. Then the editor does not apply the change:

- The error shows in a red bar at the top of the panel.
- Your text stays as it is, so you can correct it.
- The game that is open does not change.

So you cannot damage a loaded game if you type something wrong here.

But your change can possibly stop the game from loading the *next* time that you open it. So make a backup before a large change: click File, and then "Backup…". If a game file does not load, the editor shows a "Fix in Safe Mode" option. This opens the same raw XML editor on the file, so you can repair it.

## Moving, copying and deleting elements

In XML, each start tag must have a matching end tag, and an element can have hundreds of lines. Do not try to select an element by eye. First, fold it:

1. Find the fold marker on the left of the line that starts the element.
2. Click the fold marker. The full element becomes one line.
3. Cut, copy or delete that line.

Then you are sure that you have all of the element, and nothing else.

## Finding XML errors

Folding is also the quickest way to find a tag that has no matching tag. If you can fold the `asl` element at the top of the file, the XML is correct. In a library file, fold the `library` element. If you cannot fold it, go down the file, and fold each element that you can. The problem is in an element that you cannot fold. When you correct the problem, you can fold that element.

This only tells you about the XML. A mistake in a script, such as a missing bracket in an expression, is correct XML. You find it only when that line runs in the game.

## Using an external code editor

For larger jobs, you can use a general code editor, such as [Visual Studio Code](https://code.visualstudio.com/). There are many code editors, and most are free. This works best when your game is a file in a folder, as it is in the desktop app. Close the game in Quest Viva before you edit the file in a different editor. Then one editor does not write over the changes from the other.

When you open a Quest Viva game or library, set the file's language to XML, if the editor does not do this itself. The colours then show what is XML and what is the text that your players read. And you can fold elements, as above.

### Find and replace

If your game uses libraries, use "find in files". It searches all the files in the game folder at one time.

Most code editors can use regular expressions in find and replace. The raw XML view can also use them. Then you can make a long, boring change in one step.

For example, 24 objects each have a `look` script. Each script prints a description and then some statistics. You want a type that prints a `desc` attribute and then the statistics. With one regular expression replace, you can take the description text out of each `look` script, and write it as a `desc` attribute. You do not often need this, but when you do, it saves you hours.

In the raw XML view, and in each other code view in the editor, you can use these keys:

| Keys | Mac | Does |
|---|---|---|
| Ctrl+F | Cmd+F | Opens Find. It has buttons to match case, match whole words, and use regular expressions |
| Ctrl+H | Cmd+Option+F | Opens Find, with the Replace row |
| Ctrl+Alt+G | Cmd+Option+G | Goes to a line. Type `12`, or `12:5` for line 12, column 5 |

### Spell checking

Many code editors have a spell checker, built in or as an extension. Use it on your game file to find typing mistakes in room and object descriptions quickly.

### Comparing files

Sometimes you have two versions of a file, and each has changes that the other does not have. Most code editors can show the two files next to each other, with the differences highlighted. Some need an extension for this.

## See also

- [Writing code](/howto/scripting/writing-code) - editing a single script as code
- [Editing a library](/customise/libraries#editing-a-library)
- [The anatomy of a Quest Viva game](/tutorial/anatomy-of-a-quest-viva-game) - what the elements in the file are
