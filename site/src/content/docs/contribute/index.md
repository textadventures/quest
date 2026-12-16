---
title: Developers
description: How Quest Viva is put together, and how to contribute to it
sidebar:
  order: 20
---

Quest Viva is free, open source software, [hosted on GitHub](https://github.com/textadventures/quest) and licensed under the [MIT License](https://opensource.org/license/MIT). You can read the source, change it, build your own version of it, and use it inside closed source commercial software. You don't need to ask for permission, because you already have it.

This page is about working on Quest Viva itself. To get it building on your own machine, see [Building from source](/contribute/building-from-source).

## You might not need the source code

A lot of what a game does isn't C# at all. These parts are the **Core library**:

- the command parser
- the standard commands and verbs
- the rules about which objects the player can reach
- the default text that the player sees when something doesn't work

The Core library is written in Quest Viva's own scripting language, in `src/Engine/Core/*.aslx`. So your game can change almost all of it from inside the editor. There is nothing to compile, and no fork to keep up to date:

- [Overriding functions](/customise/overriding) - replace one built-in function with your own version, in one game.
- [Using libraries](/customise/libraries) - make a package of changes to share between your games, or with other people.

You don't need C# to choose where your finished game lives, either. WasmPlayer, the player on [textadventures.co.uk](https://textadventures.co.uk) and at [play.questviva.com](https://play.questviva.com), runs completely in the browser with no server, so a published game is just static files. See [Hosting your game](/publishing/hosting) for what you can do with this.

### Games carry their own copy of the Core library

When a game is saved or published, the Core library is written into the game file. The game doesn't use the Core library of whichever Quest Viva version opens it. This is deliberate: it's why a game written for an old version of Quest still plays as its author intended, years later.

Two things follow from this if you're editing `src/Engine/Core/*.aslx`:

- Your change gets into a game only when that game is next saved in the editor. A published game carries the old code with it, so you can't repair one, or break one, by changing Core.
- A Core function that does nothing but give an "obsolete" error usually isn't broken by accident. It has been retired for new games, while older games keep the working copy that they were saved with. Check a function's history before you call a change to it a bug fix.

## How the pieces fit together

![Diagram of the Quest Viva projects: ElectronApp, WasmPlayer and AppShell on top; WasmEditor, PlayerCore, EditorCore, Engine and Legacy beneath them; Common at the bottom](/images/architecture.svg)

Everything below the players and the editor is C# on .NET 11. **Engine** is the interpreter, which runs scripts, evaluates expressions, loads games, and holds the built-in functions and the Core library. **Legacy** handles games written for Quest 1.x to 4.x. **PlayerCore** and **EditorCore** wrap the engine for playing and for editing.

On top of those:

- **WasmPlayer** is the player that people actually use. It's the engine compiled to WebAssembly, running the whole game in the browser with no server.
- **AppShell** is the editor's user interface, a SvelteKit app written in TypeScript. It talks to EditorCore through the **WasmEditor** bridge, across the JavaScript/WebAssembly boundary.
- **ElectronApp** wraps AppShell as a desktop app.

The repository's own `README.md` and its `docs/` folder give more detail:

- `docs/appshell-wasm-svelte.md` - the editor and the WASM boundary
- `docs/electron-desktop-app.md` - the desktop app
- `docs/archive/deployment-domains.md` - why the web builds are deployed where they are
- `docs/release-channels.md` - how releases are made

## Contributing

[GitHub Issues](https://github.com/textadventures/quest/issues) lists the features to add and the bugs to fix. If you find a bug or a missing feature, open an issue, but check first that it isn't a duplicate. If you're proposing a major new feature, it's worth raising it on [the Quest Viva forum](https://textadventures.co.uk/forum/quest) before you write any code.

To contribute a change:

1. Fork the repository.
2. Make your changes on a branch.
3. Run the checks that apply to your change. [Building from source](/contribute/building-from-source#tests-and-checks) lists them.
4. Open a pull request against `main`.

`main` is a protected branch, so every change goes through a pull request, however small. Give the pull request a title in [Conventional Commits](https://www.conventionalcommits.org/) form (`fix: ...`, `feat: ...`, `docs: ...`). This is enforced, and the title becomes the changelog entry once the pull request is merged. A change that only touches tests belongs under `test:` rather than `fix:`, so that the changelog only lists things that an author or a player could notice.

This documentation is in the same repository, under `site/`. Every page has an "Edit page" link at the bottom, which opens the page on GitHub. Corrections are as welcome as code.

Questions about how any of this works are welcome on [the Quest Viva forum](https://textadventures.co.uk/forum/quest) or on [Discord](https://textadventures.co.uk/community/discord).
