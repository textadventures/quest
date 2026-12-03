---
title: Changing the player object
description: Let the player switch between characters, and write scripts that keep working whichever character they are
---

A new game has one object called `player`. This object is the player's point of view (POV). Everything that the `player` object carries is the player's inventory.

You can have more than one object that the player can become, and change between them during the game. The game is still for one player. But the player can see the same story from different characters' points of view. Or they can choose a character at the start, or become a different character after they solve a puzzle.

Each player object has its own location, inventory and attributes. These include health and money if you use the [built-in features](/howto/score/score-health-money). They also include all status attributes on the player object. The status pane always shows the values for the current player object.

Put values that belong to the full game, such as the score, on the `game` object. Then they stay the same when the player changes.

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

If you do not set it, the game starts as the object called `player`.

## Player or character?

Quest Viva uses different text for an object when it is the current player. For example, you have two player objects, Mary and Bob, who can be in the same room. When the player is Mary, LOOK AT MARY must describe her from the inside ("You are..."). LOOK AT BOB must describe Bob as a different person ("Bob is...").

So a player object has two sets of names and descriptions:

- Quest Viva uses the settings on the _Player_ tab while the object is the player. These are "Alias", "Gender", "Article", "Possessive", "Other names" and the "Look at" object description. They are below "Advanced".
- At other times, Quest Viva uses the settings on the _Setup_ tab, as for all other objects.

![](/images/Pov1.png)

For example, this object is Bob. On the _Player_ tab, set up how Bob appears when the player is Bob. On the _Setup_ tab, set up how he appears when the player is a different character. On the _Setup_ tab, also set his type to "Male character (named)". Then Mary sees "Bob", not "a Bob".

This also applies to the original `player` object. If the player can change to a different object, give `player` an alias on its _Setup_ tab. If you do not, the other characters see "a player" in the room.

## `game.pov`

The `game` object's `pov` attribute holds the current player object. You can use it to check who the player is. For example, Bob's description can change with the character who looks at him. Quest Viva uses the description on his _Player_ tab only when the player is Bob, so you can keep it. On his _Setup_ tab, set the description to "Run script", and use:

```quest
if (game.pov = Mary) {
  msg ("Bob is that creepy guy with an unhealthy obsession with defibrillators.")
}
else {
  msg ("Bob is just some guy.")
}
```

### Use `game.pov` in your scripts, not `player`

When the player can change, a script that refers to the `player` object by its name can easily go wrong. `player` is only the name of one object. It always means that object, whoever the player is now.

For example, a trapdoor script moves `player` to the cellar, and the player is now Bob:

```quest
msg ("The floor opens beneath you!")
MoveObject (player, cellar)
```

The message shows, but the original `player` object falls into the cellar. Bob stays where he is. If your game has no object called `player`, the script gives an error.

Use `game.pov` wherever you mean "the current player":

```quest
msg ("The floor opens beneath you!")
MoveObject (game.pov, cellar)
```

This is also true for all other things about the player. For example:

- `game.pov.parent` is the player's room.
- `game.pov.money` and `game.pov.health` are the player's money and health.
- `ScopeInventory()` gives what the player carries.

To keep them easy to read, examples in these docs often use `player`. When you copy them into a game with more than one player object, change `player` to `game.pov`.

## Changing `game.pov`

To change the player object, use the "Change player object" script command in the Objects category. In code, this is `ChangePOV`:

```quest
ChangePOV (Bob)
```

The player becomes Bob, and sees a description of Bob's location. Bob keeps his own inventory, location, health and money. The previous player object stays where it was, with everything that it carries.

You can change the player object in different places. For example, do it after a question in the game's start script, when the player types a command, or when the player solves a puzzle.

Always use `ChangePOV`. Do not set `game.pov` yourself. Setting `game.pov` changes the player object, but it does not describe the new location or update the map. So the player does not know where they are now.
