---
title: Your game's details
sidebar:
  order: 1
---

The game object's _Setup_ tab holds everything that describes your game rather than being part of it: its title, who wrote it, and how it looks in a list of games.

Most of it can be left until you're ready to publish, but the game name and author are worth setting early, as the player sees them before anything else.

## Title and author

**Game name** is the title. **Subtitle** is optional, and shows in smaller text below the title.

**Author** is you, however you want to be credited.

**Display title and author when the game begins** prints the title, subtitle and author, in the centre, before the first room description. Untick it if your game opens with something that you'd rather the player saw first, such as a quotation, a prologue or an image. Nothing is lost by turning it off, as the title still shows everywhere else that the game is listed.

## Version and Game ID

**Version** is a text label, such as "1.0", "2026-03-14" or "Director's cut". It's for people, so use whatever scheme you like.

**Version Code** is a number, for machines. Increase it every time you release an update, so that two builds can always be put in the right order, even when their version labels can't be compared. Both are shown when the player types `VERSION`, and at the top of a [transcript](/howto/testing/transcripts).

**Game ID** identifies your game. The editor generates it for you when you create the game. It's also your game's IFID, the ID that interactive fiction catalogues and tools use to tell games apart, as defined by the [Treaty of Babel](https://babel.ifarchive.org/babel.html). The `VERSION` command shows it too.

You shouldn't normally change the Game ID. The one time you should is if you made this game by copying a different one.

If a copied game keeps the Game ID, both games claim the same identity. Then textadventures.co.uk and catalogues think that they're the same game, and a saved game file from one can load into the other. So generate a new ID for a copy, and only in that case.

## Category, year and cover art

**Category** describes the kind of game, such as Fantasy, Horror or Puzzle. Pick one from the list, or type your own. It's used to file your game when it's published.

**Year of release** is the year that the game first came out. Leave it as it is when you publish an update, because it records the original release, not the latest one.

Gamebooks also have a **Language** list here. It records the language that your game is written in. This is information for catalogues, and doesn't change the language that Quest Viva itself uses, which comes from the language library that the game includes.

**Cover art** is the image that shows next to your game in a catalogue. The recommended format is a 512×512 PNG. Since it'll often be shown small, a cover with one clear image and a readable title works much better than a detailed illustration.

**Description** is the blurb: a paragraph or two telling a potential player what your game is and why they might want to play it. It's shown on the game's listing page, not in the game itself, so write it for someone who's deciding whether to start, not for someone who's already playing.

## Where these are used

All the information on this tab goes with the published game file. A catalogue that lists your game reads its title, author, category, cover art and description from the file.

When you [publish as HTML](/publishing/hosting#publish-as-html), the page also gets your game's title and description. So a link to it that's shared on Discord, a forum or social media shows a preview card with your game's name and description, not Quest Viva's. The **Zip with player included** export also puts your cover art next to the page, for the preview to show.

The _Setup_ tab only describes the game, though. Getting it in front of players is a separate step. See [Publishing your game](/publishing).
