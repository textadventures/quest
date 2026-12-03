---
name: questviva
description: Write, edit, check, play and publish Quest Viva and Quest 5 games. Use when working with .aslx game files, a .quest package, or a Quest text adventure or gamebook, including writing rooms, objects, exits, commands, verbs, functions and ASL scripts, and checking, testing, playing or previewing a game with the qv command-line tool or its MCP tools.
---

# Writing Quest Viva games

Quest Viva is a system for text adventures and gamebooks, the successor to Quest 5. A game is one `.aslx` file. It is XML that has the game, its rooms, objects, commands and functions, with scripts in Quest's own language, ASL. Publishing makes a `.quest` file, a zip package to play or upload.

Links in this skill such as [elements](/reference/elements/) are pages of Quest Viva's documentation. To read one, use the `docs` tool of the `qv` MCP server, and give the link as `page` (`reference/elements`). Or read it on the web under https://questviva.com, such as https://questviva.com/reference/elements/. https://questviva.com/llms.txt lists every page.

## Before you change anything

- **Read [the ASL primer](references/asl-primer.md) first**, every time, before you write any XML or ASL. It is short, and it covers what agents most often get wrong. ASL is not JavaScript or C#, and an `.aslx` file has its own rules.
- **Find the game.** If the author does not name the file, look in the current folder, where authors usually start the agent. A game is an `.aslx` file with a `<game>` element. Other `.aslx` files next to it, with no `<game>`, are its libraries. If there is more than one game, ask which. Give the MCP tools its full path.
- **Find out what kind of game it is.** A gamebook has `templatetype="gamebook"` on its `<asl>` element and includes `GamebookCore.aslx`. It is made of pages and links, not rooms and commands, so read [gamebooks](references/gamebooks.md). All other games are text adventures.
- **You can edit only `.aslx` files.** A `.quest` file is a published package. Ask the author for the `.aslx` that it was published from. Do not unzip it and change what is inside. You can play Quest 1 to 4 games (`.asl`, `.cas`), but not check them, and this skill does not cover writing them.
- **The game can be open in the Quest Viva editor** while you work. The editor follows your changes. If the author has nothing unsaved there, it reloads the game automatically. If the author has unsaved edits, the editor stops saving and asks them which version to keep. So it never saves over your work unless they choose that.

The editor reloads each time the file changes, so write each change in one step, and do not leave the file half edited. If the author mentions a bar that says the file changed outside the editor, this is the reason.

For a new game, start from the template at the top of the primer. Give it a new GUID for `gameid` (`uuidgen` makes one) and the author's title.

## qv

`qv` is Quest Viva's command-line tool. It checks, tests, plays, previews and publishes games. `qv mcp --debug-tools` runs it as an MCP server. Its tools do the same things inside the conversation: `check`, `run_walkthrough`, `start_game`, `send_command`, `evaluate`, `tick`, `docs`, `list_functions`, `describe_function`, `preview` and `publish`. The Quest Viva plugin for Claude Code starts that server itself, as `qv`.

Without the MCP server, the commands below do most of the same things. `evaluate`, `docs`, `list_functions` and `describe_function` have no command-line equivalent, so read the docs on the web.

If `qv` is not found, or the MCP server's tools are not there, it is not installed. Tell the author how to install it, and then to restart the agent. In Claude Code, `/mcp` can reconnect the server instead.

