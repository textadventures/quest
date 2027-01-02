# `qv serve` protocol

`qv serve` plays a game for another program — a test harness, an agent framework, a different front-end — over stdin and stdout. Each request is one JSON object on one line; each gets exactly one response object on one line, in order. Only responses are written to stdout. The process exits when stdin closes.

A process plays one game at a time. `start` begins it, and starting again replaces it.

## Requests

Every request has an `op`. An optional `id` (any JSON value) is copied into the response.

| `op` | Fields | Does |
|---|---|---|
| `start` | `game`: path to a game file (`.quest` or `.aslx`, or `.asl` or `.cas` for Quest 4 and earlier); `seed`: integer, optional (default 1234) | Loads the game and returns its opening text |
| `send` | `input`: string | What a player would type: answers a pending menu (option key, option text or 1-based number) or yes/no question (`yes`, `y`, `true` or `1` is yes), and otherwise runs it as a command |
| `tick` | `seconds`: integer | Advances the game clock, firing any timers that come due |
| `event` | `name`: string; `param`: string, optional | Fires an event the game's own JavaScript would send with `ASLEvent` |
| `evaluate` | `expression`: string | Evaluates an ASL expression against the game. Not available for Quest 4 and earlier |
| `assert` | `expression`: string | Evaluates an ASL expression as true or false; for Quest 4 and earlier, a condition in that version's syntax such as `got <lamp>` |

`send` is everything a player can do. `tick` and `event` stand in for things a browser would do on its own. `evaluate` and `assert` read the world model directly, so a harness evaluating an agent should not pass them through to it.

The same seed and the same requests always give the same responses.

## Responses

`start`, `send`, `tick` and `event` return what that step produced and what the game is waiting for now:

```json
{"id":3,"ok":true,"text":"What is your favourite colour?\n1: Red\n2: Green\n","errors":[],"menu":{"caption":"What is your favourite colour?","options":[{"key":"Red","text":"Red"},{"key":"Green","text":"Green"}],"allowCancel":false,"inline":true},"question":null,"finished":false,"restarted":false,"exits":[],"objects":[],"inventory":[],"status":[],"objectPanes":[],"panesVisible":true,"compassVisible":true}
```

- `text` — the step's output as plain text: trailing whitespace trimmed, runs of blank lines collapsed, and the game's echo of the command left out. `""` if there was none.
- `errors` — messages of script errors the engine logged during the step. Errors in a game's own scripts also appear in `text`, as the game prints them.
- `menu` — the menu waiting for an answer, or `null`. `inline` is true when the game has already drawn the options in `text` (v600+ games); otherwise a front-end should show them itself. An answer that matches no option cancels the menu if `allowCancel`, and is otherwise ignored, leaving the menu pending.
- `question` — `{"caption": ..., "inline": ...}` for a pending yes/no question, or `null`.
- `finished` — the game has ended. Further steps are rejected.
- `restarted` — the game restarted during the step, as the `restart` command does once the player answers yes. It begins again from the same file contents and seed, and `text` ends with its opening text.
- `exits`, `objects`, `inventory`, `status` — what a browser player sees in the compass and side panes, as display names: the exits from the current room (compass directions and named places), the objects visible there, and what the player is carrying. `status` is the status pane's lines, such as `"Score: 2"`, as the game formats them. `panesVisible` and `compassVisible` say whether the game shows them at all. They're always included; like `evaluate`, it's up to a harness whether to pass them on to an agent.
- `objectPanes` — the game's own panes that list objects as the inventory does (`AddObjectPane`), in the order it added them, each as `{"id": ..., "title": ..., "objects": [...]}` with the objects as display names. A pane the game has hidden with `SetPaneVisible` is left out. A game may hide a pane's objects from `inventory`, so this can be the only place they show. Like the other panes, it's included even when `panesVisible` is false.

Waits and pauses are advanced automatically and `SetTimeout` timers are run before a step returns, so a response always reflects a game waiting for the player.

`evaluate` returns `{"ok":true,"value":...,"text":"...","errors":[...]}`. `value` is a string, number, boolean or `null`, or the value's text for anything else (objects, lists). `text` and `errors` are anything the game printed or logged while evaluating it. A script error in a function the expression calls makes that call return `null` rather than failing the request, so check `errors` when a value is unexpectedly `null`. `assert` returns `{"ok":true,"result":true|false}`.

Anything that fails returns `{"ok":false,"error":"..."}`: malformed JSON, an unknown `op`, a missing or mistyped field, a game that can't be found or loaded, or a step after the game has finished. The process carries on.

## Example

```
$ qv serve
{"id":1,"op":"start","game":"examples/simple.aslx","seed":1}
{"id":1,"ok":true,"text":"Simple\n\nYou are in a room.\nYou can see a thing.\n","errors":[],"menu":null,"question":null,"finished":false,"restarted":false,"exits":[],"objects":["thing"],"inventory":[],"status":[],"objectPanes":[],"panesVisible":true,"compassVisible":true}
{"id":2,"op":"send","input":"take thing"}
{"id":2,"ok":true,"text":"You can't take it.\n","errors":[],"menu":null,"question":null,"finished":false,"restarted":false,"exits":[],"objects":["thing"],"inventory":[],"status":[],"objectPanes":[],"panesVisible":true,"compassVisible":true}
```
