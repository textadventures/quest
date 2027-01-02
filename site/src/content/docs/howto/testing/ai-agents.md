---
title: Writing with an AI agent
description: Have an AI agent such as Claude Code write, fix, playtest and check your game, with the Quest Viva plugin or the qv MCP server
sidebar:
  order: 41
---

An AI agent, such as [Claude Code](https://claude.com/claude-code), can work on your game with you. It might add a room, fix a bug that you found, write walkthroughs to test the game, or play it and tell you where it got stuck.

It edits your `.aslx` file directly, so it's best for games that you keep in a folder of your own. It uses [the qv command-line tool](/howto/testing/command-line) to check and play each change that it makes.

Agents have seen some Quest 5 code, but they mix it up with other languages, so without help they write scripts that look right and don't run. What makes the difference is telling them how Quest Viva works and letting them check their own work. The plugin below does both.

First, install `qv`. See [Installing qv](/howto/testing/command-line#installing-qv).

## The Quest Viva plugin for Claude Code

Install it once, from Claude Code:

```text
/plugin marketplace add textadventures/quest
/plugin install questviva@questviva
```

The plugin adds two things:

- **A Quest Viva skill.** Claude loads it whenever it works on an `.aslx` file. It covers the game file format, Quest's script language and its common mistakes, text adventures and gamebooks, and how to check, test, play and preview a game after each change.
- **The `qv` MCP server.** With it, Claude can play your game, check it, run its walkthroughs, look things up in this documentation and preview your game in your browser, without you having to set anything up. It runs `qv mcp --debug-tools`. If you added the server by hand before, remove that one with `claude mcp remove qv`.

The plugin is then there in every Claude Code session.

## Working on your game

Start Claude Code in your game's folder, the one with your `.aslx` file. To do this, open a terminal there and run `claude`, or select the folder when you start a session in the Claude desktop app. Claude then finds your game itself, so you don't need to give its path. Then ask for what you want:

- "Add a kitchen to the east of the hall, with a locked cupboard and a key in the garden."
- "When I eat the apple it's still in my inventory. Fix it."
- "Play the game and tell me which puzzles were unfair."

If the folder has more than one game, say which one. To start a new game, start Claude Code in an empty folder, and describe the game that you want.

Claude checks the game with `qv check` after every change. When it fixes a bug, it does these steps:

1. It writes a [walkthrough](/howto/testing/walkthroughs) that shows the bug.
2. It fixes the bug.
3. It runs the walkthrough again, and sees that it passes.

The walkthroughs stay in your game, so you can run them yourself with `qv walkthrough` whenever you change something. To see a change yourself, ask Claude to preview the game. It gives you an address to open in your browser, and the page reloads whenever the game changes.

Your game can stay open in the Quest Viva editor while an agent works on it. When the agent changes the game, or one of its libraries, the editor reloads it and keeps your place.

If you've changed something in the editor that hasn't been saved yet, the editor stops saving and asks which version to keep:

- **Use the changed file** loads the agent's version, and your unsaved changes are lost.
- **Keep my changes** saves your version over the agent's version.

The undo history starts again after a reload.

## Other agents

For an agent that isn't Claude Code, there are two things to set up yourself.

**The guidance.** The skill is also one Markdown file, [agents.md](/agents.md). Save it as `AGENTS.md` in your game's folder, which many agents read when they start, or tell your agent to read it before it works on your game.

**The `qv` MCP server**, if your agent supports [MCP](https://modelcontextprotocol.io/). Add a server that runs:

```bash
qv mcp --debug-tools
```

How you add a server depends on the agent, but it's usually a few lines in its settings file. Without MCP, an agent can still run `qv check`, `qv walkthrough` and `qv play` as ordinary commands, and the guidance tells it how.

Agents that read documentation from the web can also start at [llms.txt](/llms.txt). It's an index of this documentation, written for agents. It begins with a short guide to writing a game file.

## Letting an AI agent play your game

```bash
qv mcp
```

This runs an MCP server whose tools let an agent start a game and type commands, so you can ask the agent to play your game and tell you:

- where it got stuck
- which puzzles it thought were unfair
- which descriptions confused it

The agent sees what a player would see, including the exits on the compass, the lines of the status pane, and what's in the game's own [object panes](/howto/objects/holdall-pane).

For example, to add the server to Claude Code:

```bash
claude mcp add qv -- qv mcp
```

Then ask Claude to play your game, and give it the path to your `.aslx` or `.quest` file. To let the agent play only one game, give that game after `qv mcp`.

By default, the agent only gets the tools that a player would have, so it gets a fair game. `--debug-tools`, which the plugin uses, gives it more. With them, the agent can:

- calculate expressions from the game's current state
- move the game clock forward to run timers
- check the game, run its walkthroughs, preview it and publish it
- look things up in this documentation and in the game's functions

That turns it from a playtester into something that can help you track down and fix a problem, but it can also read the solution straight out of the game. So for a fair playtest, give the agent a server without `--debug-tools`, and don't let it read the game file.
