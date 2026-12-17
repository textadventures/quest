---
title: Score, health and money
description: Turn on the built-in score, health and money features, change them from scripts, award points only once, and change how they are displayed
---

Quest Viva has three built-in features for the numbers that most games keep track of. Select one on the game's _Features_ tab and it shows in the status pane and gets its own script commands, and health and money also add some boxes elsewhere in the editor.

This page shows how to turn on these features and change their values from your scripts. It also shows how to award points only once, how to change the way the values are shown, and how to end the game.

| Feature | Attribute | Belongs to | Starts at | Status pane shows |
|---|---|---|---|---|
| Score | `game.score` | the `game` object | 0 | Score: 5 |
| Health | `health` | the player object | 100 | Health: 100% |
| Money | `money` | the player object | 0, or the player's "Starting money" | Money: $20 |

## Turning them on

1. Select the `game` object, and open the _Features_ tab.
2. Select "Score", "Health", "Money", or more than one of them.

If your game shows the panes on the right, Quest Viva adds each feature to the status pane automatically.

Each feature also shows the settings that go with it:

| Feature | Also adds |
|---|---|
| Score | "Maximum score" on the game's _Features_ tab. See [Showing the maximum score](#showing-the-maximum-score) |
| Health | "Script to run when health reaches zero" on the game's _Player_ tab, and "Change health by" on every edible object's _Edible_ tab |
| Money | "Format for money" on the game's _Player_ tab, "Starting money" on the player object's _Player_ tab, and "Price" on every object's _Inventory_ tab |

## Changing the values

When you add a script, each feature adds its script commands to the "Player" category:

![](/images/increase_decrease.png)

Each command takes the amount to add or subtract. Here, "Increase score" adds 5 to the score:

![](/images/increase.png)

In code, these are:

```quest
IncreaseScore (5)
DecreaseScore (5)
IncreaseHealth (10)
DecreaseHealth (10)
IncreaseMoney (20)
DecreaseMoney (20)
```

These change `game.score`, and `health` and `money` on the current player object, `game.pov`. You can also read or set the attributes directly:

```quest
game.score = game.score + 5
game.pov.health = game.pov.health - 5
msg ("You have " + game.pov.money + " coins.")
```

If a feature isn't selected, its attribute doesn't exist. Its script commands don't show in the editor, and calling one of its functions in code gives an error that tells you to select the feature.

## Score

The score belongs to the `game` object, so it stays the same if the player [changes to a different character](/howto/player/player-object). It's always zero at the start of the game, even if you've given the `game` object a `score` attribute of your own.

There's no built-in SCORE command for the player to type, because the status pane shows the score. The next two sections show how to add one.

### Awarding points only once

`IncreaseScore` adds points every time that it runs, so a command such as JUMP scores again each time the player types it. For points that belong to one place in your game, put the command in "First time..." (in the "Scripts" category):

```quest
msg ("You jump into the air.")
firsttime {
  IncreaseScore (5)
}
```

`firsttime` runs its script only once in the whole game.

### A list of achievements

Sometimes the player can earn the same achievement in more than one way, such as by leaping the chasm or vaulting over it. In that case `firsttime` isn't enough, because each script has its own "first time". Instead, give each achievement a name, and record the ones that the player has earned. First, make a function:

1. In the tree, select "Advanced".
2. Click "+ Add Function".
3. Name it `AwardPoints`.
4. Add two parameters, `achievement` and `points`.
5. Keep "Return type" as it is.
6. Type this script:

```quest
if (not HasAttribute(game, "achievements")) {
  game.achievements = NewStringDictionary()
}
if (not DictionaryContains(game.achievements, achievement)) {
  dictionary add (game.achievements, achievement, ToString(points))
  IncreaseScore (points)
  msg ("[Your score has gone up by " + points + ".]")
}
```

The function keeps each achievement in a string dictionary on the `game` object, which it makes the first time that it's needed. If the achievement is already in the dictionary, nothing happens.

Then call the function wherever the player earns points. Use "Call function" in the "Scripts" category, or in code:

```quest
msg ("You leap across the chasm.")
AwardPoints ("Crossing the chasm", 5)
```

Every script that awards "Crossing the chasm" can call `AwardPoints` with the same name, and the player only gets the points once. For more about functions and parameters, see [Functions](/howto/scripting/functions).

To let the player see what they've scored for, add a command with the pattern `score; full score; full` and this script:

```quest
msg ("Your score is " + game.score + ".")
if (HasAttribute(game, "achievements")) {
  foreach (achievement, game.achievements) {
    msg (DictionaryItem(game.achievements, achievement) + " for " + achievement)
  }
}
```

This gives output like:

```
> full score
Your score is 6.
1 for Jumping for joy
5 for Crossing the chasm
```

### Showing the maximum score

If your game has a fixed number of points to earn, the status pane can show the score out of that number, such as "Score: 5/10":

1. Select the `game` object, and open the _Features_ tab.
2. Below "Score", type the total in "Maximum score".

