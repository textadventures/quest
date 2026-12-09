---
title: Testing in the Preview
description: Play your game beside the editor while you write it, restart it with your changes, and replay what you played on the changed game
sidebar:
  order: 19
---

The Preview plays your game while you edit it. It opens beside the editor, so you can make a change and try it at once.

## Opening the Preview

1. In the editor's toolbar, click **Preview**.

The game starts in the Preview pane, to the right of the properties. To make the pane wider or narrower, drag the divider at its left edge.

The pane follows the editor's light or dark setting. If the editor's map is beside the properties, the map moves above them while the pane is open.

On a narrow screen, such as a phone, the Preview fills the editor. To go back to the editor, click **Back**.

## The Preview pane's buttons

The bar at the top of the pane has these buttons:

- **Replay to here** starts the game again with your changes, and plays again what you played. See [Replaying what you played](#replaying-what-you-played).
- **Restart** starts the game again from the start, with your changes.
- **Debugger** opens the [Debugger](/howto/testing/debugging) below the editor. Click it again to close the Debugger.
- **Open in new tab** plays the game in a browser tab of its own. See [Playing in a tab of its own](#playing-in-a-tab-of-its-own).
- **Close the Preview** closes the pane.

If you click **Preview** in the toolbar while the pane is open, the game starts again with your changes, as **Restart** does.

## Seeing your changes

Some changes show in the running game at once:

- changes on the game's _Display_ and _Interface_ tabs
- changes to your stylesheet

Other changes, such as a new room or a changed script, show when the game starts again. To see them, do one of these:

- To start from the beginning, click **Restart**.
- To get back to where you were, click **Replay to here**.

## Replaying what you played

Sometimes you find a problem deep in the game. You fix it, and then you must play to that point again to check the fix. **Replay to here** does this for you.

The Preview keeps a record of each thing that you do in the game. This includes commands, menu choices and answers to questions. When you click **Replay to here**, the game starts again with your changes. Then it does each of these things again, in the same order.

The replay gives the game the same random numbers as the first time. Timers also run at the same points. So the game gets to the same place, unless your changes make it different.

When the replay is done, the game shows a notice after the first turn that changed. For example:

```
Changed: the output for “look” is different from when you played it.
```

If a step cannot be done again, the replay stops there. For example, this can happen when you removed the command that the step used. The notice then says where the replay stopped, and why.

After the replay, you can continue to play. The record continues too, so you can replay again after your next change.

**Replay to here** is off until you play something. Hover over it to see how many steps it will replay. It is also off when the record does not match the game. For example:

- after you load a saved game
- after you run a walkthrough
- after you change an attribute in the Debugger

To start a new record, click **Restart**.

**Replay to here** helps while you work on a game. To keep a play-through that you can run again later, record a [walkthrough](/howto/testing/walkthroughs).

## Playing in a tab of its own

To play the game in a browser tab of its own, do one of these:

- In the Preview pane, click **Open in new tab**.
- In the toolbar, click the arrow next to **Preview**, then click **Open in new tab**.

The Preview pane closes, and the game opens in a new tab. The tab has its own **Debug**, **Restart** and **Replay to here** buttons, at the top of the player. Only one Preview is open at a time.

If you played the game in the pane, the new tab does not start from the beginning. It plays again what you played in the pane, as **Replay to here** does, with your changes. Then you can continue from the same place. If **Replay to here** is off in the pane, the tab starts the game from the beginning.

## Walkthroughs in the Preview

A walkthrough's **Play** and **Record** buttons also open the game in the Preview pane. If you close the pane while you record, the walkthrough keeps the steps that you recorded. See [Walkthroughs](/howto/testing/walkthroughs).

## In the desktop app

The Preview works the same way in the [desktop app](/download/). The game in the pane cannot get to your files. Some things are different:

- The pane's **Open in new tab** button is **Open in new window**. It opens the game in a window of its own.
- The pane does not keep [transcripts](/howto/testing/transcripts). To test transcripts, use **Open in new window**.
- A game that you save in the pane is lost when you close the app. A game that you save in the Preview window stays.
