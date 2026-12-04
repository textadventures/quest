# The Preview pane and Replay to here

Status: step 2 (the protocol) is built. The spike (step 1) is not done yet.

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
- **`Bridge.Initialise` blocks the thread for a second or two** (it parses Core every time). In a same-origin iframe that's the editor's thread too.
- **Electron's Preview popup has a preload** (`player-preload.js`: transcripts, game saves, the colour scheme). A frame inside the editor window gets none of it.
- **The editor already has dock machinery.** `/edit` docks the map beside the properties or above them, with drag handles, and makes it a view of its own on a narrow window (`map-dock-store.ts`).

## Decisions

### 1. One link, two transports

`editor-store.ts` gets a `PreviewLink` (`post`, `onMessage`, `close`) with two implementations:

- **New tab**: `BroadcastChannel("quest-preview")`, as now.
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

Two ports on `127.0.0.1` are different origins but the same site, so the frame most likely shares the editor's process and thread. The spike measures it.

### 6. The replay record

Extend the step log that feeds `bugReportSteps`, kept for every Preview:

- each command's elapsed ticks (already passed to `sendCommand`),
- a `tick:N` step for each `uiTick` between inputs,
- the game's seed, read after the first start,
- the output of each step, as plain text, to compare on replay.

Waits and pauses aren't recorded. `WalkthroughRunner` clicks through them, and it copes when an edit changes what the game asks for, which a replay of raw UI calls wouldn't.

To run it: a new `Bridge.RunSteps(stepsJson)` beside `RunWalkthrough`, with `WalkthroughRunner` taking a step list, sending each command's elapsed time, and handling `tick:` with `TickUntilSuspended`. The UI's real-time timer is stopped during a replay (`useManualClock` already does this for tests), so only recorded time passes.

**Replay to here** is then: `game-request`, set the kept seed, `restartGame`, `RunSteps`, with the banner in its `replay` mode. The record carries on afterwards, so a second replay works.

**Marking the first changed turn**: after each replayed step, compare its output text with the recorded text. Mark the first that differs with a notice through the UI adapter, and report its index in `state`.

### 7. Layout

Reuse the map's dock code.

- **Wide window**: the Preview pane docks on the right, resizable, width remembered.
- **With the map open beside the properties**: the map moves above them while the Preview is open. One side slot keeps the properties column usable.
- **Narrow window**: the Preview is a view of its own with a way back, like the map.

The toolbar's **Preview** becomes a split button: the main action opens or restarts the pane, and the menu has **Open in new tab**. Walkthrough Record and Play use the pane too.

## Order of work

Each step is a PR.

1. **Spike** (not merged). A same-origin iframe hacked into `/edit`. Measure, on the tutorial game and a large one: memory with both runtimes, how long the editor freezes during `Initialise`, and typing latency while the game runs. Also confirm nothing that serves the player sends `X-Frame-Options` or `frame-ancestors`. If the freeze is bad, the fallback is to show the pane's own "Restarting" state and accept it, since both actions are explicit clicks.
2. **Protocol**. `PreviewLink`, `game-request`, the seed and walkthrough options in `game`, and Restart fetching fresh bytes. No layout change. Authors get "Restart in Preview picks up your edits".
3. **Embedded mode**. `?embed=1` and the framed handshake, tested in the `wasmplayer` project with a small host page. PR #3280.
4. **The pane** (browser). The dock, the header, the split button, walkthrough Record and Play, the narrow view. The pane also tells the player the editor's colour scheme (for example a `?scheme=` parameter). Before a game sets one, the embedded start screen follows the device, so a Light editor on a dark device shows a dark start screen.
5. **Electron**. The second port, the preload value, the colour scheme, the window-open rule.
6. **Replay**. The record with timing, `RunSteps`, **Replay to here** in both places, the changed-turn marker.
7. **Docs**. The Preview pages on the docs site, the `CLAUDE.md` architecture notes, and tier 1 of `docs/live-preview-world-changes.md` pointing here.

Step 6 depends only on step 2, so it can be built alongside steps 3 to 5. Only its pane-header button waits for step 4.

## Tests

- **Existing specs**. Nine specs wait for a new page after clicking Preview (`live-preview`, `preview-custom-library`, `walkthrough-seed`, `fonts`, `font-files`, `gamebook-appearance` and others). Add one helper, `openPreview(page, { mode })`, that returns something with a `frame` or a `page`, and move them to it in step 4. Most should use the pane, since that's the default. `lib/preview-handoff.mjs` stays as it is: the new-tab transport doesn't change.
- **Step 2**: Restart after an edit shows the edit.
- **Step 3**: the handshake, and that an embedded player doesn't take focus.
- **Step 4**: pane open, restart, close, Open in new tab, the narrow view, the map moving above.
- **Step 5**: an Electron spec that the frame can't read `parent.electronApp`.
- **Step 6**: replay reaches the same room and state on a game with random numbers and on one with a timer. After an edit, the right turn is marked.

Run `find-affected-tests.mjs` on each AppShell PR as usual.

## Open questions

- Is the pane the default from the first release, or does Preview remember the last choice (pane or new tab)?
- Does a plain Restart keep the seed or pick a new one? This plan keeps the game's choice (a new one) for Restart and reuses the seed only for Replay.
- Should `tick:N` become a documented walkthrough step? Recorded walkthroughs of timer games have the same gap, and `qv walkthrough` would gain it too. This plan keeps it internal for now.
- Is losing transcripts in the Electron pane acceptable, or should the pane's port carry them to the editor window?
- How long does a replay take on a long session? The design doc's "save every few turns" idea stays in reserve until step 6 gives numbers.
