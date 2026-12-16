---
title: Building from source
description: Build Quest Viva from source, run the players and the editor locally, and run the checks before you open a pull request
sidebar:
  order: 1
---

## Compiling Quest Viva

### What you need

Clone the repository from GitHub:

[https://github.com/textadventures/quest](https://github.com/textadventures/quest)

You'll need the [.NET 11 SDK](https://dotnet.microsoft.com/en-us/download), plus the WebAssembly build tools, which the two browser projects need:

```bash
dotnet workload install wasm-tools
```

Any editor works (Visual Studio, VS Code, JetBrains Rider), or you can just use the `dotnet` CLI directly, as the examples below do. To work on the editor's user interface or the documentation site as well, you'll also need [Node.js](https://nodejs.org/) version 22 or later.

### Compiling

```bash
dotnet build --configuration Release
```

This builds the whole solution (`QuestViva.sln`). To run the tests:

```bash
dotnet test --configuration Release
```

There are several hundred tests in the test projects (`tests/EngineTests`, `tests/PlayerCoreTests`, `tests/EditorCoreTests`, `tests/LegacyTests` and `tests/CliTests`), and they should all pass.

To run a single test project, or filter to a specific test:

```bash
dotnet test tests/EngineTests
dotnet test tests/EngineTests --filter "FullyQualifiedName~TestMethodName"
```


## Running the players

### WasmPlayer

```bash
dotnet build src/WasmPlayer/WasmPlayer.csproj
node src/WasmPlayer/dev-server.mjs
```

Then open `http://localhost:5175/?url=/examples/simple.aslx`. The `url` parameter can point at any game file that the dev server can reach. The repository's `examples/` folder has a few to try.

That's the quick Debug build. The smaller, trimmed build that ships is a Release *publish*, not a Release build. Only `publish` trims the framework:

```bash
dotnet publish src/WasmPlayer/WasmPlayer.csproj --configuration Release
node src/WasmPlayer/dev-server.mjs --release
```

It's worth testing with that build before you open a pull request that changes the player, because trimming can remove .NET types that a game's scripts reach by reflection.

### WebPlayer

WebPlayer, the server-side player, was removed in 6.1. Its source is still on the `release/6.0` branch, and its 6.0 Docker images are still published. See [WebPlayer](/publishing/webplayer).

## Running the editor (AppShell)

The editor is a SvelteKit app (`src/AppShell/`) that talks to the engine through a WASM bridge (`src/WasmEditor/`). The quickest way to run both together is the dev script at the root of the repository:

```bash
./dev.sh
```

This script:

1. Builds WasmEditor and WasmPlayer.
2. Installs the editor's npm dependencies, if they're missing.
3. Starts the AppShell dev server (`http://localhost:5174`), and the WasmPlayer dev server that it uses for Preview.

`./dev.sh --release` does the same with the trimmed Release builds. `./dev.sh --port 5180` moves both servers to other ports, so that you can run a second checkout at the same time.

See `docs/appshell-wasm-svelte.md` in the repository for more on how the pieces fit together.


## The documentation site

This documentation is an [Astro Starlight](https://starlight.astro.build/) project in `site/`, separate from the .NET solution:

```bash
cd site
npm install
npm run dev
```

Every page on the live site has an "Edit page" link at the bottom, which opens the page's file on GitHub. For a correction, this is often all you need.


## Tests and checks

Continuous integration runs all of these on every pull request, except the end-to-end tests, so it's worth running the ones that apply to your change before you open one.

| You changed | Run |
|---|---|
| Any C# | `dotnet build --configuration Release` and `dotnet test --configuration Release` |
| `src/AppShell/` | `npm run lint` and `npm run check` in `src/AppShell` |
| `site/` | `npm run lint` and `npm run build` in `site`, then the site checks below |
| The player, the editor or the desktop app | The end-to-end tests for that area |

`npm run check` (type checking) and `npm run lint` (ESLint) check different things. Passing one says nothing about the other, so run both.

### Documentation site checks

Run these from `site/`. The last two check the built output, so run `npm run build` before them:

```bash
npm run check-function-docs    # every Core library function has a reference entry
npm run check-docs-index       # the editor's docs deep-link index is up to date
npm run check-style            # the pages follow the STE-lite rules
npm run build
npm run check-redirects        # redirects resolve, and their anchors exist
npm run check-editor-help-urls # the editor's help links resolve
```

The last two checks exist because the editor links into this site. The help link on an element editor tab, and the documentation link on each script command, are URLs in the engine's own files. Without the checks, a moved page or a renamed heading would quietly give authors a 404 error, with nothing to catch it. If a check fails after you rename a heading, either restore the heading or update the link that points at it.

### End-to-end tests

`tests/e2e/` holds Playwright tests that drive the real apps: WasmPlayer, the AppShell editor and the packaged Electron app. They run against a local dev server. They're too slow to run on every pull request, so they run nightly, and on demand from the Actions tab.

Install the tooling once, inside `tests/e2e/`:

```bash
cd tests/e2e
npm ci
npx playwright install chromium
```

Then run a test against a dev server that's already running. `./dev.sh` gives you the editor on port 5174 and the player on port 5175:

```bash
npx playwright test --project=appshell code-view
```

The tests are grouped by the server they need, one folder each: `appshell/`, `appshell-firefox/`, `wasmplayer/`, `electron/` and `site/`. `--project=` picks the folder, and the last argument picks the tests whose file name matches it. To add a test, add a `<topic>.spec.mjs` file to the correct folder. The nightly run finds it there. A test file outside those folders never runs, so a required check fails the pull request if it finds one.

If one of these tests fails, check what changed in the user interface before assuming that you've found a regression. The most common cause is a test looking for a control that has since been renamed or restructured.
