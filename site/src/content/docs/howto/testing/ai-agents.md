---
title: Writing with an AI agent
description: Have an AI agent such as Claude Code write, fix, playtest and check your game, with the Quest Viva plugin or the qv MCP server
sidebar:
  order: 41
---

An AI agent, such as [Claude Code](https://claude.com/claude-code), can work on your game with you. For example, it can add a room, fix a bug that you found, or write walkthroughs to test the game. It can also play the game, and tell you where it could not continue.

It edits your `.aslx` file directly. So it is best for games that you keep in your own folder. It uses [the qv command-line tool](/howto/testing/command-line) to check and play each change that it makes.

Agents have seen some Quest 5 code. But they confuse it with other languages, so without help they write scripts that look correct but do not run. Two things help: tell them how Quest Viva works, and let them check their own work. The plugin below does both.

First, install `qv`. See [Installing qv](/howto/testing/command-line#installing-qv).

## The Quest Viva plugin for Claude Code

Install it one time, from Claude Code:

```text
/plugin marketplace add textadventures/quest
/plugin install questviva@questviva
```

The plugin adds two things:

- **A Quest Viva skill.** Claude loads it each time that it works on an `.aslx` file. It tells Claude about the game file format, Quest's script language and its usual mistakes, text adventures and gamebooks. It also tells Claude how to check, test, play and preview a game after each change.
- **The `qv` MCP server.** With it, Claude can play your game, check it, run its walkthroughs, look things up in this documentation and preview your game in your browser. You do not have to set anything up. It runs `qv mcp --debug-tools`. If you added the server yourself before, remove it with `claude mcp remove qv`.

After this, the plugin is in each Claude Code session.

## Working on your game

Start Claude Code in your game's folder, which has your `.aslx` file. To do this, open a terminal there and run `claude`. Or select the folder when you start a session in the Claude desktop app. Claude then finds your game itself, so you do not have to give its path. Then ask for what you want:

- "Add a kitchen to the east of the hall, with a locked cupboard and a key in the garden."
- "When I eat the apple it's still in my inventory. Fix it."
- "Play the game and tell me which puzzles were unfair."

If the folder has more than one game, say which one. To start a new game, start Claude Code in an empty folder, and describe the game that you want.

Claude checks the game with `qv check` after each change. When it fixes a bug, it does these steps:

1. It writes a [walkthrough](/howto/testing/walkthroughs) that shows the bug.
2. It fixes the bug.
3. It runs the walkthrough again, and sees that it passes.

The walkthroughs stay in your game. So you can run them yourself with `qv walkthrough` each time that you change something. To see a change yourself, ask Claude to preview the game. It gives you an address to open in your browser. The page loads again each time that the game changes.

Your game can stay open in the Quest Viva editor while an agent works on it. When the agent changes the game, or one of its libraries, the editor loads it again, and keeps your place.

Sometimes you have a change in the editor that is not saved yet. Then the editor stops saving, and asks which version to keep:

- **Use the changed file** loads the agent's version. Your changes that are not saved are lost.
- **Keep my changes** saves your version over the agent's version.

After the editor loads the game again, the undo history starts again.

## Other agents

For an agent that is not Claude Code, you must set up two things yourself.

**The guidance.** The skill is also one Markdown file, [agents.md](/agents.md). Save it as `AGENTS.md` in your game's folder. Many agents read this file when they start. Or tell your agent to read it before it works on your game.

**The `qv` MCP server**, if your agent can use [MCP](https://modelcontextprotocol.io/). Add a server that runs:

```bash
qv mcp --debug-tools
```

How you add a server is different for each agent. Usually, it is a few lines in the agent's settings file. Without MCP, an agent can still run `qv check`, `qv walkthrough` and `qv play` as usual commands. The guidance tells it how.

Some agents read documentation from the web. They can also start at [llms.txt](/llms.txt). This is an index of this documentation, written for agents. It starts with a short guide to writing a game file.

## Letting an AI agent play your game

```bash
qv mcp
```

This runs an MCP server. Its tools let an agent start a game and type commands. So you can ask the agent to play your game, and tell you:

- where it could not continue
- which puzzles it thought were unfair
- which descriptions confused it

The agent sees what a player sees, including the exits on the compass and the lines of the status pane.

For example, to add the server to Claude Code:

```bash
claude mcp add qv -- qv mcp
```

Then ask Claude to play your game, and give it the path to your `.aslx` or `.quest` file. To let the agent play only one game, give that game after `qv mcp`.

By default, the agent gets only the tools that a player has. So the game is fair for the agent. `--debug-tools`, which the plugin uses, gives it more tools. With them, the agent can:

- calculate expressions from the game's current state
- move the game clock forward to run timers
- check the game, run its walkthroughs, preview it and publish it
- look things up in this documentation and in the game's functions

Then the agent can help you find and fix a problem, not only test the game. But it can also read the solution directly from the game. So for a fair test, give the agent a server without `--debug-tools`, and do not let it read the game file.
