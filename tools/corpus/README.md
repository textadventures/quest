# Corpus analysis

Scripts that measure how Quest 5 games use the language, over a folder of `.aslx` files extracted from published `.quest` packages. They produced the figures in [docs/asl-700-syntax.md](../../docs/asl-700-syntax.md#what-the-corpus-shows) and the other ASL 700 docs (November 2026, 21,704 games uploaded to textadventures.co.uk).

The corpus itself isn't in the repository: the games belong to their authors. The scripts print aggregate counts only, never game names or titles, and nothing they write should be committed (see `.gitignore`).

They need Python 3 and nothing else.

## Telling Core from the author's code

A published `.quest` file has Core and its libraries inlined, so every game contains thousands of Core elements alongside the author's own. To tell them apart, `baseline.py` reads every version of Core and the language libraries in this repository's git history, and the other scripts compare each game's elements with that baseline:

- **A function or command whose script matches some version of Core counts as Core**, and one that doesn't counts as an override. Scripts are compared after removing whitespace, braces, comments and the contents of strings (`common.py`, `script_key`), because the package saver reformats scripts, adds braces, moves comments and resolves `[Template]` references inside strings. So an override that changes only message text isn't counted.
- **Types, templates and verbs with a Core name always count as Core.** The saver rewrites them too much to compare: it resolves template references, expands string lists, drops attributes such as `templatetype`, and turns a command's `template="x"` into a `<pattern>`.
- **Templates are compared exactly** (`element_hash`), which is how a game's language is identified.
- **A game is a gamebook** if it has at least 3 functions found only in `GamebookCore` and fewer than 100 of Core's, and a text adventure if it has at least 100 of Core's.

Getting this right took several rounds. If you change the comparison, check it on a few hundred games first: with a good baseline nearly every Core-named function and command matches, about 56,000 to 30 on the first 300 games.

## Running them

Build the baseline once, from the repository root:

```bash
git log --all --format= --raw --no-abbrev -- '*.aslx' | awk '{print $4, $6}' | grep -v '^0000' > tools/corpus/blobs.txt
python3 tools/corpus/baseline.py . tools/corpus/blobs.txt
```

Then run any script with the corpus folder, from a directory you're happy to have `results.json` or `coverage.json` written to:

```bash
python3 tools/corpus/analyse.py ~/aslx_files        # results.json; add a number to try the first N games
```

Each one takes one to three minutes over the full corpus, using every core.

| Script | What it measures |
|---|---|
| `analyse.py` | ASL versions, gamebooks, languages, Core overrides, shared library code, names with spaces and where they're referred to, unnamed elements, command pattern kinds (template, regex a grammar line can express, other regex), text processor use, interpolation, braces and `\|` in text, input callbacks, JavaScript, `game` attributes, object nesting. Writes `results.json`, with every count also split by game kind. |
| `coverage.py` | Which element kinds, attribute types, nesting and script statements authors use. Writes `coverage.json`. |
| `jsuse.py` | Which `JS.` functions and `request` types games call, and what `JS.eval` code starts with. |
| `exits.py` | One-way, matching and bent exits, and what differs between the two sides of a matching pair. |
| `lookonly.py` | Look-only exits, and exits with no destination. |
| `parser.py` | How games use the 6.x parser's hooks: overridden parser functions, `scope` values, `scopebackdrop`, `changecommandscope`, `unresolvedcommandhandler`, `allow_all`, duplicate names, alt names. |

The scripts use `multiprocessing`, so any new one needs its work in a `main()` behind `if __name__ == "__main__":`, or on macOS each worker starts the whole run again.
