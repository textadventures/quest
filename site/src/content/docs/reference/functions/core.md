---
title: "Core.aslx functions"
sidebar:
  order: 13
---

Functions with very specific effects in the game world.

## AddDescriptionLine
```quest
AddDescriptionLine (string description so far, string line)
```

Returns a [string](/reference/attributes/types#string). Building-block used to assemble a multi-line description: if **line** is non-empty, any text already accumulated in **description so far** is printed immediately (via [msg](/reference/script-commands#msg)) and the description is reset to just **line**; if **line** is empty, **description so far** is returned unchanged. This lets you print each non-blank line as its own paragraph while collapsing blank lines, by repeatedly calling it and printing whatever's left over at the end.

## AddToInventory
```quest
AddToInventory (object)
```

Moves the object to the inventory. This simply sets the object's parent to the current player, so:

```quest
AddToInventory(myobject)
```

is equivalent to

```quest
myobject.parent = game.pov
```

## AllowPlayerLeaving
```quest
AllowPlayerLeaving ()
```

Lets the player go through exits again after [PreventPlayerLeaving](#preventplayerleaving). Equivalent to `game.pov.notallowedtoexit = null`.

## AllowSaving
```quest
AllowSaving ()
```

Lets the player save again after [PreventSaving](#preventsaving). Sets `game.cansave` to true and removes `game.cansavemessage`.

## BeforeCommandParameters
```quest
dictionary BeforeCommandParameters (object cmd, dictionary params)
```

Returns a copy of **params**, a command's parameters, with `cmd` added and set to **cmd**. [RunCommand](#runcommand) and [RunObjectBeforeCommand](#runobjectbeforecommand) use it to build the variables a [Before command script](/howto/commands/before-command#writing-the-script) gets.

## CanReachThrough
```quest
CanReachThrough (object)
```

Returns a [boolean](/reference/attributes/types#boolean) - **true** if the player can reach through the object.

## CanSeeThrough
```quest
CanSeeThrough (object)
```

Returns a [boolean](/reference/attributes/types#boolean) - **true** if the player can see through the object.

## ChangePOV
```quest
ChangePOV (object)
```

Switches the current player object (point of view) to the given object, which must already have a parent (e.g. be placed somewhere in the game world). Triggers `OnEnterRoom` for the new POV's location. See [Changing the player object](/howto/player/player-object/) for a full walkthrough.

## CheckDarkness
```quest
CheckDarkness()
```

Returns a [boolean](/reference/attributes/types#boolean) - **true** if the player is in a room which is dark and has no strong lightsources in it. It also records the answer in the room's `darklevel` attribute as it goes.

See also [SetDark](#setdark), [SetLight](#setlight), [SetObjectLightstrength](#setobjectlightstrength), [SetExitLightstrength](#setexitlightstrength)

## CloneObjectAndInitialise
```quest
CloneObjectAndInitialise (object)
```

Returns an [object](/reference/attributes/types#object). Clones the object using [CloneObject](/reference/functions/objects#cloneobject) and, if the clone has an `_initialise_` script, runs it. Useful for prototype objects that need to set up their own state (e.g. random stats) each time a new copy is created, rather than only when moved into a room - see also [CloneObjectAndMoveHere](/reference/functions/objects#cloneobjectandmovehere).

## FinishTurn
```quest
FinishTurn ()
```

Ends the current turn: runs turn scripts (if `game.runturnscripts` is set and they haven't been suppressed), then updates status attributes and darkness/hyperlink state for the next command. Quest Viva calls this automatically after each player command; you would only call it yourself if you're driving a "turn" from custom code that bypasses the normal command loop.

## FormatContentsList
```quest
FormatContentsList (string pre-list, object parent, string pre-final, string post-list, boolean include scenery)
```

Returns a [string](/reference/attributes/types#string) containing a formatted list of the direct children of **parent**. This is the shared implementation behind [FormatObjectList](#formatobjectlist) (`include scenery` false) and [FormatInventoryList](#formatinventorylist) (`include scenery` true) - call one of those instead unless you specifically need a third scenery-filtering behaviour.

## FormatContentsListExcluding
```quest
FormatContentsListExcluding (string pre-list, object parent, string pre-final, string post-list, boolean include scenery, objectlist exclude)
```

Like [FormatContentsList](#formatcontentslist), but leaves out the objects in **exclude** at any depth. Anything visible inside an excluded object is listed in its place. [FormatObjectList](#formatobjectlist) uses it to leave out objects that have an [in-room description](/reference/attributes/all#inroomdescription).

## FormatExitList
```quest
FormatExitList (string pre-list, objectlist exits, string pre-final, string post-list)
```

Returns a [string](/reference/attributes/types#string) containing a formatted list of exits.

For example, this:

```quest
FormatExitList("You can go", ScopeExits(), "or", ", if you like.")
```

may return output like this:

> You can go east, west or south, if you like.

## FormatInventoryList
```quest
FormatInventoryList (string pre-list, object parent, string pre-final, string post-list)
```

Returns a [string](/reference/attributes/types#string) containing a formatted list of what **parent** is carrying, for the "inventory" command. Unlike [FormatObjectList](#formatobjectlist), scenery-flagged objects are always included: "scenery" means "don't clutter the room description with this", not "don't tell the player they're holding it".

## FormatObjectList
```quest
FormatObjectList (string pre-list, object parent, string pre-final, string post-list)
```

Returns a [string](/reference/attributes/types#string) containing a formatted list of objects.

Used by [ShowRoomDescription](#showroomdescription) to list what is in the room, and by the "look at" handling to list what is inside a container. The "inventory" command uses [FormatInventoryList](#formatinventorylist) instead, because it needs scenery included.

FormatObjectList will display children of listed objects within brackets, if the parent object can be seen through.

When **parent** is the room the player is in and [InRoomDescriptionsShown](#inroomdescriptionsshown) is true, objects with an [in-room description](/reference/attributes/all#inroomdescription) are left out, as the room description already mentions them.

For example, this:

```quest
FormatObjectList("You can see", player.parent, "and", "in this room.")
```

may return output like this:

> You can see a sofa, a lamp, a box (containing a diary and a pen) and a kitten in this room.

All object names will be hyperlinked to show a menu of verbs - [displayverbs](/reference/attributes/all#displayverbs) for objects in the room, or [inventoryverbs](/reference/attributes/all#inventoryverbs) for anything the player is carrying, chosen automatically by [GetDisplayVerbs](#getdisplayverbs).

## GetBlockingObject
```quest
GetBlockingObject (object)
```

Returns the [object](/reference/attributes/types#object) which is preventing the player from reaching the specified object.

If an object is in [ScopeVisible](/reference/functions/scope#scopevisible) but not in [ScopeReachable](/reference/functions/scope#scopereachable), then it may be inside a container where the player can see it but not reach it. You can call the GetBlockingObject function to find out what is "blocking" the player from reaching the object. It will be the top-most parent which the player cannot reach through.

## GetClone
```quest
GetClone (object prototype, object parent)
```

Returns the [object](/reference/attributes/types#object) among **parent**'s direct children whose `prototype` attribute points to **prototype**, or [null](/reference/attributes/types#null) if there isn't one. **parent** is optional and defaults to the current player. Useful for finding a previously-made clone (see [CloneObject](/reference/functions/objects#cloneobject)) instead of creating a new one.

## GetDefiniteName
```quest
GetDefiniteName (object)
```

Returns a [string](/reference/attributes/types#string) containing the full displayed name of an object, prefixed with "the" if it is neither a named male or a named female.

## GetDisplayAlias
```quest
GetDisplayAlias (object)
```

Returns a [string](/reference/attributes/types#string) containing the displayed version of the object name. This will be the [alias](/reference/attributes/all#alias), if the object has one, otherwise it will just be the object name.

## GetDisplayName
```quest
GetDisplayName (object)
```

Returns a [string](/reference/attributes/types#string) containing the full displayed name of an object.

This will be the [prefix](/reference/attributes/all#prefix) + the result from [GetDisplayAlias](#getdisplayalias) + the [suffix](/reference/attributes/all#suffix).

## GetDisplayNameLink

For Quest 5.3 and earlier:

```quest
GetDisplayNameLink (object, string type, stringlist verbs)
```

For Quest 5.4 and later, there is no verbs parameter:

```quest
GetDisplayNameLink (object, string type)
```

Returns a [string](/reference/attributes/types#string) containing the full displayed name of an object.

This will be the [prefix](/reference/attributes/all#prefix) + the result from [GetDisplayAlias](#getdisplayalias) + the [suffix](/reference/attributes/all#suffix).

If type is not an empty string (and, in Quest 5.3 and earlier, a verbs list is specified), the result will include the display alias wrapped in an \<object\> tag complete with verbs. This will mean the Quest Viva interface will display a hyperlinked object name with a menu of verbs. In Quest 5.4 and later, the [displayverbs](/reference/attributes/all#displayverbs) or [inventoryverbs](/reference/attributes/all#inventoryverbs) are picked up automatically depending on the object's parent.

## GetDisplayVerbs
```quest
GetDisplayVerbs (object)
```

Returns a [stringlist](/reference/attributes/types#stringlist) with the current display verbs for the object. If the object is in the current player's inventory, the [inventoryverbs](/reference/attributes/all#inventoryverbs) are used as a base, otherwise the [displayverbs](/reference/attributes/all#displayverbs) are used. If [autodisplayverbs](/reference/attributes/all#autodisplayverbs) is turned on, any verbs set up for the object will be added to the list returned.

## GetInRoomDescriptionObjects
```quest
GetInRoomDescriptionObjects ()
```

Returns an [objectlist](/reference/attributes/types#objectlist) of the visible objects not carried by the player that have a non-empty [inroomdescription](/reference/attributes/all#inroomdescription).

## GetInRoomDescriptions
```quest
GetInRoomDescriptions ()
```

Returns a [string](/reference/attributes/types#string) of the [in-room descriptions](/reference/attributes/all#inroomdescription) of everything in [GetInRoomDescriptionObjects](#getinroomdescriptionobjects), joined with spaces. [GetRoomDescription](#getroomdescription) appends it to a text room description. A room whose description is a script gets nothing appended, and can call this to print the sentences where it wants them:

```quest
msg ("A quiet study, lined with books. " + GetInRoomDescriptions())
```

The objects are still listed under "You can see" in that case. To leave them out, make them [scenery](/reference/attributes/all#scenery).

## GetListDisplayAlias
```quest
GetListDisplayAlias (object)
```

Returns a [string](/reference/attributes/types#string) containing the displayed version of the object name to use in the object panes. This will be the listalias, if the object has one, otherwise it will be the result of [GetDisplayAlias](#getdisplayalias).

## GetNonTransparentParent
```quest
GetNonTransparentParent (object)
```

Returns the first [object](/reference/attributes/types#object) in the parent hierarchy that is non-transparent. If the object specified in the parameter is the player, then it is the limit of what the player can see out of - usually the object that represents the current room.

So if the player gets onto a platform within a room, or is inside a transparent box within the room, you can still find out the overall parent room by calling this function.

## GetRoomDescription
```quest
GetRoomDescription ()
```

Returns a [string](/reference/attributes/types#string) containing the full formatted description of the current room (the current player's parent) - the same text [ShowRoomDescription](#showroomdescription) would print, including the dark-room fallback from [CheckDarkness](#checkdarkness). Useful if you want the description as text rather than having it printed immediately, e.g. to include it in a menu or a saved log.

## GetVolume
```quest
GetVolume (object, boolean inclusiveobject)
```

Returns the volume of an object with all its children.

If **inclusiveobject** is false, then the volume of all objects within **object** is returned without the volume of **object** itself.

If **inclusiveobject** is true, then the volume of all objects within **object** is returned inclusive the volume of **object** itself.

## Got
```quest
Got (object)
```

Returns a [boolean](/reference/attributes/types#boolean) - **true** if the player has the specified object. This is just a convenient shortcut to seeing if it is within the list returned by [ScopeInventory](/reference/functions/scope#scopeinventory).

## GridSquareClick
```quest
GridSquareClick (integer x, integer y)
```

Override hook for [grid maps](/howto/rooms/map): the default implementation does nothing. Copy this function into your game and give it a body to handle clicks on a grid map square, using the clicked square's coordinates.

## HelperCloseObject
```quest
HelperCloseObject (object)
```

Closes the object. This simply sets the [isopen](/reference/attributes/all#isopen) attribute to false.

See also [HelperOpenObject](#helperopenobject)

## HelperOpenObject
```quest
HelperOpenObject (object)
```

Opens the object. This simply sets the [isopen](/reference/attributes/all#isopen) attribute to true.

See also [HelperCloseObject](#helpercloseobject)

## InRoomDescriptionsShown
```quest
InRoomDescriptionsShown ()
```

Returns a [boolean](/reference/attributes/types#boolean) - **true** if the room description for the player's current room will include the [in-room descriptions](/reference/attributes/all#inroomdescription): [appendobjectdescription](/reference/attributes/all#appendobjectdescription) is on, the room's description (or dark-room description, in the dark) is text rather than a script, and the automatic room description includes it.

## IsSwitchedOn
```quest
IsSwitchedOn (object)
```

Returns a [boolean](/reference/attributes/types#boolean) - true if the object is switched on.

This function simply reads the [switchedon](/reference/attributes/all#switchedon) attribute of the object.

## ListParents
```quest
ListParents (object)
```

Returns an [objectlist](/reference/attributes/types#objectlist) of all parents of an object - the object's direct parent, the parent's parent, and so on.

## MoveObjectHere
```quest
MoveObjectHere (object)
```

Moves the object to the current player's room. Equivalent to `object.parent = game.pov.parent`. See also [MoveObject](/reference/functions/objects#moveobject) to move an object to an arbitrary parent, and [AddToInventory](#addtoinventory) to move it into the player's inventory instead.

## MultipleObjectPrefix
```quest
string MultipleObjectPrefix (object obj, boolean ismultiple)
```

Returns what a command that handles several objects starts each object's messages with: the object's display alias followed by `": "` if **ismultiple** is true, as in `photo: You pick it up.`, and `""` otherwise. See [Handling multiple items](/howto/commands/multiple-items#accepting-all-in-your-own-command).

## PreventPlayerLeaving
```quest
PreventPlayerLeaving (string message)
```

Stops the player going through any exit: each one prints **message** instead. An empty string uses the default message, "You can't go anywhere right now." Sets `game.pov.notallowedtoexit`, so it stays with that player object if you change the POV. Scripts can still move the player. Undo it with [AllowPlayerLeaving](#allowplayerleaving). See [Stopping the player leaving](/howto/rooms/doors#stopping-the-player-leaving).

## PreventSaving
```quest
PreventSaving (string message)
```

Stops the player saving until [AllowSaving](#allowsaving): typing SAVE prints **message** instead, and the Save button's saved games show it and only offer loading. An empty string uses the default message, "You can't save right now." Sets [game.cansave](/reference/attributes/all#cansave) to false and [game.cansavemessage](/reference/attributes/all#cansavemessage) to **message**. See [Stopping the player saving](/howto/player/saving).

## RunCommand
```quest
RunCommand (object cmd, dictionary params)
```

Runs the command **cmd** with the parameters **params**: first the [Before command scripts](/howto/commands/before-command#which-scripts-run-and-in-what-order), and then, unless one of them called [StopCommand](#stopcommand), the command's own script. **params** holds the command's `object`, `text` and so on, as the command's script would get them. The parser calls this once it has matched a command and found its objects.

## RunObjectBeforeCommand
```quest
boolean RunObjectBeforeCommand (object obj, string prefix)
```

For a command that handles several objects itself, such as TAKE ALL: runs **obj**'s [Before command script](/howto/commands/before-command#several-objects-at-once), with `object` set to **obj** and `prefix` to **prefix**. Returns `false` if the script called [StopCommand](#stopcommand), in which case the command should skip **obj**. Call it before printing anything about the object.

## SetDark
```quest
SetDark(room)
```

Set a **room** to dark. Objects and Exits can't be seen unless there is a lightsource object in this room.

See also [SetLight](#setlight), [SetObjectLightstrength](#setobjectlightstrength),[SetExitLightstrength](#setexitlightstrength), [CheckDarkness](#checkdarkness)

## SetExitLightstrength
```quest
SetExitLightstrength(exit, string value)
```

Define an **exit** as a lightsource. A possible **value** is:

"" (empty string) : exit is not a lightsource and is not visible in a dark room

"weak" : exit is visible in a dark room

"strong" : exit enlightens a dark room, so the normal room description is shown

See also [SetDark](#setdark), [SetLight](#setlight), [SetObjectLightstrength](#setobjectlightstrength), [CheckDarkness](#checkdarkness)

## SetLight
```quest
SetLight(room)
```

Set a **room** to light.

See also [SetDark](#setdark), [SetObjectLightstrength](#setobjectlightstrength), [SetExitLightstrength](#setexitlightstrength), [CheckDarkness](#checkdarkness)

## SetObjectLightstrength
```quest
SetObjectLightstrength(object, string value)
```

Define an **object** as a lightsource. A possible **value** is:

"" (empty string) : object is not a lightsource and is not visible in a dark room

"weak" : object is visible in a dark room

"strong" : object enlightens a dark room, so the normal room description is shown

See also [SetDark](#setdark), [SetLight](#setlight), [SetExitLightstrength](#setexitlightstrength), [CheckDarkness](#checkdarkness)

## ShowRoomDescription
<b>Internal function to Core.aslx</b> - games should not normally need to call internal functions.

```quest
ShowRoomDescription ()
```

Does not return a value.

## StopCommand
```quest
StopCommand ()
```

Called from a [Before command script](/howto/commands/before-command): the command has been dealt with, so no further Before command scripts run and the command's own script doesn't run. It still counts as a turn.

## SwitchOff
```quest
SwitchOff (object)
```

Switches off the specified object, simply by setting the [switchedon](/reference/attributes/all#switchedon) property to false.

## SwitchOn
```quest
SwitchOn (object)
```

Switches on the specified object, simply by setting the [switchedon](/reference/attributes/all#switchedon) property to true.

## WhereAmI
```quest
WhereAmI (string platform name)
```

Sets the `questplatform` attribute on `game` to the given string. Despite the name, this has nothing to do with the player's location - nothing in the current engine reads `questplatform` back, so this is a legacy hook rather than something new games need to call.
