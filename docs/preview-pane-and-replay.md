# The Preview pane and Replay to here

Status: done. All seven steps are merged: the spike (see "Spike results"), the protocol, embedded mode, the pane in the browser editor, the pane in Electron, Replay to here, and the docs (`howto/testing/preview.md` on the docs site). The sections below are the plan as it was written, with notes on what each step built.

This plans two 6.2 issues together, because they change the same thing, the editor's Preview:

- #2937: Preview opens in a pane inside the editor, with **Open in new tab** as an option.
- #2790: **Replay to here**, tier 1 of `docs/live-preview-world-changes.md`: restart the edited game and replay what the author did so far.

The third 6.2 issue, #2338 (playable examples in the docs), is planned separately. It shares one decision with this plan, the player's embedded mode (see "Embedded mode").

## What the code does today

A few things found while planning that the two issues don't mention:

- **The Preview's Restart button doesn't pick up edits.** `restartGame` re-initialises from `originalGameBytes`, the bytes the Preview got when it opened. Only reloading the tab sends a new `ready` and gets fresh bytes.
- **A warm restart already exists.** `restartGame` re-runs `Bridge.Initialise` on the booted runtime and swaps in fresh UI markup. So neither Restart nor Replay needs to reload the frame, and the .NET runtime boots once per pane.
- **Every input is already recorded.** `bugReportSteps` keeps every command, `menu:`, `answer:` and `event:` step since the game started, for "Copy for a bug report". It has no timing, and no waits or pauses.
- **Every game already has a seed.** `Bridge.GetRandomSeed()` returns the one the engine picked. `SetRandomSeed` is kept in the bridge and applied on every `Initialise`, so setting it once covers later restarts.
- **Walkthrough Record and Play pass their seed in the URL** (`&seed=`), so today they can only start by opening a new page.
- **A walkthrough run can't take a list of steps.** `Bridge.RunWalkthrough(name)` runs a walkthrough that's in the game file. `WalkthroughRunner` sends commands with no elapsed time and clicks through waits itself.
- **`Bridge.Initialise` blocks the thread for a second or two** (it parses Core every time). In a same-origin iframe that's the editor's thread too. So is today's new tab: see "Spike results".
- **Electron's Preview popup has a preload** (`player-preload.js`: transcripts, game saves, the colour scheme). A frame inside the editor window gets none of it.
- **The editor already has dock machinery.** `/edit` docks the map beside the properties or above them, with drag handles, and makes it a view of its own on a narrow window (`map-dock-store.ts`).

## Spike results

Measured on 2026-12-03 with the trimmed Release build (`./dev.sh --release`) in headless Chromium, on an M-series Mac. The spike changed no app code: it replaced `window.open` in the editor with a function that docks an iframe, so the existing Preview handoff ran into a same-origin frame. Two games, each with a 1-second timer added so the game was running while typing was measured:

- the tutorial game (`site/public/examples/tutorial-game.aslx`, 12 KB),
- a large game from the textadventures.co.uk corpus (1,460 objects, 2 MB, ASL 580).

Three runs of each. Medians, except where a range is given:

| | Tutorial, frame | Tutorial, new tab | Large, frame | Large, new tab |
|---|---|---|---|---|
| Memory, editor alone | 300 MB | 301 MB | 619 MB | 620 MB |
| Memory, with the Preview | 419 MB | 449 MB | 1,120 MB | 1,153 MB |
| Preview start, to the game ready | 1.7 s | 1.8 s | 2.1 s | 2.1 s |
| Longest editor block during start | 0.68 s | 0.67 s | 0.63 s | 0.63 s |
| Restart, to the game ready | 0.97 s | 0.97 s | 1.13 s | 1.12 s |
| Longest editor block during Restart | 0.45 s | 0.45 s | 0.39 s | 0.39 s |
| Longest editor block while typing, game's timer running | 26–44 ms | 28–47 ms | 571–648 ms | 565–598 ms |

Memory is the physical footprint of all the browser's processes (what Activity Monitor shows), not RSS, which undercounts compressed memory.

What this shows:

