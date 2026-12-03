---
title: The classic interface
description: The interface from older versions of Quest - which games use it, when to choose it for a new game, and what it does differently from the new interface
---

Quest Viva has two player interfaces. A new game uses the new interface. It works the same on a phone as on a wide screen, and follows the player's light or dark mode. It also lets you choose where the panes go. The **classic interface** is the interface from Quest 5. Quest Viva keeps it so that older games play as they always did.

![A game in the classic interface: a blue location bar with Debug and Save / Load buttons, the game's text, and the Inventory, Status, Places and Objects and Compass panes in blue-headed boxes on the right](/images/classic-interface-desktop.png)

Here is the same game in the new interface, for comparison:

![The same game in the new interface](/images/player-interface-desktop.png)

These games use the classic interface:

- games written for Quest 5, or saved by an earlier version of Quest Viva, until they are saved again in the editor
- games written for Quest 4 or earlier
- any game with **Use the classic interface** ticked, under Advanced on the game's Interface tab

## When to choose it

Choose the classic interface only when your game's own JavaScript changes the player's interface, and you would rather keep it than change it. That is code that:

- uses jQuery (`$(...)`) or jQuery UI
- reaches for the player's element IDs, such as `#divOutput`, `#txtCommand` or `#gamePanes`, in `JS.setCss`, `JS.eval`, `JS.addScript` or a stylesheet
- calls the player's own JavaScript functions, such as `JS.addText`, `JS.setCommands` or `JS.uiHide`, or replaces them, as in `scrollToEnd = function() {}`

None of that works in the new interface, which has none of those IDs or functions. When you open a game with code like this in the editor, a banner says what it found and offers to keep the classic interface. Click **Keep the classic interface** and the game plays as it did.

For all other games, the new interface is the better choice. Most of what games did with JavaScript now has an option or a script command. [Moving to the new interface](/customise/moving-from-classic) shows what to use instead of the common snippets.

## What is different

Most of the game's Appearance and Interface tab options work in both interfaces. A few work in only one, and the editor shows each of those only for the interface that uses it.

| | The new interface | The classic interface |
|---|---|---|
| Light and dark mode | Follows the player's, unless the game sets its own colours | Always light |
| **Where the panes go** and **On a phone** | Beside the game, in a sheet, or none | Always beside the game, in a drawer on a phone |
| **Accent colour**, **Interface font**, **Map position** | Yes | No |
| **Colour scheme for panes**, **Classic location style** | No: the panes follow the game's colours | Yes |
| Status attributes as bars, and kept in view in the location bar | Yes | Shown as text, in the Status pane |
| The previews on the Appearance and Interface tabs | Yes | No |
| Styling with your own CSS | [Part names and tokens](/customise/css) | [Element IDs](/customise/classic/css) |
| The player's own JavaScript functions | `QuestUI`, `sendCommand` and `ASLEvent` | All of them, as in Quest 5 - see [JS functions (classic interface)](/reference/js-classic/) |
| A `<script>` element in printed text | Does not run | Runs |

These work the same way in both:

- the script commands in the Interface category, and the functions behind them, such as `SetPaneVisible` and `SetCommandPane` - see [Changing the interface during play](/customise/interface-scripts)
- the **Stylesheet** box, under Advanced on the Appearance tab
- the `QuestUI` JavaScript object, and `sendCommand` and `ASLEvent` - see [Calling the game from JavaScript](/customise/javascript)

## Panes

In the classic interface, you can also fill the command pane and custom status pane with the player's own functions, as in Quest 5. These are `JS.setCommands` and `JS.setCustomStatus`. When the player loads a saved game, what they set is lost, unless the user interface initialisation script sets it again. The game keeps what the "Set the command pane" and "Set the content of a pane" script commands set. They work in both interfaces. See [Panes](/customise/panes).

## Turning it on or off

Tick or untick **Use the classic interface**, under Advanced on the game's Interface tab. The tabs change to show the options for the interface you have chosen, and Preview shows it straight away.

## See also

- [Styling the classic interface with CSS](/customise/classic/css)
- [JS functions (classic interface)](/reference/js-classic/)
- [Moving to the new interface](/customise/moving-from-classic)
