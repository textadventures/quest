---
title: Introduction
description: What Quest Viva is, what you can build with it, and how to get started
sidebar:
  order: 1
---

## What is Quest Viva?

Quest Viva is a free, open source system for creating and playing **text adventure games** and **gamebooks** - the kind of games sometimes called [interactive fiction](https://en.wikipedia.org/wiki/Interactive_fiction).

Quest Viva gives you:

- a point-and-click editor, which describes everything about your game in plain English
- a [scripting language](/reference/script-commands), for when you want to go further
- a player that runs your finished game in anybody's web browser

It also handles the machinery underneath: it works out what the player meant when they typed something, and keeps track of where everything is and what the player can see and reach. That leaves you to get on with writing and designing the game itself.

You don't need any programming experience to use it. Plenty of people have written and published complete games without ever looking at a line of code.

Quest Viva is the current version of Quest, which people have been using to write text adventures since 1998. If you've used Quest 5 before, see [What's new in Quest Viva 6.0](/whats-new#quest-viva-60).

## What can you make?

Quest Viva supports two styles of game, and you choose which you want when you create it.

**Text adventures** are location-based games where the player explores rooms, picks up objects, solves puzzles and talks to characters, either by typing commands like `GO NORTH` or by clicking on links. This is the classic style, like _Zork_ or _The Hitchhiker's Guide to the Galaxy_.

![](/images/overview-textadventure.png)

**Gamebooks** are branching stories rather than explorable worlds. The player reads a passage, picks from a set of options at the end of it, and that choice decides which passage comes next. Quest Viva still makes and plays gamebooks, but for a new choice-based story we recommend [Squiffy](https://squiffystory.com/), which can [convert a Quest Viva gamebook](https://squiffystory.com/converting-from-quest/).

![](/images/overview-gamebook.png)

Wondering what that looks like in practice? [textadventures.co.uk](https://textadventures.co.uk) hosts games people have written and published over the years - have a browse through the [text adventures](https://textadventures.co.uk/games/platform/quest) and the [gamebooks](https://textadventures.co.uk/games/platform/quest-gamebook). They all play in your browser, with nothing to install.

## The editor

The editor lets you build a game by describing rooms, adding objects and characters, and setting up interactions - all without writing any code. Everything is displayed in plain English.

![](/images/overview-editor.png)

## Images, sound and video

Your game can be more than just text. You can add:

- **Images** - displayed in the game pane, or alongside room and object descriptions
- **Sounds and music** - background audio or triggered sound effects
- **Video** - embedded from YouTube

![](/images/overview-multimedia.png)

## Scripting

When you want precise control over how your game behaves, Quest Viva's scripting system is there. You can write scripts in the editor using a visual block interface, or switch to Code View and write the [scripting language](/reference/script-commands) directly. Scripts can use variables, conditionals, loops and functions, and you can package up reusable behaviour in object types and libraries.

You can make a complete game without ever using any of it.

![](/images/overview-script.png)

## Customising the interface

The default player interface is clean and functional, but you have full control over it. You can add your own panes, change fonts and colours, and change the layout. You can also add your own HTML, CSS and JavaScript, to make the game look exactly how you want.

![](/images/overview-customui.png)

## Browser or desktop

You can use Quest Viva in two ways, and you get the same editor either way:

- **In your web browser**, at [play.questviva.com](https://play.questviva.com) - nothing to install. It works on Windows, Mac, Linux and Chromebooks, and on tablets and phones too.
- **As a desktop app**, which you can [download](/download) for Windows, Mac or Linux.

Where your game is kept depends on how you open it. The desktop app always uses a folder on your computer, and browsers like Chrome and Edge can too. Then your game is an ordinary file, which you keep wherever you like. You can move between the browser and the desktop app freely.

Otherwise your game is stored inside the browser itself, so use **Backup…** every so often to save a copy to disk. The editor will remind you.

Either way, it's worth keeping more than one copy as you go, so that an accidental change is never the only version of your game that exists. See [Backing up your game](/howto/testing/backups).

## Sharing your game

When your game is ready, you can [publish it](/publishing) to [textadventures.co.uk](https://textadventures.co.uk), where players can find it and play it in their browser. You can also keep a game private and share just a direct link with friends.

If you'd rather host it yourself, you can - on your own website, or as a single HTML file you can upload almost anywhere. See [Hosting your game](/publishing/hosting) for the options.

Either way, your players just follow a link. There's nothing for them to install and no account to create. Once a game has loaded, it keeps running even if their network connection drops. Games use a responsive layout, so they work just as well on a phone as on a desktop computer.

## Getting started

The **[Tutorial](/tutorial/tutorial-introduction)** is the best place to begin. It walks you through building a game from scratch, and you can follow it in the browser without downloading anything.

## Getting help

If you get stuck, ask on [Discord](https://textadventures.co.uk/community/discord) or on [the Quest Viva forum](https://textadventures.co.uk/forum/quest). To show people what you're making, post in [Your games](https://textadventures.co.uk/forum/games). If you find a bug or want to request a feature, [open an issue](https://github.com/textadventures/quest/issues).

Quest Viva is [open source](/contribute) - the [source code is on GitHub](https://github.com/textadventures/quest), and contributions are welcome.
