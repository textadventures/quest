---
title: "Attribute reference"
sidebar:
  order: 6
---

Reference for all built-in Quest Viva attributes.

## alias

The "alias" attribute is a [string](/reference/attributes/types#string), and is the displayed name of the object - the one that the player sees. If the object has no alias, the displayed name will be the same as the "name" attribute for the object element.

## allobjects

"allobjects" is a [stringlist](/reference/attributes/types#stringlist) attribute. It specifies which words the parser will understand as meaning "all" in commands such as "take all".

## alt

The "alt" attribute is a [stringlist](/reference/attributes/types#stringlist) of alternative names that the player can use to refer to this object.

## appendobjectdescription

"appendobjectdescription" is a [boolean](/reference/attributes/types#boolean) attribute. If set to "true", the [inroomdescription](#inroomdescription) of each object in the room is appended to the room's description. This is the "In-room descriptions" game feature.

## article

"article" is a [string](/reference/attributes/types#string) attribute. In English games it is usually "it" for inanimate objects, or "him" or "her" for characters.

It is usually used when constructing default responses, for example "You can't take **it**", "You can't take **him**", etc.

See also [gender](#gender).

## ask

"ask" is a [scriptdictionary](/reference/attributes/types#scriptdictionary). Keys are topics, and values are the scripts to run when the object is asked about that topic.

See also [Tutorial: Ask and Tell](/tutorial/more-things-to-do-with-objects#ask-and-tell), [askdefault](#askdefault), [tell](#tell).

## askdefault

"askdefault" is a [script](/reference/attributes/types#script) which is the default script to run when an object is asked about a topic. If none of the topics in the [ask](#ask) scriptdictionary match the player's input, the askdefault script is run.

## autodescription

"autodescription" is a [boolean](/reference/attributes/types#boolean) attribute. If set to true, a room description automatically includes a generated list of the objects and exits within the room.

When autodescription is turned on, the following attributes of the game object configure how the description is displayed:

autodescription\_description  
[int](/reference/attributes/types#int) Position of room description text within description. Default line 4.

autodescription\_description\_newline  
[boolean](/reference/attributes/types#boolean) Whether to put an extra linebreak after the room description.

autodescription\_youarein  
[int](/reference/attributes/types#int) Position of "You are in (room name)" within description. Default line 1.

autodescription\_youarein\_useprefix  
[boolean](/reference/attributes/types#boolean) Whether to display "You are in" before the room name. Default true. If set to false, print just the room name.

autodescription\_youarein\_newline  
[boolean](/reference/attributes/types#boolean) Whether to put an extra linebreak after the "You are in (room name)" line.

autodescription\_youcango  
[int](/reference/attributes/types#int) Position of "You can go (exits)" within description. Default line 3.

autodescription\_youcango\_newline  
[boolean](/reference/attributes/types#boolean) Whether to put an extra linebreak after the "You can go (exits)" line.

autodescription\_youcansee  
[int](/reference/attributes/types#int) Position of "You can see (objects)" within description. Default line 2.

autodescription\_youcansee\_newline  
[boolean](/reference/attributes/types#boolean) Whether to put an extra linebreak after the "You can see (objects)" line.

## autodisplayverbs

"autodisplayverbs" is a [boolean](/reference/attributes/types#boolean) attribute. If it is "true", Quest Viva makes an object's display verbs from the base [displayverbs](#displayverbs) list and the verbs that the object has. If it is "false", Quest Viva uses only the base [displayverbs](#displayverbs), so you need to give the object the display verbs that you want yourself.

## autoopen

"autoopen" is a [boolean](/reference/attributes/types#boolean) attribute, specifying whether to automatically open an object when it is unlocked.

## autounlock

"autounlock" is a [boolean](/reference/attributes/types#boolean) attribute, that says whether to unlock the object automatically when the player tries to open it. This happens only if the player has the key.

## backgroundimage

"backgroundimage" is a [string](/reference/attributes/types#string) attribute. It specifies the image filename to use as a background.

## backgroundopacity

"backgroundopacity" is a [double](/reference/attributes/types#double) attribute. It specifies the opacity of the background, from 0.0 to 1.0.

## beforefirstenter

"beforefirstenter" is a [script](/reference/attributes/types#script) attribute. It is run the first time that a player enters an object (room), *before* the room description is printed.

Quest Viva keeps track of whether a room has been visited before by checking the value of the [visited](#visited) attribute.

See also [firstenter](#firstenter), [enter](#enter), [visited](#visited).

## canlockopen

"canlockopen" is a [boolean](/reference/attributes/types#boolean) attribute, that says whether an object can be locked while it's open. It's then locked open, and the player must unlock it before they can close it.

## cansave

"cansave" is a [boolean](/reference/attributes/types#boolean) attribute of the game.

While it's false, the player can't save: typing SAVE, or anything else that calls `request (RequestSave, "")` or [requestsave](/reference/script-commands#requestsave), prints [cansavemessage](#cansavemessage) instead, and the Save button's saved games show the message and only offer loading. Saving is only refused when the value is actually false, so a game that never sets it can always be saved.

[PreventSaving](/reference/functions/core#preventsaving) and [AllowSaving](/reference/functions/core#allowsaving) set it for you. See [Stopping the player saving](/howto/player/saving).

## cansavemessage

"cansavemessage" is a [string](/reference/attributes/types#string) attribute of the game: what the player is told when [cansave](#cansave) is false and they try to save. If it's empty or not set, the player sees the SaveRefused template, "You can't save right now."

## clearframe

"clearframe" is a [boolean](/reference/attributes/types#boolean) attribute, which is only relevant if [useframe](#useframe) is turned on. If clearframe is set to true, if a room does not define a [picture attribute](#picture-attribute), the static picture frame is cleared for that room. If clearframe is set to false, the previous room's image would remain on the screen.

## close

"close" is a [boolean](/reference/attributes/types#boolean) attribute specifying whether the object can be closed.

See also [closescript](#closescript), [open](#open).

## closescript

"closescript" is a [script](/reference/attributes/types#script) attribute. If specified, when the object is closed, the script will run. If not specified, the object will be closed automatically.

See also [close](#close).

## compassdirections

"compassdirections" is a [stringlist](/reference/attributes/types#stringlist) attribute, specifying the names of the compass directions (north, south etc.)

The order is important as this is used to give the correct direction name to the compass buttons in the player interface.

The directions should be listed in this order:

NW, N, NE, W, E, SW, S, SE, Up, Down, In, Out

## container

The "container" type is defined in CoreTypes.aslx. It implements an open container by straightforwardly inheriting the [container\_open](#container_open) type.

By inheriting the "container" type in an object, it becomes by default [openable](#open) and [closable](#close). "Open" and "Close" are added as [displayverbs](#displayverbs).

## container_base

The "container\_base" type is defined in CoreTypes.aslx. It has the base features for the container types, so you shouldn't need to inherit it directly, unless you're defining your own container type. Use [container\_open](#container_open), [container\_closed](#container_closed), [container\_limited](#container_limited) or [surface](#surface) instead.

## container_closed

The "container\_closed" type is defined in CoreTypes.aslx. It implements a closed container.

By inheriting the "container\_closed" type in an object, it becomes by default [openable](#open) and [closable](#close). "Open" and "Close" are added as [displayverbs](#displayverbs).

## container_limited

The "container\_limited" type is defined in CoreTypes.aslx. It implements a container which can only accept a certain number of objects (via the [maxobjects](#maxobjects) attribute). If the player tries to add more objects, they are told that the container is full.

The rest of the container functionality is automatically inherited from the [container](#container) type.

## container_lockable

The "container\_lockable" type is defined in CoreTypes.aslx. It implements locking and unlocking functionality. It does not inherit any other container types, so one of [container\_open](#container_open), [container\_closed](#container_closed) or [container\_limited](#container_limited) should also be inherited.

If an object inherits the "container\_lockable" type, its [open](#open) and [close](#close) attributes get a script. The script checks whether the object is locked before it opens or closes. The object also gets the "lock" and "unlock" verbs. The container is [locked](#locked) by default, and the [autoopen](#autoopen) and [autounlock](#autounlock) attributes are set to "true".

## container_open

The "container\_open" type is defined in CoreTypes.aslx. It implements an open container.

By inheriting the "container\_open" type in an object, it becomes by default [openable](#open) and [closable](#close). "Open" and "Close" are added as [displayverbs](#displayverbs).

## containerfullmessage

"containerfullmessage" is a [string](/reference/attributes/types#string) attribute, used only when the object is a limited container ([container\_limited](#container_limited) type). If specified, it is used instead of the ContainerFull template when the player tries to add an object inside the container when it is full.

## contentsprefix

"contentsprefix" is a [string](/reference/attributes/types#string) attribute specifying the text to print before listing the object contents in a room description. The default comes from the ContainerContentsPrefix ("containing") or SurfaceContentsPrefix ("on which there is") templates.

## dark

"dark" is a [boolean](/reference/attributes/types#boolean) attribute. If set to true, the room is dark.

## darklevel

"darklevel" is a [boolean](/reference/attributes/types#boolean) attribute used internally by the room darkness code. You should use [dark](#dark) to set whether the room is dark.

## defaultbackground

"defaultbackground" is a [string](/reference/attributes/types#string) attribute which should be set to a valid HTML colour name. It specifies the default background colour for the game. Leave it unset, as a new game does, to follow the player's light or dark mode - see [Light and dark](/customise/look-and-feel#light-and-dark).

## defaultfont

"defaultfont" is a [string](/reference/attributes/types#string) attribute. It is the default font for the game. It is a list of fonts in CSS `font-family` format, with family names in single quotes, such as `'Lora', Georgia, serif`. It can name the game's own fonts (see [fontfiles](#fontfiles)), or fonts that the player's device has. It can also name the fonts built into Quest Viva: Literata, Nunito, Courier Prime, Special Elite and VT323. If [defaultwebfont](#defaultwebfont) is set, that font is used in front of it.

## defaultfontsize

"defaultfontsize" is an [int](/reference/attributes/types#int) attribute. It specifies the default font size for the game.

## defaultforeground

"defaultforeground" is a [string](/reference/attributes/types#string) attribute which should be set to a valid HTML colour name. It specifies the default foreground colour for the game. Leave it unset, as a new game does, to follow the player's light or dark mode.

## defaultlinkforeground

"defaultlinkforeground" is a [string](/reference/attributes/types#string) attribute which should be set to a valid HTML colour name. It specifies the default hyperlink foreground colour for the game. Leave it unset, as a new game does, to follow the player's light or dark mode.

## defaultobject

The "defaultobject" type is defined in CoreTypes.aslx. It is automatically inherited by all objects so there is no need to inherit this directly.

This type defines default behaviour for an object:

-   [displayverbs](#displayverbs) "Look at" and "Take"
-   [inventoryverbs](#inventoryverbs) "Look at", "Use" and "Drop"
-   not [takeable](#take)
-   [droppable](#drop)
-   [gender](#gender) and [article](#article) use NeutralGender and NeutralArticle templates
-   not a [container](#container), so not [open](#isopen), [openable](#open) or [closeable](#close)
-   default [descprefix](#descprefix), [objectslistprefix](#objectslistprefix), [exitslistprefix](#exitslistprefix), [contentsprefix](#contentsprefix)
-   empty [description](#description)
-   not [scenery](#scenery)
-   [hidechildren](#hidechildren) and [listchildren](#listchildren) both false
-   [usedefaultprefix](#usedefaultprefix) is true
-   implementation of [onopen](#onopen), [onclose](#onclose), [onlock](#onlock), [onunlock](#onunlock), [onswitchon](#onswitchon) and [onswitchoff](#onswitchoff) by triggering a script when the values of [isopen](#isopen), [locked](#locked) and [switchedon](#switchedon) change

## defaultwebfont

"defaultwebfont" is a [string](/reference/attributes/types#string) attribute. It is the name of a font on [Google Fonts](https://fonts.google.com/). When the game starts, the player downloads it from Google, if they're online. The game uses it in front of [defaultfont](#defaultfont).

The editor no longer sets it. A game's own fonts ([fontfiles](#fontfiles)) work offline and don't ask Google for anything. For a game that has one, the Appearance tab offers to copy it into the game - see [Web fonts from older games](/customise/look-and-feel#web-fonts-from-older-games).

## descprefix

"descprefix" is a [string](/reference/attributes/types#string) attribute specifying the text to print before the room name in a room description. The default comes from the YouAreIn template ("You are in").

## description

"description" is an object attribute which can be either a [string](/reference/attributes/types#string) or a [script](/reference/attributes/types#script). It is used to describe the room when the player enters.

-   If it is a string, and [autodescription](#autodescription) is on, Quest Viva makes an automatic room description. It lists the objects and exits in the room. Then Quest Viva prints the string.
-   If it is a script, the script is run in place of the text. The automatic description, if it is on, still lists the objects and exits around it, but no [in-room descriptions](#inroomdescription) are added.

## displayroomdescriptiononstart

"displayroomdescriptiononstart" is a [boolean](/reference/attributes/types#boolean) attribute. If set to "true", the room description for the player start room is displayed when the game begins.

## displayverbs

"displayverbs" is a [stringlist](/reference/attributes/types#stringlist) attribute, defining the verbs that appear when the object's hyperlink is clicked. The verbs also appear as buttons when the object is selected in the "Places and Objects" pane.

See also [inventoryverbs](#inventoryverbs).

## drop

"drop" is an attribute that can be either [boolean](/reference/attributes/types#boolean) or [script](/reference/attributes/types#script).

-   If boolean, a value of "true" means the object can be dropped, and "false" means the object cannot be dropped. When the player drops the object, or tries to, Quest Viva prints a default response from the DropSuccessful or DropUnsuccessful template. If there is a [dropmsg](#dropmsg) attribute, it prints that.
-   If script, the script will be run when the user tries to drop the object.

See also [take](#take), [dropmsg](#dropmsg).

## dropmsg

"dropmsg" is a [string](/reference/attributes/types#string) attribute, specifying the text to print when the user drops (or tries to drop) the object. Only applicable if the [drop](#drop) attribute is [boolean](/reference/attributes/types#boolean).

## echohyperlinks

"echohyperlinks" is a [boolean](/reference/attributes/types#boolean) attribute. If it is "true", and the player uses an object hyperlink, the copy of the command also has a hyperlink. The game shows this copy as "\>" and then the command text.

For example if the user clicks an "apple" object and selects "Eat" from the display verbs menu, the echoed command looks like:

     &gt; eat apple

If echohyperlinks is on, this copy of the command also has an "apple" hyperlink. The player can choose from the display verbs menu there, and does not have to scroll back up.

## edible

The "edible" type implements an "eat" verb for an object. If [showhealth](#showhealth) is on, eating the object can increase or decrease the player's health. The "eathealth" attribute, an [int](/reference/attributes/types#int), gives the amount.

## editor_object

The editor uses it to know which objects are rooms, and which are objects in rooms.

## editor_room

The editor uses it to know which objects are rooms, and which are objects in rooms.

## enablehyperlinks

"enablehyperlinks" is a [boolean](/reference/attributes/types#boolean) attribute specifying whether hyperlinks are enabled in the game.

## enter

"enter" is a [script](/reference/attributes/types#script) attribute. It is run every time that a player enters an object (room), *after* the room description is printed.

See also [beforefirstenter](#beforefirstenter), [firstenter](#firstenter), [onexit](#onexit).

## exitslistprefix

"exitslistprefix" is a [string](/reference/attributes/types#string) attribute, specifying text to print in the room description before the list of exits. If not specified, it defaults to the value of the GoListHeader template ("You can go").

## female

The "female" type is defined in CoreTypes.aslx. It sets the [gender](#gender) and [article](#article) as appropriate for a female character, and sets the [displayverbs](#displayverbs) to "Look at" and "Speak to".

## femaleplural

The "femaleplural" type is defined in CoreTypes.aslx. It sets the [gender](#gender) and [article](#article) as appropriate for female (plural) characters, and sets the [displayverbs](#displayverbs) to "Look at" and "Speak to".

## fontfiles

"fontfiles" is a [stringlist](/reference/attributes/types#stringlist) attribute of the game. It is the font files in the game's folder that the player loads when the game starts, such as `lora.font.css`. Each is a stylesheet with the `@font-face` rules for one font, with the font itself in them. The Appearance tab's **Fonts...** dialog adds the files and looks after this list - see [The game's own fonts](/customise/look-and-feel#the-games-own-fonts). It is available in games saved as version 610 or later.

## firstenter

"firstenter" is a [script](/reference/attributes/types#script) attribute. It is run the first time that a player enters an object (room), *after* the room description is printed.

Quest Viva keeps track of whether a room has been visited before by checking the value of the [visited](#visited) attribute.

See also [beforefirstenter](#beforefirstenter), [enter](#enter), [visited](#visited).

## gender

"gender" is a [string](/reference/attributes/types#string) attribute. In English games it is usually "it" for inanimate objects, or "he" or "she" for characters.

It is usually used when constructing default responses, for example "**He** says nothing", "**It** is already closed", etc.

See also [article](#article).

## give

"give" is an attribute that can be either a [scriptdictionary](/reference/attributes/types#scriptdictionary) or [string](/reference/attributes/types#string).

-   If not specified, the object cannot be given objects.
-   If a [scriptdictionary](/reference/attributes/types#scriptdictionary), the keys of the dictionary specify objects that can be given to this object. The script values specify scripts to run when that object is given.
-   If a [string](/reference/attributes/types#string), that string is printed whenever an object is given to this object.

The player must be carrying the other object. If not, neither the script nor the string is used.

See also [useon](#useon), [giveanything](#giveanything).

## giveanything

"giveanything" is a [script](/reference/attributes/types#script) attribute. It is the fallback for [give](#give) - if the object being used does not appear in the "give" list, this script if specified will run instead. The script can read the "object" variable to see what object is being used.

## givesingle

"givesingle" is a [script](/reference/attributes/types#script) attribute. It is run when the player types "give (object)" on its own.

## giveto

"giveto" is an attribute that can be either a [scriptdictionary](/reference/attributes/types#scriptdictionary) or [string](/reference/attributes/types#string).

It works in the same way as [give](#give), but it defines a "give A to B" relationship the other way around. You put "give" on object B, but you put "giveto" on object A.

See also [givetoanything](#givetoanything).

## givetoanything

"givetoanything" is a [script](/reference/attributes/types#script) attribute. It is the fallback for [giveto](#giveto) - if the object being used does not appear in the "giveto" list, this script if specified will run instead. The script can read the "object" variable to see what object is being used.

## grid_border

"grid\_border" is a [string](/reference/attributes/types#string) attribute. It specifies the HTML colour name to use for the border colour for this room on the map.

## grid_bordersides

"grid\_bordersides" is an [int](/reference/attributes/types#int) attribute. It specifies which sides of the square should be drawn for this room on the map.

You shouldn't need to set this directly, as there are types set up to make it easier to choose the correct value.

The default (as defined by [defaultobject](#defaultobject)) draws all four sides of the square. To draw different sides, use one of these types:

gridborder\_path\_ew  
An East-West path (so draw top and bottom)

gridborder\_path\_e  
A path goes East (so draw top, bottom, left)

gridborder\_path\_w  
A path goes West (so draw top, bottom, right)

gridborder\_path\_ns  
A North-South path (so draw left and right)

gridborder\_path\_n  
A path goes North (so draw left, right, bottom)

gridborder\_path\_s  
A path goes South (so draw left, right, top)

The attribute value itself encodes the sides as individual bits (for NESW).

## grid_borderwidth

"grid\_borderwidth" is an [int](/reference/attributes/types#int) attribute. It specifies the width of this room's border on the map, in pixels.

## grid_fill

"grid\_fill" is a [string](/reference/attributes/types#string) attribute. It specifies the HTML colour name to use for the fill colour for this room on the map.

## grid_image

"grid\_image" is a [string](/reference/attributes/types#string) attribute. It specifies a picture file to draw over this room's fill colour on the map, cropped to fit the room, under its border and label. It is only drawn by the player interface for games saved as version 610 or later.

## grid_label

"grid\_label" is a [string](/reference/attributes/types#string) attribute. It specifies the text to display in the centre of this room on the map.

## grid_length

"grid\_length" is an [int](/reference/attributes/types#int) attribute. It specifies the length (in grid units) of this room on the map.

## grid_parent_offset_auto

"grid\_parent\_offset\_auto" is a [boolean](/reference/attributes/types#boolean) attribute. It specifies whether to display this room in the default position on the map. If set to false, use [grid\_parent\_offset\_x](#grid_parent_offset_x) and [grid\_parent\_offset\_y](#grid_parent_offset_y) to specify where this room should appear in relation to its parent room.

## grid_parent_offset_x

"grid\_parent\_offset\_x" is an [int](/reference/attributes/types#int) attribute. It specifies the offset of this room from its parent on the X axis.

## grid_parent_offset_y

"grid\_parent\_offset\_y" is an [int](/reference/attributes/types#int) attribute. It specifies the offset of this room from its parent on the Y axis.

## grid_render

"grid\_render" is a [boolean](/reference/attributes/types#boolean) attribute. The Core library uses it to keep track of which rooms have been drawn on the grid, so you shouldn't set it yourself.

## grid_width

"grid\_width" is an [int](/reference/attributes/types#int) attribute. It specifies the width (in grid units) of this room on the map.

## gridmap

"gridmap" is a [boolean](/reference/attributes/types#boolean) attribute. If set to "true", the automatically generated grid-based map is displayed.

## hidechildren

"hidechildren" is a [boolean](/reference/attributes/types#boolean) attribute. On a container object, "true" means that the children of this object are not in scope until the player looks at it. When the player looks at the object, "hidechildren" changes to "false", so the children are in scope.

## hidefrominventory

"hidefrominventory" is a [boolean](/reference/attributes/types#boolean) attribute. If it is true, the object and its contents are not in the "inventory" command's output or the "Inventory" pane while the player carries it. It stays in [ScopeInventory](/reference/functions/scope#scopeinventory), so the player can still refer to it and drop it.

## inroomdescription

"inroomdescription" is a [string](/reference/attributes/types#string) attribute, used when [appendobjectdescription](#appendobjectdescription) is on. It is a sentence added to the description of the object's room. The object is then not in the room's list of objects, because the description already mentions it. The visible objects in it are listed in its place.

This only happens when the room's [description](#description) is text. A script description gets nothing appended, and its objects are listed as usual; the script can call [GetInRoomDescriptions](/reference/functions/core#getinroomdescriptions) to include the sentences itself.

## inventoryverbs

"inventoryverbs" is a [stringlist](/reference/attributes/types#stringlist) attribute. It is the verbs that show when the player clicks the object's hyperlink while the object is in the inventory. For example, this happens after the player types "inventory". The verbs also appear as buttons when the object is selected in the "Inventory" pane.

See also [displayverbs](#displayverbs).

## isopen

"isopen" is a [boolean](/reference/attributes/types#boolean) attribute - a value of "true" means the object is open, and a value of "false" means the object is closed.

## key

"key" is an [object](/reference/attributes/types#object) attribute, used for locked containers to specify which object is the "key" object that unlocks this object.

## languageid

"languageid" is a [string](/reference/attributes/types#string) attribute. It is metadata specifying the game's language code - this will be used by the textadventures.co.uk site to filter games by language.

## lightstrength

"lightstrength" is a [string](/reference/attributes/types#string) attribute specifying the level of illumination this object provides.

Valid values are:

weak  
The object will be shown when the room is dark, but other objects in the room will not be shown

strong  
The object will illuminate the room, showing other objects even if they are not themselves light sources

## listchildren

"listchildren" is a [boolean](/reference/attributes/types#boolean) attribute, specifying whether to list child objects when this object is looked at or opened.

See also [listchildrenprefix](#listchildrenprefix).

## listchildrenprefix

"listchildrenprefix" is a [string](/reference/attributes/types#string) attribute, used when listing children of an object. It only applies when [listchildren](#listchildren) is set. The default is the ObjectContains template.

## listposition

"listposition" is an [int](/reference/attributes/types#int) attribute. When the game's [objectlistorder](#objectlistorder) is "custom", it sets where the object goes in lists of objects. Lower numbers come first, and objects without one come after those with one. You set it on the object's _Setup_ tab, as "Position in lists of objects".

## locked

"locked" is a [boolean](/reference/attributes/types#boolean) attribute, used on a container to specify that it is locked.

## lockmessage

"lockmessage" is a [string](/reference/attributes/types#string) attribute, used to specify the text to print when the player locks the container. If not specified, the LockMessage template is the default.

See also [unlockmessage](#unlockmessage).

## look

"look" is an attribute that can be either [string](/reference/attributes/types#string) or [script](/reference/attributes/types#script). It specifies what happens when the player looks at the object.

-   If not specified, the DefaultObjectDescription template is printed ("Nothing out of the ordinary").
-   If [string](/reference/attributes/types#string), that is printed.
-   If [script](/reference/attributes/types#script), that is run.

## lookonly

"lookonly" is a [boolean](/reference/attributes/types#boolean) attribute on an exit. If it is true, the exit is not in the exit list that the player sees ([GetExitsList](/reference/functions/scope#getexitslist)), or on the map. The player can't go through it, and if they try, they get the same response as for a direction that doesn't exist. It's meant for an exit that is only there for "look", such as "look north", not for moving between rooms.

## male

The "male" type is defined in CoreTypes.aslx. It sets the [gender](#gender) and [article](#article) as appropriate for a male character, and sets the [displayverbs](#displayverbs) to "Look at" and "Speak to".

## maleplural

The "maleplural" type is defined in CoreTypes.aslx. It sets the [gender](#gender) and [article](#article) as appropriate for male (plural) characters, and sets the [displayverbs](#displayverbs) to "Look at" and "Speak to".

## mapbackgroundheight

"mapbackgroundheight" is a [double](/reference/attributes/types#double) attribute. It specifies the height of the [mapbackgroundimage](#mapbackgroundimage) picture, in grid squares. The default is 10.

## mapbackgroundimage

"mapbackgroundimage" is a [string](/reference/attributes/types#string) attribute. It specifies a picture file to show under the rooms on the map. The picture is stretched over the rectangle that [mapbackgroundx](#mapbackgroundx), [mapbackgroundy](#mapbackgroundy), [mapbackgroundwidth](#mapbackgroundwidth) and [mapbackgroundheight](#mapbackgroundheight) give, on the level that [mapbackgroundlevel](#mapbackgroundlevel) gives. When the game changes one of these attributes, the map shows the change. If mapbackgroundimage is empty or not set, there is no background picture.

The picture is only drawn by the player interface for games saved as version 610 or later, not by the [classic interface](/customise/classic/). See [A background picture](/howto/rooms/map#a-background-picture).

## mapbackgroundlevel

"mapbackgroundlevel" is an [int](/reference/attributes/types#int) attribute. It specifies the level of the map that the [mapbackgroundimage](#mapbackgroundimage) picture is on: the `z` coordinate of the rooms on that level. The default is 0, the level of the room where the player starts.

## mapbackgroundwidth

"mapbackgroundwidth" is a [double](/reference/attributes/types#double) attribute. It specifies the width of the [mapbackgroundimage](#mapbackgroundimage) picture, in grid squares. The default is 10.

## mapbackgroundx

"mapbackgroundx" is a [double](/reference/attributes/types#double) attribute. It specifies where the left edge of the [mapbackgroundimage](#mapbackgroundimage) picture is, in grid squares from the left edge of the room where the player starts. The default is -5.

## mapbackgroundy

"mapbackgroundy" is a [double](/reference/attributes/types#double) attribute. It specifies where the top edge of the [mapbackgroundimage](#mapbackgroundimage) picture is, in grid squares from the top edge of the room where the player starts. The default is -5.

## mapplayerimage

"mapplayerimage" is a [string](/reference/attributes/types#string) attribute. It specifies a picture file to show where the player is on the map, in place of the dot. The picture is 24 pixels across, in the centre of the player's room. When the game changes mapplayerimage, the map draws the new picture. If it is empty or not set, the map shows the dot. It is only drawn by the player interface for games saved as version 610 or later, not by the [classic interface](/customise/classic/).

## mapscale

"mapscale" is an [int](/reference/attributes/types#int) attribute. It specifies the length in pixels of one grid unit.

## mapsize

"mapsize" is an [int](/reference/attributes/types#int) attribute. It specifies the height in pixels of the map display area.

## mapzoom

"mapzoom" is a [double](/reference/attributes/types#double) attribute. It sets how far the map starts zoomed in. 1 is the size that [mapscale](#mapscale) gives, and 2 is twice as big. The default is 1.

The player can still zoom anywhere from 0.1 to 10. Text and lines get bigger with the zoom, but not with mapscale. When the game changes mapzoom, the map zooms to the new value. A saved game starts at the zoom in its mapzoom.

## maxobjects

"maxobjects" is an [int](/reference/attributes/types#int) attribute, used when the [container\_limited](#container_limited) type is in use for a limited container. It specifies the maximum number of objects that can be placed inside the container.

## maxscore

"maxscore" is an [int](/reference/attributes/types#int) attribute of the `game` object. When [showscore](#showscore) is on, it is the most points the player can get, and the status pane shows the score out of it, such as "Score: 5/10". If it is 0 or not set, the status pane shows only the score. It isn't added to a score that the game gives a format of its own, such as `Points: !`. See [Score, health and money](/howto/score/score-health-money#showing-the-maximum-score).

## menubackground

"menubackground" is a [string](/reference/attributes/types#string) attribute which should be set to a valid HTML colour name. It specifies the default background colour for menus.

## menufont

"menufont" is a [string](/reference/attributes/types#string) attribute which should be set to a valid font name. It specifies the font for menus. Leave it unset, as a new game does, for the interface font (with the classic interface, Arial). Arial counts as unset.

## menufontsize

"menufontsize" is an [int](/reference/attributes/types#int) attribute. It specifies the font size for menus, in points. Leave it unset, as a new game does, for the game's text size (with the classic interface, 9). 9 counts as unset.

## menuforeground

"menuforeground" is a [string](/reference/attributes/types#string) attribute which should be set to a valid HTML colour name. It specifies the default text colour for menus.

## menuhoverbackground

"menuhoverbackground" is a [string](/reference/attributes/types#string) attribute which should be set to a valid HTML colour name. It specifies the background colour to use when hovering over a menu item.

## menuhoverforeground

"menuhoverforeground" is a [string](/reference/attributes/types#string) attribute which should be set to a valid HTML colour name. It specifies the text colour to use when hovering over a menu item.

## multiplecommands

"multiplecommands" is a [boolean](/reference/attributes/types#boolean) attribute of the game object. If set to true, the player can enter several commands on one line, separated by ".", for example "take key. unlock door. north". It defaults to false. In the editor it is the "Allow input of multiple commands in one line separated by ." option on the Features tab of the game object.

The input is split on "." before it is parsed, so this cannot be combined with [aliases](#alias) containing a full stop. An object aliased "Mr. Smith" gets split in two, and "x Mr. Smith" is parsed as "x Mr" followed by "Smith". The same applies to clicked hyperlinks whose text contains a dot. If your game uses aliases like these, leave multiplecommands turned off.

## namedfemale

The "namedfemale" type is equivalent to [female](#female), but also turns off [usedefaultprefix](#usedefaultprefix) so no prefix is displayed. Use this for named female characters, e.g. "Sue".

## namedmale

The "namedmale" type is equivalent to [male](#male), but also turns off [usedefaultprefix](#usedefaultprefix) so no prefix is displayed. Use this for named male characters, e.g. "Bob".

## nokeymessage

"nokeymessage" is a [string](/reference/attributes/types#string) attribute, used with locked containers. Quest Viva prints it when the player tries to lock or unlock the object without the [key](#key) object in their inventory. If not specified, the NoKey template is used.

## objectlistorder

"objectlistorder" is a [string](/reference/attributes/types#string) attribute of the game. It sets the order of the objects in the Inventory and Places and Objects panes, the "inventory" command and the list of objects in a room or container:

- not set: the order they arrived in, the default. Objects start in the game file's order, and an object that moves goes to the end of its new place.
- "alphabetical": by the name that the panes show, ignoring capital letters.
- "custom": by each object's [listposition](#listposition), lowest first. Objects without one come after, in the order they arrived in.

You set it on the game's _Interface_ tab, as "Order of objects". See [Lists of objects](/customise/look-and-feel#lists-of-objects).

## objectslistprefix

"objectslistprefix" is a [string](/reference/attributes/types#string) attribute, used when printing the room description, before the list of objects in the room. If not specified it defaults to the SeeListHeader template ("You can see").

## onclose

"onclose" specifies the [script](/reference/attributes/types#script) to run after the object is closed.

## ondrop

"ondrop" specifies the [script](/reference/attributes/types#script) to run after the object is dropped.

## onexit

"onexit" is a [script](/reference/attributes/types#script) attribute. It is run every time that a player leaves an object (room).

See also [enter](#enter).

## onlock

"onlock" specifies the [script](/reference/attributes/types#script) to run after the object is locked.

## onopen

"onopen" specifies the [script](/reference/attributes/types#script) to run after the object is opened.

## onswitchoff

"onswitchoff" specifies the [script](/reference/attributes/types#script) to run after the object is switched off.

## onswitchon

"onswitchon" specifies the [script](/reference/attributes/types#script) to run after the object is switched on.

## ontake

"ontake" specifies the [script](/reference/attributes/types#script) to run after the object is taken.

## onunlock

"onunlock" specifies the [script](/reference/attributes/types#script) to run after the object is unlocked.

## open

"open" is a [boolean](/reference/attributes/types#boolean) attribute specifying whether the object can be opened.

See also [openscript](#openscript), [close](#close).

## openable

The "openable" type is defined in CoreTypes.aslx.

It marks the object as [openable](#open) and [closeable](#close), and adds "Open" and "Close" to the [displayverbs](#displayverbs), but it is *not* a container type. It is intended for objects which can be opened and closed but which are not containers, for example windows and doors.

## openscript

"openscript" is a [script](/reference/attributes/types#script) attribute. If specified, when the object is opened, the script will run. If not specified, the object will be opened automatically.

See also [open](#open).

## parent

"parent" is an [object](/reference/attributes/types#object) attribute, specifying the parent of the object.

It does not normally need to be included in the XML, as the convention is to nest child elements within their parent. This will implicitly set the "parent" attribute on all child elements.

## parserignoreprefixes

"parserignoreprefixes" is a [stringlist](/reference/attributes/types#stringlist) attribute. It is a list of words that the parser ignores at the start of object names, for example "the", "a" and "an".

## picture (attribute)

"picture" is a [string](/reference/attributes/types#string) attribute specifying the filename of the picture to display in the static picture frame when the player enters this room.

## plural

The "plural" type is defined in CoreTypes.aslx. It sets the [gender](#gender) and [article](#article) as appropriate for plural inanimate objects.

## pov_alias

"pov\_alias" is a [string](/reference/attributes/types#string) attribute. When an object becomes the player object, the [alias](#alias) will be set to this value.

## pov_alt

"pov\_alt" is a [stringlist](/reference/attributes/types#stringlist) attribute. When an object becomes the player object, the [alt](#alt) attribute will be set to this value.

## pov_article

"pov\_article" is a [string](/reference/attributes/types#string) attribute. When an object becomes the player object, the [article](#article) attribute will be set to this value.

## pov_gender

"pov\_gender" is a [string](/reference/attributes/types#string) attribute. When an object becomes the player object, the [gender](#gender) attribute will be set to this value.

## pov_look

"pov\_look" can be a [string](/reference/attributes/types#string) or [script](/reference/attributes/types#script). When an object becomes the player object, the [look](#look) attribute will be set to this value.

## prefix

"prefix" is a [string](/reference/attributes/types#string) attribute, specifying text which appears before the object name when it is printed in a room description.

See also [suffix](#suffix).

## scenery

"scenery" is a [boolean](/reference/attributes/types#boolean) attribute. If set to true, the object is not automatically listed in room descriptions or in the "Places and Objects" list. It is still within [ScopeVisible](/reference/functions/scope#scopevisible) though, so the player can look at and interact with the object.

## selfuseanything

"selfuseanything" is a [script](/reference/attributes/types#script) attribute. It is the fallback for [selfuseon](#selfuseon) - if the object being used does not appear in the "selfuse" list, this script if specified will run instead. The script can read the "object" variable to see what object is being used.

## selfuseon

"selfuseon" is an attribute that can be either a [scriptdictionary](/reference/attributes/types#scriptdictionary) or [string](/reference/attributes/types#string).

It works in the same way as [useon](#useon), but it defines a "use A on B" relationship the other way around. You put "useon" on object B, but you put "selfuseon" on object A.

See also [selfuseanything](#selfuseanything).

## setbackgroundopacity

"setbackgroundopacity" is a [boolean](/reference/attributes/types#boolean) attribute. If set to true, the opacity specified in [backgroundopacity](#backgroundopacity) will be applied.

## showdescriptiononenter

"showdescriptiononenter" is a [boolean](/reference/attributes/types#boolean) attribute specifying whether the room description is automatically displayed when the player enters a room.

## showhealth

"showhealth" is a [boolean](/reference/attributes/types#boolean) attribute. If set to true, a health status variable will be created for each player (POV) object.

## showpanes

"showpanes" is a [boolean](/reference/attributes/types#boolean) attribute specifying whether the panes on the right of the screen ("Inventory", "Places and Objects" and "Compass") should be displayed.

## showscore

"showscore" is a [boolean](/reference/attributes/types#boolean) attribute. If set to true, a score status variable will be created on the game object.

## start

"start" is a [script](/reference/attributes/types#script) attribute specifying script to run when the game begins.

## statusattributes

"statusattributes" is a [stringlist](/reference/attributes/types#stringlist) attribute, only applicable for the [game](/reference/elements#game) and [player](/howto/player/player-object) objects. See [Status attributes](/reference/attributes/status).

## suffix

"suffix" is a [string](/reference/attributes/types#string) attribute, specifying text which appears after the object name when it is printed in a room description.

See also [prefix](#prefix).

## surface

The "surface" type is defined in CoreTypes.aslx. It implements a surface by setting up the object as a transparent, open container which cannot be closed.

## switchable

The "switchable" type is defined in CoreTypes.aslx.

It marks the object as switched off ([switchedon](#switchedon) = false), and adds "turn on/switch on" and "turn off/switch off" verbs to the object. These provide a default implementation so that sensible responses are printed when the player tries to switch on an object twice etc. The verbs simply toggle the state of the [switchedon](#switchedon) attribute. You can use [onswitchon](#onswitchon) and [onswitchoff](#onswitchoff) to trigger events in the game when the player switches the object on or off.

## switchedoffdesc

"switchedoffdesc" is a [string](/reference/attributes/types#string) attribute, specifying additional text to print after the object description when the object is switched off.

See also [switchedondesc](#switchedondesc).

## switchedon

"switchedon" is a [boolean](/reference/attributes/types#boolean) attribute specifying whether the object is switched on.

## switchedondesc

"switchedondesc" is a [string](/reference/attributes/types#string) attribute, specifying additional text to print after the object description when the object is switched on.

See also [switchedoffdesc](#switchedoffdesc).

## switchoffmsg

"switchoffmsg" is a [string](/reference/attributes/types#string) attribute, specifying text to print when the user switches off the object. If not specified, the SwitchedOff template is printed.

See also [switchonmsg](#switchonmsg).

## switchonmsg

"switchonmsg" is a [string](/reference/attributes/types#string) attribute, specifying text to print when the user switches on the object. If not specified, the SwitchedOn template is printed.

See also [switchoffmsg](#switchoffmsg).

## take

"take" is an attribute that can be either [boolean](/reference/attributes/types#boolean) or [script](/reference/attributes/types#script).

-   If boolean, a value of "true" means the object can be taken, and "false" means the object cannot be taken. When the player takes the object, or tries to, Quest Viva prints a default response from the TakeSuccessful or TakeUnsuccessful template. If there is a [takemsg](#takemsg) attribute, it prints that.
-   If script, the script will be run when the user tries to take the object.

See also [drop](#drop), [takemsg](#takemsg).

## takemsg

"takemsg" is a [string](/reference/attributes/types#string) attribute, specifying the text to print when the user takes (or tries to take) the object. Only applicable if the [take](#take) attribute is [boolean](/reference/attributes/types#boolean).

## tell

"tell" is a [scriptdictionary](/reference/attributes/types#scriptdictionary). Keys are topics, and values are the scripts to run when the object is told about that topic.

See also [Tutorial: Ask and Tell](/tutorial/more-things-to-do-with-objects#ask-and-tell), [telldefault](#telldefault), [ask](#ask).

## telldefault

"telldefault" is a [script](/reference/attributes/types#script) which is the default script to run when an object is told about a topic. If none of the topics in the [tell](#tell) scriptdictionary match the player's input, the telldefault script is run.

## transparent

"transparent" is a [boolean](/reference/attributes/types#boolean) attribute. If "true", it means that objects inside the container can be seen (but not reached) even when the container is closed.

## underlinehyperlinks

"underlinehyperlinks" is a [boolean](/reference/attributes/types#boolean) attribute. If set to true, hyperlinks will be underlined.

## unlockmessage

"unlockmessage" is a [string](/reference/attributes/types#string) attribute, used to specify the text to print when the player unlocks the container. If not specified, the UnlockMessage template is the default.

See also [lockmessage](#lockmessage).

## use

"use" is a [script](/reference/attributes/types#script) attribute, specifying script to run when the player types "use (object)"

## useanything

"useanything" is a [script](/reference/attributes/types#script) attribute. It is the fallback for [useon](#useon) - if the object being used does not appear in the "useon" list, this script if specified will run instead. The script can read the "object" variable to see what object is being used.

## usedefaultprefix

"usedefaultprefix" is a [boolean](/reference/attributes/types#boolean) attribute. If it is true, Quest Viva ignores the object's [prefix](#prefix), and uses a default prefix. In English games, this is "a" or "an".

## useframe

"useframe" is a [boolean](/reference/attributes/types#boolean) attribute specifying whether a static picture frame should be displayed above the game text.

No longer used - all games can use the static picture frame, without having to turn this attribute on.

## useon

"useon" is an attribute that can be either a [scriptdictionary](/reference/attributes/types#scriptdictionary) or [string](/reference/attributes/types#string).

-   If not specified, objects cannot be used on this object.
-   If a [scriptdictionary](/reference/attributes/types#scriptdictionary), the keys of the dictionary specify objects that can be used on this object. The script values specify scripts to run when that object is used.
-   If a [string](/reference/attributes/types#string), that string is printed whenever an object is used on this object.

See also [give](#give), [useanything](#useanything).

## visible

"visible" is a [boolean](/reference/attributes/types#boolean) attribute. If set to false, the object is not displayed - the effect is the same as if the object's parent is set to null.

## visited

"visited" is a [boolean](/reference/attributes/types#boolean) attribute. Quest Viva's core library sets the "visited" attribute of a room to true when the player enters it, just after the room's [firstenter](#firstenter) script. If a script moves the player away before that point, the room is not marked as visited. You don't usually need to set it yourself, but you can read it to see if the player has been to a room.

## volume

"volume" is an [int](/reference/attributes/types#int) attribute. It specifies the volume of the object. This can then be used with [container\_limited](#container_limited) to limit the size of objects which can be put inside a container.
