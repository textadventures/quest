---
title: Updating a released game
description: What happens to players' saved games when you publish a new version, and how to release an update without breaking them
---

People can be partly through your game when you publish a fix or new content. They continue with the version that they started. This page tells you why, what you can safely change and what you cannot, and what to do about it.

## What a saved game contains

A saved game is not a list of the changes since the start. It is a full copy of your game at that moment. In Quest Viva, everything is an object with attributes, and any of them can change during play. So a save writes all of them. This includes each room, object, command, function and library function, with its current values, plus the text that is already on the screen. A test game with only one room makes a save of approximately 350 KB, because the save also has all of the Core library.

So a save needs nothing from your published game to run. When a player loads a save, it replaces the running game fully.

Media is the only exception. A save does not have a copy of the pictures, sounds and other uploaded files. These come from the `.quest` file that is open now. A `.quest` package is a zip file. It has `game.aslx` (your game, with the Core library in it), a `metadata.iFiction` file, and each media file that you uploaded.

## What this means for an update

When you publish version 2, a player who continues from a version 1 save still plays version 1. Your corrected typing mistake, your new room and your fixed script are not there. Nothing warns the player. They see the old version until they start a new game.

This surprises authors more often than players. You upload a change, play your own game, and you cannot see the change. If this happens, check if you continued from a save, and did not start a new game.

Media changes get to an existing save, because media comes from the current package. If you replace `hall.jpg` with a better picture, everyone sees the new picture, also in saved games. But this also means that if you delete or rename a media file, old saves that use it break. So do not remove media files that you no longer use.

## Keep the game ID the same

Each game has an IFID. This is the "Game ID", in the "Advanced" part of the game's _Setup_ tab. A saved game file must match it. A player can download a `.quest-save`, and load it into a build with a different IFID. Then the Quest player does not load it, and shows "This save is for a different game - open that game first, then try again."

So when you release an update, edit the game file that you have, and publish it again. Do not start a new game in the editor and paste your work into it. The new game gets a new IFID, and then the saves that your players made do not work.

Saves that the Quest player keeps itself are different. These are the saves that show in "Continue your game?" when a player opens the game again. The Quest player files them by the place that the game comes from, not by the IFID. When you publish an update at the same address, the player keeps them. If you rename the file or move the game to a new URL, the player does not show them, although it is the same game.

## Releasing an update

- **Change the version.** On the _Setup_ tab, update "Version" (the label that players see) and "Version Code" (a number that only goes up). The two show when the player types `VERSION`, and at the top of a [transcript](/howto/testing/transcripts). So you can find the build for a bug report. See [Game details](/publishing/game-details).
- **Test before you release, not after.** When a bug is released, each save from that build keeps the bug. Play through the game with the [debugger](/howto/testing/debugging). Run a [walkthrough](/howto/testing/walkthroughs) to check that the main route still works.
- **Fix early.** The sooner that you release a fix, the fewer saves there are that never get it.
- **Tell players in your release notes.** Tell them that they must start a new game to see the changes. Some players are happy to start a short game again. For a long game, they possibly want to finish first.
- **Do not try to fix a save from inside the game.** A save only runs the code that it was saved with. So the fix must already be complete and correct in the version that the player has. You cannot be sure of this.

## See also

- [Publishing your game](/publishing) - creating the `.quest` file and putting it online
- [Game details](/publishing/game-details) - the version, version code and IFID
