---
title: The player interface
description: The ways players can interact with your game - typing, links, panes, menus and pages - how they work on a phone, and where to go to customise each one
---

Players can interact with a Quest Viva text adventure in several ways, and you decide which ones your game offers. This page describes each of them, how they behave on a phone, and where to go to change them.

![A game in the player: the location bar at the top, with the room name and the score and health kept in view, the game's text with links, the command bar underneath, and the Inventory, Places and Objects and Compass panes on the right](/images/player-interface-desktop.png)

| Way to play | What the player does | Turn it on or off |
|---|---|---|
| Command bar | Types commands such as `take lamp` | _Interface_ tab: **Show command bar** |
| Links in the text | Clicks an object for a menu of verbs, an exit to go that way, or a link you have written | _Interface_ tab: **Links and menus** |
| Panes | Clicks objects in the Inventory and Places and Objects lists, or a direction on the compass | _Interface_ tab: **Show panes** |
| Menus and pages | Chooses from numbered options in the text | Your scripts and pages |

All of these are on the "game" element; see [Look and feel](/customise/look-and-feel) for every option.

## The command bar

Typing gives the player the most freedom, but it is the most work for you. If a room description mentions a painting, players expect to `look at painting`. They also try other words that you did not think of. Typing is also the only way to use commands such as `put ball in sack`, unless you give a link for them.

## Links in the text

With hyperlinks on, the objects and exits in room descriptions are links. Clicking an object shows a menu of its [display verbs](/customise/object-verbs), such as "Look at" and "Take"; clicking an exit goes that way.

![The menu that appears when the player clicks "rope" in the text, with "Look at" and "Take"](/images/player-interface-verb-menu.png)

You can add your own links anywhere the text processor works, such as a room description or a message:

```quest
msg ("The guard looks bored. Perhaps you could {command:wait:wait for him to leave}.")
```

A `{command:...}` link runs the command as if the player had typed it. See [Links](/howto/text/text-processor#links) for the other kinds.

## Panes

The panes list what the player is carrying and what is in the room, with buttons for each object's verbs. They also have a compass for moving around. A game can also show a Status pane, a command pane of one-click commands and a custom status pane - see [Panes](/customise/panes).

## Menus and pages

When a script asks the player to choose - "Which do you mean?", or a `ShowMenu` in your own script - the options appear as numbered links in the text. The player can click one or type its number. See [Asking the player](/howto/scripting/asking-the-player).

For conversations, [Pages](/tutorial/using-pages) show some text and a list of options leading to further pages. Every choice is a complete turn, so the player can save or undo at any point.

## Choosing a combination

The default - command bar, links and panes all on - suits most games. Before changing it, consider:

- **Links and panes can only do so much.** Without the command bar, the player can only move, use each object's verbs and click links you have written. Anything else - `wait`, `look`, two-object commands - needs a `{command:...}` link, a command pane or a page. Play the whole game by clicking alone before you turn the command bar off.
- **Players may assume one method is enough.** Some players will expect to finish the game using only links. If a puzzle needs a typed command, make sure your hints point to it.
- **Links give things away.** A list of verbs tells the player what is possible. Typing avoids that, at the risk of "guess the verb" frustration. You can hide or add verbs on each object's [Object tab](/customise/object-verbs).

## On a phone

The player adapts to narrow screens, under 900 pixels wide:

- The text fills the width of the screen, with no margins.
- The panes move to where **On a phone** puts them, on the Interface tab. By default, this is a drawer. The player opens and closes it with the ☰ button at the top, next to Save / Load. See [Panes](/customise/panes#panes-on-a-phone).
- A strip of the exits below the text replaces the compass. The status attributes that you keep in view move onto a second line of the location bar.
- Verb menus, the pane lists and the buttons get larger, so they are easy to tap. Links in the text stay the size of the text around them.

![The same game on a phone: on the left, the score and health under the location bar and buttons for the exits above the command bar; on the right, the drawer of panes opened with the ☰ button](/images/player-interface-phone.png)

The [classic interface](/customise/classic/) always uses a drawer, and moves the panes into it whenever the window is narrower than the game's display width.

A player on a phone does not see the panes unless they open the drawer. So also put important information in the text. Typing on a phone is slow, so links in the text are very useful. Link text such as "the rusty key" is easier to tap than "key".

## Accessibility

- **The command bar suits screen reader users.** New text is announced as it appears, and typing commands is often quicker than moving between links. Avoid turning it off.
- **Links work from the keyboard.** The player can go to links in the text, the compass buttons and the objects in the panes with Tab. Then they press Enter to use them. They can use verb menus with the arrow keys. They can also choose a menu option by typing its number.
- **Players can use a game controller.** The d-pad moves, other buttons look, check the inventory and move between links and menu choices, with no typing. See [Playing with a game controller](/customise/game-controllers).
- **Check your colours.** Choose text, link and background colours with strong contrast. Do not use only colour to show meaning, because some players cannot tell red from green.
- **Choose readable fonts.** Keep decorative web fonts for headings or the odd message.
- **Describe your pictures.** A player who cannot see an image misses anything that is only in the image, so put the important details in the text too.

## Customising the interface

| To change | Read |
|---|---|
| The theme, fonts, colours, panes, command bar and room descriptions | [Look and feel](/customise/look-and-feel) |
| Which verbs appear for an object, in menus and panes | [Object verbs](/customise/object-verbs) |
| Where the panes go, the command pane, and panes of your own | [Panes](/customise/panes) |
| What is on screen, partway through the game | [Changing the interface during play](/customise/interface-scripts) |
| Anything the options do not cover, with your own CSS | [Styling the player](/customise/css) |
| The interface's behaviour, with JavaScript | [Calling the game from JavaScript](/customise/javascript) |
| A game that uses the interface from older versions of Quest | [The classic interface](/customise/classic/) |
