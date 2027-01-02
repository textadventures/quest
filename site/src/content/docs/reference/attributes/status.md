---
title: Status attributes
sidebar:
  order: 3
---

Status attributes are a good way to show the player their progress all the time. For example, you can show the player's score, health or money.

The game shows the values of status attributes in the Status pane. If your game has no status attributes, or you've turned off the panes, there's no Status pane.

You can show as many as you want, but they must be string, int, double or Boolean values, not objects, lists or dictionaries.



Status attributes are just ordinary attributes that you tell Quest Viva to show. There's nothing special about the attribute itself. You can edit two lists of status attributes, one on the game object and one on the player.

There is also a third list, `game.povstatusattributes`. The built-in Score, Health and Money features put their attributes there.

If the player object can change, each one has its own list, but only the current player's list is used. So use the game's list for values about the whole game, such as the time and score. Use the player's list for values about the player, such as health and money.


## Setting up

You set up status attributes on the _Attributes_ tab of the player object or the game object. For example, to show a "score" attribute:

1. Make the attribute as usual. Type `score` in the **Add attribute...** box below the list of attributes, and click **Add**.
2. Set its type to **Integer**. You can give it a starting value, but zero is fine for this.
3. Under **Status attributes**, type `score` in the **Attribute** box. The name must match exactly.
4. Type a format in the **Format string (optional)** box. To use the default format, leave it empty. See [Formatting](#formatting).
5. Click **Add**.

![](/images/status2.png)



## Formatting

If you leave the format empty, the game shows the attribute name with a capital letter at the start, then a colon and the value.

    Score: 0
 
This is often fine, but sometimes you'll want more control. A status attribute format is just the text that you want to show, with an exclamation mark where the value goes.

For example, you might want to call it "Total score", but not want to change the name of the attribute, because your game already uses it many times. Use this format:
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

Status attributes don't support the text processor, but the game shows them as HTML, so you can add HTML formatting.
```xml
Total score: <b>!/10</b>
```


## Bars, and keeping them in view

The game can show a status attribute that is a number as a bar, such as health out of 100. It can also keep any status attribute in view in the location bar. That's handy on a phone, where the Status pane is tucked away in a drawer, and in a game without panes. You set both on the game's _Attributes_ tab, with the attribute's name:

- **Status attribute maximums (shown as bars)** - the attribute's maximum: a number, or the name of another attribute on the same object, such as `maxhealth`. The Status pane shows a bar under the attribute's text.
- **Status attributes to keep in view in the location bar** - these show in the location bar instead of the Status pane, whatever the layout, even with no panes.

In code, these are `game.statusattributemaximums`, a string dictionary, and `game.pinnedstatusattributes`, a string list. The classic interface shows the text only. See [Panes](/customise/panes#status-attributes-as-bars) for an example.

## Advanced options

Sometimes you want to do something more complicated with a status attribute, such as showing both the current and the maximum ammo in a gun. To do this, make a new string attribute that holds both values, and update it whenever either value changes. Here, `player.ammonote` is the string to show:

```quest
player.ammonote = player.ammo + "/" + player.ammomax
```

Add the attribute to the list of status attributes as before, or add it in the game's start script:

```quest
dictionary add (player.statusattributes, "ammonote", "Ammo: !")
```

To make sure that `player.ammonote` is always up to date, use [change scripts](/reference/attributes/change-scripts).



## Behind the scenes

Core.aslx updates the status attributes in [UpdateStatusAttributes](/reference/functions/user-interface#updatestatusattributes), at the end of each turn. It builds one item for each status attribute, with its name, formatted text, value, maximum, and whether it stays in view, and sends the list to the interface with `JS.QuestUI.setStatusAttributes`.

Quest 5 used a `SetStatus` [request](/reference/script-commands#request) for this. The request still exists, but Core doesn't use it any more.
