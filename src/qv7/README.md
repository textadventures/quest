# Quest Viva 7 (QV7)

The engine for QV7 ([docs/qv7/README.md](../../docs/qv7/README.md), tracking issue #2997): a TypeScript parser and interpreter, and enough Core written in QV7 to play Cloak of Darkness and the Quest Viva tutorial game from their `.qv` files.

```bash
cd src/qv7
npm install
npm test                                                  # tests, including the transcripts
npm run check                                             # typecheck
node src/cli.ts walkthrough examples/cloak-of-darkness    # the game's walkthrough
node src/cli.ts play examples/cloak-of-darkness           # play it as text in the terminal
node src/bench.ts                                         # time a turn
node src/cli.ts publish examples/cloak-of-darkness        # make a .qvg package
```

Node 24 or later runs the `.ts` files directly (type stripping), so there's no build step. That's why the code sticks to erasable TypeScript: no enums, namespaces or parameter properties.

## Playing in the browser

`play` above is the terminal. To play in the v2 UI, as players will, build WasmPlayer, which bundles this engine into `wwwroot/qv7/qv7-player.js`, and run its dev server. From the repository root:

```bash
(cd src/WasmPlayer && npm ci)
dotnet build src/WasmPlayer/WasmPlayer.csproj
node src/WasmPlayer/dev-server.mjs
```

Then open http://localhost:5175/?url=/qv7-examples/cloak-of-darkness.qvg, or `tutorial-game.qvg`, or `two-keys.qvg` for the game that shows the panes and the parser's questions. The dev server packages `examples/<name>/` as a `.qvg` on each request, so a change to an example shows when you reload. Rebuild WasmPlayer after changing the engine or Core.

If port 5175 is taken, set another: `WASM_PLAYER_PORT=5185 node src/WasmPlayer/dev-server.mjs`.

## Why `src/qv7`

The engine is shared by every host that will run QV7 games (the player, `qv` and Electron), so it lives beside the other projects in `src/` rather than inside one of them. It's one package for now. When there's a second host, the engine, Core and the command line can become separate packages.

## What's here

- `src/syntax/`: the lexer, the parser for the format and the language (one hand-written recursive-descent parser), the syntax tree, and a printer. Every token keeps its whitespace and comments as trivia, so a parsed file prints back exactly as written, which is what the editor will need to change one element without reformatting the rest.
- `src/runtime/`: the compiler, the interpreter (`vm.ts`), values, the world model and the standard library. Scripts compile to instructions, and the interpreter keeps its own stack of frames as plain data (chunk, instruction index, locals, operand stack), never the host's call stack. So a script waiting for input in the middle of a turn is just data: `src/state.ts` writes it out as JSON and a fresh engine resumes it, which `test/language.test.ts` checks.
- `src/state.ts`: saving and loading, as `.qvsave` files (JSON). A save holds what changed since the game started, so one made at the prompt loads into a newer version of the game by name, and one made with a question open only into the same version (`test/save.test.ts`).
- `src/game.ts`: loads a game folder (`qv.json` and every `.qv` file, after Core), checks every name a script uses, and plays turn by turn.
- `core/`: Core in QV7, with the English language library in `core/en/`. `core/timers.qv`, `core/containers.qv` and `core/menus.qv` (menus and dialogue pages) each hold one part of it, and `core/types.qv` the types games use. `core/parser.qv` is the command parser ([docs/qv7/parser.md](../../docs/qv7/parser.md)): matching, resolving and scoring run in the engine's read-only mode, and a question is an attribute, not a waiting script.
- `examples/cloak-of-darkness/`: the game, exactly as written in [docs/qv7/syntax.md](../../docs/qv7/syntax.md).
- `examples/tutorial-game/`: the Quest Viva tutorial's game and a small baking library, exactly as written in [docs/qv7/tutorial-game.md](../../docs/qv7/tutorial-game.md). `test/tutorial.test.ts` checks it against the 6.x engine.
- `examples/two-keys/`: a small game for testing the parser's questions and hooks.
- `src/bench.ts`: how long a turn takes (`node src/bench.ts`).
- `src/package.ts`: `.qvg` packages (`node src/cli.ts publish <folder>` makes one), and `src/browser.ts`: the engine in the browser. WasmPlayer bundles it into `wwwroot/qv7/qv7-player.js` and loads it for QV7 games instead of the .NET runtime. To play Cloak of Darkness there, run `node src/WasmPlayer/dev-server.mjs` and open `http://localhost:5175/?url=/qv7-examples/cloak-of-darkness.qvg`.
- `src/node.ts`: reading games and Core from disk, for Node. The rest of the engine doesn't touch the file system.

The transcripts in `test/transcripts/` were checked line by line against the C# engine playing the original game, kept in `test/original/` (see `test/cloak.test.ts` and `test/tutorial.test.ts`).
