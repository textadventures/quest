---
title: Fast travel
description: Let the player choose a destination from a menu - a bus route, a train line, teleport booths, or any room they've already visited - and optionally charge a fare
---

In a large game world, it is boring to walk everywhere. This page shows how to let the player go directly to a destination that they choose from a menu. There are two ways:

| You want | Use |
|---|---|
| Travel between set places, like bus stops, stations or teleport booths, with new destinations opened up during the game | A [flag on each stop](#a-bus-route), and a CATCH BUS command |
| Travel to anywhere the player has already been | The built-in [`visited` attribute](#fast-travel-to-visited-rooms) |

Both ways can [charge a fare](#charging-a-fare) with the built-in money feature.

## A bus route

Each room that is a bus stop has a flag. To add the flag:

1. Select the room.
2. On its _Attributes_ tab, add a Boolean attribute `busstop`, and select it.
3. Do this for every stop that the player can use from the start of the game.

Then add the command:

1. In the tree, select "Commands" (below "game").
2. Click "+ Add" and select "Add Command".
3. Type the pattern `catch bus;take bus`.
4. Paste this script into code view:

```quest
if (not GetBoolean(game.pov.parent, "busstop")) {
  msg ("No buses stop here.")
}
else {
  options = NewStringDictionary()
  foreach (stop, FilterByAttribute(AllObjects(), "busstop", true)) {
    if (stop <> game.pov.parent) {
      dictionary add (options, stop.name, GetDisplayAlias(stop))
    }
  }
  if (DictionaryCount(options) = 0) {
    msg ("The bus doesn't go anywhere else yet.")
  }
  else {
    choice = ShowMenu("Where do you want to go?", options, true)
    if (choice <> "") {
      msg ("The bus drops you off.")
      MoveObject (game.pov, GetObject(choice))
    }
  }
}
```

This is what happens when the player types CATCH BUS at the high street stop:

```
> catch bus
Where do you want to go?
1: market square
```

The player clicks "market square" or types 1, and goes there:

```
The bus drops you off.

You are in a market square.
```

How the script works:

- **Is this a bus stop?** "object has flag" (`GetBoolean`) checks the current room's `busstop` flag. It is false for a room that does not have the attribute. So you only have to add it to the stops.
- **Where can the bus go?** `FilterByAttribute(AllObjects(), "busstop", true)` finds every room with the flag. The loop skips the player's current room, so the menu never offers a trip to the room that the player is in.
- **What does the player see?** Each destination goes into a string dictionary. The key is the room's name, and the text that the player sees is its display alias. `ShowMenu` returns the key of the selected option, and `GetObject` changes that name back into the room. So if you change a room's alias, the menu still works. See [Showing different text from what you check](/howto/scripting/asking-the-player#showing-different-text-from-what-you-check).
- **Nowhere to go.** `ShowMenu` needs at least one option. So if the player is at the only stop, the script tells the player, and it does not show an empty menu.
- **Changing their mind.** The third parameter of `ShowMenu` is `true`, so the player does not have to choose. If the player types something else, the menu closes and `ShowMenu` returns an empty string. The player stays in the same room, and the command that they typed runs as usual.

In the editor, the menu step is "Set a variable or attribute", then "player's choice from a menu". The move is "Move object" from the Objects category. The script uses `game.pov`, not `player`, so the bus still works if the player changes to a different character.

### Which kind of menu?

This page uses `choice = ShowMenu(...)`. It waits for the player's choice, and then continues from the next line. So the full command stays in one script that is easy to read. Also, the `options` dictionary is still available after the player chooses.

The player cannot save while this menu is on the screen. For a travel menu, this is not a problem, because the menu shows only for a short time. If the player must be able to save while the menu shows, use the block form. See [Saving while a question is waiting](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting). With the block form, keep the data that the block needs in attributes, not in local variables.

### Opening up new destinations

As the player progresses, give them new destinations: set the flag on more rooms. Do this at the correct time in your game, for example when the player buys a ticket or when the harbour opens again. Add "Set object flag" from the Variables category, select the room and type the flag name `busstop`. In code:

```quest
SetObjectFlagOn (harbour, "busstop")
```

The harbour now appears in the menu at every other stop, and the player can also catch the bus there.

For a different type of transport, change the flag, the pattern and the messages. For example, use a `station` flag and BOARD TRAIN, or a `booth` flag and USE TELEPORTER. For two separate networks in one game, such as a bus route and a train line, use a different flag for each.

## Charging a fare

To make each journey cost money, first turn on the money feature:

1. Select "game". On the _Features_ tab, select "Money".
2. On the player object's _Player_ tab, set "Starting money".

The status pane then shows the player's money. Quest Viva keeps it in the player object's `money` attribute.

Then, before the script shows the menu, check that the player has enough money. Take the money only after the player chooses a destination:

```quest
fare = 5
if (not GetBoolean(game.pov.parent, "busstop")) {
  msg ("No buses stop here.")
}
else if (game.pov.money < fare) {
  msg ("The fare is " + DisplayMoney(fare) + ", and you don't have enough.")
}
else {
  options = NewStringDictionary()
  foreach (stop, FilterByAttribute(AllObjects(), "busstop", true)) {
    if (stop <> game.pov.parent) {
      dictionary add (options, stop.name, GetDisplayAlias(stop))
    }
  }
  if (DictionaryCount(options) = 0) {
    msg ("The bus doesn't go anywhere else yet.")
  }
  else {
    choice = ShowMenu("Where do you want to go? The fare is " + DisplayMoney(fare) + ".", options, true)
    if (choice <> "") {
      DecreaseMoney (fare)
      msg ("The bus drops you off.")
      MoveObject (game.pov, GetObject(choice))
    }
  }
}
```

The script checks the money first, and nothing else can change it before the player chooses. So the fare never makes the player's money less than zero. If the player changes their mind and does not choose, they do not pay.

`DisplayMoney` shows the fare in the game's money format. The default is "$5". To change it, use "Format for money" on the game's _Player_ tab.

`DecreaseMoney` is "Decrease money" in the Player category of the script editor. It appears in the editor only when "Money" is selected. Without the money feature, the player has no `money` attribute. Then the check does not stop the player, and `DecreaseMoney` shows an error when they travel.

The script keeps the fare in a local variable, `fare`, so you only have to change it in one place. This works because `ShowMenu` waits for the choice. With the block form, keep the fare in an attribute.

Can the player spend all of their money on fares and then be stuck? If so, make sure that there is always a different way to get to the necessary places, or a way to earn more money.

## Fast travel to visited rooms

Every room has a `visited` attribute. Quest Viva sets it to `true` when the player first enters the room. This includes the room where the game starts. You can use it to let the player go back to any room that they have been to. Many games use this type of fast travel.

Add a command with the pattern `travel`. Or put this script in the script for a map, a spell or a magic ring:

```quest
options = NewStringDictionary()
foreach (room, FilterByAttribute(AllObjects(), "visited", true)) {
  if (room <> game.pov.parent) {
    dictionary add (options, room.name, GetDisplayAlias(room))
  }
}
if (DictionaryCount(options) = 0) {
  msg ("You haven't been anywhere else yet.")
}
else {
  choice = ShowMenu("Where do you want to travel to?", options, true)
  if (choice <> "") {
    MoveObject (game.pov, GetObject(choice))
  }
}
```

This works in the same way as the bus. But the list becomes longer by itself as the player explores:

```
> travel
Where do you want to travel to?
1: high street
2: market square
3: harbour
```

You can leave some rooms out of the list. For example, a room that the player goes through only one time, or a room that the player must not come back to. Give these rooms a Boolean attribute `nofasttravel`, and select it. Then change the `if` in the loop to:

```quest
if (room <> game.pov.parent and not GetBoolean(room, "nofasttravel")) {
```

You can also add a room that the player has not visited yet, such as a place that they read about. Use "Set a variable or attribute" to set its `visited` attribute to `true` (`harbour.visited = true`). But then the room's "Before entering the room for the first time" and "After entering the room for the first time" scripts do not run.

If your game shows a map, also see [Teleporting](/howto/rooms/map#teleporting) on the map page.

## See also

- [Asking the player](/howto/scripting/asking-the-player) - more on `ShowMenu`
- [Score, health and money](/howto/score/score-health-money#money) - the money feature
