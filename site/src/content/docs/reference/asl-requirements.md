---
title: ASL requirements
sidebar:
  order: 30
---

The Quest Viva engine expects a game to have some standard functions. Core.aslx gives all of them. If you replace Core.aslx, your own code must give them.

The engine needs these functions:

-   **ScopeInventory**, which gives a list of objects. It fills the "Inventory" list, if there is no **GetInventoryObjectsList** function.
-   **GetPlacesObjectsList**, which gives a list of objects for the "Places and Objects" list.
-   **ScopeExits**, which gives a list of exits for the "Places and Objects" list and the compass.
-   **HandleCommand**, which takes **command** (a string) and **metadata** (a string dictionary), and gives no value. It handles the player's input.

The **displayverbs** attribute, a list of strings, gives the buttons for an item in the "Places and Objects" list. The **inventoryverbs** attribute gives the buttons in the "Inventory" list. From v530, a **GetDisplayVerbs** function, if there is one, gives the buttons.

These functions are optional:

-   **InitInterface** runs when the game starts, and when a saved game loads.
-   **StartGame** runs when the game starts, but not when a `.quest-save` file loads.
-   **GetInventoryObjectsList** gives the list of objects for the "Inventory" list.
-   **GetDisplayAlias** takes one object parameter, called "obj". It gives the name of the object to use in the "Places and Objects" list.
-   **UpdateStatusAttributes** runs each time that the engine updates the lists, for example after a turn or a timer.
-   **FinishTurn** runs when a turn has finished, from v5.1. This is when no more scripts are waiting to run, for example after a command or after a menu selection.
-   **OutputText**, from v5.4, gets all the text that the [msg](/reference/script-commands#msg) command prints. The engine does not print the text directly.
