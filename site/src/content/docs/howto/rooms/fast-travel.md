---
title: Fast travel
description: Let the player choose a destination from a menu - a bus route, a train line, teleport booths, or any room they've already visited - and optionally charge a fare
---

Once a game world gets large, walking everywhere gets tedious. This page shows you how to let the player go straight to a destination that they choose from a menu, in two ways:

| You want | Use |
|---|---|
| Travel between set places, like bus stops, stations or teleport booths, with new destinations opened up during the game | A [flag on each stop](#a-bus-route), and a CATCH BUS command |
| Travel to anywhere the player has already been | The built-in [`visited` attribute](#fast-travel-to-visited-rooms) |

Both can [charge a fare](#charging-a-fare) with the built-in money feature.

## A bus route

Each room that's a bus stop gets a flag. To add it:

1. Select the room.
2. On its _Attributes_ tab, add a Boolean attribute `busstop`, and select it.
3. Do this for every stop that the player can use from the start of the game.

Then add the command:

1. In the tree, select "Commands" (below "game").
2. Click "+ Add Command".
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

Here's what happens when the player types CATCH BUS at the high street stop:

```
> catch bus
Where do you want to go?
1: market square
```

The player clicks "market square" or types 1, and is taken there:

```
The bus drops you off.

You are in a market square.
```

How the script works:

- **Is this a bus stop?** "object has flag" (`GetBoolean`) checks the current room's `busstop` flag. It's false for any room that doesn't have the attribute at all, so you only need to add it to the stops.
- **Where can the bus go?** `FilterByAttribute(AllObjects(), "busstop", true)` finds every room with the flag. The loop skips the room that the player is already in, so they're never offered a trip to where they're standing.
- **What does the player see?** Each destination goes into a string dictionary. The key is the room's name, and the text that the player sees is its display alias. `ShowMenu` returns the key of the option that the player picks, and `GetObject` turns that name back into the room. This means that you can change a room's alias without breaking the menu. See [Showing different text from what you check](/howto/scripting/asking-the-player#showing-different-text-from-what-you-check).
- **Nowhere to go.** `ShowMenu` needs at least one option, so if the player is at the only stop, the script says so instead of showing an empty menu.
- **Changing their mind.** The third parameter of `ShowMenu` is `true`, so the player doesn't have to choose. If they type something else, the menu closes and `ShowMenu` returns an empty string. They stay where they are, and the command that they typed runs as usual.

In the editor, the menu step is "Set a variable or attribute", then "player's choice from a menu". The move is "Move object" from the Objects category. The script uses `game.pov` rather than `player`, so the bus still works if the player changes to a different character.

### Which kind of menu?

This page uses `choice = ShowMenu(...)`, which waits for the player's choice and then carries on from the next line. That keeps the whole command in one readable script, and the `options` dictionary is still available after the player has chosen.

The player can't save while this menu is on the screen. For a travel menu, that doesn't matter, because it's only up for a moment. If you want them to be able to save while the menu is showing, use the block form described in [Saving while a question is waiting](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting), and keep anything that the block needs in attributes rather than local variables.

### Opening up new destinations

As the player progresses, you can give them new places to go by setting the flag on more rooms. Do this wherever it makes sense in your game, such as when they buy a ticket or when the harbour reopens. Add "Set object flag" from the Variables category, select the room and type the flag name `busstop`. In code:

```quest
SetObjectFlagOn (harbour, "busstop")
```

The harbour now appears in the menu at every other stop, and the player can catch the bus from there too.

For a different kind of transport, change the flag, the pattern and the messages: a `station` flag and BOARD TRAIN, say, or a `booth` flag and USE TELEPORTER. To give a game two separate networks, such as a bus route and a train line, use a different flag for each.

## Charging a fare

To make each journey cost money, first turn on the money feature:

1. Select "game". On the _Features_ tab, select "Money".
2. On the player object's _Player_ tab, set "Starting money".

The status pane then shows the player's money. Quest Viva keeps it in the player object's `money` attribute.

Then check that the player can afford the fare before the script shows the menu, and only take the money once they've chosen a destination:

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

Because the money check comes first, and nothing else can change the player's money before they choose, the fare never takes it below zero. If they change their mind and don't choose, they don't pay.

`DisplayMoney` shows the fare in the game's money format, which is "$5" by default. You can change it in "Format for money" on the game's _Player_ tab.

`DecreaseMoney` is "Decrease money" in the Player category of the script editor. It only appears in the editor when "Money" is selected. Without the money feature, the player has no `money` attribute, so the check doesn't stop them, and `DecreaseMoney` shows an error when they travel.

Keeping the fare in a local variable, `fare`, means that you only have to change it in one place. That works because `ShowMenu` waits for the choice. With the block form, you'd need to keep it in an attribute instead.

Think about whether the player could strand themselves by spending all their money on fares. If they could, make sure that there's always some other way to get where they need to go, or a way to earn more.

## Fast travel to visited rooms

Every room has a `visited` attribute. Quest Viva sets it to `true` when the player first enters the room. This includes the room where the game starts. You can use it to let the player go back to anywhere they've been, which is how fast travel works in many games.

Add a command with the pattern `travel`, or put this in the script for a map, a spell or a magic ring:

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

This works in the same way as the bus, but the list grows by itself as the player explores:

```
> travel
Where do you want to travel to?
1: high street
2: market square
3: harbour
```

You might want to leave some rooms out of the list, such as somewhere that the player only passes through once, or somewhere that they shouldn't be able to come back to. Give these rooms a Boolean attribute `nofasttravel`, and select it. Then change the `if` in the loop to:

```quest
if (room <> game.pov.parent and not GetBoolean(room, "nofasttravel")) {
```

You can also add a room that the player hasn't visited yet, such as somewhere they've read about. Use "Set a variable or attribute" to set its `visited` attribute to `true` (`harbour.visited = true`). Bear in mind that this also stops the room's "Before entering the room for the first time" and "After entering the room for the first time" scripts from running.

If your game shows a map, also see [Teleporting](/howto/rooms/map#teleporting) on the map page.

## See also

- [Asking the player](/howto/scripting/asking-the-player) - more on `ShowMenu`
- [Score, health and money](/howto/score/score-health-money#money) - the money feature
