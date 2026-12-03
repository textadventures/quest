---
title: Your game's details
sidebar:
  order: 1
---

The game object's _Setup_ tab has the information that describes your game, but is not part of the game. This is its title, who wrote it, and how it looks in a list of games.

You can usually wait until you are ready to publish before you fill in most of it. But set the game name and author early. The player sees them before anything else.

## Title and author

**Game name** is the title. **Subtitle** is optional. It shows in smaller text below the title.

**Author** is you, with the name that you want to show.

**Display title and author when the game begins** prints the title, subtitle and author, in the centre, before the first room description. Clear this box if your game starts with something that the player must see first. For example, this can be a quotation, a prologue or an image. You lose nothing when you clear it. The title still shows in all the other places where the game is listed.

## Version and Game ID

**Version** is a text label, such as "1.0", "2026-03-14" or "Director's cut". It is for people, so use any system that you like.

**Version Code** is a number, for tools. Make it larger each time that you release an update. Then you can always put two builds in the correct order, also when you cannot compare their version labels. When the player types `VERSION`, the game shows the version and the version code. They also show at the top of a [transcript](/howto/testing/transcripts).

**Game ID** identifies your game. The editor makes it for you when you make the game. It is also your game's IFID. Interactive fiction catalogues and tools use the IFID to identify games, as the [Treaty of Babel](https://babel.ifarchive.org/babel.html) says. The `VERSION` command also shows it.

Usually, do not change the Game ID. Change it only if you made this game from a copy of a different game.

If a copied game keeps the Game ID, the two games have the same identity. Then textadventures.co.uk and catalogues think that they are the same game. Also, a saved game file from one game can load into the other game. So for a copied game, make a new ID. Do not change it in any other case.

## Category, year and cover art

**Category** tells what type of game it is, such as Fantasy, Horror or Puzzle. Select one from the list, or type your own. When you publish the game, the category puts it in the correct group.

**Year of release** is the year when the game first came out. Do not change it when you publish an update. It records the first release, not the latest release.

Gamebooks also have a **Language** list here. It records the language that your game is written in. It is information for catalogues. It does not change the language that Quest Viva itself uses. That comes from the language library that the game includes.

**Cover art** is the image that shows next to your game in a catalogue. The recommended format is a 512×512 PNG. Often, the cover shows at a small size. So a cover with one clear image and a title that is easy to read is much better than a detailed picture.

**Description** is a short text, of one or two paragraphs. It tells a possible player what your game is, and why they possibly want to play it. It shows on the game's listing page, not in the game itself. So write it for a person who decides whether to start the game, not for a person who already plays it.

## Where these are used

All the information on this tab goes with the published game file. A catalogue that lists your game reads its title, author, category, cover art and description from the file.

When you [publish as HTML](/publishing/hosting#publish-as-html), the page also gets your game's title and description. So a person can share a link to it on Discord, a forum or social media. Then the preview card shows your game's name and description, not Quest Viva's. The **Zip with player included** export also puts your cover art next to the page, for the preview to show.

The _Setup_ tab only describes the game. To show the game to players is a separate step. See [Publishing your game](/publishing).
