---
title: Transcripts
description: How players record a transcript of a session, add comments to it, and send it to you - and how to turn the feature off
---

A transcript is a record of everything that the player types and everything that the game prints. It's the most useful thing that a beta-tester can send you, because you can see exactly what they did, in order, including the commands that didn't work.

The commands below are built into every game, so there's nothing to set up. Point your testers at this page, or paste the instructions into your game's introduction.

## Recording a transcript

To start recording, type one of these:

```
SCRIPT
TRANSCRIPT
SCRIPT ON
TRANSCRIPT ON
ENABLE SCRIPT
ENABLE TRANSCRIPT
```

The game asks for a name for the transcript, ideally one that will help you to tell one session from another. It suggests the game's title in the command box, so use that or type your own, and then press Enter. The recording starts with a header that gives the game's title, author, version and version code, IFID, and the date and time:

```
Start of a transcript of:
TITLE: The Mansion
AUTHOR: A N Author
VERSION: 1.2 (7)
IFID: 4d1f2b70-2a6c-4f5e-9a23-6b3f1c5d2e88
DATE AND TIME: 20/09/2026, 09:00:30 GMT+1
```

If you record a second session with the same name, the game adds it to the end of the same transcript, so give each session its own name if you want to keep them apart.

If a transcript is already recording, the game says "The transcript is already enabled."

To stop recording, type one of these:

```
SCRIPT OFF
TRANSCRIPT OFF
DISABLE SCRIPT
DISABLE TRANSCRIPT
```

A line that starts with `*` isn't treated as a command. The game replies "Noted.", and the line goes into the transcript, so a tester can write notes as they play:

```
> * the hook is described as brass here but iron in the hall
* the hook is described as brass here but iron in the hall
Noted.
```

Starting every note with `*` also makes them easy to search for afterwards.

## Reading and sending a transcript

Once there's a transcript, a **Your Transcripts** button shows at the top of the game. Click it to open the transcript viewer, which lists every transcript recorded for any game, with buttons to open, download or delete each one. "Download" saves the transcript as a plain `.txt` file, and that's what a tester should send you.

You can also type `VIEW TRANSCRIPT`, `SHOW TRANSCRIPT` or `DISPLAY TRANSCRIPT` at any time, and the game prints a link to the same viewer. Games that use the [classic interface](/customise/classic/) don't have the button, so that's how to get to the viewer there.

Where the transcripts are kept depends on how the player is playing the game:

- **In a browser**, they're in that browser's local storage for the site that the game is on. They survive closing the tab, but they're lost if the player clears the site's browsing data, or if they were playing in a private window. So download any transcripts that you want to keep.
- **In the [desktop app](/download/)**, they're files in the app's own data folder, so clearing browser data doesn't touch them. The button and the `VIEW TRANSCRIPT` link open the same viewer. The editor's Preview pane doesn't keep transcripts. To test them in the editor, open the Preview in a window of its own. See [Testing in the Preview](/howto/testing/preview#in-the-desktop-app).

Either way, transcripts stay on the player's own computer. Nothing is uploaded, so a tester has to send you the downloaded file themselves.

## Turning the feature off

There's no editor control for this, but you can turn transcripts off completely:

1. Select the game object, and open the _Attributes_ tab.
2. Add an attribute called `notranscript`, with the type "Boolean".
3. Set it to `true`.

Then all the commands above reply "This game has no transcript feature."

Most games should leave it on. It costs nothing, and your testers will use it.

## See also

- [Walkthroughs](/howto/testing/walkthroughs) - replaying a fixed list of commands to check nothing has broken
- [Debugging your game](/howto/testing/debugging) - inspecting objects and attributes while you play
