---
title: Changing the player object
description: Let the player switch between characters, and write scripts that keep working whichever character they are
---

When you create a game, it has one object called `player`, which is the player's point of view (POV). Everything that the `player` object carries is the player's inventory.

You can have more than one object that the player can become, and switch between them during the game. The game is still for one player, but they might explore the same story from different characters' points of view, choose a character at the start, or become someone else after solving a puzzle.

Each player object has its own location, inventory and attributes. That includes health and money if you use the [built-in features](/howto/score/score-health-money), and any status attributes on the player object: the status pane always shows the values for the current player object.

Put values that belong to the whole game, such as the score, on the `game` object, so that they stay the same whoever the player is.

## Making an object the player

Before an object can become the player, set it up in the editor:

1. Select the object, and open its _Features_ tab.
2. Select "Player: player can become this object".
3. On its _Player_ tab, expand "Advanced".
4. Set "Player" to "Can be a player".

The object called `player` already has these settings.

To start the game as a different object:

1. Select the `game` object, and open its _Player_ tab.
2. Expand "Advanced".
3. Set "Player object" to the object.

If you don't set it, the game starts as the object called `player`.

## Player or character?

Quest Viva treats an object differently when it's the current player. Say you have two player objects, Mary and Bob, who can be in the same room. When the player is Mary, LOOK AT MARY should describe her from the inside ("You are..."), and LOOK AT BOB should describe Bob as someone else ("Bob is...").

So a player object has two sets of names and descriptions:

- Quest Viva uses the settings on the _Player_ tab while the object is the player. These are "Alias", "Gender", "Article", "Possessive", "Other names" and the "Look at" object description. They are below "Advanced".
- The rest of the time, Quest Viva uses the settings on the _Setup_ tab, just as for any other object.

![](/images/Pov1.png)

Say this object is Bob. On the _Player_ tab, set up how he appears when the player is Bob. On the _Setup_ tab, set up how he appears when the player is someone else. On the _Setup_ tab, also set his type to "Male character (named)", so that Mary sees "Bob" rather than "a Bob".

This also applies to the original `player` object. If the player can switch away from it, give `player` an alias on its _Setup_ tab, or the other characters will see "a player" standing in the room.

## `game.pov`

The `game` object's `pov` attribute holds the current player object. You can use it to check who the player is. For example, Bob's description could change depending on who's looking at him. Quest Viva only uses the description on his _Player_ tab when the player is Bob, so it can stay as it is. On his _Setup_ tab, set the description to "Run script", and use:

```quest
if (game.pov = Mary) {
  msg ("Bob is that creepy guy with an unhealthy obsession with defibrillators.")
}
else {
  msg ("Bob is just some guy.")
}
```

### Use `game.pov` in your scripts, not `player`

Once the player can change, any script that refers to the `player` object by name is a bug waiting to happen. `player` is just the name of one object. It always means that object, whoever the player is at the time.

Say a trapdoor script moves `player` to the cellar, and the player is currently Bob:

```quest
msg ("The floor opens beneath you!")
MoveObject (player, cellar)
```

The message shows, but it's the original `player` object that drops into the cellar. Bob stays where he is. If your game has no object called `player` at all, the script gives an error instead.

Use `game.pov` wherever you mean "whoever the player is now":

```quest
msg ("The floor opens beneath you!")
MoveObject (game.pov, cellar)
```

The same goes for anything else about the player. For example:

- `game.pov.parent` is the player's room.
- `game.pov.money` and `game.pov.health` are the player's money and health.
- `ScopeInventory()` gives what the player carries.

Examples elsewhere in these docs often use `player` to keep things simple, so change `player` to `game.pov` when you copy them into a game with more than one player object.

## Changing `game.pov`

To change the player object, use the "Change player object" script command in the Objects category. In code, this is `ChangePOV`:

```quest
ChangePOV (Bob)
```

The player becomes Bob, and sees a description of Bob's location. Bob keeps his own inventory, location, health and money. The previous player object stays where it was, with everything that it carries.

You could change the player object after asking a question in the game's start script, when the player types a command, or when they solve a puzzle.

Always use `ChangePOV`. Do not set `game.pov` yourself. Setting `game.pov` does switch the player object, but it doesn't describe the new location or update the map, so the player isn't told where they are now.
