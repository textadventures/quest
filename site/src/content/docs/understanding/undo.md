---
title: Undo support
description: How Quest Viva records each turn so the player can undo it, what undo can't reverse, and how to limit or disable it
sidebar:
  order: 7
---

Quest Viva records each change to an attribute. So it can easily go back and undo changes, one turn at a time. Players get this automatically. Each game that Quest Viva makes knows the UNDO command, and you do not need to turn it on.

## Transactions

Each turn happens in a **transaction**. When a turn starts, the previous transaction (if there is one) ends, and a new one starts. The parser gives it the name of the command that the player typed. "Undo" reverses the changes made in a transaction, so it goes back one turn at a time.

Undo reverses changes, but not output. The text that the turn printed stays on the screen, and a new line tells the player what was undone:

```
> take thing
You pick it up.

> undo
Undo: take thing
```

That line comes from the `UndoTurn` dynamic template. "Nothing to undo!" comes from the `NothingToUndo` template. You can change the words of both, as for any other [message](/howto/text/messages).

## What the player sees

UNDO is a typed command. There is no button for it, and the built-in HELP text does not mention it. If undo is important in your game, tell the player in a place where they will see it.

At two times, the game prints "Nothing to undo!", and players do not expect this:

- **At the start of a game.** There is no turn yet to go back to.
- **Immediately after the player loads a saved game.** A saved game records the state of the world, not the history before it. So loading starts a new undo history. The game's state is correct, but the player cannot go back to before the load.

## Timers

If your game uses timers, "undo" also affects changes made by a timer script. When a timer script runs, its changes are added to the latest turn's transaction. So if the player types "undo", all of the changes are reversed. The game goes back to the time when the player typed the command.

For example, at time "t1", the player types "take thing", so the "thing" object moves to the inventory. 10 seconds later, a timer runs, and "thing" explodes. If the player now types "undo", they go back to time "t1". The "thing" object is not exploded, and it is not in the inventory.

## Questions that pause the script

While a script waits at `GetInput()`, `Ask()`, `ShowMenu()` or `WaitForKeyPress`, it is stopped part way through. See [Asking the player](/howto/scripting/asking-the-player). The middle of a script is not the end of a turn, so the player cannot undo there. What they type goes to the question:

- At `GetInput()`, UNDO answers the question with the word "undo".
- At `Ask()`, or at a `ShowMenu()` that the player cannot cancel, the game ignores UNDO, and the question stays on the screen.
- At a `ShowMenu()` that the player *can* cancel, UNDO cancels the menu, as all other text that the menu does not know does.

For the same reason, the player cannot save during a question. When the turn finishes, all that happened in it is one undo point. This includes all that the answer changed. One UNDO reverses all of it.

## Pages

A [Pages dialogue](/howto/characters/pages) does not have this problem. Each choice runs as a complete turn, and starts its own transaction. So the player can save the game at all times, and each choice is a separate undo point.

But the player cannot type UNDO *during* the dialogue. While a dialogue is on the screen, what they type goes to the dialogue. The dialogue treats it as a choice that is not correct or, if the player can cancel the dialogue, ends it. After the dialogue ends, UNDO reverses the last choice. This puts the player back in the dialogue at the previous page, but the game does not show its option links again. So give the player their own "Back" option, and do not use UNDO to go back to an earlier page.

## Adding your own undo points

The `start transaction` script command ends the current transaction and starts a new one, with the name that you give it. The editor does not offer it when you add a script command, so add it in [code view](/howto/scripting/raw-xml). Pages uses it to make each choice an undo point:

```quest
start transaction ("page: " + chosenkey)
```

Use it when one command does many things, and the player must be able to undo them one at a time.

## Limiting or disabling undo

The Core library has the "undo" command, which calls the "undo" script command. When you add a script command, this is "Undo", in the Advanced section of "Game State". It gives the player unlimited undo. To change it, copy the command into your game and edit it:

1. Click the "Tree view options" button next to the "Filter..." box, and tick "Show Library Elements".
2. Type `undo` in the "Filter..." box, and select the `undo` command from `CoreCommands.aslx`.
3. Click "Copy into your game" in the banner, and then edit the script. See [Overriding](/customise/overriding) for more about this.

For example, you can refuse to undo in some rooms with `game.pov.parent`, or limit the number of undos. This version needs an integer attribute `undosleft` on the `game` object, set to the number that you allow:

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

It is easy to make two mistakes here:

- **Decrease the counter *after* you call `undo`, not before.** An undo command does not start its own transaction. So a change that it makes before `undo` is added to the transaction that it is about to reverse, and so it is reversed too. If you decrease it first, `game.undosleft` goes back to its value at the start of the turn, and the player gets unlimited undos.
- **Do not change the command's "isundo" attribute.** It tells the parser not to start a transaction for this turn. Without it, UNDO is a turn that the player can undo, and the player cannot go back.

## See also

- [Asking the player](/howto/scripting/asking-the-player) - why a paused script can't be undone or saved
- [Building a conversation with Pages](/howto/characters/pages)
- [undo](/reference/script-commands/#undo) and [start transaction](/reference/script-commands/#start-transaction) in the script command reference
- [Changing the game's messages](/howto/text/messages) - rewording `UndoTurn` and `NothingToUndo`
