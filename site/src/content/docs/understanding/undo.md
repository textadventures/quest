---
title: Undo support
description: How Quest Viva records each turn so the player can undo it, what undo can't reverse, and how to limit or disable it
sidebar:
  order: 7
---

Quest Viva records every change to an attribute, which makes it easy to go back and undo changes, one turn at a time. Players get this for free: every game that Quest Viva makes understands the UNDO command, and you don't have to do anything to turn it on.

## Transactions

Every turn happens in a **transaction**. When a turn starts, the previous transaction (if there is one) ends and a new one starts, and the parser names it after the command that the player typed. "Undo" reverses the changes made in a transaction, so it goes back one turn at a time.

Undo reverses changes, but not output. The text that the turn printed stays on the screen, and a new line appears saying what was undone:

```
> take thing
You pick it up.

> undo
Undo: take thing
```

That line comes from the `UndoTurn` dynamic template, and "Nothing to undo!" comes from the `NothingToUndo` template, so you can reword both like any other [message](/howto/text/messages).

## What the player sees

UNDO is a typed command: there's no button for it, and the built-in HELP text doesn't mention it. If undo matters in your game, say so somewhere that the player will look.

There are two moments when "Nothing to undo!" shows and takes people by surprise:

- **At the start of a game.** There's no turn yet to go back to.
- **Straight after the player loads a saved game.** A saved game records the state of the world, not the history that led to it, so loading starts a new undo history. The game's state is all there, but the player can't go back to before the load.

## Timers

If your game uses timers, "undo" also affects changes made by a timer script. When a timer script runs, its changes are added to the latest turn's transaction, so if the player types "undo", they're all reversed too. In effect, the player travels back to the moment when they typed the command.

For example, at time "t1", the player types "take thing", so the "thing" object moves to the inventory. 10 seconds later, a timer runs, and "thing" explodes. If the player now types "undo", they're back at time "t1": the "thing" object isn't exploded, and it isn't in the inventory either.

## Questions that pause the script

While a script is waiting at `GetInput()`, `Ask()`, `ShowMenu()` or `WaitForKeyPress`, it's stopped part of the way through (see [Asking the player](/howto/scripting/asking-the-player)). The middle of a script isn't the end of a turn, so there's nothing for the player to undo back to at that point, and what they type goes to the question instead:

- At `GetInput()`, typing UNDO just answers the question with the word "undo".
- At `Ask()`, or at a `ShowMenu()` that the player can't cancel, the game ignores UNDO, and the question stays on the screen.
- At a `ShowMenu()` that the player *can* cancel, UNDO cancels the menu, just like any other text that the menu doesn't recognise.

This is the same restriction that stops the player saving during a question. Once the turn has finished, everything that happened in it, including whatever the answer changed, is a single undo point, and one UNDO reverses the lot.

## Pages

A [Pages dialogue](/howto/characters/pages) doesn't have this problem, because each choice runs as a complete turn of its own and starts its own transaction. The player can save the game at any point, and each choice is a separate undo point.

The player can't type UNDO *during* the dialogue, though. While a dialogue is on the screen, what they type goes to the dialogue, which either treats it as an invalid choice or, if the dialogue can be cancelled, ends it. Once the dialogue has ended, UNDO reverses the last choice. That puts the player back in the dialogue at the previous page, although the game doesn't show its option links again. So give the player a "Back" option of their own, instead of relying on UNDO to take them back to an earlier page.

## Adding your own undo points

The `start transaction` script command ends the current transaction and starts a new one, with the name that you give it. The editor doesn't offer it when you add a script command, so add it in [code view](/howto/scripting/raw-xml). It's exactly what Pages uses to make each choice an undo point:

```quest
start transaction ("page: " + chosenkey)
```

Use it when one command does several things that the player should be able to step back through one at a time.

## Limiting or disabling undo

The Core library has an "undo" command, which simply calls the "undo" script command (listed as "Undo" in the Advanced section of "Game State" when you add a script command). That gives the player unlimited undo. To change it, copy the command into your game and edit it:

1. Click the "Tree view options" button next to the "Filter..." box, and tick "Show Library Elements".
2. Type `undo` in the "Filter..." box, and select the `undo` command from `CoreCommands.aslx`.
3. Click "Copy into your game" in the banner, and then edit the script. See [Overriding](/customise/overriding) for more about this.

You could refuse to undo in certain rooms by checking `game.pov.parent`, or limit how many undos the player gets. This version needs an integer attribute `undosleft` on the `game` object, set to the number that you want to allow:

```quest
if (game.undosleft > 0) {
  undo
  game.undosleft = game.undosleft - 1
  msg ("(" + game.undosleft + " undos left)")
}
else {
  msg ("You have used up all your undos.")
}
```

Two things are easy to get wrong here:

- **Decrease the counter *after* you call `undo`, not before.** An undo command doesn't start a transaction of its own, so anything that it changes beforehand is added to the transaction that it's about to reverse, and gets reversed along with it. If you decrease the counter first, `game.undosleft` goes back to the value that it had at the start of the turn, and the player gets unlimited undos.
- **Do not change the command's "isundo" attribute.** It's what tells the parser not to start a transaction for this turn. Without it, UNDO becomes a turn that can be undone in its own right, and the player can't get anywhere.

## See also

- [Asking the player](/howto/scripting/asking-the-player) - why a paused script can't be undone or saved
- [Building a conversation with Pages](/howto/characters/pages)
- [undo](/reference/script-commands/#undo) and [start transaction](/reference/script-commands/#start-transaction) in the script command reference
- [Changing the game's messages](/howto/text/messages) - rewording `UndoTurn` and `NothingToUndo`
