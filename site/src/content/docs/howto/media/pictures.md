---
title: Pictures
description: Add picture files to your game, show them in the text or in a fixed frame above it, and control their size and position
---

A picture can set a scene faster than a paragraph can. Quest Viva can put a picture in the game text, or keep one in a fixed frame above the text. It can also put a picture behind a link that the player clicks.

| You want | Use |
|---|---|
| A picture as part of a script | The ["Show a picture"](#showing-a-picture) command |
| A picture inside a room or object description | [`{img:file.png}`](#a-picture-in-a-description) |
| A picture that stays put while the text scrolls | The [picture frame](#the-picture-frame) |
| A picture the player opens by clicking | [`{popup:...}`](#a-picture-the-player-can-open) |
| Control over position and size | [Your own `<img>` tag](#size-position-and-phone-screens) |
| A picture that changes as the game goes on | [Swap it, or draw it in code](#changing-a-picture-during-the-game) |

## Adding picture files

Where the editor asks for a picture, there is a box with the filename, and an **Upload…** button next to it. Click **Upload…** and select a file, and Quest Viva adds it to the game. The box also has a list of all pictures that are already in the game, so you upload each picture only one time.

You can also manage all of the files together. Click **Manage assets** on the toolbar to open the **Assets** dialog. It lists all files in the game, and has its own **Upload…** button. You can also delete the files that you do not need.

The picture boxes accept **.jpg**, **.jpeg**, **.png** and **.gif** files. Use JPEG for photographs, and PNG for everything else. PNG compresses without losing quality, and it supports transparency, so the image can seem to be any shape. The player can also show other formats, such as WebP and SVG. Upload these in the **Assets** dialog, and type the filename in the box yourself.

When you publish, Quest Viva includes every file in the game, whether the game uses it or not. So delete the files that you do not use. The **Publish** dialog tells you the number of files that it includes, and their size. It warns you if the total is more than the 50 MB limit of textadventures.co.uk. Usually, pictures are what make a game too big. See [The publish process](/publishing#the-publish-process).

## Showing a picture

1. In any script, click **+ Add script**.
2. Select the **Output** category, and then **Show a picture**.
3. Select or upload the file.

```quest
picture ("gravestone.png")
msg ("A large white room, empty but for a single gravestone.")
```

The picture shows in the game text at that point, on its own line. It scrolls away with all the other text. If you clear the screen, the picture goes too.

The filename is an expression, so it does not have to be fixed:

```quest
picture (game.pov.parent.name + ".png")
```

If the file is not in the game, the player shows a broken-image icon, not an error. So if nothing shows, check the spelling.

## A picture in a description

To put a picture in some text, not on its own line, use the [text processor](/howto/text/text-processor) directive `{img:...}`. It works everywhere that Quest Viva prints text, such as a room description, an object description or a message:

```
A rusty iron torch, still smoking. {img:torch.png}
```

This is usually the easiest way to give an object a picture. Select the object, open its _Setup_ tab, and add the directive to **"Look at" object description**.

## The picture frame

If you must write a script for each room's picture, it soon becomes boring. Also, you probably do not want the picture to scroll away while the player reads. The picture frame is a fixed area above the text. The text scrolls below it, and the picture changes as the player moves.

1. Select the **game** object, and open the _Interface_ tab.
2. Select **Show a picture frame above the text**.

Each room then has a **Room picture** box at the top of its _Room_ tab. Select or upload a picture there. The picture shows in the frame while the player is in that room.

**Empty the picture frame in rooms without a picture** is also selected by default. So when the player goes into a room with no picture, the frame becomes empty. If you clear this option, the last picture stays until a different room replaces it. This is good for a game where one picture is for a full region, not for one room.

When you turn on the frame, there are also two more script commands in the **Output** category. They change the picture while the player is in a room:

```quest
SetFramePicture ("storm.png")
ClearFramePicture
```

When the player goes to a different room, the room's own picture replaces the result of these commands.

Quest Viva changes the size of the frame to fit. It is never wider than the text, and never more than half the height of the player's window. So Quest Viva makes a tall picture smaller, and it does not push the text off the screen. A picture in the text goes when you clear the screen, but the frame does not.

## Size, position and phone screens

A picture in the text is never wider than the text column, on a phone and on a desktop. So Quest Viva makes a picture that is too large smaller, and the page does not scroll sideways. But there is no limit on height. So a very tall picture pushes the text a long way down. Crop the picture, or use the picture frame.

For more control, write the `<img>` tag yourself and print it with `msg`. For example, you can make text go around the picture, put it in the middle, or make it smaller. Use `GetFileURL` to change the filename into an address. This address works online, offline and in the desktop app:

```quest
msg ("<img src='" + GetFileURL("gravestone.png") + "' style='float:left; padding-right:15px;' />")
msg ("A large white room, empty but for a single gravestone. Yours, if the inscription is to be believed.")
```

`style` takes [CSS](https://developer.mozilla.org/en-US/docs/Web/CSS), as a list of `name: value;` pairs. These are useful here:

| To | Use |
|---|---|
| Flow text around the picture | `float:left;` or `float:right;` |
| Leave a gap beside it | `padding-right:15px;` |
| Centre it | `display:block; margin-left:auto; margin-right:auto;` |
| Make it smaller | `width:200px;` - set only one of width and height and the other follows |
| Fade it | `opacity:0.5;` |

If you use single quotes in the tag, you do not have to escape double quotes everywhere in the string.

## A picture the player can open

To keep a big picture hidden until the player wants it, put it in a popup. The `{popup:...}` directive shows a link. When the player clicks the link, the picture shows. When they click again, it goes away:

```
The map is pinned above the desk. {popup:Study the map:{img:map.png}}
```

## Changing a picture during the game

Give a picture an `id` when you print it. Then a later script can change it to a different file. The picture changes where it is, and Quest Viva does not add a new picture lower down:

```quest
msg ("<img id='portrait' src='" + GetFileURL("knight-well.png") + "' />")
```

```quest
JS.eval ("document.getElementById('portrait').src = '" + GetFileURL("knight-wounded.png") + "';")
```

You can use this to show a character's mood as it changes, a door that opens, or a dial that moves. And the screen does not fill with pictures. For more about what JavaScript can do, see [Calling the game from JavaScript](/customise/javascript).

### Drawing a picture in code

You do not always need a file. An `<svg>` element is a picture that is described in text, and the browser draws it. So a script can make one from the state of the game. For example, a health bar:

```quest
width = 200 * game.pov.health / 100
s = "<svg width=\"200\" height=\"16\" role=\"img\" aria-label=\"Health " + game.pov.health + " per cent\">"
s = s + "<rect width=\"200\" height=\"16\" fill=\"#333\" />"
s = s + "<rect width=\"" + width + "\" height=\"16\" fill=\"crimson\" />"
s = s + "</svg>"
msg (s)
```

You can use the same method to draw a thermometer, or a floor plan that fills in as the player explores. [MDN's SVG tutorial](https://developer.mozilla.org/en-US/docs/Web/SVG/Tutorials/SVG_from_scratch) shows the shapes that you can use. Give every picture that you make an `aria-label` that says what it shows. Then a player who uses a screen reader knows what is there.

For a map of the rooms, you do not need any of this. See [Showing a map](/howto/rooms/map).

## Hosting pictures elsewhere

If your pictures make the game more than the upload limit, you can keep them on a website. Then use their full address, and do not use `GetFileURL`:

```quest
msg ("<img src='https://example.com/images/gravestone.png' />")
```

But if that site goes away or changes the address, the game breaks. Also, it does not work offline or in the desktop app. It is better to [host the game yourself](/publishing/hosting), which has no size limit, and keep the pictures in it.

## See also

- [Sound and video](/howto/media/sound-and-video)
- [The text processor](/howto/text/text-processor) - `{img:}`, `{popup:}` and the rest
- [Showing a map](/howto/rooms/map)
- [Changing the look of your game](/customise/look-and-feel) - themes, colours and the margin image
