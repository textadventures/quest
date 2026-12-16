---
title: Publishing your game
description: What the Publish dialog can do, and which option to choose for textadventures.co.uk, your own website, itch.io or a competition
---

When your game is ready for other people, the editor packages it up for you. Open the **File** menu in the toolbar and choose **Publish…**.

The dialog can put your game on textadventures.co.uk for you. It can also make one of three things that you put somewhere yourself. All of them contain the same game. What differs is who hosts the player that runs it, and so where the game can go.

| You want | Choose | What you get |
|---|---|---|
| Your game listed on textadventures.co.uk | **textadventures.co.uk** | Your game on the site, or updated there - see [Publishing on textadventures.co.uk](#publishing-on-textadventurescouk) |
| A file to hand to someone, or to upload to textadventures.co.uk yourself | **.quest file** | Your whole game in one file |
| Your game on your own website | **Zip with player included** | A folder to upload: your game plus the Quest player |
| Your game on itch.io | **Zip with player included** | The same folder, uploaded as a browser-playable project |
| The smallest possible upload | **Small HTML file** | A single `.html` page; players fetch the Quest player from a CDN |
| A competition entry | **Zip with player included** | An entry judges can play with nothing installed - see [Competition entry](/publishing/competition-entry) |

:::note[Publishing is not backing up]
The Publish dialog makes a build for players, not your source, and the editor can't open what it makes. If your game is a local draft in the browser, keep a copy of the source with **Backup…** in the **File** menu. It downloads a `.zip` of the game file and its assets, which you can import again later. A game in a folder is already on your disk, but that's not the same as being backed up. See [Backing up your game](/howto/testing/backups).
:::

## .quest file

A `.quest` file is your whole game in one file: the game itself, every picture and sound that it uses, and the library code that it was built with. It's used in these ways:

- The **textadventures.co.uk** option uploads this file for you.
- textadventures.co.uk accepts this file if you upload it yourself.
- The [Quest Viva player](https://play.questviva.com/player/) and the desktop app open this file.
- It's the format to use if you want to hand the game to someone rather than host a web page.

It isn't a web page, so it needs a player to run it. That's either a site that provides one (textadventures.co.uk, play.questviva.com) or one that you host yourself. See [Hosting your game](/publishing/hosting).

## Small HTML file

This is one `.html` file containing your game, which loads the Quest player from a CDN when someone plays it. It's by far the smallest upload, so it's good for a personal site, a shared-hosting account, or anywhere you'd rather not upload tens of megabytes.

The trade-off is that your players must be able to get to the CDN. The file also always uses the Quest Viva version that you exported with. To use a newer player, export again.

## Zip with player included

This is your game plus a full copy of the Quest player. It is about 16 MB to download, and 40 MB when you unzip it. Unzip it, and upload the folder to any static web host. Then `index.html` is your game. Nothing is fetched from anywhere else, so it keeps working whatever happens to a CDN, and it's the right choice for a competition entry, or anywhere the game has to be self-contained.

Neither HTML option works if you open the file by double-clicking it on disk: a website, or a simple local web server, has to serve it. You'll get a clear on-screen message if you try. For offline play, use the [desktop app](/download/).

The two HTML exports have your game's IFID in a `<meta property="ifiction:ifid">` tag, as the [Treaty of Babel](https://babel.ifarchive.org/babel.html) asks. So catalogues and tools can identify the game without unpacking it.

## The publish process

A published game has two parts.

The first part is the game code. This is your game plus all the library code that it uses, including the built-in libraries, in one file. This is why an old game keeps working: if Quest Viva's built-in libraries change in a few years' time, your published game isn't affected, because it carries its own copy.

The second part is your files. Every asset that the editor knows about is included, whether your game uses it or not, along with a `metadata.iFiction` record of the title, author, category, description and cover art from the [_Setup_ tab](/publishing/game-details).

The **Publish** dialog tells you how many files it includes, and their total size. **Show files** lists them, with the largest first. Where the files come from depends on how your game is stored:

- **A folder.** The desktop app uses a folder. In a browser, a new game that you keep "In a folder on this device" also uses one. The game includes each file in that folder, and the dialog shows the name of the folder. If your game file sits in a folder with lots of unrelated things in it, such as your Downloads folder, move the game into a folder of its own.
- **A local draft**, which the browser keeps. There's no folder to tidy. The files are exactly the ones in **Manage assets**, which is also where you delete the ones that you no longer use.

## Size limitations

textadventures.co.uk has an upload limit of 50 MB, and the **Publish** dialog warns you if your game is larger. That's an enormous amount of text (a game with even 1 MB of it is very unusual), but images, audio and video add up fast. The HTML options have no fixed limit, but you get the same warning, because players must download the whole file before the game can start.

If your game is too large:

* Remove the files that your game doesn't use. **Show files** puts the largest files first, and that's usually where the problem is.
* Use shorter clips, or lower quality ones.
* Put large video, image or sound files on a different website.
* Host the game yourself, where there is no limit. See [Hosting your game](/publishing/hosting).

## Before you release

It's tempting to release the game as soon as it works, but players won't thank you for it. Before you show it to anybody:

1. Play the game to the end, and fix all the problems that you find.
2. In the **File** menu, click **Check game**, and fix the problems that it finds. See [Check the game](/howto/testing/troubleshooting#check-the-game). **Publish** also does this check, and stops to tell you if there are problems.
3. Do a spell check. See [Spell checking](#spell-checking) below.
4. Check that each room and object has an alias and a description. Check that everything you mention in a description is an object, even if it's only scenery.
5. Think about what a player might reasonably type. Try other names for objects. Try verbs, and make them give a reply such as "you can't do that", not a default reply.
6. Close the game, and open it again. Then check that everything still works. Some mistakes in scripts show only when a game loads.

And however tempting it is, don't release the game that you built while working through the tutorial.

## Spell checking

If your browser has a spell checker, it underlines mistakes as you type in the editor's text fields.

You can also use a code editor with a spell checker on the game file:

1. Close the game in the editor.
2. Make a backup of the file.
3. Open the file in the code editor, and set the language to XML.
4. Correct only the text that the player sees, not the code.

## Beta-testing

Beta-testing is when other people play your game before you release it, to find bugs and typing mistakes. It's vital: testers find spelling mistakes, objects that you haven't made, verbs you never thought of, and routes through the game that you didn't expect. If you don't know anyone who can do this, ask in the [Your games](https://textadventures.co.uk/forum/games) forum, on the [textadventures Discord](https://textadventures.co.uk/community/discord) or on the [intfiction.org forums](https://intfiction.org/c/authoring/8).

Work through [Before you release](#before-you-release) first, because sending testers a game with problems that you already know about wastes their time, and yours.

Then upload the game as usual, but keep it unlisted: set "Who can access this game?" to "Only people I give the link to". To send a new build to testers, publish to **textadventures.co.uk** again. Or publish a new `.quest` file, and use "Upload an updated game file" in the _Edit_ menu on your game's page. If you're hosting the game yourself, an address that you don't advertise does the same job.

Expect several rounds of beta versions, each better than the one before, and consider finding new testers for each. When the game is ready, choose "Edit this listing" in the same _Edit_ menu, and set who can access the game to "Everybody". Remember to thank your beta-testers. That's usually done in an "about" command in the game.

## Publishing on textadventures.co.uk

Choose **textadventures.co.uk** in the Publish dialog. For a game that you haven't published before:

1. The editor uploads your game, as a `.quest` file.
2. It gives you a link to continue on textadventures.co.uk. If your browser lets it, it opens the link for you.
3. Log in on textadventures.co.uk, or make an account.
4. The first time, fill in what players will see on your game's page. Its name, description and cover first come from your game's [_Setup_ tab](/publishing/game-details).
5. The editor tells you when your game is published, and gives a link to its page.

Nothing is published until you finish on textadventures.co.uk, and an upload that you don't finish is deleted after an hour.

You can also upload the file yourself:

1. Publish a **.quest file**.
2. On textadventures.co.uk, click _Create_ at the top.
3. Click _Submit_ below it, and follow the instructions.

The site asks "Who can access this game?". While you're testing, choose **"Only people I give the link to"**, which makes the game unlisted, so only people you send the link to can find it. When you're ready to release, choose **"Everybody"**. There's no "private" setting: an unlisted game isn't public, but your testers can still get to it.

Your game then goes into a queue for moderation, which can take a few days. Very simple games are filed under "Sandpit", games with sexual content under "Adult", and everything else in the category that you chose.

After moderation, your game also shows in the **Play** tab of Quest Viva itself, at [play.questviva.com](https://play.questviva.com) and on the home screen of the desktop app.

You don't need to submit it to the Play tab separately, because the Play tab reads the textadventures.co.uk listings live, so its games, categories and search results are the ones from the site. It doesn't show unlisted games, so the beta-testing approach above still works: your testers play from the direct link that you send them.

To release a new version later, publish to **textadventures.co.uk** again. The site knows the game by its ID. So this time, it shows one button to update the game, and the game's page, reviews and link stay the same. Uploading it yourself works too: publish a new `.quest` file, and use "Upload an updated game file" in the _Edit_ menu on your game's page.

First, read [Updating a released game](/publishing/updating-a-released-game). It explains why players who are partway through carry on playing the old version, and what that means for how you fix things.

## Announcing your game

Once your game is live, tell people about it:

- the [Your games](https://textadventures.co.uk/forum/games) forum on textadventures.co.uk
- the [textadventures Discord](https://textadventures.co.uk/community/discord), in the `#games` channel
- the [intfiction.org forums](https://intfiction.org/c/playing/project-announcements/50), in Project Announcements
- [IFDB](https://ifdb.org/), where your game's IFID identifies it

## See also

- [Your game's details](/publishing/game-details) - the title, author, cover art and IFID that travel with a published game
- [Hosting your game](/publishing/hosting) - where to put an HTML export, and other hosting options
- [Updating a released game](/publishing/updating-a-released-game) - releasing a new version without breaking players' saves
- [Competition entry](/publishing/competition-entry) - entering IFComp and other competitions
