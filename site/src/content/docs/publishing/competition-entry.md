---
title: Competition entry
description: Entering IFComp and other interactive fiction competitions with a self-contained Quest Viva game
---

Competitions are a good way to reach more people with your Quest Viva game, but be ready to be judged harshly.

The biggest interactive fiction competition is [IFComp](https://ifcomp.org/), which runs in October each year, and this page is mostly about that. Following this advice won't guarantee that you win, but it should help your game do better.

## Your entry is a web page

Most IFComp entries are now HTML: a judge opens the game in a browser and plays it. That's exactly what Quest Viva can make. Publish a **Zip with player included** (see [Publishing your game](/publishing)), and you have a self-contained entry with `index.html` at the top, which doesn't load anything from anywhere else. Judges don't need an account or a download, and they don't need to know anything about Quest.

This used to be the awkward part of entering a Quest game, because judges had to go to textadventures.co.uk or install something to play it. IFComp still lists `.quest` as a format, but it describes it in terms of the old Windows version of Quest. Submit the HTML zip instead.

Before you export, set two things on the game's [_Setup_ tab](/publishing/game-details):

- **Cover art.** Use a 512×512 PNG. Competitions and catalogues show it next to your entry, and a game without one looks unfinished in a list of 80.
- **Game ID.** This is your game's IFID, which the editor makes for you. IFDB and other catalogues use it to identify the game, so do not change it. If you make a new one between the competition build and a later release, they count as two different games.

## Starting out

Before you start making your game, think about what it's going to be.

### Time

IFComp's rules say that judges "must base their judgment of each game on at most the first two hours of play". You can write a longer game, and plenty of entries are longer, but nothing after the two-hour mark is scored. So the first two hours have to stand on their own. Get to something satisfying in that time, and don't save the best part for later. Unless you have a reason not to, aim for a game that takes 1.5 to 2 hours to play.

The rule is there because judges don't have much time and there are a lot of entries: recent competitions have had 70 to 85.

### Originality

Try to make a game that stands out from the crowd, with a new idea in it. That's easier said than done, but previous winners are a good place to look for inspiration.

### Easy puzzles

Don't make the puzzles too difficult. Judges only play for two hours, so a player who gets stuck on one puzzle might miss half your game. You do need *some* challenges, of course. The trick is to get the balance right.

### Compare to other entries

Play some entries from previous years, to see how good they are, and what works and what doesn't. It's just as important to read the reviews, and see what the judges liked and didn't like. Think about whether the common criticisms might apply to your own game too, and change it if they do.

## Implementation

### Help, hints and walkthrough

Include something in the game that helps players get to the end. They only have two hours, and if they're stuck on a puzzle with no way to get help, they won't see the rest of your game. Make sure that the hints are easy to follow, and that they cover every puzzle.

IFComp asks for a walkthrough, to show that the game can be won. But a long list of commands isn't much use to a player. A better walkthrough tells them what to do, not what to type, so they can get to the end and still enjoy the game.

### About

Add an "about" command that says who wrote the game and thanks everyone who helped you. Include a version number.

Credit your beta-testers here too. If you don't, judges might mark you down.

### Implement everything

Everything that the text mentions should be an object in the game that the player can look at. Try to handle all the common commands too, such as "jump" and "xyzzy", even if they have nothing to do with your game. Default replies and error messages are *bad*.

Or submit a game without a command line, such as a gamebook.

### Feelies

Some games come with feelies. Commercial adventure games used to include posters, comic books, scratch-and-sniff cards and so on, often to make the game harder to pirate. Feelies are virtual now, so you can't actually feel them, but they're still popular, and they can make a game look professional.

Unfortunately, feelies are easy to miss. Someone who plays online might not know that they exist. Quest Viva helps here, because you can put images, video and audio right into your game, and it has a cover art setting.

### The user interface

Remember that almost everyone will play your game online.

Think carefully about which parts of the user interface you want. By default, Quest Viva gives you a command line, links in the text, and the panes on the right. Are they all right for your game?

A game without a command line is much easier to make, because there's far less that the player can do. But they also lose the feeling that they could try anything. For a traditional game, you might want to have only the command line.

Think about the colours and the font too. Pick a font that suits the style of your game and is easy to read.

The important thing is to choose an interface that's right for your game, and not just use the Quest Viva defaults.

## Testing

Beta-testing is especially important for a competition entry, because you only get one chance to make a good first impression on the judges. [Beta-testing](/publishing#beta-testing) covers the general process: what to check first, how to publish an unlisted test version, and how to credit your testers. A few things are specific to a competition:

**Keep it unlisted.** IFComp disqualifies games that are released publicly before the competition. So if you upload test builds to textadventures.co.uk, make sure that "Who can access this game?" stays on "Only people I give the link to" the whole time. There's no "private" setting: unlisted means that only people with the link can get to your game. If you host an HTML build yourself, don't share the address with anyone except your testers, and keep it out of search engines.

**Explain that it's a beta.** At the start of the game, say that this is a beta, which version it is, and how testers can send you comments. Update the text with each new version, so that testers can tell you which one they played. Remember to remove it before the real release.

**Look beyond the Quest community for testers.** Ask on the [textadventures Discord](https://textadventures.co.uk/community/discord), but for a competition entry it's worth asking elsewhere too. The [intfiction.org forums](https://intfiction.org/c/authoring/8) are where most IF authors find testers.
