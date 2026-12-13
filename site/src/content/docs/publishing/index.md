---
title: Publishing your game
description: What the Publish dialog can do, and which option to choose for textadventures.co.uk, your own website, itch.io or a competition
---

When your game is ready for other people, the editor makes a package of it for you. In the toolbar, open the **File** menu and select **Publish…**.

The dialog can put your game on textadventures.co.uk for you. It can also make one of three things that you put somewhere yourself. All of them have the same game. The difference is who hosts the player that runs the game. This decides where the game can go.

| You want | Choose | What you get |
|---|---|---|
| Your game listed on textadventures.co.uk | **textadventures.co.uk** | Your game on the site, or updated there - see [Publishing on textadventures.co.uk](#publishing-on-textadventurescouk) |
| A file to hand to someone, or to upload to textadventures.co.uk yourself | **.quest file** | Your whole game in one file |
| Your game on your own website | **Zip with player included** | A folder to upload: your game plus the Quest player |
| Your game on itch.io | **Zip with player included** | The same folder, uploaded as a browser-playable project |
| The smallest possible upload | **Small HTML file** | A single `.html` page; players fetch the Quest player from a CDN |
| A competition entry | **Zip with player included** | An entry judges can play with nothing installed - see [Competition entry](/publishing/competition-entry) |

:::note[Publishing is not backing up]
The Publish dialog makes a build for players, not your source. The editor cannot open what it makes. If your game is a local draft in the browser, keep a copy of the source with **Backup…** in the **File** menu. It downloads a `.zip` of the game file and its assets, which you can import again later. A game in a folder is already on your disk, but this is not a backup. See [Backing up your game](/howto/testing/backups).
:::

## .quest file

A `.quest` file is your full game in one file. It has the game itself, each picture and sound that it uses, and the library code that you made it with. Use it for these things:

- The **textadventures.co.uk** option uploads this file for you.
- textadventures.co.uk accepts this file if you upload it yourself.
- The [Quest Viva player](https://play.questviva.com/player/) and the desktop app open this file.
- Use this format if you want to give the game to a person, not host a web page.

It is not a web page, so it needs a player to run it. A site can give the player, such as textadventures.co.uk or play.questviva.com. Or you can host the player yourself. See [Hosting your game](/publishing/hosting).

## Small HTML file

This is one `.html` file that has your game. When a person plays it, it loads the Quest player from a CDN. It is by far the smallest upload. So it is good for a personal site, a shared-hosting account, or any place where you do not want to upload many megabytes.

But your players must be able to get to the CDN. The file also always uses the Quest Viva version that you exported with. To use a newer player, export again.

## Zip with player included

This is your game plus a full copy of the Quest player. It is about 16 MB to download, and 40 MB when you unzip it. Unzip it, and upload the folder to any static web host. Then `index.html` is your game. It gets nothing from other places, so it continues to work if a CDN has a problem. It is the correct choice for a competition entry, or for any place where the game must be self-contained.

The two HTML options do not work if you double-click the file on your disk. A website must serve the file, or a simple local web server. If you try, the page shows a clear message. To play when you are not online, use the [desktop app](/download/).

The two HTML exports have your game's IFID in a `<meta property="ifiction:ifid">` tag, as the [Treaty of Babel](https://babel.ifarchive.org/babel.html) asks. So catalogues and tools can identify the game, and do not have to unpack it.

## The publish process

A published game has two parts.

The first part is the game code. This is your game plus all the library code that it uses, including the built-in libraries, in one file. This is why an old game continues to work. Quest Viva's built-in libraries can change in some years, but your published game does not change, because it has its own copy.

The second part is your files. The game has each asset that the editor knows about, whether your game uses it or not. It also has a `metadata.iFiction` record. This record has the title, author, category, description and cover art from the [_Setup_ tab](/publishing/game-details).

The **Publish** dialog tells you how many files it includes, and their total size. **Show files** lists them, with the largest first. Where the files come from depends on how you keep your game:

- **A folder.** The desktop app uses a folder. In a browser, a new game that you keep "In a folder on this device" also uses one. The game includes each file in that folder, and the dialog shows the name of the folder. Your game file can be in a folder with many other things in it, such as your Downloads folder. If so, move the game into its own folder.
- **A local draft**, which the browser keeps. There is no folder to tidy. The files are exactly the ones in **Manage assets**. Delete the files that you do not use there.

## Size limitations

textadventures.co.uk has an upload limit of 50 MB, and the **Publish** dialog warns you if your game is larger. For text, this is a very large amount. A game with 1 MB of text is very unusual. But images, audio and video quickly make a game large. The HTML options have no fixed limit. But the dialog gives the same warning, because players must download all of the file before the game can start.

If your game is too large:

* Remove the files that your game does not use. **Show files** puts the largest files first, and usually the problem is there.
* Use shorter clips, or clips with a lower quality.
* Put large video, image or sound files on a different website.
* Host the game yourself, where there is no limit. See [Hosting your game](/publishing/hosting).

## Before you release

You possibly want to release the game as soon as it works. Players will not like this. Before you show it to anybody, do these steps:

1. Play the game to the end, and fix all the problems that you find.
2. In the **File** menu, click **Check game**, and fix the problems that it finds. See [Check the game](/howto/testing/troubleshooting#check-the-game). **Publish** also does this check, and stops to tell you if there are problems.
3. Do a spell check. See [Spell checking](#spell-checking) below.
4. Check that each room and object has an alias and a description. Check that each thing in a description is an object, also if it is only scenery.
5. Think about what a player can probably type. Try other names for objects. Try verbs, and make them give a reply such as "you can't do that", not a default reply.
6. Close the game, and open it again. Then check that everything still works. Some mistakes in scripts show only when a game loads.

Also, do not release the game that you made when you worked through the tutorial.

## Spell checking

Your browser's spell checker underlines mistakes when you type in the editor's text fields, if your browser has one.

You can also use a code editor with a spell checker on the game file:

1. Close the game in the editor.
2. Make a backup of the file.
3. Open the file in the code editor, and set the language to XML.
4. Correct only the text that the player sees, not the code.

## Beta-testing

Beta-testing is when other people play your game before you release it, to find bugs and typing mistakes. It is very important. Testers find spelling mistakes and objects that you did not make. They also find verbs that you did not think of, and routes through the game that you did not expect. If you do not know a person who can do this, ask in the [Your games](https://textadventures.co.uk/forum/games) forum, on the [textadventures Discord](https://textadventures.co.uk/community/discord) or on the [intfiction.org forums](https://intfiction.org/c/authoring/8).

First, do the steps in [Before you release](#before-you-release). Do not send testers a game with problems that you already know about. This wastes their time, and yours.

Then upload the game as usual, but keep it unlisted: set "Who can access this game?" to "Only people I give the link to". To send a new build to testers, publish to **textadventures.co.uk** again. Or publish a new `.quest` file, and use "Upload an updated game file" in the _Edit_ menu on your game's page. If you host the game yourself, use an address that you do not tell other people about.

Expect several beta versions, each better than the one before. Possibly find new testers for each version. When the game is ready, select "Edit this listing" in the same _Edit_ menu, and set who can access the game to "Everybody". Remember to thank your beta-testers. Usually, you do this in an "about" command in the game.

## Publishing on textadventures.co.uk

In the Publish dialog, select **textadventures.co.uk**. For a game that you did not publish before, this is what happens:

1. The editor uploads your game, as a `.quest` file.
2. It gives you a link to continue on textadventures.co.uk. If your browser lets it, it opens the link for you.
3. Log in on textadventures.co.uk, or make an account.
4. The first time, fill in what players will see on your game's page. Its name, description and cover first come from your game's [_Setup_ tab](/publishing/game-details).
5. The editor tells you when your game is published, and gives a link to its page.

Nothing is published until you finish on textadventures.co.uk. If you do not finish, the upload is deleted after an hour.

You can also upload the file yourself:

1. Publish a **.quest file**.
2. On textadventures.co.uk, click _Create_ at the top.
3. Click _Submit_ below it, and do the instructions.

The site asks "Who can access this game?". While you test, select **"Only people I give the link to"**. Then the game is unlisted, so only the people that you send the link to can find it. When you are ready to release, select **"Everybody"**. There is no "private" setting. An unlisted game is not public, but your testers can still get to it.

Then your game goes into a queue for moderation, which can take some days. Very simple games go into "Sandpit", and games with sexual content go into "Adult". All other games go into the category that you selected.

After moderation, your game also shows in the **Play** tab of Quest Viva itself, at [play.questviva.com](https://play.questviva.com) and on the home screen of the desktop app.

You do not submit the game to the Play tab separately. The Play tab reads the textadventures.co.uk listings directly. So its games, categories and search results are the ones from the site. The Play tab does not show an unlisted game. So beta-testing as above still works, because your testers use the direct link that you send them.

To release a new version later, publish to **textadventures.co.uk** again. The site knows the game by its ID. So this time, it shows one button to update the game, and the game's page, reviews and link do not change. You can also upload the file yourself. Publish a new `.quest` file, and use "Upload an updated game file" in the _Edit_ menu on your game's page.

First, read [Updating a released game](/publishing/updating-a-released-game). It tells you why players who are partly through the game continue to play the old version. It also tells you what this means for how you fix things.

## Announcing your game

When your game is live, tell people about it:

- the [Your games](https://textadventures.co.uk/forum/games) forum on textadventures.co.uk
- the [textadventures Discord](https://textadventures.co.uk/community/discord), in the `#games` channel
- the [intfiction.org forums](https://intfiction.org/c/playing/project-announcements/50), in Project Announcements
- [IFDB](https://ifdb.org/), where your game's IFID identifies it

## See also

- [Your game's details](/publishing/game-details) - the title, author, cover art and IFID that travel with a published game
- [Hosting your game](/publishing/hosting) - where to put an HTML export, and other hosting options
- [Updating a released game](/publishing/updating-a-released-game) - releasing a new version without breaking players' saves
- [Competition entry](/publishing/competition-entry) - entering IFComp and other competitions
