---
title: Playing with a game controller
description: How players can play any Quest Viva game with a game controller instead of the keyboard, what each button does, and what that means for your game
---

Players can play any Quest Viva game with a game controller, connected by USB or Bluetooth. Examples are an Xbox, PlayStation or Switch Pro controller. This works in the browser, in the desktop app and in games embedded in other websites (see [below](#in-an-embedded-game)). It works in the current interface and in the [classic interface](/customise/classic/). Games do not need to do anything to support it.

A controller is very useful to players who use a screen reader. The screen reader already reads new text when it shows. With the controller, they can move, look around and choose from menus. They do not need to type a command and press Enter each time.

## Connecting a controller

Connect the controller to the computer, then press any button on it while the game is open. Browsers only let a page use a controller after one of its buttons has been pressed. The player then says "Controller connected. Press Options for the controller menu." (naming the controller's own Start button), on screen and to a screen reader.

Controllers that the browser recognises as having the standard layout work straight away, as most Xbox and PlayStation controllers do. If the browser does not recognise a controller's buttons, the screen reader says so, and the controller does nothing.

## What the buttons do

| Button | What it does |
|---|---|
| D-pad or left stick | Go north, south, west or east |
| Two d-pad arrows together, or the left stick pushed to a corner | Go northeast, northwest, southeast or southwest |
| Left or right trigger held, with the d-pad | Go up (↑), down (↓), out (←) or in (→) |
| Left and right shoulder buttons (LB and RB) | Move to the previous or next link or button |
| A (✕ on PlayStation) | Use the link or button you are on, as Enter does |
| B (○ on PlayStation) | Close a verb menu, or cancel a menu that can be cancelled, as Escape does |
| X (□ on PlayStation) | Look |
| Y (△ on PlayStation) | Inventory |
| Trigger held, with X | Wait |
| Back (Share on PS4, Create on PS5), or trigger held with Y | Read the last thing the game said again |
| Start (Options on PlayStation) | Open the controller menu |

## The controller menu

The Start button opens a small menu with two choices:

- **Saved games** opens the same dialog as the Save / Load button. It is not there in a game that cannot be saved.
- **Controller buttons** shows a guide to the buttons, with the names that the connected controller uses. On a PlayStation controller, these are ✕, ○, L1 and Options. On an Xbox controller, they are A, B, LB and Menu. The shoulder buttons stop at each line of the guide, so a screen reader reads them one at a time.

Press B (○ on PlayStation) to close the guide or the menu, or Start again to close both.

## How the buttons behave

The shoulder buttons move between the links in the text, verb menus, menu choices, the compass and the panes. They use the same order as Tab and Shift+Tab. Press LB from the command bar to go to the newest link in the text. Hold LB or RB to move through a long list.

While a menu, a verb menu or the saved games dialog is open, the d-pad moves between its choices too.

The directions use the game's own words, so they work in a game written in another language. Look, inventory and wait use the game's own commands too.

For a diagonal, roll your thumb onto a corner of the d-pad. Maybe a room has a diagonal exit beside the arrow that you press first. Then the player waits for less than a tenth of a second, to see if a second arrow follows. So it still counts if you do not press the corner evenly. In all other cases, and for a quick tap, the move happens immediately. The left stick goes in eight directions, when it stays on one.

A direction with no exit from the room, one whose compass button would be greyed out, is not sent to the game. Instead the player says "You can't go northeast." and shows it for a moment, without it going into the transcript or taking a turn.

When the game is waiting for a key press ("Continue"), any button continues. While the game is busy, buttons that would send a command do nothing, just as typing a command would.

## What this means for your game

Most games work with a controller as they are. A few things make a game easier to play with one:

- **Use links and menus.** Anything that needs typed words, such as `ask the guard about the key`, still needs a keyboard. Links in the text, object verb menus and menus made with `ShowMenu` can all be reached and used with the controller.
- **Keep the compass directions.** The d-pad and stick go in all eight compass directions, and with a trigger up, down, in and out. They use the game's compass words, and know which ways have exits from the compass.
- **Keep the standard commands.** Look, inventory and wait are sent as the game's own words for them, taken from the commands' patterns. A game that removes those commands, or replaces them with patterns that need more than a single word, will not respond to those buttons.

Players who also use the keyboard can switch between them at any time.

## In an embedded game

A game embedded in another website, in an `<iframe>`, can only use a controller if the iframe allows it. Add `gamepad` to its `allow` attribute:

```html
<iframe src="..." allow="gamepad"></iframe>
```
