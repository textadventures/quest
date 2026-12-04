---
title: Transcripts
description: How players record a transcript of a session, add comments to it, and send it to you - and how to turn the feature off
---

A transcript is a record of all that the player types and all that the game prints. It is the most useful thing that a beta-tester can send you. It shows you exactly what they did, in order, including the commands that did not work.

Each game has the commands below, so you do not have to set anything up. Tell your testers to read this page, or paste the instructions into your game's introduction.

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

The game asks for a name for the transcript. Use a name that helps you know which session it is. The command box shows the game's title as a suggestion. Use it or type your own name, and then press Enter. The recording starts with a header. The header gives the game's title, author, version and version code, IFID, and the date and time:

```
Start of a transcript of:
TITLE: The Mansion
AUTHOR: A N Author
VERSION: 1.2 (7)
IFID: 4d1f2b70-2a6c-4f5e-9a23-6b3f1c5d2e88
DATE AND TIME: 20/09/2026, 09:00:30 GMT+1
```

When you record a second session with the same name, the game adds it to the end of the same transcript. To keep the sessions separate, give each session its own name.

If a transcript is already recording, the game says "The transcript is already enabled."

To stop recording, type one of these:

```
SCRIPT OFF
TRANSCRIPT OFF
DISABLE SCRIPT
DISABLE TRANSCRIPT
```

When the player types a line that starts with `*`, it is not a command. The game replies "Noted.", and the line goes into the transcript. So a tester can write notes while they play:

```
> * the hook is described as brass here but iron in the hall
* the hook is described as brass here but iron in the hall
Noted.
```

Because each note starts with `*`, it is also easy to search for the notes later.

## Reading and sending a transcript

When there is a transcript, a **Your Transcripts** button shows at the top of the game. Click it to open the transcript viewer. The viewer lists each transcript that was recorded for any game. It has buttons to open, download or delete each one. "Download" saves the transcript as a plain `.txt` file. Your tester must send you this file.

At any time, you can also type `VIEW TRANSCRIPT`, `SHOW TRANSCRIPT` or `DISPLAY TRANSCRIPT`. Then the game prints a link to the same viewer. Games that use the [classic interface](/customise/classic/) do not have the button, so use this command there.

Where the transcripts are depends on how the player plays the game:

- **In a browser**, they are in that browser's local storage for the site that the game is on. They stay when the player closes the tab. But they are lost if the player clears the site's browsing data, or if the player used a private window. So download the transcripts that you want to keep.
- **In the [desktop app](/download/)**, they are files in the app's own data folder. So when the player clears browser data, the transcripts stay. The button and the `VIEW TRANSCRIPT` link open the same viewer. The editor's Preview pane does not keep transcripts. To test them in the editor, open the Preview in a window of its own. See [Testing in the Preview](/howto/testing/preview#in-the-desktop-app).

In both cases, transcripts stay on the player's own computer. Nothing is uploaded. So a tester must send you the downloaded file themselves.

## Turning the feature off

The editor has no control for this. But you can turn transcripts off fully:

1. Select the game object, and open the _Attributes_ tab.
2. Add an attribute called `notranscript`, with the type "Boolean".
3. Set it to `true`.

Then all the commands above reply "This game has no transcript feature."

For most games, keep the feature on. It costs nothing, and your testers will use it.

## See also

- [Walkthroughs](/howto/testing/walkthroughs) - replaying a fixed list of commands to check nothing has broken
- [Debugging your game](/howto/testing/debugging) - inspecting objects and attributes while you play
