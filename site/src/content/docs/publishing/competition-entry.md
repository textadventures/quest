---
title: Competition entry
description: Entering IFComp and other interactive fiction competitions with a self-contained Quest Viva game
---

A competition is a good way to show your Quest Viva game to more people. But be ready for strict judges.

The most important interactive fiction competition is [IFComp](https://ifcomp.org/). It happens in October each year, and this page is mostly about it. This advice does not make sure that your game wins, but it can help your game get a better position.

## Your entry is a web page

Most IFComp entries are now HTML. A judge opens the game in a browser, and plays it. Quest Viva can make exactly this. Publish a **Zip with player included** (see [Publishing your game](/publishing)). Then you have a self-contained entry, with `index.html` at the top, that gets nothing from other places. Judges need no account and no download, and they do not have to know Quest.

Before, this was the difficult part of a Quest entry. Judges had to go to textadventures.co.uk, or install something, to play the game. IFComp still lists `.quest` as a format, but it describes the old Windows Quest program. So submit the HTML zip.

Before you export, set these two things on the game's [_Setup_ tab](/publishing/game-details):

- **Cover art.** Use a 512×512 PNG. Competitions and catalogues show it next to your entry. In a list of 80 games, a game without a cover looks unfinished.
- **Game ID.** This is your game's IFID. The editor makes it for you. IFDB and other catalogues use it to identify the game. Do not change it. If you make a new one between the competition build and the release after the competition, the two are not the same game.

## Starting out

Before you start to make your game, think about it.

### Time

IFComp's rules say that judges "must base their judgment of each game on at most the first two hours of play". You can write a longer game, and many entries are longer. But the judges do not score anything after two hours. So the first two hours must be good on their own. Get to something satisfying in that time, and do not keep the best part until later. Usually, make a game that takes 1.5 to 2 hours to play.

The rule is there because there are many entries, and judges do not have much time. Recent competitions had 70 to 85 entries.

### Originality

Try to make a game that is different from the others, with a new idea. This is not easy. Look at the games that won before, for ideas. These games also show the next point.

### Easy puzzles

Do not make the puzzles too difficult. The judges play for only two hours. A player who cannot solve one puzzle can possibly miss half your game. You do need *some* challenges. Try to get the balance correct.

### Compare to other entries

Look at some entries from past years. See what works and what does not, and see how good the entries are. It is equally important to read the reviews, and see what the judges liked and did not like. Think about whether the usual criticisms are also true for your game, and change it if they are.

## Implementation

### Help, hints and walkthrough

Put a system in the game that helps players get to the end. They have only two hours. If they cannot solve a puzzle, and there is no way to get help, they will not see the end of your game. Make sure that the hints are good (easy to follow) and complete (they help with each possible problem).

IFComp needs a walkthrough to show that the player can win the game. But a long list of commands is not very useful to a player. A better walkthrough tells the player what to do, not what to type. It gets them to the end, and they can possibly still enjoy the game.

### About

Add an "about" command. In it, tell people who wrote the game, and thank the people who helped you. Include a version number.

Thank your beta-testers here. If you do not, judges can possibly give you a lower score.

### Implement everything

Each object in the text must be an object in the game that the player can look at. Also try to make all the usual commands work, such as "jump" and "xyzzy", also when they are not related to the game. Default replies and error replies are *bad*.

Or submit a game without a command line, such as a gamebook.

### Feelies

Some games have feelies. In the past, commercial adventure games came with posters, comic books, cards that you could scratch and smell, and other things. Often, this was to stop piracy. Now, feelies are virtual, so you cannot really touch them. But they are popular, and they can make a game look professional.

But players can easily miss feelies. If they play online, they possibly do not know that the feelies exist. Quest Viva helps with this. You can put images, videos and audio directly into your game, and it has a cover art setting.

### The user interface

Remember that almost all players play online.

Think carefully about which parts of the user interface you want. By default, Quest Viva gives you a command line, links in the text, and the panes on the right. Think about whether all of them are correct for your game.

If you turn off the command line, the game is much easier to make, because the player can do far fewer things. But the player no longer feels free to try anything. For a traditional game, you possibly want only the command line.

Also think about the colours and the font. Select a font that matches the style of your game, and that is easy to read.

The important thing is to think about the interface, and make the correct choice for your game. Do not only use the Quest Viva defaults.

## Testing

Beta-testing is very important for a competition entry, because you have only one chance to make a good first impression on the judges. For the general process, see [Beta-testing](/publishing#beta-testing). It tells you what to check before testing, how to publish an unlisted test version, and how to thank testers. Some things are specific to a competition entry:

**Keep it unlisted.** If you release your game publicly before the competition, IFComp's rules remove it from the competition. So if you upload test builds to textadventures.co.uk, make sure that "Who can access this game?" always stays on "Only people I give the link to". There is no "private" setting. An unlisted game is not public, but your testers can still get to it. If you send testers an HTML build on your own host, do not tell other people the address, and keep it out of search engines.

**Tell testers that it is a beta.** At the start of the game, say that this is a beta version. Say which version it is, and how testers can send you comments. Update the text for each new version. Then testers can tell you which version they played. Remember to remove the text before the real release.

**Find testers outside the Quest community.** Ask on the [textadventures Discord](https://textadventures.co.uk/community/discord). But for a competition entry, also ask outside the Quest community. Most IF authors find testers on the [intfiction.org forums](https://intfiction.org/c/authoring/8).
