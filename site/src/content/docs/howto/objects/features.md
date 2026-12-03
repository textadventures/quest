---
title: Features
sidebar:
  order: 9
---

Quest Viva hides most of its options until you ask for them. The game object and each object have a _Features_ tab with a set of checkboxes. When you select a box, the tab for that feature appears. You set up the feature on that tab.

This keeps the editor easy to use. But if you cannot find the tab for an option, look on the _Features_ tab first.

Selecting a feature does not change how your game behaves. It only makes a tab appear. The behaviour comes from the settings on that tab.

## Game features

The game object's _Features_ tab turns on optional systems for the whole game.

| Feature | What it enables |
| --- | --- |
| Score | A score attribute for the player, in the status pane. See [Score, health and money](/howto/score/score-health-money). |
| Health | A health attribute for the player, in the status pane. It also adds "script to run when health reaches zero" to the game's _Player_ tab, and "Change health by" to the [_Edible_ tab](/howto/objects/food). |
| Money | A money attribute for the player, and a "Price" box on each object's [_Inventory_ tab](/howto/objects/taking-and-dropping). |
| Inventory limits | Limits on how much the player can carry, by number of objects or by volume. See [Inventory limits](/howto/objects/taking-and-dropping#inventory-limits). |
| Lightness and darkness | Dark rooms and light sources. Adds a _Light/Dark_ tab to every room, and a light/dark feature to each object's _Features_ tab. See [Handling light and dark](/howto/rooms/light-and-darkness). |
| Ask/Tell | `ASK ABOUT` and `TELL ABOUT` topics on characters. Adds an _Ask/Tell_ tab to every object. See [Building an Ask/Tell system](/howto/characters/ask-tell). |
| Annotations | A _Notes_ tab on rooms, for your own notes. See [Annotations](#annotations) below. |
| Show advanced options for wearables | Layers and slots for clothing, so that one garment can cover another. See [Clothing with several states](/howto/objects/clothing#clothing-with-several-states). |
| Advanced scripts | The game's _Advanced Scripts_ tab, with `inituserinterface`, `unresolvedcommandhandler` and `scopebackdrop`. See [Advanced game scripts](/howto/scripting/advanced-game-scripts). |
| In-room descriptions | An "In-room description" box on every object. Quest Viva adds its text to the description of the room that the object is in. See [the _Setup_ tab](/howto/rooms/objects-and-rooms#the-setup-tab). |
| Multiple commands | Lets the player type several commands on one line, with a full stop between them: `GET LAMP. LIGHT LAMP. GO NORTH`. Each command is a separate turn. |

Three more features change what is on the screen, so they are on the _Interface_ tab. They are hyperlinks, the map and drawing grid, and the picture frame. See [Look and feel](/customise/look-and-feel#the-interface-tab).

You can safely turn on a feature to see what it does. If you turn it off again before you change a setting, nothing changes. If you changed settings, the editor asks what to do with them. See [Turning a feature off](#turning-a-feature-off).

## Object features

An object's _Features_ tab sets what kind of thing that object is. Select an option on this tab to show a new tab. Then set up the object on the new tab.

| Feature | Tab it reveals |
| --- | --- |
| Use/Give | _Use/Give_: what happens when the player uses the object, uses it with something else, or gives it to a character. See [More things to do with objects](/tutorial/more-things-to-do-with-objects). |
| Container | _Container_: whether the object is a container or a surface, and whether the player can open, close and lock it. See [Using containers](/howto/objects/containers). |
| Switchable | _Switchable_: on and off, with messages and scripts for each. See [Items that can be switched on and off](/howto/objects/switchable). |
| Edible | _Edible_: what happens when the player eats the object. See [Items that can be eaten](/howto/objects/food). |
| Wearable | _Wearable_: how the player puts on and removes the object. See [Wearable items](/howto/objects/clothing). |
| Lightness and darkness | _Light/Dark_: whether the object is a light source, and how bright it is. This feature shows only if the game feature "Lightness and darkness" is on. See [Handling light and dark](/howto/rooms/light-and-darkness). |
| Player | _Player_: lets the player become this object, and sets the name and gender to use while the player is this object. See [Changing the player object](/howto/player/player-object). |
| Initialisation script | _Initialisation script_: a script that runs one time for this object when the game starts. See [Object initialisation scripts](/understanding/when-scripts-run#object-initialisation-scripts). |

Rooms have no _Features_ tab.

For Container, Switchable, Edible and Wearable, the feature alone is not enough. The tab that appears starts with a dropdown. It is set to the inactive option, such as "Cannot be eaten" or "Not a container". To use the feature:

1. Select the feature on the _Features_ tab.
2. Open the new tab.
3. In the dropdown, select the active option.

## Turning a feature off

When you clear a feature, its tab disappears. But the settings on that tab still have an effect in the game. So if the feature has settings, the editor shows them in a list and asks what to do:

- **Keep them** clears the feature and keeps the settings.
- **Remove them** clears the feature and removes its settings. One **Undo** restores all of them.
- **Cancel** keeps the feature selected.

Game features work in the same way. For example, if you clear Ask/Tell on the game, the editor shows all objects that have ask/tell topics.

Sometimes an object has settings for a feature that is off. This can happen in a game made with an older version of Quest. Then the tab for that feature stays visible. A banner on it lets you turn the feature on again or remove the settings.

## Annotations

When the game feature "Annotations" is on, every room has a _Notes_ tab. It is a text box for your own notes about that room. The player never sees these notes, and they have no effect on the game.

Use it for notes about that room. For example, an incomplete puzzle, a room description to rewrite, or the other rooms that depend on the state that this room sets. In a large game, a note on its room is easier to find than a note in a separate document.

Notes are saved in your game file. Like all attributes, they are included in the published game. So a player who looks in the game file can read them.
