---
title: Panes
description: Choose which panes appear and where they go, show status attributes as bars, give the player a pane of one-click commands, and add panes of your own
---

The panes show what the player is carrying and what's in the room, the Status pane and a compass. This page shows how to choose which panes show and where they go. It also shows how to show your own information in them, and how to add your own panes.

| You want to | Use |
|---|---|
| Choose which of the standard panes appear, and where | The _Interface_ tab of the `game` object |
| Show numbers or text, such as a score or the player's mood | [Status attributes](/reference/attributes/status), which appear in the Status pane |
| Show a number as a bar, such as health out of 100 | A status attribute with a maximum |
| Give the player one-click commands such as LOOK and WAIT | The command pane |
| Show your own HTML beside the game | The custom status pane, or a pane of your own |
| List objects with their verbs, as the Inventory pane does, such as what's in a bag | [A pane that lists objects](#a-pane-that-lists-objects) |
| Make a pane look like part of the game, such as a phone | A pane of your own, styled with a [stylesheet](#example-a-phone-that-shows-the-inventory-and-exits) |
| Show or hide a pane partway through the game | The "Show/hide part of the interface" script command |

Everything on this page works in both the new interface and the [classic interface](/customise/classic/), except where it says otherwise.

## The standard panes

Select the `game` object and go to the _Interface_ tab. **Show panes (inventory, places and objects, compass)** turns the panes on or off. With them on, you can:

- choose **Where the panes go**. The options are:
  - **Beside the game (in a drawer on a phone)**, the default
  - **In a sheet opened from beside the command bar**, which keeps the text full width
  - **No panes**
- choose differently for a narrow screen with **On a phone**. The options are:
  - **Same as above**, the default
  - **In a drawer opened from the top bar**
  - **In a sheet opened from beside the command bar**
  - **No panes**
- put the panes in the order that you want in the **Panes** list. Drag a pane by its handle, or use its arrow buttons, or Alt+↑ and Alt+↓ on its checkbox
- move the [map](/howto/rooms/map) among the panes, when its **Map position** is **In the panes**. It's in the list then, without a checkbox
- untick a pane to hide it. The command pane and custom status pane start unticked, as they're off until you want them (see below).

[Look and feel](/customise/look-and-feel#the-interface-tab) describes each option. The classic interface always has its panes beside the game, in a drawer on a phone.

The Status pane appears by itself whenever there is something to show in it: the built-in [score, health and money](/howto/score/score-health-money), and any status attributes you add. Untick it to keep it hidden even then.

To keep Status and Compass from moving up and down as the inventory grows, move them above the Inventory.

The objects in the Inventory and Places and Objects panes are in the order that they arrived in, unless you choose another order with **Order of objects** on the _Interface_ tab. You can sort them alphabetically or by a number that you give each object. See [Lists of objects](/customise/look-and-feel#lists-of-objects).

### Pane headings

To change the pane headings, add this to the user interface initialisation script. This script runs at the start, and again whenever the player loads a saved game. To see it, tick "Show advanced scripts for the game object" on the _Features_ tab. The script is then on the _Advanced Scripts_ tab:

```quest
JS.QuestUI.setInterfaceString ("InventoryLabel", "You are holding")
```

The other headings are `StatusLabel`, `PlacesObjectsLabel` and `CompassLabel`. A game in another language gets these from its [language library](/customise/other-languages).

To change the headings' colours rather than their text, set `--qv-pane-heading-fg` and `--qv-pane-heading-bg` in your stylesheet (see [Custom properties](/customise/css#custom-properties)).

### Putting your own panes first

[Your own panes](#adding-your-own-panes) come after the standard ones. To put one among them, call `JS.QuestUI.setPaneOrder` from the user interface initialisation script, the same as for the headings above. It moves the panes you list to the top, in that order, and leaves the rest where they were, after them:

```quest
AddPane ("notes", "Notes")
JS.QuestUI.setPaneOrder (Split("inventory;notes", ";"))
```

The standard panes are `inventory`, `objects` (places and objects), `status`, `compass`, `commands` (the command pane) and `customstatus` (the custom status pane). Your own panes use their IDs. Add your panes in the same script, before this line, so that they're there to move the first time that the script runs. Adding a pane that's already there does nothing, so this is safe.

The order lasts until the player loads a saved game or reloads the page, when the interface starts again. That's why this goes in the user interface initialisation script, which runs again then, and not in the start script.

### Panes on a phone

On a narrow screen, the panes move to where **On a phone** puts them. By default, this is a drawer that the player opens with the ☰ button at the top. They're all still there, including your own, but the player can't see them while reading the text. Two things stay in view:

- a strip of the exits under the text, instead of the compass, which can also hold the [command pane's commands](#command-buttons-on-a-phone)
- the status attributes you choose to keep in view, in the location bar (see below)

Keep this in mind when deciding what goes in a pane. Anything that the player must notice, such as health running low, should also be mentioned in the game text.

A game played mostly by clicking commands in a pane is awkward on a phone, where the player has to open the drawer for every click. The sheet layout suits it better, as it's opened from right beside the command bar, and the command pane's commands can [show beside the exits](#command-buttons-on-a-phone).

## Status attributes as bars

In the new interface, a status attribute that's a number can be shown as a bar, such as health out of 100, and any status attribute can be kept in view in the location bar. You set both on the game's _Attributes_ tab:

- **Status attribute maximums (shown as bars)** - add the name of the status attribute, and its maximum. The maximum is a number, such as `100`, or the name of another attribute on the same object, such as `maxhealth`. The Status pane shows the attribute's text with a bar below it.
- **Status attributes to keep in view in the location bar** - add the name of a status attribute. It moves from the Status pane to the location bar. On a wide screen, it is beside the room name. On a phone, where the panes are hidden, it is on a second line of the bar.

  It's there whatever the layout, even with **No panes**, so it's the way to show the score and turns at the top of the game. The Status pane lists the other status attributes, and disappears when there are none left.

For example, to show the player's magic points as a bar:

1. On the `player` object's _Attributes_ tab, add two integer attributes, `mp` and `maxmp`, both set to 10.
2. Add `mp` to the player's status attributes with the format `Magic: !`.
3. On the game's _Attributes_ tab, add `mp` to the maximums with the value `maxmp`.

To show it in the location bar and not in the Status pane, also add it to the list to keep in view.

The bar updates itself at the end of every turn, like any status attribute. The classic interface shows the text, without the bar.

## The command pane

The command pane shows a row of commands the player can click instead of typing, such as LOOK and WAIT.

Tick **Command pane** in the **Panes** list on the game's _Interface_ tab. Then set its commands with the "Set the command pane" script command, in the Interface category - in the game's start script, on the _Scripts_ tab, for example. In code:

```quest
SetCommandPane ("Look;Wait")
```

Separate the commands with semicolons. Each one is sent exactly as if the player had typed it, so you can use any command your game understands, including your own. To show different text from the command it sends, write the text, a colon, then the command:

```quest
SetCommandPane ("Look;Wait;Check pockets:inventory")
```

You can also pass a string list instead of the semicolons.

The game keeps the list, so the pane still shows it after the player loads a saved game. To change it during the game - to add SHOUT in a room with an echo, say - just set it again. On the room's _Scripts_ tab, in "After entering the room":

```quest
SetCommandPane ("Look;Wait;Shout")
```

and in "After leaving the room":

```quest
SetCommandPane ("Look;Wait")
```

`SetCommandPane` shows the pane too, if it isn't already shown. For a command that only works in one room, see [Commands for one room](/howto/commands/how-commands-work#commands-for-one-room).

### Command buttons on a phone

On a phone, the command pane is in the drawer with the other panes, so each command takes an extra tap. To keep the commands in view, tick **Also show its commands beside the exits under the text on a phone**. This is below the **Panes** list on the _Interface_ tab. When the panes are in a drawer or sheet, the commands then show as buttons after the exits, in the strip below the text. This is a good place for the commands that a player uses frequently:

```quest
SetCommandPane ("Look;Wait;Inv:inventory")
```

The buttons follow the command pane, so hiding the pane hides them too. To turn this on or off partway through the game, use `SetCommandsInExitStrip (true)` or `SetCommandsInExitStrip (false)`. The classic interface ignores this option.

## The custom status pane

The custom status pane shows whatever HTML you give it, so you can lay out information any way you like. Tick **Custom status pane** in the **Panes** list on the game's _Interface_ tab, then fill it with the "Set the content of a pane" script command, using the ID `customstatus`:

```quest
SetPaneContent ("customstatus", "<b>Condition</b><br/>Poisoned")
```

This replaces everything in the pane. It has no heading of its own, so include one if you want one.

The game keeps the pane's content, so it's still there after the player loads a saved game. Nothing updates it for you, though, so the usual pattern is a function that draws the whole pane, called whenever the information changes. This example shows the player's mood. Give the `player` object a string attribute `mood`, set to `calm`, and add a function called `UpdateMoodPane`, with this script:

```quest
SetPaneContent ("customstatus", "<b>Mood</b><br/>" + CapFirst(player.mood))
```

Call it from the game's start script, so the pane is filled in at the start. To redraw the pane whenever the mood changes, add a script attribute called `changedmood` to the `player` object, on its _Attributes_ tab, that calls `UpdateMoodPane`. Quest Viva runs a `changed` script whenever the attribute it names changes, so the rest of your game only needs to do this:

```quest
player.mood = "nervous"
```

## Adding your own panes

A game can have as many panes of its own as it needs, after the built-in ones. Add one with the "Add a pane" script command, in the Interface category, giving it an ID and a heading - in the game's start script, say:

```quest
AddPane ("notes", "Notes")
```

Then fill it with "Set the content of a pane", as for the custom status pane:

```quest
SetPaneContent ("notes", "The butler was in the kitchen at nine.")
```

The ID is how you refer to the pane from then on: with `SetPaneContent`, with "Show/hide part of the interface" to hide it, and in your stylesheet as `[data-qv-pane="notes"]` (see [Styling the player with CSS](/customise/css#part-names)). Use letters, numbers and hyphens in the ID.

The game keeps your panes and their content, so they're still there after the player loads a saved game. Adding a pane that's already there does nothing, so it's safe to do from a script that runs more than once.

### A pane that lists objects

A pane of your own can also list objects as the Inventory pane does, each with its verb buttons. Add it with "Add a pane that lists objects", in the Interface category. Give it the name of a function that returns an object list:

```quest
AddObjectPane ("holdall", "Hold-all", "HoldallObjects")
```

Quest Viva calls the function after every turn and after a timer, and updates the pane when the objects change. The pane shows the objects in the order that the function gives them. To put them in the same order as the Inventory pane, return them through [SortListedObjectTree](/reference/functions/list#sortlistedobjecttree). [A hold-all with its own pane](/howto/objects/holdall-pane) shows the whole thing. Use this, and not HTML copied from the Inventory pane, because the Inventory pane's HTML can change in a later version.

### Example: a phone that shows the inventory and exits

Your own pane can hold any HTML, and its links work like the links in the game text. So you can make a pane look like part of the game world. For example, it can be a phone that the player carries, which lists what they're holding and where they can go. Then you can hide the standard panes that it replaces.

In the game's start script, on the _Scripts_ tab, add the pane, and hide the Inventory pane and the compass:

```quest
AddPane ("phone", "Phone")
SetPaneVisible ("inventory", false)
SetPaneVisible ("compass", false)
```

The player already knows what's in the inventory and which exits there are, because it shows them in those panes. [QuestUI](/reference/js#lists) gives them to your JavaScript whenever they change: after each turn, and after a timer. So the phone's screen is drawn in JavaScript. Add a `.js` file to the game (see [Calling the game from JavaScript](/customise/javascript)) with this in it:

```js
function phoneAttribute(text) {
  return String(text).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

function drawPhone() {
  var lists = QuestUI.lists();
  var html = '<div class="phone-screen"><h3>Carrying</h3><ul>';
  if (lists.inventory.length === 0) {
    html += "<li>Nothing</li>";
  }
  lists.inventory.forEach(function (item) {
    html += '<li><a class="cmdlink elementmenu" data-elementid="' + phoneAttribute(item.elementId) +
      '" data-verbs="' + phoneAttribute(item.verbs.join("/")) + '">' + item.text + "</a></li>";
  });
  html += '</ul><h3>Exits</h3><ul class="phone-exits">';
  lists.exits.forEach(function (exit) {
    html += '<li><a class="cmdlink commandlink" data-elementid="" data-command="' + phoneAttribute(exit) +
      '">' + exit + "</a></li>";
  });
  html += "</ul></div>";
  QuestUI.setPaneContent("phone", html);
}

QuestUI.on("inventoryChanged", drawPhone);
QuestUI.on("exitsChanged", drawPhone);
```

`drawPhone` makes the phone's screen and puts it in the pane. Each object is a link with the classes `cmdlink elementmenu`, which opens the object's verb menu, as an object link in the game text does. Each exit is a link with the classes `cmdlink commandlink`, which goes that way. `QuestUI.on` calls `drawPhone` whenever the inventory or the exits change, including at the start of the game and when the player loads a saved game.

Then make it look like a phone, in **Stylesheet**, under Advanced on the game's _Appearance_ tab. `[data-qv-pane="phone"]` is the pane itself, and `phone-screen` and `phone-exits` are the classes you gave your own HTML. Setting `--qv-pane-heading-bg` and `--qv-pane-heading-fg` on the pane makes its heading part of the phone, instead of sitting on the panes' heading colour:

```css
[data-qv-pane="phone"] {
    padding: 14px 10px 28px;
    border-radius: 32px;
    background: #1c1c1e;
    color: #e8f0ff;
    --qv-pane-heading-bg: transparent;
    --qv-pane-heading-fg: #e8f0ff;
}

.phone-screen {
    min-height: 16rem;
    padding: 0.75rem;
    border-radius: 18px;
    background: linear-gradient(#24476b, #0f1f33);
}

.phone-screen h3 {
    margin: 0 0 0.25rem;
    font-size: 0.7rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    opacity: 0.75;
}

.phone-screen ul {
    margin: 0 0 1rem;
    padding: 0;
    list-style: none;
}

.phone-screen a.cmdlink {
    color: #9cd0ff;
}

.phone-exits {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
}

.phone-exits a.cmdlink {
    padding: 0.2rem 0.7rem;
    border-radius: 999px;
    background: rgb(255 255 255 / 15%);
    color: inherit;
    text-decoration: none;
}
```

![The game text on the left, and beside it a pane drawn as a dark phone, its screen listing the torch the player is carrying and a north exit button](/images/phone_pane.png)

Clicking an object on the phone opens its verb menu, and clicking an exit goes that way, just as in the game text. The phone is still a pane, so it goes wherever the panes go: beside the game on a wide screen, and in the drawer or sheet on a phone. (The classic interface draws the pane's heading above the phone, not inside it.) To show more on it, such as the score, also draw `lists().status`, and call `drawPhone` on `statusChanged`.

## Showing and hiding panes during the game

The Interface tab sets up the panes at the start of the game. To show or hide one partway through, use the "Show/hide part of the interface" script command, in the Interface category, or `SetPaneVisible`:

```quest
SetPaneVisible ("compass", false)
```

The built-in panes are `inventory`, `objects`, `status`, `compass`, `commands` (the command pane) and `customstatus`, and `panes` is all of them together. A pane of your own is its ID. The game remembers, so the pane stays hidden after the player loads a saved game. See [Changing the interface during play](/customise/interface-scripts) for the other parts you can show and hide.

## See also

- [Changing the interface during play](/customise/interface-scripts)
- [Styling the player with CSS](/customise/css) - changing how the panes look
- [Status attributes](/reference/attributes/status)
- [Score, health and money](/howto/score/score-health-money)
