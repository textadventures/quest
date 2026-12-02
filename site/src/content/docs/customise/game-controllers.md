---
title: Playing with a game controller
description: How players can play any Quest Viva game with a game controller instead of the keyboard, what each button does, and what that means for your game
---

Players can play any Quest Viva game with a game controller, such as an Xbox, PlayStation or Switch Pro controller, connected by USB or Bluetooth. This works in the browser, in the desktop app and in games embedded in other websites (see [below](#in-an-embedded-game)), in both the current interface and the [classic interface](/customise/classic/). Games don't have to do anything to support it.

A controller is especially useful to players who use a screen reader. The screen reader already reads out new text as it appears, and the controller lets them move, look around and choose from menus without typing a command and pressing Enter each time.

## Connecting a controller

Connect the controller to the computer, then press any button on it while the game is open. Browsers only let a page use a controller after one of its buttons has been pressed. A screen reader then says "Controller connected".

Controllers that the browser recognises as having the standard layout work straight away, as most Xbox and PlayStation controllers do. If the browser doesn't recognise a controller's buttons, the screen reader says so, and the controller does nothing.

## What the buttons do

| Button | What it does |
|---|---|
| D-pad or left stick | Go north, south, west or east |
| Left or right trigger held, with the d-pad | Go up (↑), down (↓), out (←) or in (→) |
| Left and right shoulder buttons (LB and RB) | Move to the previous or next link or button |
| A (✕ on PlayStation) | Use the link or button you're on, as Enter does |
| B (○ on PlayStation) | Close a verb menu, or cancel a menu that can be cancelled, as Escape does |
| X (□ on PlayStation) | Look |
| Y (△ on PlayStation) | Inventory |
| Trigger held, with X | Wait |
| Back, or trigger held with Y | Read the last thing the game said again |
| Start | Open the saved games dialog, if the game can be saved |

The shoulder buttons move between the links in the text, verb menus, menu choices, the compass and the panes, in the same order as Tab and Shift+Tab. Pressing LB from the command bar goes to the newest link in the text. Hold LB or RB to move through a long list.

While a menu, a verb menu or the saved games dialog is open, the d-pad moves between its choices too.

The directions use the game's own words, so they work in a game written in another language, and a direction with no exit from the room is ignored. Look, inventory and wait use the game's own commands too.

When the game is waiting for a key press ("Continue"), any button continues. While the game is busy, buttons that would send a command do nothing, just as typing a command would.

## What this means for your game

Most games work with a controller as they are. A few things make a game easier to play with one:

- **Use links and menus.** Anything that needs typed words, such as `ask the guard about the key`, still needs a keyboard. Links in the text, object verb menus and menus made with `ShowMenu` can all be reached and used with the controller.
- **Keep the compass.** The d-pad goes north, south, east and west, and with a trigger up, down, in and out. The diagonals still need a keyboard, or a link.
- **Keep the standard commands.** Look, inventory and wait are sent as the game's own words for them, taken from the commands' patterns. A game that removes those commands, or replaces them with patterns that need more than a single word, won't respond to those buttons.

Players who also use the keyboard can switch between them at any time.

## In an embedded game

A game embedded in another website, in an `<iframe>`, can only use a controller if the iframe allows it. Add `gamepad` to its `allow` attribute:

```html
<iframe src="..." allow="gamepad"></iframe>
```
