---
title: Backing up your game
description: Why it's worth keeping backups of your game source, whether it's a local draft in the browser or a file on disk
---

Your game is in only one place until you copy it to a different place. This is more important than it seems. You can lose real work if you delete something by accident, or change a script and then regret it. A problem with your browser or disk can also lose your work. Usually, it is more difficult to get the work back than you expect.

## Local drafts in the browser

If you did not select a folder when you made your game, the browser keeps it. It is not a file that you can find and copy. The browser can clear this storage without a warning, for example when:

- you use "Clear browsing data"
- you install the browser again
- you use a private or incognito window
- the disk does not have much free space

Safari can also clear it when you do not use the editor for seven days.

**Backup…**, in the **File** menu, downloads a `.zip` of your game and its assets. Later, you can import it again with **Import game file** on the **Create** tab.

Backups are not automatic, so you must remember to make them. When you work on a game on more than one day, the editor shows a reminder. This is a card at the bottom of the list of elements on the left, with a **Download backup** button. Sometimes the list does not show, for example on a phone or when Code view is open. Then the **Saved** sign in the toolbar shows a download icon. Click it to show the reminder again.

**Remind me later** hides the reminder for a week. It comes back only if you changed the game after that. Do not always hide it. Make a backup from time to time.

When the reminder first shows, the editor also asks the browser to keep its storage when space is low. Firefox asks you if you allow this. Other browsers decide themselves. If the browser agrees, the reminder waits for a month, not a week. But keep making backups, because the browser can still clear its storage in the other ways above.

Keep more than the latest backup. You possibly keep only one backup, and replace it each time. Then you can make a backup immediately after you break something, and you cannot go back to the game as it was before. So keep a dated `.zip` from time to time, for example after you complete a room or before a large change. This costs almost nothing. Then you can always go back to a recent version that works, not only to the latest version.

## Games saved to a folder

Your game can be a usual file on disk. The desktop app always saves this way. In a browser that can do it, a new game that you keep "In a folder on this device" is also a file. This file is safe from all of the problems above, because it is not part of one browser or browser profile.

But it is not safe from *you*. The editor's **Undo** button only reverses the changes from your current session. When you close the game and open it again, the undo history is gone.

You can delete an object, change a script, or make a different change that you regret. If you saved after that change, the file on disk is the only copy. So keep it safe, as you do with other things on your computer that you do not want to lose:

- Keep dated copies from time to time, as for a browser draft. Before a large change, copy the `.aslx` file to a different place. If it has a folder, copy the folder.
- Use a folder that syncs to the cloud, such as Dropbox, OneDrive or iCloud Drive. This keeps the file safe if you lose or damage the disk. Some of these services also keep old versions of a file, which you can get back.
- If you know how to use version control, a tool such as [Git](https://git-scm.com/) works well. An `.aslx` file is plain text, so Git can show the differences clearly. You get a full history that you can go back through and compare, not only your last few copies.

## See also

- [Publishing your game](/publishing#the-publish-process) - **Publish** is not a backup, it's a build for players
- [Where your game is kept](/intro#browser-or-desktop) - the difference between a local draft and a game saved to a folder