- With the [.NET 11 SDK](https://dotnet.microsoft.com/download): `dotnet tool install -g QuestViva.Cli`
- Without .NET: get the `qv-<platform>` download from the latest release at https://github.com/textadventures/quest/releases/latest, and put it on the `PATH`. Releases before 6.1 do not have `qv`.

Until then, edit carefully from the primer and the docs, and tell the author that nothing is checked.

## The edit, check, play loop

After each change to the game:

1. **Check it** with the `check` tool, or `qv check game.aslx --json`.
   - It reports script commands and functions that do not exist, expressions that do not parse, and wrong numbers of arguments. It also reports duplicate names, clashing verbs and anything that stops the game loading. Each problem has its element and attribute. It exits 1 when there are problems.
   - Loading errors, such as an exit to a missing room, hide all other problems. Fix them and check again.
   - A clean check does not mean that the game works, only that its scripts can run. It does not check object and variable names. It also does not check that you give the right kind of thing. For example, `UnlockExit` wants the exit, not a door object. Only a walkthrough or playing finds those.
2. **Test it with a walkthrough.** A walkthrough is a `<walkthrough>` in the game with a list of steps. Each step is a command that a player would type, or an `assert:`. An `assert:` has an ASL expression that must be true ([walkthroughs](/howto/testing/walkthroughs/)).
   - To run one, use `run_walkthrough` or `qv walkthrough game.aslx <name>`. With no name, `qv walkthrough` runs them all. It exits 1 if the game has none.
   - It fails on a false `assert:` or a script error. It also fails on a menu answer that is not an option, or an early end of the game. Its random numbers are seeded, so it gives the same result each time.
   - **Fixing a bug:** first add a walkthrough that gets to the bug and ends in an `assert:` that shows it. Run it to see it fail. Then fix the game and see it pass.
   - **Adding something:** add a walkthrough that uses it and asserts what must happen.
   - **Before you finish:** run every walkthrough, to check that nothing else broke.
   - Walkthroughs stay in the game, as the author's tests. Tell the author which ones you added.
3. **Play it** to see what a player sees. Use `start_game` with the game's path, then `send_command` for each command.
   - `start_game` with no path restarts the game and reads the file again, so it gets your edits.
   - `evaluate` calculates an expression from the game's state, such as `game.pov.parent` or `lamp.lit`.
   - Without the MCP tools, write the commands as a walkthrough and run it with `qv walkthrough game.aslx <name>`. It prints each command and the game's response. You can also pipe commands into `qv play` (`printf 'look\ntake lamp\n' | qv play game.aslx`), but it does not show the commands.
4. **Look it up, do not guess.**
   - With the MCP tools, `docs` searches the documentation (query `foreach`, `MoveObject`, `locked exit`) or reads a page. It matches the version of `qv` that is running. Without the tools, read the pages on the web.
   - `list_functions` lists the functions that the game can call.
   - `describe_function` shows a function's parameters and body. It also shows where it is defined: the game, one of its libraries or Quest's own.
5. **Preview it** when the text cannot show the change, such as pictures, sound, JavaScript, stylesheets or layout.
   - Use the `preview` tool, or `qv preview game.aslx`. The command runs until you stop it, so start it in the background.
   - Both give a URL on 127.0.0.1 that plays the game in Quest's browser player. It reloads each time the game's folder changes.
   - Give the author the URL to try your change. If you have a browser tool, open it yourself.
6. **Publish it** only when the author asks. Use `publish`, or `qv publish game.aslx`.
   - With no format, it makes a `.quest` file. `--format html` makes one web page, and `--format zip` makes a web page with its player.
   - It checks the game first, and stops if there are problems. Do not add `--force` unless the author tells you to.

## What not to do

- **Do not copy Quest's own functions into the game.** Core's functions are always there. A game function with the same name replaces Core's for the whole game. Authors do this on purpose to change built-in behaviour. Before you replace one, read it with `describe_function`. Replace it only when the author wants that behaviour changed.
- **Do not edit a `.quest` file**, or the libraries built into Quest, such as `Core.aslx` and `English.aslx`. These libraries are not in the game's folder. The game gets them from the version of Quest that runs it.
- **Do not change `gameid`**, which identifies the game when it is published. Do not change the `version` on `<asl>` unless the author asks to upgrade it ([game file versions](/reference/asl-versions/)).
- **Do not leave scratch files in the game's folder.** `qv publish` puts every file at the top of the folder into the `.quest` file, and `qv preview` serves them.
- **Do not reformat or reorder the file.** Change only the part that you mean to change, so that the author can review it. Match the file's own style: its indentation, whether it uses CDATA, and how it names things.

## Writing well for Quest

- Use what Core already does before you write your own commands. Core has locked exits, containers, doors, switchable and edible objects, wearables, light and dark, scores and ask/tell. Look in [the how-to guides](/howto/) with `docs`. See [elements](references/elements.md) for how several of them look in the XML.
- Give every room `<inherit name="editor_room" />` and every object `<inherit name="editor_object" />`, as the editor does. When an object uses a feature such as a container or a light source, also set its feature attribute, such as `feature_container`. If you do not, the editor shows that object's settings with a warning that the feature is turned off ([feature attributes](references/elements.md#feature-attributes)).
- Each exit needs a matching exit back, unless the way is really one-way.
- Keep the author's voice. Ask before you change the structure of the game, rename things or rewrite their text.

## Reference files

Read these when you need more than the above:

- [The ASL primer](references/asl-primer.md): the `.aslx` format, attributes and their types, XML escaping, the ASL script language, the text processor, commands and verbs, and common mistakes. Read it before you write anything.
- [Elements](references/elements.md): worked examples. They show rooms and exits (two-way and locked), containers and switchable objects, the feature attributes, and types. They also show functions that return values, turn scripts, timers and the game's `start` script. Read it when you add any of these.
- [Gamebooks](references/gamebooks.md): gamebook pages, links, page types, flags and counters, and walkthroughs for a gamebook. Read it before you change a gamebook.
