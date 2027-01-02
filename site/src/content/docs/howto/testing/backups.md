---
title: Backing up your game
description: Why it's worth keeping backups of your game source, whether it's a local draft in the browser or a file on disk
---

However your game is stored, it exists in only one place until you copy it somewhere else. That matters more than it sounds. If you delete something by accident, change a script and then regret it, or have a problem with your browser or disk, you can lose real work. Getting it back is usually harder than you'd expect.

## Local drafts in the browser

If you didn't select a folder when you made your game, it's stored inside the browser, not as a file that you can find and copy. The browser can clear this storage without any warning, for example when:

- you use "Clear browsing data"
- you reinstall the browser
- you use a private or incognito window
- the disk is running low on space
- you set Firefox to "Delete cookies and site data when Firefox is closed"

Safari can also clear it if you don't use the editor for seven days.

Each browser keeps its own drafts, so a draft in Chrome doesn't show in Firefox, or on a different computer. Different addresses keep different drafts too, such as play.questviva.com and play-beta.questviva.com.

You can open the same draft in two tabs or windows, but the editor asks you first. When you change the draft in one tab, the other tab loads the change. If the other tab has changes that aren't saved yet, it doesn't save over yours. It asks which version to keep.

**Backup…**, in the **File** menu, downloads a `.zip` of your game and its assets, with the date and time in its name, such as `My Game 2026-12-15 14-30.zip`. You can import it again later with **Import game file** on the **Create** tab. To work on a game in a different browser or on a different computer, make a backup, then import it there.

The editor shows when you have changes that are not in a backup:

- In the toolbar, **Not backed up** shows next to **Saved**. Click it to download a backup.
- On the **Create** tab, each local draft shows "backed up" and when, or "not backed up". The download button next to a draft also makes a backup.

A draft that you import from a file counts as backed up, because the file has the same game.

Backups aren't automatic, so you have to remember to make them. Once you've worked on a game on more than one day, the editor also reminds you. A card shows at the bottom of the list of elements on the left, with a **Download backup** button. If the list isn't showing, on a phone or with Code view open, the **Saved** sign in the toolbar gets a download icon instead. Click it to bring the reminder back.

**Remind me later** hides the reminder for a week, and it only comes back if you've changed the game since. Don't keep putting it off without backing up at least now and then.

When the reminder first shows, the editor also asks the browser to keep its storage when space is low. Firefox asks you whether to allow this, and other browsers decide for themselves. If the browser agrees, the reminder waits a month instead of a week. In Firefox, it always waits a week, because Firefox can delete its storage when it closes, even if it agreed to keep it. Keep making backups, because the browser can still clear its storage in the other ways above.

The editor can also warn you when you close its tab and you have changes that aren't in a backup. To set this, open **Settings** and use **Warn before closing a game that isn't backed up**. It's on to start with in Firefox, and off in other browsers. The browser shows its own question, such as "Leave site?".

Keep more than just the latest backup. If you only ever keep one and replace it each time, you might make a backup just after breaking something, without noticing, and then you have no way back to the version that worked. So keep a dated `.zip` every so often, such as after you finish a room or before a large change. It costs almost nothing, and it means you can always go back to a recent version that works.

## Games saved to a folder

Your game can also be an ordinary file on disk. The desktop app always saves this way, and so does a new game that you keep "In a folder on this device", in a browser that supports it. This file survives all of the problems above, because it isn't tied to any one browser or browser profile.

That doesn't make it safe from *you*, though. The editor's **Undo** button only reverses the changes from your current session, so if you close the game and open it again, that history is gone.

If you delete an object, change a script or make some other change that you later regret, and you've saved since, the file on disk is the only copy that exists. So look after it like anything else on your computer that you'd hate to lose:

- Keep dated copies every so often, just as for a browser draft. Before a large change, copy the `.aslx` file somewhere else, along with its folder if it has one.
- Use a folder that syncs to the cloud, such as Dropbox, OneDrive or iCloud Drive. This protects you if the disk is lost or damaged, and some of these services also keep old versions of a file that you can restore.
- If you're comfortable with version control, a tool such as [Git](https://git-scm.com/) works well. An `.aslx` file is plain text, so Git can show the differences clearly, and you get a full history that you can go back through and compare, not just your last few copies.

## See also

- [Publishing your game](/publishing#the-publish-process) - **Publish** is not a backup, it's a build for players
- [Where your game is kept](/intro#browser-or-desktop) - the difference between a local draft and a game saved to a folder
