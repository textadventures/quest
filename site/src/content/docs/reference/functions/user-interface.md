---
title: "User interface functions"
sidebar:
  order: 5
---

Functions that change what is displayed or how it is displayed or require the player to do something, rather than affecting the game world.

## AddObjectPane
```quest
AddObjectPane (string id, string title, string functionname)
```

Adds a pane of your own, as [AddPane](#addpane) does, that lists objects as the Inventory pane does. Each object expands to show its verbs as buttons, the same verbs that the Inventory pane would show. In the [classic interface](/customise/classic/), each object is a link that opens its verb menu.

`functionname` is the name of a function, with no parameters, that returns an [objectlist](/reference/attributes/types#objectlist). Quest Viva calls it after every turn and after a timer, and updates the pane when its objects change, so you don't need a turn script. Calling `AddObjectPane` again for the same `id` changes the function. [SetPaneContent](#setpanecontent) does nothing to this pane. If the function has an error, Quest Viva shows it once and stops updating the pane.

The verbs send ordinary commands, such as `drop comb`, so the objects must be where the player can reach them. See [A hold-all with its own pane](/howto/objects/holdall-pane).

It is kept when a saved game is loaded. It is available in games saved as version 610 or later.

Does not return a value.

## AddPageLink
```quest
AddPageLink (object source, object destination, string text)
```

Adds an option to the `dialoguepage` **source** linking to **destination**, displayed as **text**. If a link to that destination already exists, it is replaced. See also [RemovePageLink](#removepagelink) and [ShowPage](#showpage). There is also an [AddPageLink](/reference/functions/gamebook#addpagelink) for gamebook pages, which works the same way.

## AddPane
```quest
AddPane (string id, string title)
```

Adds a pane of your own to the panes beside the game, after the built-in ones, headed with `title`. For a pane that lists objects, use [AddObjectPane](#addobjectpane). `id` names it: use it with [SetPaneContent](#setpanecontent) to fill the pane and [SetPaneVisible](#setpanevisible) to hide it, and in a stylesheet as `[data-qv-pane=id]`. Adding a pane that is already there does nothing.

It is kept when a saved game is loaded. It is available in games saved as version 610 or later.

Does not return a value.

## Ask
```quest
Ask (string question)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Asks the player the specified **question**, showing "Yes" and "No" as numbered links in the transcript, and returns a [boolean](/reference/attributes/types#boolean) - **true** if they answer "Yes". The player can click a link or type its number. The script is suspended until they have answered, so the result can go straight into an `if`:

```quest
if (Ask ("Are you sure?")) {
  msg ("Yes, you are")
}
else {
  msg ("Changed your mind, then")
}
```

This replaces the [ask](/reference/script-commands#ask) script command, which is no longer offered when you add a script command.

### The callback form

There is a second form, which takes a script to run once the player has answered:

```quest
Ask (string question)  { script }
```

The script can read a [boolean](/reference/attributes/types#boolean) variable **result**, **true** if the player answered "Yes".

```quest
Ask ("Are you sure?") {
  if (result){
    msg ("Yes, you are")
  } 
}
```

The script editor still offers this form. Both forms look the same to the player, but this form ends the turn before it waits, so the player can save or load while they choose. The plain `Ask (question)` form stops the script in the middle of the turn, so the player can't save until they answer.

**Note:** The callback form is "non-blocking", and its script has no access to local variables. For a fuller discussion, see [Saving while a question is waiting](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting). Neither caveat applies to the plain `Ask (question)` form above, which simply returns a value.

## ClearFramePicture
```quest
ClearFramePicture
```

Clears the static frame picture. Use [SetFramePicture](#setframepicture) to set the frame picture.

Does not return a value.

## ClearScreen
```quest
ClearScreen
```

Clears the screen.

## DisplayList
```quest
DisplayList (list, boolean numbers)
```

Outputs the specified list using \<ol\> (ordered list, if numbers is true) or \<ul\> (unordered list, if numbers is false).

## DisplayMailtoLink
```quest
DisplayMailtoLink(string displaylink, string email)
```

Displays a maillink, which will open an external mailclient.

## EndPageDialogue
```quest
EndPageDialogue ()
```

Ends the current [Pages](#showpage) dialogue, hiding the current page's option links. Callable from a page script, or automatically run when the player cancels out of a dialogue that allows it.

## GetCurrentFontFamily
```quest
GetCurrentFontFamily ()
```

Returns a CSS font-family value for the fonts in use now. If no [defaultwebfont](/reference/attributes/all#defaultwebfont) is set, it's just the [defaultfont](/reference/attributes/all#defaultfont). Otherwise, it's the web font in quotes, then the default font, for example `'Lato', Arial`.

## GetInput
```quest
GetInput()
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Waits for the user to enter some text at the command prompt. Instead of handling the input as a command, it is returned as the result of the function, as a [string](/reference/attributes/types#string).

The script is suspended where it is, so the line after the `GetInput()` call does not run until the player has answered:

```quest
msg ("What is your name?")
player.alias = GetInput()
msg ("Hi, " + player.alias)
```

In the script editor, this is the "player's typed input" template on a "Set a variable or attribute" action. See [Asking the player](/howto/scripting/asking-the-player) for a fuller guide.

**Note:** Quest 5.2 deprecated this function, and Quest 5.4 to 5.8 did not accept it. Those versions used the [get input](/reference/script-commands#get-input) script command. In them, a script that waited for an answer used a real thread. Quest Viva suspends the script and carries it on later instead, so the function is available again in games with ASL version 600 or later, and it's now the better of the two. It still raises an error in a game whose version is 540 to 580; change the game's version to 600 or later to use it.

## GoToPage
```quest
GoToPage (object page)
```

Displays the given [dialoguepage](#showpage) object: prints its description, then its options as a numbered list of links (or ends the dialogue if it has none). Callable from a page's own script to redirect to a different page, the same way [ShowPage](#showpage) starts at one.

## HasSeenPage
```quest
HasSeenPage (object page)
```

Returns a [boolean](/reference/attributes/types#boolean) - **true** if the player saw the given [dialoguepage](#showpage) before. It reads the page's `visited` attribute. Use it for page text or options that depend on what the player saw. There is also a [HasSeenPage](/reference/functions/gamebook#hasseenpage) for gamebook pages, which works the same way.

## InitUserInterface
```quest
InitUserInterface ()
```

InitUserInterface is an empty function. You can override it in your game. Quest Viva calls it after it sets up the interface, when a game starts or loads. Use it to load your own stylesheets or interface elements again.

You can also use the game object's user interface initialisation script. It runs at the same time. To show it:

1. On the game object's _Features_ tab, tick **Show advanced scripts for the game object**.
2. Go to the _Advanced Scripts_ tab.

## OutputText
```quest
OutputText (string text)
```

Prints the specified text.

This is called by the `msg` script command, and so does the same as that (for any game created in Quest 5.4 or later). Text is passed through the text processor before printing.

## OutputTextNoBr
```quest
OutputTextNoBr (string text)
```

Prints the specified text, without a line break at the end. The next text printed will appear on the same line.

The usual `OutputText` (or `msg`) adds an HTML "br" element to the end of the text, to end the line, and this function doesn't.

## OutputTextRaw
```quest
OutputTextRaw (string text)
```

Prints the specified text, without passing the text through the text processor.

## OutputTextRawNoBr
```quest
OutputTextRawNoBr (string text)
```

Prints the specified text, without a line break at the end and without passing the text through the text processor. The next text printed will appear on the same line.

The usual `OutputTextRaw` adds an HTML "br" element to the end of the text, to indicate the end of the line; this function omits it.

## PrintCentered
```quest
PrintCentered(string text)
```

Prints the specified text the same way [msg](/reference/script-commands/#msg) does, just centered instead of left-aligned - the text can include HTML as usual.

## RemovePageLink
```quest
RemovePageLink (object source, object destination)
```

Removes the option (if any) on the `dialoguepage` **source** that links to **destination**. See also [AddPageLink](#addpagelink). There is also a [RemovePageLink](/reference/functions/gamebook#removepagelink) for gamebook pages, which works the same way.

## SetAlignment
```quest
SetAlignment(string alignment)
```

Sets the text alignment for all the text which follows. Valid alignment values are "left", "center" or "right".

## SetAutoScroll
```quest
SetAutoScroll (boolean on)
```

Sets whether the game scrolls to the end of the output as text is added. It's on unless you turn it off.

It is kept when a saved game is loaded. It is available in games saved as version 610 or later.

Does not return a value.

## SetBackgroundColour
```quest
SetBackgroundColour(string colour)
```

Sets the colour of the background. See [MDN's list of named colours](https://developer.mozilla.org/en-US/docs/Web/CSS/named-color) for the names you can use, or give a hex value such as `#334455`.

## SetBackgroundImage
```quest
SetBackgroundImage (filename)
```

Sets the background image to the specified file.

## SetBackgroundOpacity
```quest
SetBackgroundOpacity(float value)
```

Sets the opacity of the background (how transparent it is). This should be a number from 0.0 (completely transparent) to 1.0 (completely opaque). This function only changes the value that Quest Viva stores. To update the interface, call `SetBackgroundColour`. If you don't want to change the background colour, you can do this, for example:

```quest
SetBackgroundOpacity(0.5)
SetBackgroundColour(game.defaultbackground)
```

## SetCommandPane
```quest
SetCommandPane (stringlist or string commands)
```

Fills the command pane with links and shows it. Each entry is a label, or `label:command` when the command to send differs from the label, as in `"Wait:z"`. A single string of entries separated by `;` works too.

It is kept when a saved game is loaded. It is available in games saved as version 610 or later.

Does not return a value.

## SetCommandsInExitStrip
```quest
SetCommandsInExitStrip (boolean on)
```

Sets whether the [command pane](/customise/panes#the-command-pane)'s commands also show beside the exits under the text. This applies on a phone, and anywhere the panes are in a drawer or sheet. It is the script version of the checkbox under the command pane on the game's _Interface_ tab. The classic interface ignores it.

It is kept when a saved game is loaded.

Does not return a value.

## SetCommandPlaceholder
```quest
SetCommandPlaceholder (string text)
```

Sets the hint shown in the command bar before the player types anything.

It is kept when a saved game is loaded. It is available in games saved as version 610 or later.

Does not return a value.

## SetContinueOnClick
```quest
SetContinueOnClick (boolean on)
```

Sets whether a click or tap anywhere in the game continues after a [WaitForKeyPress](#waitforkeypress) or a `wait`. The Continue button and a key press always do this.

It is kept when a saved game is loaded. It is available in games saved as version 610 or later.

Does not return a value.

## SetFadePreviousOutput
```quest
SetFadePreviousOutput (boolean on)
```

Sets whether the text from earlier turns is shown faded, so the latest turn's output stands out.

It is kept when a saved game is loaded. It is available in games saved as version 610 or later.

Does not return a value.

## SetFontName
```quest
SetFontName(string fontname)
```

Sets the font of the text that the game prints from now on. Give a list of fonts in CSS `font-family` format, with family names in single quotes, such as `"'Lora', Georgia, serif"`. It can name the game's own fonts, the fonts built into Quest Viva or fonts the player's device has: see [Text](/customise/look-and-feel#text).

## SetFontSize
```quest
SetFontSize(int fontsize)
```

Sets the font size.

## SetForegroundColour
```quest
SetForegroundColour(string colour)
```

Sets the colour of the text. See [MDN's list of named colours](https://developer.mozilla.org/en-US/docs/Web/CSS/named-color) for the names you can use, or give a hex value such as `#334455`.

## SetFramePicture
```quest
SetFramePicture (string filename)
```

Sets the static frame picture to the specified file. Use [ClearFramePicture](#clearframepicture) to clear the frame.

Does not return a value.

## SetMapInteractive
```quest
SetMapInteractive (boolean on)
```

Sets whether the player can drag and zoom the map. It is on unless you turn it off.

It is kept when a saved game is loaded. It is available in games saved as version 610 or later.

Does not return a value.

## SetPaneContent
```quest
SetPaneContent (string id, string html)
```

Sets the content of a pane added with [AddPane](#addpane), or of the custom status pane (`"customstatus"`), replacing what was there.

It is kept when a saved game is loaded. It is available in games saved as version 610 or later.

Does not return a value.

## SetPaneVisible
```quest
SetPaneVisible (string part, boolean visible)
```

Shows or hides part of the interface. The part can be:

- `"panes"`, `"location"`, `"command-bar"`, `"border"`, `"picture-frame"`, `"map"` or `"exits"`
- one pane: `"inventory"`, `"objects"`, `"status"`, `"compass"`, `"commands"` or `"customstatus"`
- a pane added with [AddPane](#addpane)

Where the game's Interface tab has an option for the part, such as **Show panes**, this changes that option too.

If you hide the command bar, the **Continue** button still shows when the game waits for the player.

It is kept when a saved game is loaded. It is available in games saved as version 610 or later.

Does not return a value.

## SetWebFontName
```quest
SetWebFontName(string fontname)
```

Loads a font from [Google Fonts](https://fonts.google.com/), if the player is online, and switches the text to it, in front of the game's [defaultfont](/reference/attributes/all#defaultfont).

The editor no longer offers it, but games that use it keep working. It's better to use a font added with the Appearance tab's **Fonts...**, which works offline and doesn't ask Google for anything. [SetFontName](#setfontname) can change to it. See [Changing the look during the game](/customise/look-and-feel#changing-the-look-during-the-game).

## ShowMenu
```quest
ShowMenu (string caption, stringdictionary or stringlist options, boolean allow cancel)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Shows the specified options as a numbered list of links in the transcript and returns the player's choice, as a [string](/reference/attributes/types#string). The player can click an option or type its number. If you give a dictionary of options, it shows the values and returns the key. If you give a list of options, it returns the list item. The script is suspended until the player chooses, so the result can go straight into a variable:

```quest
colour = ShowMenu ("What is your favourite colour?", Split("Red;Green;Blue;Yellow", ";"), false)
msg ("You chose " + colour)
```

If the "allow cancel" parameter is **true**, any command that is not an option number closes the menu. Then `ShowMenu` returns an empty string, and the command does not run. If it is set to **false**, the player must choose one entry of the menu, and anything else they type is ignored.

The [Split](/reference/functions/string#split) function is a quick way to get a list of options, and [switch](/reference/script-commands#switch) can be useful for dealing with the result. Because one call simply follows another, asking several questions in a row needs no nesting:

```quest
colour = ShowMenu ("What is your favourite colour?", Split("Red;Green;Blue;Yellow", ";"), false)
animal = ShowMenu ("Okay, and what is your favourite animal?", Split("Dog;Turtle;Duck;Newt;Trout", ";"), false)
msg ("Really? A " + LCase(colour) + " " + LCase(animal) + " fan.")
```

This replaces the [show menu](/reference/script-commands#show-menu) script command, which is no longer offered when you add a script command.

### The callback form

There is a second form, which takes a script to run once the player has chosen:

```quest
ShowMenu (string caption, stringdictionary or list options, boolean allow ignore)  { script }
```

The script can read a [string](/reference/attributes/types#string) variable **result** containing the player's choice. If you give a list of objects, **result** is the object's name. If an object has a link colour, its link uses that colour.

If the "allow ignore" parameter is set to **true**, the player can ignore the menu and interact with other objects. The menu just closes if they do. If the "allow ignore" parameter is set to **false**, the player must choose one entry of the menu.

```quest
options = Split("Red;Green;Blue;Yellow", ";")
ShowMenu ("What is your favourite colour?", options, false) {
  switch (result) {
    case ("Red") {
      msg ("You must be very passionate. Or like a team that play in red.")
    }
    case ("Yellow") {
      msg ("What a bright, cheerful colour!")
    }
    case ("Green", "Blue") {
      msg (result + "? Seriously?")
    }
  }
}
```

The script editor still offers this form. Both forms look the same to the player, but this form ends the turn before it waits, so the player can save or load while they choose. The plain `ShowMenu (...)` form stops the script in the middle of the turn, so the player can't save until they answer.

(Here, "save" means that saving is *available*. The "allow cancel" rule above still applies to `undo` and other commands typed while the menu is open. So, if the player can't cancel the menu, these commands do nothing.)

The callback form will also take an object list, or a list of objects and strings. Note that `result` will always be a string - in the case of an object, it will be the object's name.

```quest
ShowMenu ("Select", ScopeInventory(), true) {
  obj = GetObject(result)
  RemoveObject(obj)
  msg ("You smash the " + obj.name + " to bits.")
}
```

**Note:** The callback form is "non-blocking", and its script has no access to local variables. For a fuller discussion, see [Saving while a question is waiting](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting). Neither caveat applies to the plain `ShowMenu (caption, options, allow cancel)` form above, which simply returns a value.

## ShowPage
```quest
ShowPage (object page, boolean allowCancel, boolean runTurnScripts)
```

Starts a branching dialogue at the given `dialoguepage` object, for building NPC conversations or other choice-driven text out of linked pages rather than [ShowMenu](#showmenu) callbacks. Each page has a description and a set of options that go to other pages. You add options with [AddPageLink](#addpagelink). Choosing an option is a normal command, so unlike a ShowMenu dialogue, the game waits for a command between choices, and save, load and undo always work.

- **allowCancel**: if true, any command that is not an option number or option name ends the dialogue, with [EndPageDialogue](#endpagedialogue). The command then runs as usual. If false, the game tells the player to choose one of the options.
- **runTurnScripts**: whether turn scripts should fire for each choice made during the dialogue. Off by default, since each choice is a real turn and most games don't want, say, hunger daemons ticking mid-conversation.

See also:

- [GoToPage](#gotopage), to go to a different page from a page's own script
- [HasSeenPage](#hasseenpage)
- [EndPageDialogue](#endpagedialogue)
- [AddPageLink](#addpagelink) and [RemovePageLink](#removepagelink), to make a page's options from a script, not from the editor's Options list

## ShowYouTube
```quest
ShowYouTube(string id)
```

Plays a video from YouTube.

You need the YouTube id of the video. To get it, find the video on YouTube and click Share. The id is at the end of a URL such as `https://youtu.be/qDlakzXcnro`. Here, the id is "qDlakzXcnro".

## TextFX_Typewriter
```quest
TextFX_Typewriter(text, int speed)
```

Displays the text one character at a time. The speed parameter specifies the length delay between characters, in milliseconds.

## TextFX_Unscramble
```quest
TextFX_Unscramble(text, int speed, int reveal)
```

Shows animated scrambled text which is gradually replaced with the text specified. The speed parameter is the time in milliseconds between updates. The reveal parameter is how many characters of the original text to show at each update.

## UpdateStatusAttributes
```quest
UpdateStatusAttributes ()
```

Updates the status attributes box.

## WaitForKeyPress
```quest
WaitForKeyPress ()
```

Waits for a keypress. As with [GetInput](#getinput), the script stops where it is, so there's no nested block, and the next line runs when the player presses a key:

```quest
msg ("First bit")
WaitForKeyPress
msg ("Second bit")
```

**Note:** Quest 5.1 deprecated this function in favour of the [wait](/reference/script-commands#wait) script command, for the same reason as [GetInput](#getinput) above. Quest Viva suspends the script rather than blocking a thread, so it is available again - and preferred - in games marked as ASL version 600. It still raises an error in a game whose version is 540 to 580.
