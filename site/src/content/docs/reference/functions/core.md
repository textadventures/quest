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

Returns a [string](/reference/attributes/types#string). Use it to make a description with more than one line.

- If **line** is not empty, it prints **description so far** with [msg](/reference/script-commands#msg), if that is not empty. Then it returns **line**.
- If **line** is empty, it returns **description so far** with no change.

Call it for each line, and print what it returns at the end. That way each line that isn't blank gets its own paragraph, and blank lines are removed.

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

Makes the given object the current player object (point of view). The object must already have a parent, so it must be somewhere in the game world. It runs `OnEnterRoom` for the new player's location. See [Changing the player object](/howto/player/player-object/).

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

Returns an [object](/reference/attributes/types#object). Clones the object with [CloneObject](/reference/functions/objects#cloneobject). If the clone has an `_initialise_` script, it runs it. Use it for a prototype object that needs to set up each new copy, for example with random stats. See also [CloneObjectAndMoveHere](/reference/functions/objects#cloneobjectandmovehere).

## FinishTurn
```quest
FinishTurn ()
```

Ends the current turn. It runs the turn scripts, if `game.runturnscripts` is set and no script stopped them. Then it updates the status attributes, the darkness and the object links for the next command. Quest Viva calls it after each player command. You should only call it yourself if your own code makes a "turn" outside the usual command loop.

## FormatContentsList
```quest
FormatContentsList (string pre-list, object parent, string pre-final, string post-list, boolean include scenery)
```

Returns a [string](/reference/attributes/types#string) with a formatted list of the direct children of **parent**. [FormatObjectList](#formatobjectlist) calls it with `include scenery` false, and [FormatInventoryList](#formatinventorylist) calls it with `include scenery` true. Usually, call one of those.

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

Returns a [string](/reference/attributes/types#string) containing a formatted list of what **parent** is carrying, for the "inventory" command. Unlike [FormatObjectList](#formatobjectlist), it always includes scenery objects. "Scenery" means "don't put this in the room description", not "don't tell the player that they're holding this".

## FormatObjectList
```quest
FormatObjectList (string pre-list, object parent, string pre-final, string post-list)
```

Returns a [string](/reference/attributes/types#string) containing a formatted list of objects.

Used by [ShowRoomDescription](#showroomdescription) to list what is in the room, and by the "look at" handling to list what is inside a container. The "inventory" command uses [FormatInventoryList](#formatinventorylist) instead, because it needs scenery included.

FormatObjectList will display children of listed objects within brackets, if the parent object can be seen through.

If **parent** is the player's room and [InRoomDescriptionsShown](#inroomdescriptionsshown) is true, the list doesn't include objects with an [in-room description](/reference/attributes/all#inroomdescription), because the room description already has them.

For example, this:

```quest
FormatObjectList("You can see", player.parent, "and", "in this room.")
```

may return output like this:

> You can see a sofa, a lamp, a box (containing a diary and a pen) and a kitten in this room.

Each object name is a link that shows a menu of verbs. [GetDisplayVerbs](#getdisplayverbs) chooses the verbs. They are the [displayverbs](/reference/attributes/all#displayverbs) for objects in the room, or the [inventoryverbs](/reference/attributes/all#inventoryverbs) for objects that the player carries.

## GetBlockingObject
```quest
GetBlockingObject (object)
```

Returns the [object](/reference/attributes/types#object) which is preventing the player from reaching the specified object.

An object can be in [ScopeVisible](/reference/functions/scope#scopevisible) but not in [ScopeReachable](/reference/functions/scope#scopereachable). For example, it can be in a container that the player can see into, but not reach into. GetBlockingObject tells you what stops the player. It is the top parent that the player cannot reach through.

## GetClone
```quest
GetClone (object prototype, object parent)
```

Returns the [object](/reference/attributes/types#object) that is a direct child of **parent** and has its `prototype` attribute set to **prototype**. If there is none, it returns [null](/reference/attributes/types#null). **parent** is optional, and is the current player if you don't give it. Use it to find a clone that you made before (see [CloneObject](/reference/functions/objects#cloneobject)) instead of making a new one.

## GetDefiniteName
```quest
GetDefiniteName (object)
```

Returns a [string](/reference/attributes/types#string) containing the full displayed name of an object, with "the" at the start. There is no "the" for a named male or a named female, or if the name is "me" or "you".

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

If type is not an empty string, the result puts the display alias in an \<object\> tag with verbs. In Quest 5.3 and earlier, you must also give a verbs list. Then the player shows the object name as a link with a menu of verbs. In Quest 5.4 and later, the object's parent decides whether the menu uses the [displayverbs](/reference/attributes/all#displayverbs) or the [inventoryverbs](/reference/attributes/all#inventoryverbs).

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

Returns the first [object](/reference/attributes/types#object) in the parent hierarchy that is not transparent. If the parameter is the player, this is the limit of what the player can see out of. It's usually the current room.

For example, the player might be on a platform in a room, or in a transparent box in a room, and this function still gives you the room.

## GetRoomDescription
```quest
GetRoomDescription ()
```

Returns a [string](/reference/attributes/types#string) with the full formatted description of the current room, which is the current player's parent. It is the same text that [ShowRoomDescription](#showroomdescription) prints. In the dark, it gives the dark-room description, from [CheckDarkness](#checkdarkness). Use it when you want the description as text, without printing it straight away.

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

Returns a [boolean](/reference/attributes/types#boolean) - **true** if the description of the player's room will include the [in-room descriptions](/reference/attributes/all#inroomdescription). For this, all of these must be true:

- [appendobjectdescription](/reference/attributes/all#appendobjectdescription) is on.
- The room's description is text, not a script. In the dark, this is the dark-room description.
- The automatic room description includes the description.

## IsCurrentCommand
```quest
IsCurrentCommand (command)
```

Returns a [boolean](/reference/attributes/types#boolean) - **true** if **command** is the latest command that ran. Give it the command itself, by its name without quotes, not a string. Use it in a turn script, or in anything else the command causes, to check what the player just did:

```quest
if (not IsCurrentCommand(Listen)) {
  msg ("You can hear something moving in the dark.")
}
```

It stays true until another command runs. So it's still true in a turn script that runs after the player answers a menu that the command showed, and in a timer that runs between commands. Input that doesn't run a command, such as a command that the game doesn't understand or a `*` comment, doesn't change it. It's false before the player's first command. See [What the player did this turn](/howto/time/time-turns-and-timers#what-the-player-did-this-turn).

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

Returns the text at the start of each object's messages, for a command that handles several objects. If **ismultiple** is true, this is the object's display alias and `": "`, as in `photo: You pick it up.`. If not, it is `""`. See [Handling multiple items](/howto/commands/multiple-items#accepting-all-in-your-own-command).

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

Runs the command **cmd** with the parameters **params**. First it runs the [Before command scripts](/howto/commands/before-command#which-scripts-run-and-in-what-order). Then it runs the command's own script, if none of them called [StopCommand](#stopcommand). The **params** dictionary holds the command's `object`, `text` and so on, as the command's script would get them. The parser calls this once it has matched a command and found its objects.

## RunObjectBeforeCommand
```quest
boolean RunObjectBeforeCommand (object obj, string prefix)
```

For a command that handles several objects itself, such as TAKE ALL: runs **obj**'s [Before command script](/howto/commands/before-command#several-objects-at-once), with `object` set to **obj** and `prefix` to **prefix**. Returns `false` if the script called [StopCommand](#stopcommand), in which case the command should skip **obj**. Call it before printing anything about the object.

## SetDark
```quest
SetDark(room)
```

Set a **room** to dark. Objects and Exits cannot be seen unless there is a lightsource object in this room.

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

Called from a [Before command script](/howto/commands/before-command): the command has been dealt with, so no further Before command scripts run and the command's own script does not run. It still counts as a turn.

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

Sets the `questplatform` attribute on `game` to the given string. It is not about the player's location. Nothing in the current engine reads `questplatform`, and new games don't need it.
