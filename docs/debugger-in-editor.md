# The Debugger in the editor

Status: built. Steps 1 to 4 below are done, on one branch. Notes on what changed while building are under each step.

The editor plays the Preview in a pane beside the properties (#2937, `docs/preview-pane-and-replay.md`). The pane's header has a Debugger button, which posts `open-debugger` to the player, and the player opens its own floating Debugger dialog inside the pane's frame. The frame is often 480 px wide, so the dialog's object list, attribute table and override box are cramped, and the dialog covers the game it's inspecting.

This plans showing the Debugger in the editor itself, docked below the editor's panels, fed over the link the editor already has to the Preview. The in-player dialog stays for every other way of playing.

## What the Debugger does today

All of it is in `src/WasmPlayer/wwwroot/wasm-player.js` (from `── Debugger (#questVivaDebugger)`), with its markup at the end of `src/WasmPlayer/index.html` and about 70 `qv-debugger` rules in `styles/chrome.css`. It's plain DOM: strings of HTML built with `_esc`, and delegated click handlers.

It's offered when `WebPlayer.setCanDebug` gets true: an editor Preview, or a play session of a raw `.aslx` file (`allowDebug`, from the `source=local`, `source=qv` and `?url=` boot branches), and only if the game has debugging on (`Bridge.IsDebugEnabled`). The legacy and v2 UIs show a Debug button (`#cmdDebug`); an embedded player shows none, and the pane header's button stands in for it.

The tabs:

| Tab | What it shows | Bridge calls |
|---|---|---|
| Walkthrough | The game's walkthroughs, the steps of the selected one, Run and Cancel | `GetWalkthroughNamesJson`, `GetWalkthroughStepsJson(name)`, `RunWalkthrough(name)` (async), `CancelWalkthrough` |
| Errors (N) | Script errors so far this session, newest first, each with a "Show in editor" link in a Preview | `GetRecentErrorCount`, `GetRecentErrorsJson` |
| One per object type (`DebuggerObjectTypes`: Objects, Exits, Commands, Timers, ...) | The objects of that type; the selected one's attributes (Value, Source, inherited or not), sortable, searchable, and an override box for the selected attribute | `GetDebuggerObjectTypesJson`, `GetDebugObjectsJson(type)`, `GetDebugDataJson(tab, obj)`, `SetDebugAttribute(obj, attr, expr)` (async) |
| Layout | The player page's window, viewport and scroll numbers, for bug reports from phones | none: read from the page |

`GetDebugDataJson` returns `DebugData` (`src/Common/IGameDebug.cs`): a dictionary of attribute name to `DebugDataItem` (`Value` for display, `EditValue` as script syntax for the override box, `CanOverride`, `IsInherited`, `Source`, `IsDefaultType`). Everything the bridge returns is already JSON, so it can cross a `MessagePort` as it is.

What needs the running game, and what's only UI:

- **Needs the game**: every bridge call above. They're cheap synchronous reads, except `SetDebugAttribute` and `RunWalkthrough`, which run script and can take a turn's time. An override or a walkthrough run also sets `stepsNotRecorded`, so Replay to here is off until the next Restart.
- **Needs the player's page**: the Layout tab only. It measures the page it's in, so in the editor it would measure the wrong page.
- **Only UI**: the tabs, the list and its sort, the selection, the attribute table's sort, search, column widths and scroll position, the override panel, the dialog's position, size and splitter. All of this is module state in `wasm-player.js`.

Refreshing: `refreshDebuggerAfterTurn` re-reads the tabs, the list and the selected item's detail after every `playerTurn`, after a timer tick that added an error, and after a restart, if the dialog is open. It drops the selection if the object has gone.

## Decisions

### 1. Docked at the bottom of the editor, on a wide window

The Debugger's list and attribute table want width, not height, so it docks below the tree, the properties and the Preview pane, across the whole window, like a browser's developer tools. It's resizable, and its height is remembered, as the map's height and the Preview pane's width are (`pane-sizes.ts`: `localStorage` in a browser, a userData file in the desktop app). It goes in `routes/edit/+page.svelte` in the same slot as the Check panel, below the flex row. If both are open they stack, with the Debugger above the Check panel.

Not inside the Preview pane, under the game: that keeps the narrow width that's the problem. Not beside the properties, where the map docks: the Preview pane already takes that side and moves the map above the properties.

The pane header's Debugger button opens and closes it. It's there only while a Preview pane is open with `canDebug` in its `state`. Closing the pane, or its frame going (a new Preview, Code View on a narrow window), shows "Start the Preview to use the Debugger" in place of the tabs; the panel stays open, and fills again when the next frame's game has started (its `state` says `started`).

### 2. Narrow window: the player's own dialog

On a narrow window the Preview is a view of its own and its frame fills the window, so the player's dialog isn't cramped. Making the Debugger another view would unmount the frame, which ends the game (`previewPaneUnmounted`). So on a narrow window the header's button posts `open-debugger`, as now.

### 3. The protocol: the editor asks, the player answers, and says when to ask again

New messages over the `PreviewLink`. Like the others, they carry the link's `editor` id, and the player acts on them only in an embedded Preview (`embedded && isPreview && data.editor === editorLinkId`).

Editor to player:

- `debug-query { id, tab, item }`: what the panel shows. `tab` is `Walkthrough`, `Errors` or an object type. `item` is the selected walkthrough or object, or null.
- `debug-set { id, item, attribute, value }`: an override. `value` is the text the author typed, as an expression, as now.
- `debug-run { id, name }`: run a walkthrough. `debug-cancel`: cancel it.
- `debug-watch { on }`: the panel is open (or closed). While it's open, the player posts `debug-changed`.

Player to editor:

- `debug-result { id, view }` or `{ id, error }`: `view` is a `DebugView` (`ui-v2/src/debugger/types.ts`): `types` from `GetDebuggerObjectTypesJson`, `errorCount`, `items` from the list call for `tab` (empty for Errors), `item` (null when there was none or it has gone), then `steps` for a walkthrough, `data` (a `DebugData`) for an object, or `errors` (`{ total, errors }`) for the Errors tab, and `running`.
- `debug-set-result { id, error }` and `debug-run-result { id, error }`: null or the error, when the call finishes.
- `debug-changed`: something the panel shows may have changed. Posted where `refreshDebuggerAfterTurn` runs (after a turn, a timer tick with an error, a restart), and when an override or a walkthrough run starts or ends, at most once per task (a `setTimeout`, as a frame in the background gets no animation frames).

The panel answers `debug-changed` with a `debug-query` for what it's showing, so a turn costs one round trip and the same bridge reads the dialog makes today. The panel keeps only the latest `id` and drops older answers, so a slow answer can't overwrite a newer selection. A walkthrough that's running is in every `debug-result` as `running` (its name or null), so the Run and Cancel buttons are right when the panel is reopened, as `runningWalkthroughName` does for the dialog.

The player handles each message with the same bridge calls the dialog makes, so nothing new is needed in `WasmPlayerBridge`, and the `state` message is unchanged. A request the bridge throws on (a walkthrough that isn't in the game) is answered with the error, so the panel never waits for ever.

A query can arrive in the middle of a turn (the turn awaits, so the port's message is handled). The dialog can be clicked mid-turn too, so this isn't new: the read sees the game part-way through the turn, and the `debug-changed` after the turn corrects it.

The Layout tab isn't offered in the editor's panel (see "What the Debugger does today"). A Preview opened in a new tab still has it in the player's dialog.

### 4. Isolation in the desktop app

In Electron the pane's player comes from the static server's player-only port, as `http://localhost:<port>`, another site from the editor's `http://127.0.0.1:<port>` (`static-server.ts`, `main.ts`), so the game can't reach `window.electronApp`. This design keeps that:

- Everything crosses the `MessagePort` as structured-clone data: strings, numbers, arrays and plain objects. No functions, no HTML, no script.
- **Every debug message is untrusted.** `wasm-player.js` is a classic script, so its top-level `let editorChannel` can be reached by the game's own JavaScript in the frame, which can post anything to the editor. That's already true of `show-in-editor` and `walkthrough-recorded`. The panel checks each message's shape and ignores what doesn't fit; a forged one can only make the panel show wrong values.
- **Nothing from the game is rendered as HTML in the editor window.** Attribute values, object names, walkthrough steps and error messages are the game's text, and can hold markup. In Svelte that means text interpolation only, never `{@html}`. A shared renderer (decision 6) must build its DOM with `textContent`, or escape every value, with a unit test that renders hostile names and values.
- The override value goes the other way, as text, and is evaluated by the player's engine in the frame, as now.

In the browser the pane is same-origin with the editor, so the frame isn't a security boundary there and this adds no new exposure. The rules above are written for the desktop app and cost nothing in the browser.

### 5. The in-player Debugger stays

The dialog stays for everything that isn't a Preview pane on a wide window: a Preview in a new tab or window, `qv preview`, `?url=` and `source=local` play of a raw `.aslx`, and the pane on a narrow window. A Preview tab could feed the editor's panel over its `BroadcastChannel` too, but it has room for its own dialog, and a channel every Preview shares makes ids and stale answers harder. Left out.

### 6. One renderer for both

The dialog is about 1,000 lines of DOM code, and much of it is fixes found in use: scroll kept across a refresh, the override box not rebuilt while it's being typed in, column resizing, a selection that's gone after a turn, the walkthrough run surviving a reopen. A Svelte copy in AppShell would have to find them all again, and the two would drift.

So the Debugger becomes a framework-free TypeScript module, as the room map did (`ui-v2/src/map/`, its own esbuild bundle `map.js`, used by AppShell through `src/lib/map.ts`):

- `src/WasmPlayer/ui-v2/src/debugger/`: a `create(root, source, options)` that renders the tabs, list, detail and override panel into `root` and returns a handle (`open`, `refresh`, `destroy`), and a `DebugSource` interface (`query`, `setAttribute`, `runWalkthrough`, `cancelWalkthrough`, and the optional `showInEditor` and `layoutRows`). The page around it calls `refresh` when the game changes.
- The player's source calls the bridge; the editor's posts `debug-*` messages and waits for the answer.
- `ui-v2/build.mjs` builds it as `debugger.js`, which `wasm-player.js` loads with `import()` the first time the dialog opens, as the dialog is offered with both the legacy and v2 UIs. Its CSS moves out of `chrome.css` with it.
- The dialog's frame (title bar, move, resize, Escape) stays in `wasm-player.js`; the panel's frame (header, height splitter, close) is a small `DebuggerPanel.svelte`.
- The Layout tab is the player's source only, so the module takes the tab list from its source.

It uses the Skeleton and Tailwind classes it uses now (`btn`, `preset-tonal-surface`), which AppShell has too. The panel follows the editor's light or dark setting, and the dialog the player's, as now.

### 7. What the editor can add

Once the Debugger is in the editor, it can link to what it shows:

- An error's "Show in editor" calls `goToProblem` directly, instead of the player posting `show-in-editor`.
- The selected object gets a "Show in editor" button, which selects it in the tree. Objects the game made while playing (`clone`, `create`) aren't in the editor: the button says so with the same toast as an error's link.

## Order of work

Each step is a PR.

1. **The shared renderer.** Move the Debugger's tabs, list, detail and override panel into `ui-v2/src/debugger/` behind an async `DebugSource`, with the bridge as the player's source. No visible change: the `wasmplayer` project's `debugger`, `debugger-errors` and `debugger-layout` specs must pass unchanged. A `node:test` unit test renders hostile strings.
   - Built as: `debugger.ts` (`create(root, source, options)`), `types.ts`, `debugger.css` (imported by the player's `chrome.css` and AppShell's `app.css`) and `main.ts` (the `v2/debugger.js` bundle). The source answers one `query({ tab, item })` with a whole `DebugView`, so a refresh is one round trip. The unit test (`ui-v2/test/debugger-esc.test.mjs`) checks the escaping; rendering hostile strings is checked in a real page by the step 3 specs instead, as `ui-v2`'s tests have no DOM. The three specs pass unchanged.
2. **The protocol.** The `debug-*` messages and `debug-changed` in `wasm-player.js`, for an embedded Preview. Tested in the `wasmplayer` project with a small host page, like embedded mode's handshake spec: query, override, walkthrough run, and a refresh after a turn and after a restart.
   - Built as: `handleDebugMessage` in `wasm-player.js`; `wasmplayer/embed-debugger.spec.mjs` (watching, queries, overrides, walkthrough runs, the Errors tab, requests that aren't well formed). The panel's spec covers the refresh after a restart.
3. **The panel.** `DebuggerPanel.svelte` with the editor's source, docked at the bottom of `/edit`, height remembered; the pane header's button toggles it on a wide window and keeps `open-debugger` on a narrow one; "Show in editor" for errors and objects. An `appshell` spec (open, select an object, override, run a walkthrough, see an error, close the pane), and an `electron` spec that an object whose name and values hold markup and script shows them as text and runs nothing in the editor window.
   - Built as: `debuggerPanelOpen`, `debugRequest`, `setDebuggerWatching` and `onDebugChanged` in `editor-store.ts`; `src/lib/debugger.ts` (re-exports `create`, and `editorDebugSource`, which checks the shape of every answer and keeps only strings, numbers and booleans of the expected kind); `DebuggerPanel.svelte`. The pane's `state` now has `started` too, which the panel waits for. A new game in the pane starts the panel on the Walkthrough tab; a restart keeps the tab and selection.
   - Tests: `appshell/debugger-panel.spec.mjs` (open, attributes, an override reaching the game, following a restart, markup in a value shown as text, Show in editor, closing the pane, the height, the narrow window) and `electron/debugger-panel.spec.mjs`, where the game replaces the player's `queryDebugView` and answers with markup in every field. Walkthrough runs and errors are covered by step 2's spec rather than the editor's, which would need a game with a walkthrough and a broken script made through the editor's UI.
   - Found while building it: the dialog's layout wastes a docked panel's height. At the default 340 px only two attribute rows showed. So in the panel: the title and close button share the tab row (`tabsStart`/`tabsEnd` options), the override box is a column beside the table, and each row is one line, cut short with an ellipsis (the whole value is the cell's title, and is shown beside the table when the row is selected, now for values that can't be overridden too). That shows six or seven rows. The player's dialog keeps its layout. Also, debugger.css gives the Debugger's root `display: flex`, which beats Tailwind's `hidden` class (it's unlayered), so with no game the panel hides the Debugger's tabs and panes with its own rule.
4. **Docs.** `howto/testing/debugging.md` and `howto/testing/preview.md` on the docs site, a "What's new" entry, and the `CLAUDE.md` notes on WasmPlayer and AppShell.
   - Left for later: `Debugger.png` on the debugging page still shows the player's dialog; the docs screenshots harness (`tests/e2e/docs-screenshots/capture-debugging-your-game.mjs`) can take one of the panel. The Debugger's own words ("Show in editor", "Search attributes…") are English only, as the player's dialog always was.

Steps 1 and 2 don't depend on each other. Step 3 needs both.

## Open questions

- Should the author choose where it docks (the bottom, or under the game in the Preview pane), as the map offers beside or above? This plan has the bottom only.
- Does the panel need its own window in the desktop app (a "pop out" for a second screen)? That's a second `BrowserWindow` holding the editor's end of the link, which the link's single port doesn't allow today. Left out.
- Is losing the Layout tab in the pane acceptable? It's for players' devices, not authors, and Open in new tab still has it.
- Should a Preview in a new tab also feed the panel (decision 5)? Not unless authors ask.
- Should the Debugger and the Check panel share the bottom slot as tabs rather than stacking? Stacking is simpler and keeps both visible; it may be too tall on a short window.
