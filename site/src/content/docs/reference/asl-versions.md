---
title: Game file versions
description: What the version number at the top of a game file means, and what happens when the Quest Viva editor saves a game made with an older version of Quest
sidebar:
  order: 30
---

The first line of each game file tells you which version of Quest saved it:

```quest
<asl version="620">
```

Sometimes a newer version of Quest Viva fixes something in a way that changes how an existing game plays. Then the fix applies only to games with a version number that is high enough. Older games keep the behaviour that they were written for. So a game made in Quest 5 plays in Quest Viva as it always did. The [changelog](https://github.com/textadventures/quest/blob/main/CHANGELOG.md) lists the changes in each version.

## Saving upgrades a game

The Quest Viva editor always saves a game with the current version number. So when you open a game made with an older version of Quest and change anything, the editor saves it with the current version number. Then the game gets each fix that depends on the version number.

Older versions of Quest cannot open a game that has a newer version number. They cannot edit it or play it.

So before you edit a game made with an older version of Quest, keep a copy of it. Then you can go back to the original if necessary.