To show the score on its own again, set "Maximum score" to 0. In code, the maximum is `game.maxscore`. A script can change it, for example when the player finds a hidden part of the game:

```quest
game.maxscore = 12
```

If you give the score a format of your own, such as `Points: !`, Quest Viva doesn't add the maximum to it. To show the maximum with your format, put the total in the format, such as `Points: !/10`. See [Changing how they are displayed](#changing-how-they-are-displayed).

## Health

Health belongs to the player object. If you have [more than one player object](/howto/player/player-object), each one has its own health, and the status pane shows the health of the current one.

Health is a percentage. It starts at 100 and stays between 0 and 100. If a script sets it higher or lower, Quest Viva changes it back to 100 or 0.

Health is always 100 at the start of the game (and when a different player object becomes the player for the first time), even if you've given the player object a `health` attribute. To start lower, set it in the game's start script, on the `game` object's _Scripts_ tab:

```quest
player.health = 60
```

To set what happens when health reaches zero, open the `game` object's _Player_ tab. Fill in "Script to run when health reaches zero". Usually, you'll show a message and end the game:

![](/images/you_died.png)

```quest
msg ("You died!")
finish
```

The script runs as soon as health hits zero, partway through whatever script took it there, so show the message first. Don't assume that anything after that point in the other script will still make sense.

Food, potions and the like can restore health. Make the object edible, then set "Change health by" on its _Edible_ tab. See [Items that can be eaten](/howto/objects/food).

If you need a different maximum, such as hit points that go up as the player gains levels, don't select "Health". Use your own attribute with a different name, and show it as a [status attribute](/reference/attributes/status). [Designing an RPG](/howto/rpg/designing-an-rpg) has more about that choice.

## Money

Money belongs to the player object, so each player object has its own money. It starts at zero, or at the "Starting money" on the player object's _Player_ tab.

Money is always a whole number, so decide whether your unit is pounds or pence, dollars or cents. Nothing stops money going below zero, so check that the player can afford something before you take the money.

### How money is shown

Set "Format for money" on the `game` object's _Player_ tab. The `!` is the amount. For example, if the player has 235:

| Format | Shows |
|---|---|
| `$!` (the default) | $235 |
| `! gold` | 235 gold |

The status pane uses this format, and so does the `DisplayMoney` function, which you can use in your own messages. The format can also set decimal places, thousands separators and negative amounts. See [DisplayMoney](/reference/functions/string#displaymoney).

### Prices

When "Money" is selected, every object has a "Price" box on its _Inventory_ tab. Quest Viva doesn't do anything with the price itself: it's there for your scripts to read as `object.price`.

BUY and PURCHASE are already built-in verbs, so an object with no buy script of its own just tells the player that they can't buy it.

For a full shop example, with a stockroom that the player can't get to and BUY, BROWSE and SELL commands, see [Setting up a shop](/howto/score/shop).

## Changing how they are displayed

Each feature adds an item to a list of status attributes, with a format in which `!` stands for the value. The default formats give "Score: 5", "Health: 100%" and "Money: $20". To use your own words, such as "Hit points" instead of "Health", add your own item for the attribute, and Quest Viva won't add its default one.

For health and money, use the player object's status attributes:

1. Select the `game` object, and open its _Player_ tab.
2. Below "Advanced", find "Player object status attributes (values read from the current player object)".
3. Add an item for `health`, with the format "Hit points: !".

This gives "Hit points: 100". The score belongs to the `game` object, so its item goes in the "Status attributes" list on the game's _Attributes_ tab.

You can also do this in code. In the game's start script, replace the item:

```quest
dictionary remove (game.povstatusattributes, "health")
dictionary add (game.povstatusattributes, "health", "Hit points: !")
```

For the score, use `game.statusattributes`, not `game.povstatusattributes`:

```quest
dictionary remove (game.statusattributes, "score")
dictionary add (game.statusattributes, "score", "Points scored: !")
```

Money is the exception, because Quest Viva applies "Format for money" to the value before the status format. So with `Purse: !` and a money format of `! gold`, the status pane shows "Purse: 12 gold". Change "Format for money" to change the amount itself, and the status item only to change the label.

Your own values go in the same lists. [Status attributes](/reference/attributes/status) covers the formats in full, including HTML and totals such as `Score: !/100`.

## Ending the game

`finish` ends the game. In the editor, it is "Finish the game" in the "Game State" category. When the game ends:

- The command bar disappears.
- "Game Over - This game has finished" replaces the panes.
- The player can't save any more.

`finish` doesn't show a message itself, so show whatever the player should read first:

```quest
msg ("The chasm swallows you whole.")
finish
```

`finish` doesn't stop the script that it's in: anything after it still runs, and still shows text. So put `finish` last.

## See also

- [Status attributes](/reference/attributes/status) - showing any value in the status pane
- [Setting up a shop](/howto/score/shop) - buying and selling with the money feature
- [Designing an RPG](/howto/rpg/designing-an-rpg) - stats, levels and combat, where the built-in health feature isn't enough
