---
title: Using and creating libraries
description: Add a library to your game, edit it, and package up your own functions and types so you can reuse them or share them
sidebar:
  order: 5
---

A library is a file of Quest Viva elements - [object types](/customise/object-types), [functions](/howto/scripting/functions), verbs, commands, even objects - that your game includes. Libraries are how Quest Viva itself works: Core.aslx is a library, included by default in every game. It handles most of what a text adventure does - working out what the player can see, handling commands, implementing containers, and much more. That means Quest Viva's built-in behaviour is extensible, and replaceable.

You might use a library to reuse your own work in other games, or to get a feature that someone else has already written. A big game is also easier to manage in pieces.

## Seeing what the built-in libraries add

1. Click the tree view options button above the tree, next to the "Filter..." box.
2. Select "Show Library Elements".

Many more elements show in the tree. Each element in grey comes from a library. Click one, and a banner across the top tells you which library. Core.aslx adds most of the functions, and all the types, commands and verbs. English.aslx adds the templates.

Some basic functions, and all the script commands, are built into the engine rather than a library, so they don't show here.

![](/images/Showlibraryelements.png)

To change something from a built-in library, copy it into your own game - see [Overriding functions](/customise/overriding).

## How to add a library to your game

1. Click **Advanced** at the bottom of the tree.
2. Click **Add Library**.
3. Do one of these:
   - To start your own library, choose **Create a new library** and give it a filename.
   - To add a library that you already have, choose **Upload a library file**. Then choose the file (`.aslx` or `.xml`).
4. When the banner asks you to reload the editor, click **Reload**. This loads the library's contents into the editor.

Quest Viva stores the file with your game. It also adds a line of code to your game, so that the library is part of it. When your game has a library, **Included Libraries** also shows under Advanced. Its "⋯" button also has **Add Library**.

## Editing a library

Click an included library in the tree to see its contents. If it's one of your own libraries, you can edit it right there. When you click away, the editor checks your change first. If the XML isn't valid, the edit is refused and the file keeps its last working version, so a mistake can't leave your game unable to load. The game reads a library when it loads, so after an edit, a banner asks you to reload the editor.

You can also edit a library in the [raw XML code view](/howto/scripting/raw-xml):

1. Choose the library from the file list at the top, not your game file.
2. Make your changes.
3. Click **Apply**.

The built-in libraries that ship with Quest Viva, such as Core.aslx and English.aslx, are shown read-only, because they aren't part of your game file.

## Where to find libraries

- [The Pixie's Quest wiki](https://github.com/ThePix/quest/wiki#libraries) - a set of large libraries, each with its own tutorial. They include combat and magic for an RPG, dynamic conversations and consultables, and better pronoun handling. They were written for Quest 5, so test each library that you add.
- [The Libraries and code samples forum](https://textadventures.co.uk/forum/samples) - years of libraries and worked examples to read and download. You can also share your own library there, or ask about one.

## Conflicts and the order of libraries

If several things in your game have the same name, later ones overwrite earlier ones. That's what lets a library change the fundamentals of Quest Viva.

So your own libraries should come after the standard libraries, and if you have several of them, the order can matter.

Templates are the exception (dynamic templates aren't). Unless you're adding a new language file, templates are best avoided, and if you are, see [Translating Quest Viva](/customise/other-languages).

## Creating a library

The quickest way to start a library is **Add Library** → **Create a new library** (see [How to add a library to your game](#how-to-add-a-library-to-your-game)). That makes an empty library file and adds it to your game, and you can then edit it in Quest Viva (see [Editing a library](#editing-a-library)). Library files are just text files, so you can also write one in any text editor and upload it. Like a game file, a library is XML, so a little understanding of XML is useful.

The root element is `library`, so a library starts with:

```xml
<library>
```

and ends with:

```xml
</library>
```

Everything in between is XML elements, just as in the main game. A library can define objects, functions, types - anything a game file can define.

The easiest way to write those elements is to make them in the editor, and then move them across. For example, for a new function:

1. Make the function in the editor.
2. Check that it works.
3. Open the raw XML code view and cut the function's code.
4. Paste it into your library.
5. Test it again.

The only tricky part is getting the whole element. A function starts with

```
<function...
```

and ends with

```xml
</function>
```

and you need whole lines. The raw XML code view, and most code editors, have fold markers down the left side. Click one, and the element collapses to a single line, which you can copy with no risk of missing part of it.

A good split is to move turn scripts, functions, verbs, commands and types into libraries. Keep objects, such as rooms and items, in the main game, where the editor handles them much better. You don't need to plan for libraries from the start, as there isn't much point until your game has a fair number of functions.

If you make a library, consider adding editor tabs and script commands to it, so that whoever uses it (even if that's only you) can use its features without writing code. See [Adding editor tabs and script commands](/customise/editor-tabs).

If you make your library publicly available, make sure all its elements have names, so users can override them. Verb and command elements are the ones most often left unnamed.

### File name and location

Library files usually end `.aslx`, like games, but you can use `.xml` instead.

It's fine to keep your libraries in one folder and your games in another, as long as the `include` in your game file has the right path:

```xml
<include ref="../lib/Conversation.xml" />
```

When you [publish](/publishing#the-publish-process) your game, everything from every library you use - including Core.aslx - is written into the `.quest` file, whatever folder it came from. You don't need to do anything to make that happen, and it means that a later update to Core.aslx can't break a game that you've already published.

### Sharing a library

If you've built something in your game that others could use, it's worth turning it into a library, with a short demo game to show what it does. Writing the demo makes you think about other ways the library might be used, and people who try it will find problems that you didn't, so you end up with something more robust.

The demo also helps you diagnose problems. Months later, if your game won't load, try loading the demo. If it loads, the library is fine and the problem is somewhere else.

## Organising a large game

Splitting a big game into libraries makes things easier to find. Use a clear plan, such as commands in one library and functions in another, or one library for each part of the game. Use a code editor that can search a full folder.

Libraries can include other libraries, just as the main game does.

Only put objects in a library if you're sure they won't change: they're far easier to edit in the editor.

Arrange your libraries so that the ones higher in the list don't use verbs, types, dynamic templates or functions from the ones lower down. Quest Viva doesn't care (as long as a function exists somewhere, it's happy), but sooner or later your game might fail to load, with no clue where the error is. When that happens, create a new test game in the same folder and add your libraries one at a time, in order. The one that won't load has the error, and this only works if the higher libraries don't depend on the lower ones.

A good default order is:

1. Verbs and dynamic templates, below the built-in libraries
2. General functions
3. Types
4. The functions for your game only
5. Commands

Every game is different, so treat that as a starting point rather than a rule.

:::caution[Comments only survive in libraries]
Use XML comments to explain what a library does. Write enough that someone else will understand it - which means you will, when you come back to it in three months.

```xml
<!--
Returns the given object list as a string in the
form a one, a two, a three.
-->
```

Comments only survive in a library file. An XML comment in your main game file is deleted the next time the game is saved.
:::

## See also

- [Overriding functions](/customise/overriding)
- [Adding editor tabs and script commands](/customise/editor-tabs)
- [Editing the raw XML](/howto/scripting/raw-xml)
