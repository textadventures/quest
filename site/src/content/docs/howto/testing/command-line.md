---
title: The qv command-line tool
description: Play, check, test, preview and publish Quest games from the command line with qv, and let an AI agent work on your game
sidebar:
  order: 40
---

`qv` is Quest Viva's command-line tool. From a terminal, it does many of the things that the editor does. It plays games, checks them for problems, runs their walkthroughs, previews them in your browser and publishes them.

You do not need it to write a game, because you can do all of this in the editor. But it is useful in these cases:

- You like to work in a text editor.
- You want to run your walkthroughs automatically each time that you change your game.
- You want an AI agent to play your game and tell you where it could not continue.

`qv` plays games from all versions of Quest. It plays Quest Viva and Quest 5 `.aslx` and `.quest` files, and the `.asl` and `.cas` files of Quest 1 to 4.

## Installing qv

There are two ways to install it.

**As a .NET tool.** If you have the [.NET 11 SDK](https://dotnet.microsoft.com/download), run:

```bash
dotnet tool install -g QuestViva.Cli
```

To get a beta version, add `--prerelease`. To update it later, run `dotnet tool update -g QuestViva.Cli`.

**As a standalone program.** This needs nothing else installed. Each [Quest Viva release on GitHub](https://github.com/textadventures/quest/releases) has a download for each platform:

| Platform | Download |
|---|---|
| Mac (Apple Silicon) | `qv-osx-arm64.tar.gz` |
| Linux (x64) | `qv-linux-x64.tar.gz` |
| Linux (ARM64) | `qv-linux-arm64.tar.gz` |
| Windows (x64) | `qv-win-x64.zip` |
| Windows (ARM64) | `qv-win-arm64.zip` |

Each download has one file, `qv` (or `qv.exe` on Windows). Put it in a folder on your `PATH`. There is no download for Intel Macs, but the .NET tool works on them. On Linux, `qv` needs the ICU library. Desktop distributions include it, but minimal containers often do not.

## Playing a game

```bash
qv play mygame.aslx
```

This plays a game in the terminal. Type commands as you do in the browser. Menus and questions show as numbered options. To play with the same random numbers each time, add `--seed` and a number.

To save the game, type `save`. `qv` asks for a name for the file, and suggests one. It saves the file in the folder that you ran `qv` from. To continue from the save later, play the save itself:

```bash
qv play mygame.quest-save
```

`qv` looks for the game in the place where it was when you saved, or next to the save. If it cannot find the game, give the names of both files: `qv play mygame.asl --load mygame.qsg`. Also do this for a game from Quest 4 or earlier, whose saves are `.qsg` files. A save from **Save to file** in the browser player also works.

To keep a transcript, type `transcript on`, as in the browser. The name that you give it becomes a text file in the folder that you ran `qv` from. If you used the name before, `qv` adds to that file. To stop, type `transcript off`.

When the game clears the screen, `qv` also clears it. But it does not do this when its output goes to a file or to a different program.

## Checking a game for problems

```bash
qv check mygame.aslx
```

This looks through the game's scripts, and does not play the game. It lists the same problems as **Check game** in the editor. For example, it finds:

- script commands and functions that do not exist
- expressions that Quest Viva cannot read
- functions that get the wrong number of values
- two elements with the same name

For all that it can find and cannot find, see [Check the game](/howto/testing/troubleshooting#check-the-game).

When there are no problems, it ends with exit code 0. When there are problems, it ends with exit code 1. So you can use it in a script. For output that a different program can read, add `--json`.

## Running walkthroughs

```bash
qv walkthrough mygame.aslx
```

This runs all of the game's [walkthroughs](/howto/testing/walkthroughs). It starts the game again for each one, and prints `PASS` or `FAIL` for each. To run only one walkthrough, give its name after the game. To see only the results, add `--quiet`.

It is stricter than the editor's **Play** button. A walkthrough fails if something stops it from doing what you wrote:

- an assertion fails
- a script error happens
- a menu answer is not one of the options
- the game ends before the last step

So use it to check that the player can still win your game after each change. When a walkthrough fails, `qv` ends with an exit code that is not zero. So you can run it automatically each time that you change your game, for example in GitHub Actions.

Walkthroughs use the same random numbers as the editor's **Play**. If the walkthrough has its own **Random seed**, `qv` uses it. If not, it uses the same fixed seed each time. `--seed` replaces this seed.

## Previewing in the browser

```bash
qv preview mygame.aslx
```

This shows the game in Quest Viva's browser player on your own computer, and prints the address to open. The terminal cannot show pictures, sounds, your stylesheet or your JavaScript. So use `qv preview` to see what players will see.

In the terminal, a picture shows only as a note, such as `[Picture: map.png]`. If you wrote the picture with an `alt` attribute, the note shows the description. For example, `<img src="door.png" alt="A red door" />` shows as `[Picture: A red door]`.

Keep the page open while you edit. When a file in the game's folder changes, the page loads again and starts the game again. You can use the Debugger, as in the editor's preview. The player is part of `qv`, and only your own computer can get to it.

### Trying your game on a phone

To see how your game looks and plays on a phone or tablet, add `--host`:

```bash
qv preview mygame.aslx --host
```

`qv` prints the address for your own computer. It also prints an address for each network that your computer is on, such as `http://192.168.1.26:51234/?source=qv`. Open that address on a phone that is on the same Wi-Fi network. When you change your game, the page loads again, as on your computer.

While `qv` runs, any person on that network can play your game and read the files in its folder. So use `--host` only on a network that you trust, such as your home Wi-Fi.

If the phone cannot connect, possibly your computer's firewall stops it. When the firewall asks, let `qv` through. On Windows, `--host` needs a terminal that you run as administrator. Or you can reserve the address one time, with the `netsh` command that its error message gives.

## Publishing

```bash
qv publish mygame.aslx
```

This makes a `.quest` file of your game, as **Publish** does in the editor. You can [upload it to textadventures.co.uk](/publishing), or play it in any Quest player.

`--format html` makes one web page. `--format zip` makes a web page with a copy of the player next to it, ready to put on any web host. These are the same two HTML exports that the editor gives. See [Hosting your game](/publishing/hosting).

First, it checks the game, as `qv check` does. If there are problems, it does not publish, unless you add `--force`. It also warns you about each picture, sound or other file that your game uses that is not in its folder. And it warns you if your game has no Game ID.

## AI agents

```bash
qv mcp
```

This runs an [MCP](https://modelcontextprotocol.io/) server. With it, an AI agent such as Claude can use `qv`. With its tools, the agent can play your game and tell you where it could not continue. With `--debug-tools`, the agent can also check, test and fix the game. See [Writing with an AI agent](/howto/testing/ai-agents). That page also tells you about the Quest Viva plugin for Claude Code.

There is also `qv serve`. With it, a different program can control a game. The program sends commands to the game, and reads the replies as JSON. For example, you can use it to write your own test harness.