- **The pane costs nothing that today's Preview doesn't.** Today's new tab is opened with `window.open` and keeps its opener, so Chromium puts it in the editor's renderer process, on the editor's thread. Its start and Restart block the editor exactly as long as a frame's do. This was checked again with site isolation forced on (`--site-per-process`; Playwright's Chromium runs without it): both still block the editor for 0.66 s at start and 0.43 s at Restart. A frame uses slightly less memory than a tab.
- **The freeze is short enough to accept.** The longest block is under 0.7 s at start and under 0.5 s at Restart, and both follow a click. The player's "Restarting" overlay already covers a Restart, and the pane shows a loading state while it starts. No other fallback is needed.
- **A second runtime costs memory in proportion to the game**: about 120 MB for the tutorial game and 500 MB for the large one, of which the .NET heap is only 67–80 MB. That's the same in a frame or a tab.
- **A running game doesn't slow typing in the editor.** With the tutorial game's timer running, the longest block while typing went from under 10 ms to under 50 ms, and no keystroke waited more than 40 ms. On the large game, typing in the editor's own fields blocks for about 0.57 s, about five times per 43 typed characters. That's the same with or without a Preview, so it's the editor's own cost on a large game and is outside this plan.
- **Nothing that serves the player sends `X-Frame-Options` or `frame-ancestors`**: not the `_headers` that `deploy-play.yml` writes, not the live play.questviva.com and play-beta.questviva.com, not Electron's `static-server.ts`, and not the dev servers.
- **A frame on another site gets its own process, and then the editor doesn't freeze at all.** With site isolation on, the player framed from `http://127.0.0.1:5175` inside the editor on `http://localhost:5174` ran in its own renderer, and the editor's longest block while it started was 3 ms. A frame from `http://localhost:5175` (same site, another port) stayed in the editor's process and blocked it for 0.94 s. See decision 5 for what that means for Electron.

Found along the way, not part of this plan: a game whose `<javascript src>` file is missing never starts. `AddGameResourcesAsync` awaits each script, a failed load rejects, the exception escapes `Bridge.Initialise`, and the player stays on "Loading…" with no error shown.

## Decisions

### 1. One link, two transports

`editor-store.ts` gets a `PreviewLink` (`post`, `onMessage`, `close`) with two implementations:

- **New tab**: a `BroadcastChannel` named `quest-preview:<handoff>`, after a random token the editor puts only in the tab's URL (`?source=editor&handoff=<token>`), so no other page on the origin can join it (#3359).
- **Pane**: a `MessagePort`. The framed player posts `ready` to `window.parent`. The editor checks the message came from its own iframe (`event.source`), then transfers one end of a `MessageChannel` to it. Everything after that goes over the port. The pane uses this in the browser and in Electron, so there's one pane code path.

The player's `source=editor` branch picks by whether it's framed. `startGame` already takes the channel as a parameter and only calls `postMessage` and `onmessage` on it, so a port drops in.

### 2. The player asks for the game; nothing reloads

New message, player to editor: `game-request`. The editor answers with `game`, exactly as it answers `ready`. The player then calls `restartGame` with the new bytes.

Three things use it:

- **Restart** (the Preview's own button, and the pane header's). This fixes the stale-bytes behaviour above.
- **Replay to here**.
- **Toolbar Preview clicked while the pane is open**: the editor posts `restart`, and the player does the same request.

The seed and the walkthrough options move into the `game` message (the `?seed=` parameter stays for tests). With that, walkthrough Record and Play can also start in an open pane without a reload.

Because the frame never reloads, the replay record stays in the player's memory, as the design doc wants.

### 3. The logic lives in the player; the pane header is a remote control

Restart and Replay are implemented once, in `wasm-player.js`.

There's now an exception to the frame never reloading: a game with its own `.js` files restarts in a fresh page, because their timers, listeners and top-level `const`s can't be cleared from the old one. The record then goes to the new page through IndexedDB (`restartInFreshPage`). In the pane, the frame posts `ready` again, and the editor answers with a new port and the game as it is now, as it does when the pane moves between layouts. If the game then fails to load, the player says so in its `state` message (`failed`), and the next Restart or Replay to here tries again.

- **In a new tab** the player shows its own Restart and **Replay to here** buttons, as the design doc says.
- **In the pane** the player hides them, and the pane's header has Restart, Replay to here, Open in new tab and Close. Its buttons post `restart` and `replay`. The player posts `state` (steps recorded, replaying or not, the turn where output first differed) so the header can enable and label them.

### 4. Embedded mode

`?embed=1` on the player, a general option, not a Preview one:

- No host header or branding. The game UI fills the frame.
- It doesn't take focus on load, restart or replay unless the frame already has it. Otherwise a Restart would pull the cursor out of the field the author is typing in.
- The debugger stays available, opened from the pane header.

The docs embeds (#2338) use the same option on their `/demo/` page, so the compact look is designed once. Keyboard shortcuts aren't forwarded to the editor: autosave covers Save, and undo in the command line should stay the command line's.

### 5. Electron: a second loopback port

As #2937 describes. `static-server.ts` listens on a second port that serves only `/player/`. The pane's iframe points there, so `parent.electronApp` is out of reach.

- The editor needs the second origin at run time (`PUBLIC_WASM_PLAYER_URL` is build-time): expose it through the preload.
- **Open in new window** stays the existing popup on the main port, with `player-preload.js`.
- The framed player has no preload. Saves don't matter (the Preview has none). The colour scheme is passed in the `game` message. Transcripts aren't available in the pane: use Open in new window for those.
- A `window.open` from inside the frame goes to the editor window's `setWindowOpenHandler`, which today matches the main port only. Decide what the framed player may open (probably nothing but external links).

Two ports on `127.0.0.1` are different origins but the same site, so the frame shares the editor's process and thread, as the spike confirmed. Serving the second port as `http://localhost:<port>` instead makes it a different site from the editor's `http://127.0.0.1:<port>`, so Chromium gives the player its own process and the editor doesn't freeze during `Initialise` (3 ms instead of 0.94 s in the spike). Step 5 does that, and checks that `localhost` reaches a server listening on `127.0.0.1` (it could resolve to `::1` first).

The browser build can't do the same without serving the player from a second domain. The pane's MessagePort transport works across origins, so that stays possible later without changing the protocol.

### 6. The replay record

Extend the step log that feeds `bugReportSteps`, kept for every Preview:

- each command's elapsed ticks (already passed to `sendCommand`),
- a `tick:N` step for each `uiTick` between inputs,
- the game's seed, read after the first start,
- the output of each step, as plain text, to compare on replay.

Waits and pauses aren't recorded. `WalkthroughRunner` clicks through them, and it copes when an edit changes what the game asks for, which a replay of raw UI calls wouldn't.

To run it: a new `Bridge.RunSteps(stepsJson)` beside `RunWalkthrough`, with `WalkthroughRunner` taking a step list, sending each command's elapsed time, and handling `tick:` with `TickUntilSuspended`. The UI's real-time timer is stopped during a replay (`useManualClock` already does this for tests), so only recorded time passes.

**Replay to here** is then: `game-request`, set the kept seed, `restartGame`, `RunSteps`, with the banner in its `replay` mode. The record carries on afterwards, so a second replay works.

**Moving to a tab** (#3401): the pane header's Open in new tab asks the pane's player for its record (`replay-record-request`, answered with `replay-record`: the steps with their output, and the seed, or null when Replay to here is off). The record goes to the new tab in its `PreviewStart` (`replay`), and the tab replays it as soon as its game has started with that seed, so the author carries on from the same turn. A reload of the tab starts afresh.

**Marking the first changed turn**: after each replayed step, compare its output text with the recorded text. Mark the first that differs with a notice through the UI adapter, and report its index in `state`.

**Starting from a walkthrough** (#3320): when a Preview's walkthrough Play runs every step (`WasmPlayerBridge.LastRunCompleted`), the player keeps the walkthrough's name (`replayBase`) and starts the record afresh. Replay to here then restarts with the kept seed, runs the walkthrough, and replays the record after it. The record carries the name (`walkthrough` in `currentReplayRecord`), so a move to a tab does the same. The walkthrough's own output isn't compared: it has no recorded output yet (part 2 of #3320).

**Save as walkthrough** (#3320): the pane header asks the player for the record (`replay-record-request`, as a move to a tab does), and `walkthrough-steps.ts` turns it into walkthrough lines: a command's elapsed time becomes a `tick:` before it, and its metadata is left out, as a walkthrough line can't carry it. The author names it in the Add walkthrough dialog, and `CreateWalkthroughWithSteps` makes it in one undo step: a sub-walkthrough of `replayBase` if there is one, with the record's seed unless that's the seed the parent plays with anyway.

Walkthroughs remember their output too (#3320, part 2): a walkthrough's Play, in the editor or as the walkthrough a replay starts from, compares each of the walkthrough's own steps' output with its `recordedoutput` (see `qv walkthrough` in `docs/qv.md`). `WasmPlayerBridge.RunWalkthrough` collects each step's text in C#, so it's the same as `qv walkthrough` gets, and `GetLastWalkthroughOutputJson` hands the result to the player, which adds a notice at the first changed step and sends the editor a `walkthrough-output` message. The walkthrough's list (`ListEditor.svelte`) shows it while its steps are the ones that ran, with **Accept new output** (`EditorController.SetWalkthroughOutput`, one undo step) once every step ran.

### 7. Layout

Reuse the map's dock code.

- **Wide window**: the Preview pane docks on the right, resizable, width remembered.
- **With the map open beside the properties**: the map moves above them while the Preview is open. One side slot keeps the properties column usable.
- **Narrow window**: the Preview is a view of its own with a way back, like the map.

The toolbar's **Preview** becomes a split button: the main action opens or restarts the pane, and the menu has **Open in new tab**. Walkthrough Record and Play use the pane too.

## Order of work

Each step is a PR.

1. **Spike** (done; see "Spike results"). A same-origin iframe in `/edit`. Measured, on the tutorial game and a large one: memory with both runtimes, how long the editor freezes during `Initialise`, and typing latency while the game runs. Also confirmed nothing that serves the player sends `X-Frame-Options` or `frame-ancestors`.
2. **Protocol**. `PreviewLink`, `game-request`, the seed and walkthrough options in `game`, and Restart fetching fresh bytes. No layout change. Authors get "Restart in Preview picks up your edits".
3. **Embedded mode**. `?embed=1` and the framed handshake, tested in the `wasmplayer` project with a small host page. PR #3280.
4. **The pane** (browser). The dock, the header, the split button, walkthrough Record and Play, the narrow view. The pane tells the player the editor's light or dark setting with `?scheme=`, which an embedded player's start screen, and v2's "system" choice, follow instead of the device. Electron keeps its Preview window until step 5, as a same-origin frame there could reach `parent.electronApp`.
   - Built as: `previewPane` and `connectPreviewPane` in `editor-store.ts`, `PreviewPane.svelte`, and the dock in `routes/edit/+page.svelte`. Preview with the pane open restarts it. A walkthrough's Record or Play loads a fresh frame, since the walkthrough and its seed are only taken at the start. Code View doesn't close the pane.
   - Left for later: the pane doesn't follow the editor's light or dark setting if it changes while the game runs (Restart doesn't either; a new Preview does). Moving between the wide and narrow layouts reloads the frame, which loses the game so far.
5. **Electron**. The second port, the preload value, the colour scheme, the window-open rule.
   - Built as: `startStaticServer` listens on a second, player-only port, and the preload gives the editor `electronApp.previewPlayerUrl`. The colour scheme goes in `?scheme=`, as in the browser. The pane's new-tab buttons say **Open in new window** in the desktop app.
   - Found while building it: the game in the frame could still reach `electronApp` by framing a page from the editor's own port, which is the editor's origin, or by navigating the whole editor window. The main port now sends `frame-ancestors 'none'`, and `will-navigate` refuses any navigation the editor's page didn't start. A player window opens only when the editor's page asks for it (checked by its referrer); the game's web links still go to the OS browser.
6. **Replay**. The record with timing, `RunSteps`, **Replay to here** in both places, the changed-turn marker. PR #3285. The pane header's button, which posts `replay` and reads `state`, is in step 4's PR #3287.
7. **Docs**. The Preview pages on the docs site, the `CLAUDE.md` architecture notes, and tier 1 of `docs/live-preview-world-changes.md` pointing here.
   - Built as: a new page, `howto/testing/preview.md` ("Testing in the Preview"), linked from the tutorials, the Debugger, troubleshooting and transcripts pages, and a "What's new" entry for 6.2.

Step 6 depends only on step 2, so it can be built alongside steps 3 to 5. Only its pane-header button waits for step 4.

## Tests

- **Existing specs**. Specs that open the Preview use `lib/open-preview.mjs`'s `openPreview(page, { mode })`, which returns the pane's frame or, with `mode: 'tab'`, a tab's page. Most use the pane, since that's the default. `live-preview` and `preview-restart` use a tab: one switches the device to dark mode under the Preview, the other tests the tab's own Restart. `lib/preview-handoff.mjs` stays as it is: the new-tab transport doesn't change.
- **Step 2**: Restart after an edit shows the edit.
- **Step 3**: the handshake, and that an embedded player doesn't take focus.
- **Step 4**: pane open, restart, close, Open in new tab, the narrow view, the map moving above (`appshell/preview-pane.spec.mjs`).
- **Step 5**: an Electron spec that the frame can't read `parent.electronApp`, or get at the editor window another way (`electron/preview-pane.spec.mjs`).
- **Step 6**: replay reaches the same room and state on a game with random numbers and on one with a timer. After an edit, the right turn is marked.

Run `find-affected-tests.mjs` on each AppShell PR as usual.

## Open questions

- Is the pane the default from the first release, or does Preview remember the last choice (pane or new tab)? Step 4 makes the pane the default, with **Open in new tab** in the Preview button's menu.
- Does a plain Restart keep the seed or pick a new one? This plan keeps the game's choice (a new one) for Restart and reuses the seed only for Replay.
- Should `tick:N` become a documented walkthrough step? Recorded walkthroughs of timer games have the same gap, and `qv walkthrough` would gain it too. This plan kept it internal. #3320 made `tick:N`, `wait:`, `pause:` and `cancel:` walkthrough steps, for the Preview pane's **Save as walkthrough**: `WalkthroughRunner` now runs a game file's walkthrough through the same step loop as a replay (`FromWalkthrough` marks which lines are commands), and `HeadlessWalkthrough` takes `tick:` and `cancel:`, and ignores `wait:` and `pause:`, as it ends waits by itself.
- Is losing transcripts in the Electron pane acceptable, or should the pane's port carry them to the editor window? Step 5 leaves them out: Open in new window has them.
- How long does a replay take on a long session? The design doc's "save every few turns" idea stays in reserve until step 6 gives numbers.
