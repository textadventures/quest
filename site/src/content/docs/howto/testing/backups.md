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
- you set Firefox to "Delete cookies and site data when Firefox is closed"

Safari can also clear it when you do not use the editor for seven days.

Each browser keeps its own drafts. A draft in Chrome does not show in Firefox, or on a different computer. Different addresses also keep different drafts, for example play.questviva.com and play-beta.questviva.com.

**Backup…**, in the **File** menu, downloads a `.zip` of your game and its assets. Its name has the date and time, for example `My Game 2026-12-15 14-30.zip`. Later, you can import it again with **Import game file** on the **Create** tab. To work on a game in a different browser or on a different computer, make a backup, then import it there.

The editor shows when you have changes that are not in a backup:

- In the toolbar, **Not backed up** shows next to **Saved**. Click it to download a backup.
- On the **Create** tab, each local draft shows "backed up" and when, or "not backed up". The download button next to a draft also makes a backup.

A draft that you import from a file counts as backed up, because the file has the same game.

Backups are not automatic, so you must remember to make them. When you work on a game on more than one day, the editor also shows a reminder. This is a card at the bottom of the list of elements on the left, with a **Download backup** button. Sometimes the list does not show, for example on a phone or when Code view is open. Then the **Saved** sign in the toolbar shows a download icon. Click it to show the reminder again.

**Remind me later** hides the reminder for a week. It comes back only if you changed the game after that. Do not always hide it. Make a backup from time to time.

When the reminder first shows, the editor also asks the browser to keep its storage when space is low. Firefox asks you if you allow this. Other browsers decide themselves. If the browser agrees, the reminder waits for a month, not a week. In Firefox, it always waits for a week, because Firefox can delete its storage when it closes, even if it agreed to keep it. Keep making backups, because the browser can still clear its storage in the other ways above.

The editor can also warn you when you close its tab and you have changes that are not in a backup. To set this, open **Settings** and use **Warn before closing a game that isn't backed up**. In Firefox, this is on at first. In other browsers, it is off at first. The browser shows its own question, for example "Leave site?".

Keep more than the latest backup. If you keep only one backup and replace it each time, a mistake can get into it. For example, you break something and then make a backup without noticing. Now the backup has the broken game too, and you cannot go back to the version that worked. So keep some of the dated `.zip` files, for example after you complete a room or before a large change. This costs almost nothing, and you can always go back to a recent version that works.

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
