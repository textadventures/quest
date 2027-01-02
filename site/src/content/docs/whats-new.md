---
title: What's new in Quest Viva
description: What has changed in each Quest Viva release, and for Quest 5 users moving to Quest Viva
sidebar:
  order: 4
  label: What's new
---

This page summarises what has changed in each Quest Viva release. If you're coming from Quest 5, start with [Quest Viva 6.0](#quest-viva-60), which covers everything that changed since then. If you're new to Quest Viva, you don't need any of this - start with the [Introduction](/intro) instead.

## Quest Viva 6.3

### Giving only what you're carrying

The player can now only give something to a character if they're carrying it. Before, `GIVE FLOWERS TO SUSAN` worked even if the flowers were still on the ground. Now the player gets "You are not carrying them.", just as they do with DROP and PUT. If your game relies on giving things that the player isn't carrying, check those parts before you publish it again. Games you've already published don't change. See [USE and GIVE](/howto/commands/two-objects#use-and-give).

## Quest Viva 6.2

### A map of your rooms in the editor

The editor can now show a map of all your rooms as you write, laid out from their exits just as the player's map would be, whether or not you've turned the map on for players. Click the map button in the toolbar. Clicking a room on the map selects it, and selecting a room in the tree shows it on the map. The map also points out exits that disagree with the layout and rooms drawn on top of each other, so you can fix them without playing the game to find them. An exit and the exit back that don't match can be put right with one click, and changing an exit's length on its _Map_ tab now changes the exit back to match. You can add rooms and exits on the map too: select a room and click a **+** beside it, or drag one onto another room to connect them. The map can go above the properties' tabs instead of beside them, which suits long, flat maps, and it shows what's in each room, so you can see at a glance where things are. A new game opens with the map showing, and each game remembers whether you left it open. An eye at the top of the map shows whether players see a map, and turns it on for them with one click. See [Seeing the map in the editor](/howto/rooms/map#seeing-the-map-in-the-editor) and [Adding rooms and exits on the map](/howto/rooms/map#adding-rooms-and-exits-on-the-map).

Deleting an exit from the tree now offers to delete the exit back too, as the room's _Exits_ tab already did. And when you create an exit on the _Exits_ tab, it can lead to a new room, made there and then with the exit back. See [Exits](/howto/rooms/exits).

### The Preview beside the editor

Preview now plays your game in a pane beside the properties, in the editor and the desktop app, so you can change something and try it straight away without switching tabs. Restart in the Preview always picks up your latest changes. If you'd rather play in a tab of your own, it's in the menu beside the Preview button.

**Replay to here** saves playing the same moves again after every fix. It starts the game again with your changes and plays back everything you did, with the same random numbers, then points out the first turn whose output changed. To keep what you played, click **Save as walkthrough**, and it becomes a walkthrough that plays the same way, timers included. And after a walkthrough's **Play**, **Replay to here** plays the walkthrough again and then what you played after it, so a walkthrough can take you quickly to the part of the game you're working on. See [Testing in the Preview](/howto/testing/preview).

Walkthroughs can now remember what the game printed. Click **Accept new output** after a walkthrough's **Play**, and each later **Play** points out the first step whose output changed, so you catch changes you didn't mean without writing an assertion for each one. `qv walkthrough` checks the output too, and `qv walkthrough --accept` keeps the new output. See [Checking the output](/howto/testing/walkthroughs#checking-the-output).

To try something different partway through a walkthrough, click **Branch from here** on one of its steps. The steps after it move into a sub-walkthrough, and you get a new, empty branch to record into. Your walkthroughs become a tree of the ways through your game. See [Branching from a step](/howto/testing/walkthroughs#branching-from-a-step).

The Debugger now opens below the editor, across the whole window, instead of over the game in the Preview. It still updates after every turn, and its "Show in editor" button takes you from an object in the running game to the same object in the editor. See [Debugging your game](/howto/testing/debugging).

### Finding where an error happened

When a script goes wrong in the Preview, the error now says where it happened: the element and attribute that the script is in, and the statement that failed. If another of your scripts called it, the error names that one too. Click **Show in editor** to go straight to the script. The Debugger also has a new _Errors_ tab, which lists the errors since the game started. In a published game, players still only see the error itself. See [Reading error messages](/howto/testing/debugging#reading-error-messages) and [Listing errors](/howto/testing/debugging#listing-errors).

### Knowing whether a draft is backed up

If your game is a local draft in the browser, the toolbar now shows **Not backed up** when you have changes that aren't in a backup. Click it to download one. The _Create_ tab shows when each draft was last backed up, and each backup has the date and time in its name, so you can tell which is the newest. The editor can also warn you when you close a game that isn't backed up. See [Local drafts in the browser](/howto/testing/backups#local-drafts-in-the-browser).

### Drawing on the map by room

Drawing on the map no longer means working out where rooms are from their sizes and exit lengths. Hover over a room on the editor's map to see where it is, in grid squares. In a script, `Grid_GetRoomX`, `Grid_GetRoomY`, `Grid_GetRoomCentreX` and `Grid_GetRoomCentreY` give a room's position, even for a room the player hasn't reached yet, and the new **Draw arrow between rooms** command draws an arrow from one room to another. See [Where a room is](/howto/rooms/map#where-a-room-is).

Lines and grid lines can now be drawn with an ID, so a script can take away one drawing with the new **Remove drawing** command without clearing the rest. See [The custom drawing layer](/howto/rooms/map#the-custom-drawing-layer).

### Pictures on the map

The map can now look like a map of your own. Choose a **Background picture** to show under the rooms, such as a drawing of the whole area, and a **Picture for the player** to show in place of the dot. With a picture for each room too, you can make a map that's all pictures. You can also set the zoom that the map starts at. The settings are below the map's checkbox on the game's _Interface_ tab, and scripts can change the pictures during the game. See [A background picture](/howto/rooms/map#a-background-picture) and [A picture for the player](/howto/rooms/map#a-picture-for-the-player).

### New gamebooks: try Squiffy

For a new choice-based story, Quest Viva now points you to [Squiffy](https://squiffystory.com/), our tool for that kind of story, which maps your story as you write and spots dead ends and broken links. Choosing Gamebook in the New game dialog shows a note recommending it, and opening a gamebook in the editor shows a note, once, that Squiffy can [convert it](https://squiffystory.com/converting-from-quest/).

Gamebook mode still works, and gamebooks keep playing and can still be edited and published, but it won't get new features. See [Creating a gamebook](/tutorial/gamebook/).

### Putting the panes and the room description in order

The panes on the game's _Interface_ tab and the lines of the automatic room description on the _Room Descriptions_ tab are now each a list that you drag into order. You can also move an item with its arrow buttons, or with Alt+↑ and Alt+↓. Untick an item to hide it.

The list of panes replaces the separate options for hiding the compass, inventory and places and objects, showing the command pane and custom status pane, and putting status and compass above the inventory. It can put the panes in any order, and it can hide the Status pane too. The list of lines replaces typing a number from 0 to 4 for each line of the room description.

Each line of the room description also has a button that puts a blank line after it, in place of the four "Put a newline after..." options. A preview at the top of the _Room Descriptions_ tab shows what the player sees on going into a room, so you can see what each option does as you change it.

Games you've already made keep their panes and room descriptions exactly as they were. See [Panes](/customise/panes#the-standard-panes) and [Room description layout](/customise/look-and-feel#room-description-layout).

### A pane that lists objects

A pane of your own can now list objects as the Inventory pane does, each with its verb buttons, such as what's in the player's hold-all. Use the new "Add a pane that lists objects" script command, or `AddObjectPane`, and give it a function that returns the objects. The pane keeps up by itself after every turn and timer, in both the current and classic interfaces. This replaces libraries such as InvPane2, which stopped working in the new interface. See [A hold-all with its own pane](/howto/objects/holdall-pane).

### Putting objects in order

You can now choose the order of the objects in the Inventory and Places and Objects panes, the "inventory" command and the list of objects in a room. **Order of objects** on the game's _Interface_ tab sorts them alphabetically, or by a number that you give the objects you care about, such as a wallet that should stay at the top of the inventory. By default, objects stay in the order they arrived in, as before. And a worn garment now stays in its place in the inventory, instead of moving to the end when it's put on at the start of the game. See [Lists of objects](/customise/look-and-feel#lists-of-objects).

### Playing with a game controller

Players can now play any game with a game controller, in the browser, the desktop app and in both the current and classic interfaces. The d-pad moves in all eight compass directions, the shoulder buttons move between links, menu choices and buttons, and other buttons look, check the inventory, wait and read the last output again. It's made with screen reader users in mind: the screen reader reads out each link or choice as the controller reaches it. The Start button opens a menu with the saved games and a guide to the buttons, named as the player's own controller names them. Games don't need changing. See [Playing with a game controller](/customise/game-controllers).

### Command buttons beside the exits on a phone

On a phone, the [command pane](/customise/panes#the-command-pane)'s commands can now sit beside the exits in the strip under the text, so the player can tap INVENTORY or LOOK without opening the panes. Tick the new checkbox under the **Panes** list on the _Interface_ tab, or use `SetCommandsInExitStrip`. See [Command buttons on a phone](/customise/panes#command-buttons-on-a-phone).

### Score and turns in the location bar

Status attributes you keep in view, such as the score or the turn count, now live in the location bar at every screen size, beside the room name on a wide screen, and no longer only on a phone. They show even with no panes, so you can put the score at the top of the game without any JavaScript. They leave the Status pane, which lists the rest, so nothing is shown twice. The setting is now called **Status attributes to keep in view in the location bar**, on the game's _Attributes_ tab. A game that already keeps attributes in view shows them in the location bar on a wide screen from now on, instead of in the Status pane. See [Status attributes as bars](/customise/panes#status-attributes-as-bars).

### The score out of a total

If your game has a fixed number of points, type it in the new "Maximum score" box under "Score" on the game's _Features_ tab. The status then shows the score out of it, such as "Score: 5/10". A script can change the total with `game.maxscore`. See [Showing the maximum score](/howto/score/score-health-money#showing-the-maximum-score).

### Colours for the pane headings

The headings of the panes, such as Inventory and Compass, now have a tinted background in the game's accent colour. To choose your own colours, use the **Pane headings** settings on the game's _Appearance_ tab. See [Pane headings](/customise/look-and-feel#pane-headings).

### Start a conversation without a script

A character's _Setup_ tab now has a "Conversation" section, where you choose the page that a conversation with them starts at. `SPEAK TO` and `TALK TO` then start the conversation, so you no longer need a "speak to" verb that runs `ShowPage`. Two checkboxes set whether the player must choose an option and whether turn scripts run after each choice. A character's own "speak to" verb still takes priority, so games you've already made are unchanged. See [Dialogue trees with Pages](/howto/characters/talking#dialogue-trees-with-pages).

### Before command scripts

An object, a room, the player or the game can now have a "Before command" script, which runs before any command that involves it and can stop the command. A troll can react the same way to HIT, KILL, PUSH and THROW, or a photo can refuse to be taken without a verb for every command. With TAKE ALL, an object that refuses is skipped and everything else is taken. Turn it on with "Before command" on the game's _Features_ tab. See [Before command scripts](/howto/commands/before-command).

### Start a new library in the editor

**Add Library** can now create a new, empty library as well as upload an existing one, so you no longer need a separate text editor to start one. See [Using and creating libraries](/customise/libraries#how-to-add-a-library-to-your-game).

### Asking for help with a script

To ask about a script on the forum, click the new ⋯ button below it and choose **Copy for forum**. It copies the script as a code block, with a line saying where it is in your game and which version of Quest Viva you use, ready to paste into a post. To share only some commands, tick them and use **Copy for forum** in the selection's menu. See [Sharing a script on the forum](/howto/scripting/writing-code#sharing-a-script-on-the-forum).

### Stop the player leaving

The script editor's _Player_ category has two new commands: **Prevent player leaving**, which makes every exit show your message instead of moving the player, and **Allow player to leave**, which lets them move again. Leave the message empty to use the default one. See [Stopping the player leaving](/howto/rooms/doors#stopping-the-player-leaving).

### Stop the player saving

Two more commands in the _Player_ category, **Prevent saving** and **Allow saving**, let you refuse saves for a while, for example in a dungeon. Typing SAVE shows your message instead, and so does the Save button, which still lets the player load a save or start again. Before, a game could change its SAVE command, but the Save button saved anyway. See [Stopping the player saving](/howto/player/saving).

### Cancelling a timeout

A timeout that you've given a name, with "Run script after a number of turns (with name)" or "Run script after a number of seconds (with name)", can now be cancelled with the new `CancelTurnTimeout` and `CancelTimeout` functions, in the Turn Scripts and Timers categories. Previously you had to destroy it.

Setting up a timeout with the same name again, while it's still waiting, now replaces it and starts the count again, instead of stopping with an error. That also means a timeout can set itself up again by name, to repeat. See [Time, turns and timers](/howto/time/time-turns-and-timers#cancelling-it).

### What the player did this turn

A turn script can now check which command the player just typed with the new `IsCurrentCommand` function, such as `IsCurrentCommand(Listen)`. A dark room's background noise can then stay quiet after LISTEN, without the command setting a flag and a second turn script clearing it again. The [Cloak of Darkness tutorial](/tutorial/cloak-of-darkness) now does it this way. See [What the player did this turn](/howto/time/time-turns-and-timers#what-the-player-did-this-turn).

### Every menu follows the game's menu options

The game's **Keep a menu in the text after a choice is made** and **Print the chosen menu option** options, on the _Interface_ tab, now apply to the `ShowMenu()` and `Ask()` functions too, not just to the "Show a menu" and "Ask a question" script blocks. Previously the functions always removed the menu and `ShowMenu()` always printed the choice, as `- ` and the option, whatever the options were set to. Now a menu looks the same whichever way your script shows it. And when a menu's options come from a string dictionary or a list of objects, the printed choice is now the option the player saw, not the dictionary key or the object's name. See [Links and menus](/customise/look-and-feel#links-and-menus).

### Answering "Which do you mean?" with a word

When the parser asks which object the player means, they can now answer with any word that only one of the options has, including a word from its other names. If X RONNIE offers Ronnie Barker and Ronnie Corbett, `CORBETT` or `THE BARKER` picks one. If the answer fits more than one option, the menu stays open. Previously the player had to click, type the number or type the whole name, and anything else ran as a new command. See [Menus and pages](/customise/player-interface#menus-and-pages).

### Changing a command's pattern during play

Setting a command's `pattern` attribute in a script now changes what the command matches, from the next command the player types. Previously it changed the attribute but the parser went on matching the original pattern, with no error. The new value is a regular expression. See [How commands work](/howto/commands/how-commands-work).

### More from the qv command-line tool

- **Saving a game.** Type `save` in `qv play` to save the game to a file, and play that file to carry on. It also opens saves from the browser player.
- **Transcripts.** `transcript on` now records what you play in a text file.
- **Pictures.** A picture shows as a note such as `[Picture: map.png]`, or with its description if it has one.
- **Easier reading.** Long lines now wrap between words, and the screen clears when the game clears it.
- **Trying your game on a phone.** `qv preview --host` lets a phone or tablet on the same Wi-Fi network open the preview, and reloads it when you change the game.

See [The qv command-line tool](/howto/testing/command-line).

### Other editor improvements

- **Finding and replacing code.** The code editor has a new Find and Replace, which counts the matches, and a new Go to line.
- **Sorting attributes.** Click a column heading in the attributes table to sort by name, value or source.
- **Text processor buttons for verbs.** A verb's "Print a message" box now has the same toolbar as an object's description.
- **Examples from these docs.** Each example game in the docs has an **Open in editor** link, which opens a copy that you can change.

### Games saved in 6.2 are version 620

When you save a game in the 6.2 editor, it's marked as ASL version 620. That's how the player knows the menu options and command patterns above apply to the game, so games you've already published play exactly as they did. It also means Quest Viva 6.1 and earlier can't open or play the game any more. See [Game file versions](/reference/asl-versions).

## Quest Viva 6.1

### A new player interface

The biggest change in 6.1 is a new interface for playing games. The old one dates back to [Quest 5.3, in 2012](https://archive.textadventures.co.uk/blog/2012/12/03/quest-5-3-beta-is-now-available). Quest Viva 6.0 made it work well on phones, but it still looked very much of its time. The new one has a cleaner, more modern look, and gives you more control over the layout.

![A game in the new player interface](/images/player-interface-desktop.png)

Here's what's different:

- **Light and dark mode.** Games follow the light or dark setting on the player's device, and players can switch between the two with a button at the top of the game.
- **You choose where the panes go.** The inventory, compass and other panes can go beside the game, in a sheet that the player opens with a button next to the command bar, or you can turn them off. You can make a different choice for phones, where by default the panes go in a drawer.
- **A new map**, which can show room pictures, and can go either above the game or in the panes.

See [The player interface](/customise/player-interface).

New games use the new interface. Games made with older versions of Quest carry on using the old one, which is now called the [classic interface](/customise/classic/), so games you've already published play exactly as they always have. When you save an older game in the 6.1 editor, it switches to the new interface.

Most games will be fine with that. The exception is a game with its own JavaScript that changes the classic interface, for example using `JS.setCss` or jQuery, because that code won't work with the new one. When you open a game like that, the editor tells you, and offers to keep it on the classic interface. If you'd rather move it over, [Moving to the new interface](/customise/moving-from-classic) explains what to use instead of the most common bits of code.

### Themes, colours and stylesheets

The game's Display tab has been split in two. The **Appearance** tab sets the theme, fonts and colours, and the **Interface** tab sets which parts of the interface are shown, such as the panes, the map and the command bar. Gamebooks now have an Appearance tab too. See [Look and feel](/customise/look-and-feel).

- **New themes.** There are five new themes: Parchment, Noir, Storybook, Midnight and Terminal. The theme chooser shows you what each one looks like before you pick it. The Retro and Hot Dog Stand themes have been retired, but games that already use them aren't affected.
- **Themes don't turn things on and off any more.** Choosing a theme used to change settings such as whether the panes were shown. Now a theme only sets fonts, colours and spacing, and leaves your Interface tab settings alone. If you've changed any of a theme's fonts or colours, the new **Reset** button puts them back.
- **Dark mode colours.** A new game doesn't set any colours of its own, so it uses the standard light or dark colours, depending on the player's setting. If you do choose your own colours, you can also choose a dark mode version of each one.
- **Your own fonts.** You can add a font to your game with the **Fonts...** button on the Appearance tab, either from Fontsource or from your own font files. It's copied into your game's folder, so your published game works offline and never fetches a font from anywhere else. See [The game's own fonts](/customise/look-and-feel#the-games-own-fonts).
- **Colour pickers** for every colour setting.
- **Previews.** The Appearance tab shows some sample text in your game's fonts and colours, in both light and dark mode. The Interface tab shows a miniature version of your game's layout, on a desktop and on a phone.
- **Your own stylesheet.** You can add your own CSS, on the **Stylesheet** page under Advanced in the tree. The new interface is designed to be styled this way: it has named parts and CSS variables for you to use, so you don't need to rely on how the page happens to be built. See [Styling the player with CSS](/customise/css).
- **Changes show up in Preview straight away.** If you have your game open in Preview, any changes you make on these tabs, including to your stylesheet, show up immediately, without restarting the game.
- **Script commands for the interface.** A new Interface category of script commands lets you show and hide parts of the interface during the game, add panes, and more. Previously you'd have needed JavaScript for this, and the changes would be lost when the player loaded a saved game. See [Changing the interface during play](/customise/interface-scripts).

### Check your game for problems

**Check game**, in the editor's **File** menu, finds problems in your scripts without you having to play the game: script commands and functions that don't exist, expressions that can't be worked out, functions given too many values, and two elements with the same name. Click a problem to go straight to the script it's in. **Publish** checks your game first too, so you find out about any problems before your players do. See [Check the game](/howto/testing/troubleshooting#check-the-game).

### Script editor improvements

Long scripts, especially ones with lots of nested `if` commands, are now much easier to work with:

- **Add or paste anywhere.** A new script command used to always go at the end, and you'd have to move it up one line at a time. Now each command's ⋯ menu lets you add or paste a command directly above or below it.
- **Collapse blocks.** You can collapse the "then" and "else" parts of an `if`, and the contents of commands such as `for` and `firsttime`. This makes it much easier to see which `else` belongs to which `if`.
- **See which block you're in.** The block you're editing is outlined, and each "Add script" button says which block it's for, for example "Add script to else".
- **Clearer selections.** When you tick a command, it's highlighted along with everything nested inside it, so you can see exactly what Copy, Cut or Delete will act on. You can shift-click to select a range of commands, and move several commands up or down at once.

See [Working with a script](/tutorial/using-scripts#working-with-a-script).

### Other editor improvements

- **Turning off a feature.** Unticking a feature on the Features tab hides its tab, but anything you set up on that tab still applies in the game. The editor now asks whether you want to remove those settings too. See [Turning a feature off](/howto/objects/features#turning-a-feature-off).
- **A warning about function names.** If a function that returns a value has the same name as one of the engine's built-in functions, such as `CapFirst`, the engine always calls its own one instead, so yours can never be used in an expression. The editor now warns you about this. See [Overriding Core library functions](/customise/overriding).
- **Pasting a list.** If you paste several lines into a list, each line is added as a separate item.
- **Editing a game in another program.** If your game file changes while it's open in the editor, for example because you edited it in a text editor or an AI agent changed it, the editor reloads it and keeps your place. If you have changes that haven't been saved yet, it asks which version to keep instead. See [Writing with an AI agent](/howto/testing/ai-agents).
- **Faster saving.** Saving a game with a lot of objects is much quicker.
- **Keyboard and screen reader access.** The tree can be used from the keyboard and with a screen reader, the code editors and script fields are labelled for screen readers, small buttons are bigger, and text has more contrast.

### Reproducing bugs that players find

When a player reports a bug, it can be hard to make it happen again yourself, especially if your game uses random numbers. 6.1 makes this much easier.

Players can now click **Copy for a bug report** in the Save / Load dialog. This copies everything they've typed and clicked since the game started, along with the game's *random seed*, which is a number that decides which random numbers the game gets. They can then paste that into a message to you.

To replay it, paste the steps into a new walkthrough, and set the walkthrough's new **Random seed** setting to the seed from the report. When you play the walkthrough, the game makes the same random choices as it did for the player.

This works even if the player had loaded a saved game, because saved games now keep track of the random numbers too. In that case you'll need their save file as well.

Walkthroughs in the editor also now use the same random numbers every time they're run, so a walkthrough that goes through something random always plays out the same way. See [Using walkthroughs](/howto/testing/walkthroughs#random-numbers).

### For players

- **A new Play tab.** The games you've played recently come first, with **Open a game file** as the first tile, and you can drop a game file anywhere on the tab to play it. Below that, **Discover games** has a search box and the textadventures.co.uk categories.
- **A redesigned Save / Load dialog.** Saving now takes one click, and you don't have to type a name. A save without a name is labelled with the room the player was in. The newest saves are at the top, and each save has a menu to overwrite, rename or delete it, or save it to a file. The dialog checks with the player before loading a game or starting again if they'd lose any progress, and when a game starts, it offers to carry on from their most recent save.
- **A button for transcripts.** Once a player has recorded a [transcript](/howto/testing/transcripts), a **Your Transcripts** button at the top of the game opens the transcript viewer, so testers no longer need to type `VIEW TRANSCRIPT`.
- **Exit buttons on phones.** On a phone, a row of buttons under the text shows which way the player can go, so they don't have to open the drawer to get to the compass. This works with the classic interface too.
- **`LOOK IN`.** `LOOK IN` and `LOOK INSIDE` now list what's inside a container. See [Containers](/howto/objects/containers).
- **The loading screen shows the game.** While a game is loading, the screen shows the game's title instead of the Quest Viva heading, and for games on textadventures.co.uk, its author and cover art too. The browser tab shows the game's name as well.

### The qv command-line tool

6.1 includes `qv`, a new command-line tool for authors. You can use it to play games in a terminal, check them for problems, run walkthroughs, preview them in a browser, and publish them. That's useful if you prefer to edit your game in a text editor, or if you want your walkthroughs to run automatically whenever you make a change.

You can also use `qv` to let an AI agent such as Claude play your game, and tell you about anywhere it got stuck. With the Quest Viva plugin for Claude Code, Claude can also write and fix your game, checking and playing each change as it goes. See [Writing with an AI agent](/howto/testing/ai-agents).

`qv` plays games from any version of Quest, all the way back to Quest 1. See [The qv command-line tool](/howto/testing/command-line).

### Publishing

- **Publish straight to textadventures.co.uk.** Choose **textadventures.co.uk** in the Publish dialog, and the editor uploads your game for you. You finish on textadventures.co.uk, where you fill in your game's page. See [Publishing on textadventures.co.uk](/publishing#publishing-on-textadventurescouk).
- **Link previews.** When you publish your game as HTML, the page now includes your game's title and description. So when you share a link to it on Discord, a forum or social media, the preview shows your game's details instead of Quest Viva's. If you use the zip option, the preview shows your cover art too. See [Where these are used](/publishing/game-details#where-these-are-used).
- **WebPlayer has been removed.** WebPlayer, the server-based player, isn't part of 6.1. The 6.0 version is still available and still gets bug fixes, but it can't play games saved in 6.1. See [WebPlayer](/publishing/webplayer).

### Games saved in 6.1 are version 610

When you save a game in the 6.1 editor, it's marked as ASL version 610 - you'll see `<asl version="610">` at the top of the file. That's how the player knows to use the new interface. It also means Quest Viva 6.0 and earlier can't open or play the game any more.

So when you open a game made with an older version of Quest, the editor now shows a banner warning you that changing it will upgrade it. The banner has a **Download original** button, which saves a copy of the game exactly as it was when you opened it, even if you've already made changes. See [Game file versions](/reference/asl-versions).

### The editor on textadventures.co.uk stays on 6.0

The online editor at textadventures.co.uk, which opens games stored on your textadventures.co.uk account, stays on Quest Viva 6.0 and doesn't get the features added in 6.1. Your games there are still there, and you can carry on editing them in that editor. To move a game over to 6.1:

1. Go to [Your games](https://textadventures.co.uk/your-games) on textadventures.co.uk and click **Download** next to the game, under "Quest online editor games". That gives you a `.zip` of the game and its assets.
2. In Quest Viva, go to the **Create** tab.
3. Open the game in one of these ways:
   - Click **Import game file** and choose the `.zip`. This makes it a local draft in your browser.
   - Unzip it first. Then click **Open game folder** (**Open game…** in the desktop app) and choose the folder.

Once you have, you can publish it to textadventures.co.uk from the Publish dialog - see [Publishing on textadventures.co.uk](/publishing#publishing-on-textadventurescouk).

There are plenty of smaller improvements and bug fixes too - see the [changelog](https://github.com/textadventures/quest/blob/main/CHANGELOG.md).

## Quest Viva 6.0

Quest Viva is the successor to Quest 5, which had been Quest's current major version since 2011. Under the hood it's the same engine and the same scripting language, so if you know Quest 5, you already know Quest Viva - but a lot has changed around it.

### Your existing games still work

Quest Viva opens the same `.aslx` game files as Quest 5, so you can carry on working on a game you started there. The player will also run `.quest` packages, and games in the much older `.asl` and `.cas` formats, which Quest used from version 1.0 in 1998 right through to 4.1.

Games you've already published keep working too, and don't need republishing. The library code a game uses is baked into its `.quest` file when you publish, so a game published years ago goes on behaving exactly as it did, whatever a player runs it with - see [the publish process](/publishing#the-publish-process) for what a published game contains.

Quest 5 itself is no longer developed. If you need an old installer - to compare behaviour against a particular version, say - they are kept on the [archive site](https://archive.textadventures.co.uk/quest/).

### One editor, everywhere

Quest 5's editor only ran on Windows, and the online editor at textadventures.co.uk was a separate thing with its own set of quirks and limitations.

Quest Viva has a single editor, and you can use it either way:

- **In your web browser**, at [play.questviva.com](https://play.questviva.com) - Windows, Mac, Linux, Chromebooks, whatever you have, and tablets and phones too.
- **As a desktop app**, which you can [download](/download) for Windows, Mac or Linux.

These aren't two editors kept roughly in step with each other. It's the same application in both, so the browser version isn't a cut-down one the way Quest 5's was - anything you can do at your desk, you can do in a browser, and you can move between the two as it suits you.

### Where your games are kept

Quest 5's online editor kept your games on your textadventures.co.uk account, so using it meant signing up for one. Quest Viva keeps them local by default, with no account needed:

- The desktop app saves your game as an ordinary file, in a folder you choose.
- In the browser you can pick a folder too, if your browser supports it - Chrome and Edge do.
- Otherwise your game is stored inside the browser itself. Use **Backup** every so often to save a copy to disk - the editor will remind you.

Whichever way you store it, see [Backing up your game](/howto/testing/backups) for why it's worth keeping more than one copy as you go.

If you already have games on a textadventures.co.uk account, they're still there. The editor at textadventures.co.uk can sign you in and load them, as before - but it stays on 6.0: see [Quest Viva 6.1](#the-editor-on-textadventurescouk-stays-on-60) for moving a game over.

### Games run in the browser, with no server

This is the biggest change under the hood. Quest 5 games played online ran on a Windows server, with every turn making a round trip over the network. That made games feel slow, limited how many people could play at once, and meant players lost their session if their connection hiccupped.

In Quest Viva, the whole engine is compiled to WebAssembly and runs *inside the player's browser*. Once a game has loaded:

- turns are instant - there's no server round trip
- there's no limit on how many people can play at the same time
- the game keeps working if the network drops
- no Windows server is needed to host anything

The player interface is also now fully responsive, so games look right on phones and tablets as well as on a desktop.

### Host your game anywhere

Because a game no longer needs a server to run it, you're no longer tied to textadventures.co.uk. You can still [publish there](/publishing) - it's still the easiest way to find an audience - but you can also:

- upload your `.quest` file to your own website and link to it through the player
- host the player itself alongside your game, on any static web host
- export your game as HTML — a small CDN-linked file, or a zip that includes the player for self-hosting

See [Hosting your game](/publishing/hosting) for all the options.

Published `.quest` files now also follow the [Treaty of Babel](https://babel.ifarchive.org/babel.html), a standard that interactive fiction catalogues and tools use to identify games. Each one carries your game's IFID - a unique ID for your game, which is the Game ID on the Setup tab - and an iFiction record of its title, author, cover and other details. Exported HTML includes the IFID too. There's also a new version code on the Setup tab, a number you increase with each release - see [Version and Game ID](/publishing/game-details#version-and-game-id).

WebPlayer, the server-based player, has been rewritten for Quest Viva - Quest 5's needed Windows, and this one runs on cross-platform .NET, so you can host it wherever you like. WasmPlayer has rather overtaken it since, though, so it's a specialist choice now: worth it if you specifically don't want players to be able to download your `.quest` file, for a treasure hunt or a competition say. See the [WebPlayer guide](/publishing/webplayer). 6.0 is the last version that will include WebPlayer: it will be removed in 6.1.

### Players can save without an account

In Quest 5, saving an online game meant having a textadventures.co.uk account. Quest Viva saves games to the browser's own storage instead, with multiple save slots, and players can also save a game out to a file to keep or move to another device. No account, no login.

### New in the editor

The editor was rebuilt for Quest Viva. Most of it does what it always did - here's what's different:

- **Autosave** - your changes are saved as you make them, so there's no Save button to forget
- **Works on phones and tablets** - the layout adapts to the screen, so on a phone the element tree and its properties each get the full screen, with a back button to switch between them, and the toolbar and dialogs are sized for touch
- **A better debugger** - you can change attribute values as well as read them, search and sort the attribute list, and leave it open while you play. See [Debugging your game](/howto/testing/debugging)
- **Light and dark themes**, or match your system setting
- **Syntax highlighting and autocompletion** in Code View
- **An asset picker** for images and sounds you've already added to your game
- **Folders for functions**, so a game with lots of functions doesn't have to be one long list. See [Organising functions into folders](/howto/scripting/functions#organising-functions-into-folders)
- **Safe Mode**, a raw XML editor that opens if a game file fails to load, so a broken file is recoverable instead of lost
- **Advanced options tucked away** - instead of Quest 5's Simple Mode, every tab keeps its advanced options in a collapsed "Advanced" section, and the script command list puts the everyday commands first, so beginners see less clutter without anything being hidden from you
- **Keyboard and screen reader support**, throughout the editor and the player
- **A translated interface** - English, German and Spanish, in the browser as well as on the desktop
- **Help where you need it** - most editor tabs link to the guide for that tab, and script commands have a "?" button that opens their reference page
- **Editable included libraries** - you can edit your own libraries from the tree, instead of in a separate text editor. Changes are checked before they're saved, so a mistake can't leave your game unable to load
- **Small tweaks** - library functions are grouped by the file they come from, the tree remembers which parts you had expanded for each game and can expand or collapse everything at once, Code View can fold sections of a script, and a setting opens scripts in Code View by default

### New in the engine

Most of the scripting language is unchanged, but there are some additions:

- **Pages in text adventures.** Quest 5 only had pages in gamebooks. Quest Viva lets a text adventure switch into a page - a set of links the player chooses from - which is a much easier way to write conversations and dialogue trees. See [Using Pages](/tutorial/using-pages).
- **Asking the player something, without callbacks.** A script can now pause for the player and carry on at the next line: `GetInput()` for typed input, `Ask()` for a yes/no question, `ShowMenu()` for a menu, and `WaitForKeyPress` to wait for a keypress. These were in Quest 5 from the start, but were deprecated part-way through its life - in 5.4, and 5.5 for pausing - because they held a real thread while they waited. Quest Viva suspends the script instead, so they work properly, and the script editor offers them. The older forms that took a nested callback block - the `get input`, `ask`, `show menu` and `wait` script commands - still run, so games using them are unaffected, but they are no longer in the list of commands you can add. They were always the harder way to write anything that asks more than one question. One thing to know: while a script is waiting at one of these, the player can't save. See [Asking the player](/howto/scripting/asking-the-player) for the details, and for the callback forms of `Ask` and `ShowMenu` that don't have that limitation.
- **Questions and menus in the game text.** In games saved in Quest Viva, a question or menu now appears as numbered links in the game text instead of a pop-up window. Players can click an option or type its number.
- Plenty of smaller additions and fixes besides - the [changelog](https://github.com/textadventures/quest/blob/main/CHANGELOG.md) lists these from 6.0.0-beta.36 onwards.

A game saved in the Quest Viva editor is marked as ASL version 600 - `<asl version="600">` at the top of the file. Older games load and run unchanged - the version number just tells the engine which behaviour to use where something has been fixed in a way that would otherwise change an existing game. Once a game is saved in Quest Viva, Quest 5 can no longer open it. See [Game file versions](/reference/asl-versions).

## Why isn't it called Quest 6?

Because there's [another system](https://github.com/ThePix/QuestJS) already called that, although it's more commonly known as QuestJS.

## Something missing?

Quest Viva is under active development, so if there's something you relied on in Quest 5 that you can't find, please say so on [Discord](https://textadventures.co.uk/community/discord) or on [the Quest Viva forum](https://textadventures.co.uk/forum/quest).
