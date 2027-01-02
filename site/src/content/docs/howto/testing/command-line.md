---
title: The qv command-line tool
description: Play, check, test, preview and publish Quest games from the command line with qv, and let an AI agent work on your game
sidebar:
  order: 40
---

`qv` is Quest Viva's command-line tool. It does much of what the editor does, but from a terminal: it plays games, checks them for problems, runs their walkthroughs, previews them in your browser and publishes them.

You don't need it to write a game, because you can do all of this in the editor. But it's handy if:

- you like to work in a text editor
- you want your walkthroughs run automatically every time you change your game
- you want an AI agent to play your game and tell you where it got stuck

`qv` plays games from every version of Quest: Quest Viva and Quest 5 `.aslx` and `.quest` files, and the `.asl` and `.cas` files of Quest 1 to 4.

## Installing qv

There are two ways to install it.

**As a .NET tool.** If you have the [.NET 11 SDK](https://dotnet.microsoft.com/download), run:

```bash
dotnet tool install -g QuestViva.Cli
```

To get a beta version, add `--prerelease`. To update it later, run `dotnet tool update -g QuestViva.Cli`.

**As a standalone program.** This doesn't need anything else installed. Each [Quest Viva release on GitHub](https://github.com/textadventures/quest/releases) has a download for each platform:

| Platform | Download |
|---|---|
| Mac (Apple Silicon) | `qv-osx-arm64.tar.gz` |
| Linux (x64) | `qv-linux-x64.tar.gz` |
| Linux (ARM64) | `qv-linux-arm64.tar.gz` |
| Windows (x64) | `qv-win-x64.zip` |
| Windows (ARM64) | `qv-win-arm64.zip` |

Each download has a single file, `qv` (or `qv.exe` on Windows). Put it in a folder on your `PATH`. There's no download for Intel Macs, but the .NET tool works on them. On Linux, `qv` needs the ICU library, which desktop distributions include but minimal containers often don't.

## Playing a game

```bash
qv play mygame.aslx
```

This plays a game in the terminal. Type commands as you would in the browser; menus and questions show as numbered options. To play with the same random numbers every time, add `--seed` and a number.

If your game has [status attributes](/reference/attributes/status), such as a score, `qv` shows them in brackets when the game starts, and again when they change: `[Score: 5]`. If your game hides the Status pane, `qv` shows only the ones that you keep in view in the location bar.

To save the game, type `save`. `qv` asks what to call the file, suggesting a name, and saves it in the folder that you ran `qv` from. To carry on from the save later, play the save itself:

```bash
qv play mygame.quest-save
```

`qv` looks for the game where it was when you saved, or next to the save. If it can't find it, give the names of both files: `qv play mygame.asl --load mygame.qsg`. Do this for a game from Quest 4 or earlier too, whose saves are `.qsg` files. A save from **Save to file** in the browser player works as well.

To go back to a save without quitting, type `/restore`. `qv` asks which file to load, suggesting the last one that you saved. If it can't load the file, your game carries on.

To keep a transcript, type `transcript on`, as in the browser. The name that you give it becomes a text file in the folder that you ran `qv` from, and if you've used the name before, `qv` adds to that file. To stop, type `transcript off`.

When the game clears the screen, so does `qv`, unless its output is going to a file or another program.

When the game waits for a key press, such as with `WaitForKeyPress`, `qv` waits too. If you send its input from a file or another program, or its output to one, it carries on without waiting.

To print text only in the terminal, put it in a `<noscript>` tag. The browser player hides it, and leaves it out of transcripts:

```quest
OutputTextNoBr ("<noscript>Type HINT for a hint.<br/></noscript>")
```

`msg` would leave a blank line in the browser, because it adds a line break after the tag. Here the line break is inside the tag, so the browser hides that too.

## Checking a game for problems

```bash
qv check mygame.aslx
```

This looks through the game's scripts without playing the game, and lists the same problems as **Check game** in the editor. For example, it finds:

- script commands and functions that don't exist
- expressions that Quest Viva can't read
- functions that are given the wrong number of values
- two elements with the same name

For what it can and can't find, see [Check the game](/howto/testing/troubleshooting#check-the-game).

It finishes with exit code 0 when there are no problems, and 1 when there are, so you can use it in a script. For output that another program can read, add `--json`.

## Running walkthroughs

```bash
qv walkthrough mygame.aslx
```

This runs all of the game's [walkthroughs](/howto/testing/walkthroughs), each from a fresh start, and prints `PASS` or `FAIL` for each. To run only one walkthrough, give its name after the game. To see only the results, add `--quiet`.

It's stricter than the editor's **Play** button. A walkthrough fails if anything means that it no longer does what you wrote:

- an assertion fails
- a script error happens
- a menu answer is not one of the options
- the game ends before the last step
- a step's output is different from the walkthrough's [recorded output](/howto/testing/walkthroughs#checking-the-output)

So it's a good way to check that your game can still be won after every change. Because `qv` finishes with a non-zero exit code when a walkthrough fails, you can also run it automatically whenever you change your game, in GitHub Actions for example.

Walkthroughs use the same random numbers as the editor's **Play**: the walkthrough's own **Random seed** if it has one, or otherwise the same fixed seed every time. `--seed` overrides it.

When a step's output changed, `qv` shows the step, its recorded output and its output now. If the new output is right, keep it:

```bash
qv walkthrough mygame.aslx --accept
```

`--accept` saves each walkthrough's output in the game file, as **Accept new output** does in the editor. It doesn't save the output of a walkthrough that stops before its end. You can't use it with `--seed`, because the recorded output has to come from the walkthrough's own random numbers. For the same reason, `--seed` doesn't check the output.

## Previewing in the browser

```bash
qv preview mygame.aslx
```

This shows the game in Quest Viva's browser player on your own computer, and prints the address to open. The terminal can't show pictures, sounds, your stylesheet or your JavaScript, so this is how you see what players will see.

In the terminal, a picture shows only as a note, such as `[Picture: map.png]`. If you wrote the picture with an `alt` attribute, the note shows the description instead, so `<img src="door.png" alt="A red door" />` shows as `[Picture: A red door]`. A table shows with each row on its own line and spaces between its cells, but its columns don't line up.

Leave the page open while you edit. Whenever a file in the game's folder changes, the page reloads and starts the game again. You can use the Debugger, as in the editor's preview. The player is built into `qv`, and only your own computer can reach it.

### Trying your game on a phone

To see how your game looks and plays on a phone or tablet, add `--host`:

```bash
qv preview mygame.aslx --host
```

As well as the address for your own computer, `qv` prints one for each network that your computer is on, such as `http://192.168.1.26:51234/?source=qv`. Open that address on a phone that's on the same Wi-Fi network. When you change your game, the page reloads, just as on your computer.

While `qv` is running, anyone on that network can play your game and read the files in its folder, so only use `--host` on a network that you trust, such as your home Wi-Fi.

If the phone can't connect, your computer's firewall might be blocking it, so let `qv` through when it asks. On Windows, `--host` needs a terminal that you run as administrator, unless you reserve the address once with the `netsh` command that its error message gives.

## Publishing

```bash
qv publish mygame.aslx
```

This makes a `.quest` file of your game, as **Publish** does in the editor, ready to [upload to textadventures.co.uk](/publishing) or play in any Quest player.

`--format html` makes a single web page instead. `--format zip` makes a web page with a copy of the player next to it, ready to put on any web host. These are the same two HTML exports that the editor offers. See [Hosting your game](/publishing/hosting).

It checks the game first, as `qv check` does, and doesn't publish if there are problems unless you add `--force`. It also warns you about any picture, sound or other file that your game uses but isn't in its folder, and if your game has no Game ID.

## AI agents

```bash
qv mcp
```

This runs an [MCP](https://modelcontextprotocol.io/) server, which is a way for an AI agent such as Claude to use `qv`. Its tools let the agent play your game and tell you where it got stuck, and with `--debug-tools`, it can check, test and fix the game too. See [Writing with an AI agent](/howto/testing/ai-agents), which also covers the Quest Viva plugin for Claude Code.

There's also `qv serve`, which lets another program control a game by sending it commands and reading the replies as JSON. You could use it to write your own test harness, for example.
