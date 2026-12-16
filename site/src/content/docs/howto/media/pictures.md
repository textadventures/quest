---
title: Pictures
description: Add picture files to your game, show them in the text or in a fixed frame above it, and control their size and position
---

A picture can set a scene faster than a paragraph can. Quest Viva can drop one into the game text, keep one in a fixed frame above the text, or hide one behind a link that the player clicks.

| You want | Use |
|---|---|
| A picture as part of a script | The ["Show a picture"](#showing-a-picture) command |
| A picture inside a room or object description | [`{img:file.png}`](#a-picture-in-a-description) |
| A picture that stays put while the text scrolls | The [picture frame](#the-picture-frame) |
| A picture the player opens by clicking | [`{popup:...}`](#a-picture-the-player-can-open) |
| Control over position and size | [Your own `<img>` tag](#size-position-and-phone-screens) |
| A picture that changes as the game goes on | [Swap it, or draw it in code](#changing-a-picture-during-the-game) |

## Adding picture files

Anywhere the editor asks for a picture, there's a box with the filename, and an **Upload…** button next to it. Click **Upload…** and select a file, and Quest Viva adds it to the game. The box also has a list of all the pictures that are already in the game, so you only need to upload each one once.

You can also manage all of the files at once. Click **Manage assets** on the toolbar to open the **Assets** dialog. It lists all the files in the game, and has its own **Upload…** button. It also lets you delete the files that you no longer need.

The picture boxes accept **.jpg**, **.jpeg**, **.png** and **.gif** files. Use JPEG for photographs, and PNG for everything else: PNG compresses without losing quality, and it supports transparency, so the image can look like any shape you like. The player can also show other formats, such as WebP and SVG. Upload those in the **Assets** dialog, and type the filename into the box yourself.

When you publish, Quest Viva includes every file in the game, whether the game uses it or not, so delete any that you've stopped using. The **Publish** dialog tells you how many files it's including and how big they are, and warns you if the total is more than textadventures.co.uk's 50 MB limit. Pictures are usually what make a game too big. See [The publish process](/publishing#the-publish-process).

## Showing a picture

1. In any script, click **+ Add script**.
2. Select the **Output** category, and then **Show a picture**.
3. Select or upload the file.

```quest
picture ("gravestone.png")
msg ("A large white room, empty but for a single gravestone.")
```

The picture shows in the game text at that point, on its own line, and scrolls away with all the other text. If you clear the screen, it goes too.

The filename is an expression, so it doesn't have to be fixed:

```quest
picture (game.pov.parent.name + ".png")
```

If the file isn't in the game, the player shows a broken-image icon rather than an error, so check the spelling if nothing shows.

## A picture in a description

To put a picture inside some text, rather than on its own line, use the [text processor](/howto/text/text-processor) directive `{img:...}`. It works anywhere that Quest Viva prints text, such as a room description, an object description or a message:

```
A rusty iron torch, still smoking. {img:torch.png}
```

That's usually the easiest way to give an object a picture: select it, open its _Setup_ tab, and add the directive to **"Look at" object description**.

## The picture frame

If you have to write a script for every room's picture, it soon gets tedious, and you probably don't want the picture scrolling away while the player reads. The picture frame is a fixed area above the text: the text scrolls below it, and the picture changes as the player moves.

1. Select the **game** object, and open the _Interface_ tab.
2. Select **Show a picture frame above the text**.

Each room then has a **Room picture** box at the top of its _Room_ tab. Select or upload a picture there. The picture shows in the frame while the player is in that room.

**Empty the picture frame in rooms without a picture** is also selected by default, so when the player goes into a room with no picture, the frame becomes empty. If you clear this option, the last picture stays up until another room replaces it, which suits a game where a picture stands for a whole region rather than one room.

Turning on the frame also adds two more script commands to the **Output** category, for changing the picture while the player is in a room:

```quest
SetFramePicture ("storm.png")
ClearFramePicture
```

When the player goes to a different room, the room's own picture replaces whatever these commands did.

The frame is scaled to fit: it's never wider than the text, and never more than half the height of the player's window. A tall picture is made smaller rather than pushing the text off the screen. Unlike a picture in the text, the frame survives a screen clear.

## Size, position and phone screens

A picture in the text is never wider than the text column, on a phone or a desktop, so an oversized picture is scaled down rather than making the page scroll sideways. Height isn't limited, though, so a very tall picture pushes the text a long way down. Crop it, or use the picture frame.

For anything more, such as making text flow around the picture, centring it or making it smaller, write the `<img>` tag yourself and print it with `msg`. Use `GetFileURL` to turn the filename into an address that works online, offline and in the desktop app:

```quest
msg ("<img src='" + GetFileURL("gravestone.png") + "' style='float:left; padding-right:15px;' />")
msg ("A large white room, empty but for a single gravestone. Yours, if the inscription is to be believed.")
```

`style` takes [CSS](https://developer.mozilla.org/en-US/docs/Web/CSS), as a list of `name: value;` pairs. These are the useful ones here:

| To | Use |
|---|---|
| Flow text around the picture | `float:left;` or `float:right;` |
| Leave a gap beside it | `padding-right:15px;` |
| Centre it | `display:block; margin-left:auto; margin-right:auto;` |
| Make it smaller | `width:200px;` - set only one of width and height and the other follows |
| Fade it | `opacity:0.5;` |

Using single quotes inside the tag saves you escaping double quotes all the way through the string.

## A picture the player can open

To keep a big picture out of the way until the player wants it, put it in a popup. The `{popup:...}` directive shows a link, and the picture appears when the player clicks it, and disappears when they click again:

```
The map is pinned above the desk. {popup:Study the map:{img:map.png}}
```

## Changing a picture during the game

Give a picture an `id` when you print it, and a later script can change it to a different file. The picture changes where it is, without a new one appearing further down:

```quest
msg ("<img id='portrait' src='" + GetFileURL("knight-well.png") + "' />")
```

```quest
JS.eval ("document.getElementById('portrait').src = '" + GetFileURL("knight-wounded.png") + "';")
```

This is how you show a character's changing mood, a door opening or a dial moving, without filling the screen with pictures. For more about what JavaScript can do, see [Calling the game from JavaScript](/customise/javascript).

### Drawing a picture in code

You don't always need a file. An `<svg>` element is a picture described in text, which the browser draws, so a script can build one from the state of the game. A health bar, for example:

```quest
width = 200 * game.pov.health / 100
s = "<svg width=\"200\" height=\"16\" role=\"img\" aria-label=\"Health " + game.pov.health + " per cent\">"
s = s + "<rect width=\"200\" height=\"16\" fill=\"#333\" />"
s = s + "<rect width=\"" + width + "\" height=\"16\" fill=\"crimson\" />"
s = s + "</svg>"
msg (s)
```

The same trick can draw a thermometer, or a floor plan that fills in as the player explores. [MDN's SVG tutorial](https://developer.mozilla.org/en-US/docs/Web/SVG/Tutorials/SVG_from_scratch) covers the shapes that you can use. Give every picture that you generate an `aria-label` saying what it shows, so that it isn't a blank to a player using a screen reader.

For a map of the rooms themselves, you don't need any of this. See [Showing a map](/howto/rooms/map).

## Hosting pictures elsewhere

If your pictures push the game over the upload limit, you can keep them on a website. Then use their full address, without `GetFileURL`:

```quest
msg ("<img src='https://example.com/images/gravestone.png' />")
```

The catch is that the game breaks if that site goes away or changes the address, and the pictures won't work offline or in the desktop app. It's better to [host the game yourself](/publishing/hosting), which has no size limit, and keep the pictures inside it.

## See also

- [Sound and video](/howto/media/sound-and-video)
- [The text processor](/howto/text/text-processor) - `{img:}`, `{popup:}` and the rest
- [Showing a map](/howto/rooms/map)
- [Changing the look of your game](/customise/look-and-feel) - themes, colours and the margin image
