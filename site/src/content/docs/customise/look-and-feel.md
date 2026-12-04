---
title: Look and feel
description: Choose a theme, fonts and colours, and set up the panes, command bar and room descriptions from the game object's Appearance, Interface and Room Descriptions tabs
---

Three tabs on the "game" element control how your game looks and how it describes rooms:

| You want to change | Tab |
|---|---|
| How it looks: the theme, fonts and colours, and the look of the location bar, command bar and verb menus | [Appearance](#the-appearance-tab) |
| What is on screen and how it behaves: the location bar, border, command bar, picture frame, panes, map, links, menus and game text | [Interface](#the-interface-tab) |
| What the player sees on entering a room or typing `LOOK` | [Room Descriptions](#the-room-descriptions-tab) |

Everything here can be changed without code. Each option is also an attribute of `game`, so a script can change it during play too, as described [at the end](#changing-the-look-during-the-game). For anything these tabs cannot do, see [Styling the player](/customise/css).

A gamebook has one of these tabs, Appearance, with the theme, fonts and colours described here, and its layout: see [Publishing your gamebook](/tutorial/gamebook/publishing/#the-look-of-it).

A tip before you start: text adventures involve a lot of reading. Whatever you choose, check that the text is easy to read, including on a phone.

## The Appearance tab

### Theme

The **Theme** is the quickest way to change the look of your game. The editor shows each theme as a small page in its own colours and font. A theme with light and dark mode colours shows as a page split in two. When you choose a theme, it sets a group of the options below at one time:

| Theme | What it does |
|---|---|
| Standard | The default: Georgia text in the default light or dark mode colours, whichever the player has chosen, with panes on the right. |
| Parchment | Dark brown text on cream, with rust links, in the Literata font. In dark mode, cream text on deep brown. |
| Noir | Near-black text on off-white, with deep red links, in the Courier Prime font. In dark mode, off-white on near-black. |
| Storybook | Plum text on a soft peach page, with coral links, in the Nunito font, slightly larger. In dark mode, pale pink on deep plum. |
| Novella | A narrow 650-pixel column of text with extra space at the top, like a page of a book. For more of a book's feel, turn off the panes, the location bar's room name and the border on the Interface tab. |
| Typewriter | Novella's layout, in the Special Elite font. |
| Midnight | Soft white text on deep navy, with amber links and a plain command bar, in dark mode or not. |
| Terminal | Green text on black in the VT323 font, with a plain command bar and a `>` prompt, in dark mode or not. |

Here is the same game in each theme:

![The same game in each of the eight themes: Standard, Parchment, Noir, Storybook, Novella, Typewriter, Midnight and Terminal](/images/themes.png)

The themes' fonts are built into Quest Viva. So they look the same on every device, online or offline, and you can choose them for any game (see [Text](#text)).

Parchment, Noir and Storybook have colours for both light and dark mode, so players can switch between them (see [Light and dark](#light-and-dark)). Standard, Novella and Typewriter use the default light or dark mode colours. Midnight and Terminal look the same in either.

The editor does not offer two older themes now. Retro was white text on black in the chunky Press Start 2P font, and Terminal replaces it. Hot Dog Stand was yellow Comic Sans on red. A game that already uses one keeps it, and you can still see and change it.

A theme is only the look: the fonts, colours, width and spacing on this tab. You choose what is on screen, such as the panes, the location bar and the border, on the Interface tab. A theme does not change those. A theme only gives starting values. Anything that you change on this tab after that is used. For example, you can choose Terminal and then change the page colour.

When you choose a different theme, it clears the look that you set yourself, so that the new theme shows correctly. This includes the fonts and colours on this tab, the command bar and verb menu styles, and other theme options, such as the width. It keeps your background and location bar images, your stylesheet and link underlining. The editor tells you which options it cleared. **Undo** brings back the old theme with your settings.

To go back to the theme's own look without choosing a different one, click **Reset** beside the **Theme** dropdown. Hover over it to see which of your settings it clears. It is greyed out when there is nothing to reset.

Themes are for the new interface. If **Use the classic interface** is ticked, only some of a theme shows, such as its text font and colours. The editor tells you this under the **Theme** dropdown.

### Text

- **Text font** - the font of the game's text. Click it for a list of fonts, each shown in its own font:
  - **This game's fonts** - fonts you have added with **Fonts...** (see below). **Add fonts...**, at the end of them, opens **Fonts...** from the list.
  - **Built into Quest Viva** - Literata, Nunito, Courier Prime, Special Elite and VT323, the themes' fonts. They come with the player, so every player sees them.
  - **On most computers** - fonts such as Georgia and Verdana, which most players' devices have. Each comes with fallbacks for devices that do not.
  - **Custom...** - type a list of fonts yourself, as CSS's `font-family` gives them, such as `'Book Antiqua', Palatino, serif`.
- **Font size** - beside the font, in points. The default is 12.
- **Interface font** - the font of the location bar, panes, menus and buttons, from the same list. Beside it, the **Font size** of the location bar and panes, in points. Leave it empty for the default. The list starts with two more choices:
  - **System font** - the default. This is the font that the player's device uses for its own menus and buttons. It is also in the list for the **Text font**, so the text can match the panes.
  - **Same as text font** - one font for everything. The interface font changes when the text font changes. In the game file, this is `text`.
- **Verb menu font** - when objects are links, the player clicks an object to open a menu of verbs. This is the font of that menu, from the same list. Beside it is the menu's **Font size**, in points. For the interface font at the game's text size, leave them as **Same as interface font** and empty. With the classic interface, this is **Arial** at 9 points. On a phone, the menu's text is made larger if necessary, so that it is easy to tap.
- **Fonts...** - add any of the fonts on [Fontsource](https://fontsource.org), which has all of Google Fonts and other open source fonts. It suggests some good fonts for games, and searches more than 2,000 others, each shown in its own font. Choose one to see a sample, and to choose which letters to include. Latin and Latin Extended are chosen for you, which is enough for English and most European languages. Then click **Add to game**. To make it the game's font immediately, tick **Use it for the game's text**.

  To use your own font, even offline, click **Add from font files...** and choose its files. They can be `.ttf`, `.otf`, `.woff` or `.woff2`, one for each weight and style, such as `Grimoire-Regular.ttf` and `Grimoire-Bold.ttf`. Quest Viva reads the font's name and each file's weight and style from the files. You can change them before you click **Add to game**. Also choose its **Kind**, which sets the fonts that the player uses while the font loads. Check the font's licence first, because each person who plays your game gets a copy of it.

### The game's own fonts

Quest Viva copies a font that you add into your game's folder as one file, such as `lora.font.css`. The file has the font's regular and bold weights, in normal and italic, and its licence. A font from your own files has the files that you chose, and no licence.

Only adding a font from Fontsource needs the internet. After that, it is part of your game, like a picture. The Preview works offline, publishing includes it, and your published game never asks Google, or any other site, for anything. The fonts on Fontsource are free to use in a game. Their licences say that the licence must stay with the font, and it does, inside the file.

The game loads the fonts listed in its `fontfiles` attribute, which **Fonts...** looks after for you. To remove a font, click **Remove** beside it in **Fonts...**. This deletes its file. A font setting that used it then uses the next fonts in its list.

A game's own fonts can be used anywhere CSS can: in your [stylesheet](/customise/css), or with `SetFontName` during the game (see [Changing the look during the game](#changing-the-look-during-the-game)).

### Web fonts from older games

Before **Fonts...**, a game could name a **Web font** from Google Fonts. When the game started, the player's browser downloaded it from Google, if it was online. A game that has one still works the same. The Appearance tab shows it with two buttons:

- **Copy into game** - adds the same font from Fontsource to the game, as **Fonts...** does, and puts it at the front of the **Text font**. This needs the internet.
- **Stop using it** - goes back to the game's **Text font**.

In each colour box on these tabs, type any HTML colour, such as `DarkOrange` or `#336699`. Or click the palette button beside the box to choose one. As you type, the box suggests matching colour names, and the ▾ button lists them all. To clear a colour, empty the box or click its ×. When you clear them, the text, link and page colours go back to the theme's colours. For the Standard theme, this is **Default**, so the game follows the player's light or dark mode.

### Colours

The page is the column the text appears in, and the margins are either side of it. On a phone, the page fills the screen and the margins disappear.

At the top of **Colours**, a preview shows some sample text in the game's font and colours. It also shows the location bar and command bar when they are turned on. When objects are links, a verb menu is open under one of them, in the verb menu font. Click the other link to see its menu.

The preview shows the game in light mode and dark mode side by side. If the game looks the same in both, it shows it once, with the reason below it. The classic interface has no preview.

The page, text, link, accent, margin and border colours are in a table with a **Light** column and a **Dark** column. For the Dark column, see [Light and dark](#light-and-dark):

- **Page colour** - the background of the page.
- **Text colour** - the colour of the game's text. Leave it empty to follow the player's light or dark mode.
- **Link colour** - how links look, when objects and exits are links (on the Interface tab). An object can have its own link colour on its [Object tab](/customise/object-verbs#the-object-tab).
- **Accent colour** - the game's one highlight colour, for links, the compass and the command prompt. Leave it empty to use the link colour if you have changed the colours, or the default if you have not.

Below the table:

- **Underline links** - whether links are underlined.
- **Margin image** - a picture to fill the margins instead of their colour.
- **Margin colour** - the colour either side of the page.
- **Border colour** - the colour of the border either side of the page, when it is shown (on the Interface tab).

#### Light and dark

A new game leaves **Text colour**, **Link colour** and **Page colour** empty, so it follows the player's light or dark mode. If the player's device is in light mode, the game has dark text on a light page. In dark mode, it has light text on a dark page. An **Accent colour** alone does not change this. In dark mode, the accent is made lighter so that it is easy to read.

Setting the text, link or page colour gives the game its own colours instead, which stay the same in dark mode. Any of the three you leave empty is then black text, blue links or a white page. That way, your colours are never mixed with the player's dark ones.

To give players in dark mode your own colours too, set a page colour in the **Dark** column. Then the dark text, link and accent colours show beside the light ones. If you leave one of them empty, it is the default dark mode colour. With a dark mode page colour, the game shows your light colours in light mode and your dark colours in dark mode.

![The Parchment theme, which has colours for both modes: dark brown text on cream in light mode, and cream text on deep brown in dark mode](/images/theme-light-dark.png)

While a game follows light and dark mode, players get a light or dark button at the top of the game. This is true with the player's colours or with your own dark mode colours. With the button, they can choose **Light** or **Dark**, whatever their device's setting. Or they can go back to **Match my device**. The browser keeps their choice for each game that they play in it.

Some colours keep the game in its light colours, with no button, until you also give them a dark version in the **Dark** column. These are a **Margin colour**, and the location bar's or pane headings' **Background colour** or **Text colour**. This is because your light colour possibly does not suit the player's dark text. A border colour without a dark version is the same in both modes.

A colour blend has no dark version, so it keeps the game light. A script that changes the page colour with `SetBackgroundColour` also keeps the game light. The preview at the top of **Colours** tells you which colour keeps the game light.

With the [classic interface](/customise/classic/), **Colour scheme for panes** picks the panes' colours: Classic (light blue, the default), Midnight, Nature, Vanilla, Black, Blood, Tranquil or Parchment. Otherwise the panes follow the game's own colours.

### Location bar

When the location bar is shown (on the Interface tab), give it your own **Background colour**, **Text colour**, **Border colour** and **Background image**. Without them, it follows the game's colours. Like the game's colours, its colours are in a table with a **Light** and a **Dark** column, for players in dark mode (see [Light and dark](#light-and-dark)).

With the classic interface, these appear once you untick **Classic location style**, which is the classic interface's blue bar.

### Pane headings

When the panes are shown (on the Interface tab), each pane's heading, such as "Inventory", sits on a light tint of the accent colour. Give the headings your own **Background colour** and **Text colour** instead, with a **Light** and a **Dark** column like the location bar's.

With the classic interface, **Colour scheme for panes** colours the headings instead.

### Command bar

When the command bar shows (on the Interface tab), **Plain command bar with a prompt** removes the box or line that the player types into. It shows a **Prompt** in front of what they type. The default is `>`. Any character works, such as `▶`, but check that it is in the fonts that your players have.

### Advanced

These are under **Advanced** at the bottom of the tab.

- **Set a custom display width** - the width of the column of text, in pixels. On a phone, the text fills the screen whatever this is. (With the classic interface, it is the width of the whole game. The panes move into the ☰ drawer when the window is narrower than this. So a very wide setting also puts laptops into the phone layout.)
- **Set custom padding** - the space around the text, in pixels: **Top**, **Bottom**, **Left** and **Right**.
- **Stylesheet** - your own CSS, for anything these options cannot do. See [Styling the player](/customise/css).

### Options from older versions

The editor does not offer some options from older versions of Quest now. These are page opacity, a colour blend in the margins, a shadow around the command bar, and the verb menu's colours. A game that already uses one still shows it, with a **Remove** button, and it still works. The stylesheet can do the same for a new game.

## The Interface tab

At the top of the tab, a small preview of the player shows on a wide screen and on a phone, in the game's colours. It shows the parts that you turn on below, such as the location bar, picture frame, map, command bar and panes. Each part is where the layout puts it, and the panes are in their order. Hover over a part to see its name. The classic interface has no preview.

### On screen

- **Show location bar** - the bar across the top of the screen, with the current room's name. It also holds the Save / Load button and, on a phone, the ☰ button, so it stays on screen even if you hide the room name.
- **Show border** - a thin line either side of the page. Its colour is on the Appearance tab.
- **Show command bar** - on by default. Without it, the player can only play by clicking links and panes. See [The player interface](/customise/player-interface) before turning it off. **Hint shown in the empty command bar** is a placeholder, such as "What now?".
- **Show a picture frame above the text** - a fixed area for a picture, which can change from room to room. **Empty the picture frame in rooms without a picture** clears it in rooms without one; otherwise the last picture stays. See [The picture frame](/howto/media/pictures#the-picture-frame).

### Game panes

**Show panes (inventory, places and objects, compass)** is on by default. **Where the panes go** puts them beside the game, in a sheet opened from beside the command bar, or nowhere. Beside the game, they are in a drawer on a phone. **On a phone** can choose differently for a narrow screen.

With panes on, you can also:

- **Panes** - the panes in order. Tick a pane to show it, or untick it to hide it. To move a pane, drag it by its handle, or use its arrow buttons. The Status pane shows only when there are [status attributes](/reference/attributes/status) to show. The command pane and custom status pane, which you fill from a script, start unticked. See [Panes](/customise/panes).

  When **Map position** puts the map in the panes, the map is also in the list, so you can move it between them. But it has no checkbox. To turn it off or put it above the game, use the [Map](#map) section.

### Map

**Show a map that draws itself as the player explores** adds the map. **Scale (pixels per grid square)**, **Height (pixels)**, **Exit width** and **Exit colour** control how it looks. **Map can be dragged and zoomed** lets the player move it. When the panes are turned on, **Map position** puts it above the game or in the panes. **Respond to clicks on the map**, under Advanced, lets your game do something when the player clicks it. See [Showing a map](/howto/rooms/map).

Scripts can also draw on the map, with the commands in the Drawing category of Add script. See [Drawing on the map](/howto/rooms/map#drawing-on-the-map).

### Links and menus

- **Make objects and exits in the text into links** - on by default. Clicking an object shows a menu of its [display verbs](/customise/object-verbs), and clicking an exit goes that way. Untick it for plain text. Links you write yourself with `{command:...}`, `{exit:...}` and `{page:...}` still work - see [Links](/howto/text/text-processor#links).
- **Deactivate a command link once it's been clicked** - each `{command:...}` link stops working after one use.
- **Keep a menu in the text after a choice is made** and **Print the chosen menu option** - these apply to each choice with numbered links. These are menus and yes/no questions from your scripts (see [Asking the player](/howto/scripting/asking-the-player)). They are also the "Which do you mean?" menu when a command matches more than one object. A kept menu stays in the text, but the player cannot click its options again. The game prints the chosen option as `>> ` and the option's text.

  In a game saved with Quest Viva 6.1 or earlier, the `ShowMenu()` and `Ask()` functions ignore these options. So do the older `show menu` and `ask` script commands. They always remove their options. `ShowMenu()` and `show menu` always print `- ` and the choice, and `Ask()` and `ask` never print it. When you save the game in the current editor, they follow these options too.

### Game text

- **Scroll to new text as it appears** - on by default.
- **A click anywhere continues after a wait** - not just the Continue button.
- **Fade the text from earlier turns** - so the latest turn stands out.

### Advanced

**Use the classic interface** keeps the interface from older versions of Quest, for a game whose own JavaScript changes it. The options on these two tabs that only one interface uses are shown only for that one. See [The classic interface](/customise/classic/) for what it does differently, and [Moving to the new interface](/customise/moving-from-classic) for a game that changes it.

## The Room Descriptions tab

These options control what happens when the player enters a room or types `LOOK`. The preview at the top shows what the player sees on going into a room after a turn, and changes as you change the options. A blank line in it is drawn as a faint dashed line.

### When entering a room

- **Show room description when entering a room** - untick it and the player only sees the description when they type `LOOK`.
- **Put an extra newline when entering a room** - a blank line before the new room's description.
- **Clear screen when entering a room** - start each room on a clean screen. If the exit has a message, it is printed after the clear so the player still sees it.

### Commands and menus

- **Display commands entered by the player** - repeat each command in the text, like `> take lamp`, including commands the player runs by clicking. With **Display hyperlinks in commands** too, the object's name in a repeated command is itself a link.
- **Put an extra newline before each turn** - a blank line before each command's output.
- **Automatically generate object display verbs list** - adds verbs from each object's _Verbs_ tab to its menus. See [Object verbs](/customise/object-verbs#verbs-added-automatically).

### Room description layout

**Automatically generate room descriptions** is on by default. The game builds each description from the room's name, the objects in it, its exits and the description you wrote. Untick it to show only your own description, and list the objects and exits yourself.

With automatic descriptions on, **Lines of the room description** lists the four lines in the order that the game prints them. At first, this is **Room name**, **Objects list**, **Exits list** and **Description**. To move a line, drag it by its handle, or use its arrow buttons, or Alt+↑ and Alt+↓ on its checkbox. To leave a line out, untick it. A line's blank line button, beside its arrows, puts a blank line after it. The list then shows a gap below the line.

- **Use "You are in" prefix (turn off to display room name in bold instead)** - "You are in a kitchen." or just **Kitchen** as a heading. Each room can change the prefix with **Description prefix** on its _Room_ tab.

## Changing the look during the game

The game reads most of these options when it starts. To change what is on screen and how it behaves during play, use the script commands in the Interface category. For example, they can hide the panes, turn off scrolling or add a pane. See [Changing the interface during play](/customise/interface-scripts). Some functions change the look:

| To change | Use |
|---|---|
| The text font | `SetFontName("'Courier New', Courier, monospace")` |
| Text size | `SetFontSize(14)` |
| Text colour | `SetForegroundColour("DarkRed")` |
| Page colour | `SetBackgroundColour("Ivory")` |
| Margin image | `SetBackgroundImage("clouds.png")` |

The font, size and colour apply to text printed after the change, so you can switch fonts for one message and back again:

```quest
SetFontName ("'Special Elite', 'Courier New', monospace")
msg ("A message scrawled on the wall reads: KEEP OUT.")
SetFontName ("Georgia, serif")
msg ("You decide to keep out.")
```

`SetFontName` can use any font in the **Text font** list: the game's own fonts, Quest Viva's built-in fonts, or the ones most computers have. To use a font of your own, add it with **Fonts...** first.

`SetWebFontName` loads a font from Google Fonts while the game runs. It still works in games that use it, but the editor does not offer it now. A font added with **Fonts...** works offline and does not ask Google for anything.

For all the functions, see [User interface functions](/reference/functions/user-interface).
