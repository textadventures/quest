---
title: Updating a released game
description: What happens to players' saved games when you publish a new version, and how to release an update without breaking them
---

When you publish a fix or new content for a game that people are already playing, anyone who's partway through carries on with the version that they started. This page explains why, what you can and can't safely change, and what to do about it.

## What a saved game contains

A saved game isn't a list of the changes since the start: it's a complete copy of your game at that moment. Everything in Quest Viva is an object with attributes, and any of them might have changed during play, so a save writes all of them. This includes each room, object, command, function and library function, with its current values, plus the text that is already on the screen. Even a test game with only one room makes a save of about 350 KB, because the save has all of the Core library in it too.

So a save needs nothing from your published game to run, and loading one replaces the running game completely.

Media is the only exception. A save doesn't have a copy of the pictures, sounds and other uploaded files, which are read from the `.quest` file that's open now. A `.quest` package is a zip file. It has `game.aslx` (your game, with the Core library in it), a `metadata.iFiction` file, and each media file that you uploaded.

## What this means for an update

When you publish version 2, a player who continues from a version 1 save is still playing version 1. Your corrected typo, your new room, your fixed script: none of it is there, and there's no warning. They see the old version until they start a new game.

This catches authors out more often than players. If you upload a change, play your own game and can't see it, check whether you continued from a save instead of starting a new game.

Media changes do reach an existing save, because media comes from the current package. If you replace `hall.jpg` with a better picture, everyone sees the new picture, also in saved games. The reverse is also true: if you delete or rename a media file, old saves that use it break, so leave files that you no longer use where they are.

## Keep the game ID the same

Each game has an IFID. This is the "Game ID", in the "Advanced" part of the game's _Setup_ tab. A saved game file must match it. A player can download a `.quest-save`, and load it into a build with a different IFID. Then the Quest player won't load it, and shows "This save is for a different game - open that game first, then try again."

So when you release an update, edit the game file that you have, and publish it again. Do not start a new game in the editor and paste your work into it. The new game gets a new IFID, and then every save that your players have made stops working.

Saves that the Quest player keeps itself are different. These are the saves that show in "Continue your game?" when a player opens the game again. The Quest player files them by the place that the game comes from, not by the IFID. Publishing an update at the same address keeps them, but if you rename the file or move the game to a new URL, the player doesn't show them, even though it's the same game.

## Releasing an update

- **Change the version.** On the _Setup_ tab, update "Version" (the label that players see) and "Version Code" (a number that only goes up). Both show when the player types `VERSION`, and at the top of a [transcript](/howto/testing/transcripts), so a bug report can be tied to a build. See [Game details](/publishing/game-details).
- **Test before you release, not after.** A bug that you release is frozen into every save made with that build. Play through the game with the [debugger](/howto/testing/debugging). Run a [walkthrough](/howto/testing/walkthroughs) to check that the main route still works.
- **Fix early.** The sooner after release a fix goes out, the fewer saves there are that will never get it.
- **Tell players in your release notes.** Tell them that they need to start a new game to see the changes. Some will happily restart a short game, but with a long one, they might prefer to finish first.
- **Do not try to fix a save from inside the game.** A save only ever runs the code that it was saved with, so any patching mechanism would have to be complete and correct in the version that the player already has. That's exactly what you can't rely on.

## See also

- [Publishing your game](/publishing) - creating the `.quest` file and putting it online
- [Game details](/publishing/game-details) - the version, version code and IFID
