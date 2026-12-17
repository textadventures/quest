---
title: Testing in the Preview
description: Play your game beside the editor while you write it, restart it with your changes, and replay what you played on the changed game
sidebar:
  order: 19
---

The Preview plays your game while you edit it. It opens beside the editor, so you can make a change and try it straight away.

## Opening the Preview

1. In the editor's toolbar, click **Preview**.

The game starts in the Preview pane, to the right of the properties. (If you chose to play it in a new tab, it opens there instead. See [Playing in a tab of its own](#playing-in-a-tab-of-its-own).) To make the pane wider or narrower, drag the divider at its left edge.

The pane follows the editor's light or dark setting. If the editor's map is beside the properties, the map moves above them while the pane is open.

On a narrow screen, such as a phone's, the Preview fills the editor. To go back to the editor, click **Back**.

## The Preview pane's buttons

The bar at the top of the pane has these buttons:

- **Replay to here** starts the game again with your changes, and plays again what you played. See [Replaying what you played](#replaying-what-you-played).
- **Restart** starts the game again from the beginning, with your changes.
- **Debugger** opens the [Debugger](/howto/testing/debugging) below the editor. Click it again to close the Debugger.
- **Open in new tab** plays the game in a browser tab of its own. See [Playing in a tab of its own](#playing-in-a-tab-of-its-own).
- **Close the Preview** closes the pane.

If you click **Preview** in the toolbar while the pane is open, the game starts again with your changes, as **Restart** does.

## Seeing your changes

Some changes show in the running game straight away:

- changes on the game's _Display_ and _Interface_ tabs
- changes to your stylesheet

Other changes, such as a new room or a changed script, only show when the game starts again. To see them, do one of these:

- To start from the beginning, click **Restart**.
- To get back to where you were, click **Replay to here**.

## Replaying what you played

If you find a problem deep in the game and fix it, you have to play all the way back to that point to check the fix. **Replay to here** does that for you.

The Preview keeps a record of everything that you do in the game, including commands, menu choices and answers to questions. When you click **Replay to here**, the game starts again with your changes, and then does each of these again, in the same order.

The replay gives the game the same random numbers as the first time, and timers run at the same points, so the game gets to the same place unless your changes make it different.

When the replay is done, the game shows a notice after the first turn that changed, such as:

```
Changed: the output for “look” is different from when you played it.
```

If a step can't be done again, perhaps because you've removed the command that it used, the replay stops there, and the notice says where it stopped and why.

After the replay, you can carry on playing. The record carries on too, so you can replay again after your next change.

**Replay to here** is off until you play something. Hover over it to see how many steps it'll replay. It's also off when the record doesn't match the game, for example:

- after you load a saved game
- after you run a walkthrough from the Debugger
- after you change an attribute in the Debugger

To start a new record, click **Restart**.

### Replaying after a walkthrough

When you start the Preview with a walkthrough's **Play** button, and the walkthrough gets to its end, the record starts from there. **Replay to here** then plays the walkthrough again, with your changes, and then replays what you played after it. So you can use a walkthrough to get to a part of the game quickly, and then work on that part.

If the walkthrough has [recorded output](/howto/testing/walkthroughs#checking-the-output), the replay checks it too, and a notice shows the first of its steps whose output changed. If the walkthrough stops before its end during a replay, the notice says why, and the replay stops there. The record stays as it was, so you can fix the walkthrough and click **Replay to here** again.

A walkthrough with `tick:` steps runs only in game time, so it plays the same way each time. In a walkthrough without them, timers run in real time while it plays, so a game whose timers matter might come out differently in the replay.

## Saving what you played as a walkthrough

**Replay to here** helps while you work on a game, but the record goes when you close the Preview. To keep a play-through that you can run again later, save it as a [walkthrough](/howto/testing/walkthroughs):

1. Play the game in the Preview pane.
2. In the pane's header, click **Save as walkthrough**.
3. Type a name for the walkthrough.
4. Click **Save walkthrough**.

The new walkthrough has every step that **Replay to here** would replay. It also gets the Preview's random seed, so it plays with the same random numbers. The time that passed between your moves, and when you ended each wait, are steps too, so timers run at the same points as they did. See [Timers and waits](/howto/testing/walkthroughs#timers-and-waits).

If the Preview started with a walkthrough's **Play** button, the new walkthrough is a [sub-walkthrough](/howto/testing/walkthroughs#creating-sub-walkthroughs) of it. It has only the steps that you played after the walkthrough ended.

**Save as walkthrough** is off when **Replay to here** is, and until you've played something.

## Playing in a tab of its own

To play the game in a browser tab of its own, do one of these:

- In the Preview pane, click **Open in new tab**.
- In the toolbar, click the arrow next to **Preview**, then click **Open in new tab**.

The Preview pane closes, and the game opens in a new tab, with its own **Debug**, **Restart** and **Replay to here** buttons at the top of the player. Tabs that you opened before stay open.

After you open the game in a new tab, the toolbar's **Preview** button opens a new tab every time. This is useful on a tablet, where the pane leaves little room for the editor. To use the pane again:

1. In the toolbar, click the arrow next to **Preview**.
2. Click **Open in the Preview pane**.

**Preview** then opens the pane again. The editor remembers your choice in this browser.

If your browser blocks the new tab, the game opens in the Preview pane instead, and **Preview** goes back to the pane. To use a tab, let the editor's site open pop-ups.

If you played the game in the pane, the new tab doesn't start from the beginning. It replays what you played in the pane, with your changes, as **Replay to here** does, so you can carry on from the same place. If **Replay to here** is off in the pane, the tab starts the game from the beginning.

## Walkthroughs in the Preview

A walkthrough's **Play** and **Record** buttons also open the game in the Preview pane. If you close the pane while you record, the walkthrough keeps the steps that you recorded. See [Walkthroughs](/howto/testing/walkthroughs).

## In the desktop app

The Preview works the same way in the [desktop app](/download/). The game in the pane can't get to your files. Some things are different:

- The **Open in new tab** buttons are **Open in new window**. They open the game in a window of its own. After you use one, **Preview** opens a new window every time, until you choose **Open in the Preview pane**.
- The pane doesn't keep [transcripts](/howto/testing/transcripts). To test transcripts, use **Open in new window**.
- A game that you save in the pane is lost when you close the app. A game that you save in the Preview window stays.
