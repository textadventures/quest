---
title: Using and creating libraries
description: Add a library to your game, edit it, and package up your own functions and types so you can reuse them or share them
sidebar:
  order: 5
---

A library is a file of Quest Viva elements - [object types](/customise/object-types), [functions](/howto/scripting/functions), verbs, commands, even objects - that your game includes. Libraries are how Quest Viva itself works: Core.aslx is a library, included by default in every game. It handles most of what a text adventure does - working out what the player can see, handling commands, implementing containers, and much more. That means Quest Viva's built-in behaviour is extensible, and replaceable.

Use a library to use your own work again in other games, or to get a feature that someone else wrote. A library also helps you manage a big game in parts.

## Seeing what the built-in libraries add

1. Click the tree view options button above the tree, next to the "Filter..." box.
2. Select "Show Library Elements".

Many more elements show in the tree. Each element in grey comes from a library. Click one, and a banner across the top tells you which library. Core.aslx adds most of the functions, and all the types, commands and verbs. English.aslx adds the templates.

Some basic functions, and all the script commands, are part of the engine, not a library, so they do not show here.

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

Click an included library in the tree to see its contents. If it is one of your own libraries, you can edit it there. When you click away, the editor checks your change. If the XML is not valid, the editor does not accept the edit, and the file keeps its last working version. So a mistake cannot stop your game from loading. The game reads a library when it loads, so after an edit, a banner asks you to reload the editor.

You can also edit a library in the [raw XML code view](/howto/scripting/raw-xml):

1. Choose the library from the file list at the top, not your game file.
2. Make your changes.
3. Click **Apply**.

The built-in libraries that ship with Quest Viva, such as Core.aslx and English.aslx, are shown read-only, because they are not part of your game file.

## Where to find libraries

- [The Pixie's Quest wiki](https://github.com/ThePix/quest/wiki#libraries) - a set of large libraries, each with its own tutorial. They include combat and magic for an RPG, dynamic conversations and consultables, and better pronoun handling. They were written for Quest 5, so test each library that you add.
- [The Libraries and Code Samples forum](https://archive.textadventures.co.uk/forum/samples) - the old textadventures.co.uk forum, now a read-only archive. You cannot post there, but years of libraries and worked examples are still there to read and download. To ask about a library, use [the forum](https://textadventures.co.uk/forum).

## Conflicts and the order of libraries

If several things in your game have the same name, later ones overwrite earlier ones. That is what lets a library change the fundamentals of Quest Viva.

So your own libraries should come after the standard libraries, and if you have several of them, the order can matter.

Templates are different (dynamic templates are not). But do not change templates unless you are adding a new language file. If you are, see [Translating Quest Viva](/customise/other-languages).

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

The easiest way to write those elements is to make them in the editor, and then move them. For example, for a new function:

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

and you need whole lines. The raw XML code view, and most code editors, have fold markers down the left side. Click one, and the element collapses to one line. Then you can copy it, and you do not miss part of it.

A good split is to move turn scripts, functions, verbs, commands and types into libraries. Keep objects, such as rooms and items, in the main game, where they are much easier to edit. You do not need to plan for libraries from the start. They are not useful until your game has many functions.

If you make a library, think about adding editor tabs and script commands to it. Then each person who uses it, even if that is only you, can use its features without writing code. See [Adding editor tabs and script commands](/customise/editor-tabs).

If you make your library publicly available, make sure all its elements have names, so users can override them. Verb and command elements are the ones most often left unnamed.

### File name and location

Library files usually end `.aslx`, like games, but you can use `.xml` instead.

You can keep your libraries in one folder and your games in another. Make sure that the `include` in your game file has the right path:

```xml
<include ref="../lib/Conversation.xml" />
```

When you [publish](/publishing#the-publish-process) your game, everything from every library you use - including Core.aslx - is written into the `.quest` file, whatever folder it came from. You do not need to do anything for this. It also means that a later update to Core.aslx cannot break a game that you already published.

### Sharing a library

If you made something in your game that other people can use, make it into a library. Add a short demo game to show what it does. When you write the demo, you think about other ways to use the library. And people who try it find problems that you did not find. So the library becomes more reliable.

The demo also helps you find problems. Months later, if your game does not load, try to load the demo. If it loads, the library is correct and the problem is in a different place.

## Organising a large game

When you split a big game into libraries, things are easier to find. Use a clear plan, such as commands in one library and functions in another, or one library for each part of the game. Use a code editor that can search a full folder.

Libraries can include other libraries, just as the main game does.

Only put objects in a library if you are sure they will not change: they are far easier to edit in the editor.

Put your libraries in an order where the higher ones do not use verbs, types, dynamic templates or functions from the lower ones. Quest Viva does not need this, because a function can be in any library. But one day, your game will possibly not load, and you will not know where the error is. Then make a new test game in the same folder, and add your libraries one at a time, in order. The library that does not load has the error. This works only if the higher libraries do not use the lower ones.

A good default order is:

1. Verbs and dynamic templates, below the built-in libraries
2. General functions
3. Types
4. The functions for your game only
5. Commands

Each game is different, so this is only a place to start, not a rule.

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
