---
title: Status attributes
sidebar:
  order: 3
---

Status attributes are a good way to show the player their progress all the time. For example, you can show the player's score, health or money.

The game shows the values of status attributes in the Status pane. If your game has no status attributes, or you turned off the panes, there is no Status pane.

You can show as many as you want. But they must be string, int, double or Boolean values, not objects, lists or dictionaries.



Status attributes are usual attributes that you tell Quest Viva to show. The attribute itself is not special. You can edit two lists of status attributes, one on the game object and one on the player.

There is also a third list, `game.povstatusattributes`. The built-in Score, Health and Money features put their attributes there.

If the player object can change, each player object has its own list, but only the current player's list is used. So use the game's list for values about the whole game, such as the time and score. Use the player's list for values about the player, such as health and money.


## Setting up

You set up status attributes on the _Attributes_ tab of the player object or the game object. For example, to show a "score" attribute:

1. Make the attribute as usual. Type `score` in the **Add attribute...** box below the list of attributes, and click **Add**.
2. Set its type to **Integer**. You can give it a starting value, but zero is fine here.
3. Under **Status attributes**, type `score` in the **Attribute** box. The name must be exactly the same.
4. Type a format in the **Format string (optional)** box. To use the default format, leave it empty. See [Formatting](#formatting).
5. Click **Add**.

![](/images/status2.png)



## Formatting

If the format is empty, the game shows the attribute name with a capital letter at the start, then a colon and the value.

    Score: 0
 
This is often fine, but sometimes you want more control. A status attribute format is the text that you want to show, with an exclamation mark where the value goes.

For example, you want to call it "Total score". But you do not want to change the name of the attribute, because your game already uses it many times. Use this format:
```
Total score: !
```
The game then shows:

    Total score: 0

To show the total, you can use this format:

```
Total score: !/10
```
The game then shows:

    Total score: 0/10

Status attributes do not support the text processor. But the game shows them as HTML, so you can add HTML formatting.
```xml
Total score: <b>!/10</b>
```


## Bars, and keeping them in view

The game can show a status attribute that is a number as a bar, such as health out of 100. It can also keep any status attribute in view in the location bar. This is useful on a phone, where the Status pane is in a drawer, and in a game without panes. You set both on the game's _Attributes_ tab, with the attribute's name:

- **Status attribute maximums (shown as bars)** - the attribute's maximum: a number, or the name of another attribute on the same object, such as `maxhealth`. The Status pane shows a bar under the attribute's text.
- **Status attributes to keep in view in the location bar** - these show in the location bar, not in the Status pane. This is true for all layouts, also with no panes.

In code, these are `game.statusattributemaximums`, a string dictionary, and `game.pinnedstatusattributes`, a string list. The classic interface shows the text only. See [Panes](/customise/panes#status-attributes-as-bars) for an example.

## Advanced options

Sometimes you want to do something more complex with a status attribute. For example, you want to show the current ammo in a gun and the maximum ammo. To do this, make a new string attribute that has both values. Update it each time that either value changes. Here, `player.ammonote` is the string to show:

```quest
player.ammonote = player.ammo + "/" + player.ammomax
```

Add the attribute to the list of status attributes as before, or add it in the game's start script:

```quest
dictionary add (player.statusattributes, "ammonote", "Ammo: !")
```

To make sure that `player.ammonote` is always up to date, use [change scripts](/reference/attributes/change-scripts).



## Behind the scenes

Core.aslx updates the status attributes in [UpdateStatusAttributes](/reference/functions/user-interface#updatestatusattributes), at the end of each turn. It makes one item for each status attribute. The item has the name, the formatted text, the value, the maximum, and whether the attribute stays in view. Core sends the list to the interface with `JS.QuestUI.setStatusAttributes`.

Quest 5 used a `SetStatus` [request](/reference/script-commands#request) for this. The request still exists, but Core does not use it now.
