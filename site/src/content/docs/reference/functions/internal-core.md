---
title: "Internal Core.aslx functions"
sidebar:
  order: 14
---

Most games should not need to call these directly.

## _DoRemove
```quest
_DoRemove(object)
```

## _DoWear
```quest
_DoWear(object)
```

## _GetList
```quest
_GetList(char, slot)
```

## _GetOuterForGarment
```quest
_GetOuterForGarment(char, garment)
```

## _GetSlotArmour
```quest
_GetSlotArmour(char, slot)
```

## _GetWornClothingLocation
```quest
_GetWornClothingLocation()
```

## _HtmlAttribute
```quest
_HtmlAttribute(text)
```

## _IsKeyFor
```quest
_IsKeyFor(object, key)
```

## _OopsCorrectedCommand
```quest
_OopsCorrectedCommand(newtext)
```

## _SetGarmentAlias
```quest
_SetGarmentAlias(object)
```

## _SetMultistate
```quest
_SetMultistate(object)
```

## _SetVerbList
```quest
_SetVerbList(garment, list, s)
```

## _SetVerbsForGarment
```quest
_SetVerbsForGarment(garment)
```

## _TopLevelInstr
```quest
_TopLevelInstr(text, separator)
```

## AddAccentToken
```quest
AddAccentToken (tokens, owncolours)
```

## AddExternalStylesheet
```quest
AddExternalStylesheet(stylesheet)
```

## AddFontFiles
```quest
AddFontFiles ()
```

Loads the game's own fonts, the files listed in [fontfiles](/reference/attributes/all#fontfiles). Called when the game starts.

## AddListedObjectBranch
```quest
AddListedObjectBranch (result, obj, children)
```

Used by [SortListedObjectTree](/reference/functions/list#sortlistedobjecttree). Adds **obj** to **result**, then the objects listed under it in the dictionary **children**, sorted, each followed by its own.

## AddMenuTokens
```quest
AddMenuTokens (tokens)
```

## AddPanesThemeTokens
```quest
AddPanesThemeTokens (tokens, theme)
```

## AddSchemeToken
```quest
AddSchemeToken (tokens, name, attribute, darkattribute, prefix, dark)
```

## AddStatusAttributeItems
```quest
AddStatusAttributeItems (items, element, statusAttributes)
```

## AddStatusAttributesForElement
```quest
AddStatusAttributesForElement (status, element, statusAttributes)
```

## AddSurfaceTokens
```quest
AddSurfaceTokens (tokens, dark)
```

## AddToResolvedNames
```quest
AddToResolvedNames(var, result)
```

## AddUIToken
```quest
AddUIToken (tokens, name, value)
```

## BlockingMessage
```quest
BlockingMessage(blocked, prefix)
```

## CheckLimits
```quest
CheckLimits(object, prefix)
```

## ClearMenu
```quest
ClearMenu()
```

## ClearPageDialogueState
```quest
ClearPageDialogueState()
```

## CloseObject
```quest
CloseObject (object)
```

## CommandLink
```quest
CommandLink (string command, string link text)
```

Returns a [string](/reference/attributes/types#string) containing the XML required to display a hyperlink. When the hyperlink is clicked, the specified player command will be run. For example:

```quest
msg (CommandLink("undo", "Click here to undo the previous turn"))
```

outputs a link titled "Click here to undo the previous turn" - when clicked, the "undo" player command is run.

See also: [ObjectLink](#objectlink)

## CompareNames
```quest
CompareNames(name, value, obj, fullmatches, partialmatches)
```

## ContainsAccessible
```quest
ContainsAccessible (object parent, object child, boolean reachable)
```

Returns a [boolean](/reference/attributes/types#boolean).

## ContainsReachable
```quest
ContainsReachable (object parent, object child)
```

Returns a [boolean](/reference/attributes/types#boolean).

## ContainsVisible
```quest
ContainsVisible (object parent, object child)
```

Returns a [boolean](/reference/attributes/types#boolean).

## CreateGiveMenuList
```quest
CreateGiveMenuList(object)
```

## CreateUseMenuList
```quest
CreateUseMenuList(object)
```

## DisableMenu
```quest
DisableMenu()
```

## DisableMenuOutputSection
```quest
DisableMenuOutputSection(section)
```

## DisambiguationMatches
```quest
DisambiguationMatches(input)
```

## DisplayHttpLink
```quest
DisplayHttpLink(string displaylink,string url, boolean https)
```

Displays a weblink in the gamewindow. Clicking on **displaylink** will open the **url** in an external webbrowser. You can specify to use HTTPS or not.

## DoAskTell
```quest
DoAskTell(object, text, property, defaultscript, defaulttemplate)
```

## DoDrop
```quest
DoDrop(object, ismultiple)
```

## DoTake
```quest
DoTake(object, ismultiple)
```

## EndOutputSection
```quest
EndOutputSection(name)
```

## EscapeQuotes
```quest
EscapeQuotes(s)
```

## FormatStatusAttribute
```quest
FormatStatusAttribute(attr, value, format)
```

## FormatTextStyle
```quest
FormatTextStyle(colour, defaultcolour, omitdefaults)
```

## GenerateMenuChoices
```quest
GenerateMenuChoices(dictionary, objects)
```

## GetColourAttribute
```quest
GetColourAttribute(attribute)
```

## GetCommandBarFormat
```quest
GetCommandBarFormat()
```

## GetCoordinateOwner
```quest
GetCoordinateOwner(playerobject)
```

## GetCurrentLinkTextFormat
```quest
GetCurrentLinkTextFormat()
```

## GetCurrentTextFormat
```quest
GetCurrentTextFormat(colour)
```

## GetDefaultPrefix
```quest
GetDefaultPrefix(object)
```

The language library defines this function. When an object uses [usedefaultprefix](/reference/attributes/all#usedefaultprefix), Core calls it to get the default prefix, such as "a" or "an" in English.

## GetDescriptor
```quest
GetDescriptor(object)
```

## GetInventoryObjectsList
```quest
GetInventoryObjectsList()
```

Used by Quest Viva to display the "Inventory" pane. Returns [ScopeInventory](/reference/functions/scope#scopeinventory) without any object flagged [hidefrominventory](/reference/attributes/all#hidefrominventory), or anything inside one, in the order that [SortListedObjectTree](/reference/functions/list#sortlistedobjecttree) gives. Games saved before this function existed fall back to ScopeInventory.

## GetKeywordsMatchStrength
```quest
GetKeywordsMatchStrength(keywords, input)
```

## GetLinkTextColour
```quest
GetLinkTextColour()
```

## GetLinkTextFormat
```quest
GetLinkTextFormat(colour)
```

## GetListableChildren
```quest
GetListableChildren(parent, includeScenery, exclude)
```

## GetPlacesObjectsList
```quest
GetPlacesObjectsList()
```

Required by Quest Viva so it can display the "Places and Objects" list. Returns [ScopeVisibleNotHeldNotScenery](/reference/functions/scope#scopevisiblenotheldnotscenery) with the player object excluded, in the order that [SortListedObjectTree](/reference/functions/list#sortlistedobjecttree) gives.

## GetScope
```quest
GetScope(variable, value, objtype)
```

## GetScoping
```quest
GetScoping(scopestring, variable)
```

## GetTaggedName
```quest
GetTaggedName (object, string type, stringlist verbs)
```

Returns a [string](/reference/attributes/types#string).

**This function was removed in Quest 5.4**

## GetUIDefault
```quest
GetUIDefault(name)
```

## GetUniqueElementName
```quest
GetUniqueElementName (string element name)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) containing the specified name - if necessary with a number added to ensure it is an unused element name.

## Grid_AddNewShapePoint
```quest
Grid_AddNewShapePoint (int x, int y)
```

On the map, adds a new point to a shape. To draw a custom shape, call this function for each point on the shape, then call [Grid\_DrawShape](#grid_drawshape) to complete the drawing.

## Grid_CalculateMapCoordinates

```quest
Grid_CalculateMapCoordinates (room, playerobject)
```

## Grid_ClearAllLayers
```quest
Grid_ClearAllLayers ()
```

Removes the rooms from the map, and everything drawn onto the map itself rather than onto the custom drawing layer, which it leaves alone. Call [Grid_Redraw](#grid_redraw) afterwards to draw the rooms again. The map forgets what it removed, so it is not drawn again when a saved game is loaded.

## Grid_ClearCustomLayer
```quest
Grid_ClearCustomLayer ()
```

Removes everything drawn on the custom drawing layer (see [Grid_ShowCustomLayer](#grid_showcustomlayer)), leaving the map itself alone. To remove the rooms and what is drawn on the map itself, use [Grid_ClearAllLayers](#grid_clearalllayers).

In the [classic interface](/customise/classic/) this has no effect, because nothing is ever drawn onto the custom layer there.

## Grid_DrawArrow
```quest
Grid_DrawArrow (string id, int x1, int y1, int x2, int y2, string border, int borderwidth)
```

On the map, draws an arrow of the specified border colour and thickness from (x1,y1) to (x2,y2). The id is arbitrary - if reused, the existing arrow with the same id will be removed.

## Grid_DrawArrowBetweenRooms
```quest
Grid_DrawArrowBetweenRooms (string id, object from, object to, string border, int borderwidth)
```

Draws an arrow like [Grid_DrawArrow](#grid_drawarrow), from the middle of one room to the middle of the other, wherever the map puts them. As with [Grid_GetRoomX](#grid_getroomx), the player does not have to reach the rooms first. But it is an error if no exit goes to one of them from the rooms on the map. See [Where a room is](/howto/rooms/map#where-a-room-is).

## Grid_DrawBackground
```quest
Grid_DrawBackground
```

Draws the game's background picture on the map, from [mapbackgroundimage](/reference/attributes/all#mapbackgroundimage) and the attributes that say where it goes. If mapbackgroundimage is empty, it takes away the background picture. The map runs it when it starts, and when one of those attributes changes. Clearing the map with [Grid_ClearAllLayers](#grid_clearalllayers) does not take away the picture. See [A background picture](/howto/rooms/map#a-background-picture).

## Grid_DrawGridLines
```quest
Grid_DrawGridLines (int x1, int y1, int x2, int y2, string border)
```

On the map, draws a grid with line of the specified border from (x1,y1) to (x2,y2). The grid has no id, so it cannot be removed on its own later; use [Grid_DrawGridLinesWithId](#grid_drawgridlineswithid) for that.

## Grid_DrawGridLinesWithId
```quest
Grid_DrawGridLinesWithId (string id, int x1, int y1, int x2, int y2, string border)
```

Draws grid lines like [Grid_DrawGridLines](#grid_drawgridlines), with an id. The id is arbitrary, and shared with arrows, lines, squares and shapes: if reused, the existing drawing with the same id is removed. Remove it with [Grid_RemoveDrawing](#grid_removedrawing). In the [classic interface](/customise/classic/) the id is ignored.

## Grid_DrawImage
```quest
Grid_DrawImage (string id, string url, int x, int y, int width, int height)
```

On the map, draws the image from the specified URL, with its top-left corner at (x,y), stretched to the given width and height. The id is arbitrary - if you re-use the same id, the existing image is moved, resized and given the new picture. In the [classic interface](/customise/classic/) it keeps its original picture.

Positions and sizes are in grid squares, not pixels. The width of a grid square in pixels is the map's scale. It is 30 by default, and you set it on the game's _Interface_ tab. A room is one square unless you change its size. The first room is drawn at (0,0), so this draws an image the size of a room just to the right of it:

```quest
Grid_DrawImage ("picture", GetFileURL("picture.png"), 1, 0, 1, 1)
```

In the classic interface the numbers must be whole - a width of 0.5 is rounded down to 0, and nothing is drawn. To draw an image at roughly its own size in pixels, choose a map scale that suits it. See [Drawing on the map](/howto/rooms/map#drawing-on-the-map) for the other drawing functions.

## Grid_DrawingArgs

```quest
Grid_DrawingArgs (count, a1, a2, a3, a4, a5, a6)
```

Used by the drawing functions to record a drawing's arguments, so it can be drawn again when a saved game is loaded.

## Grid_DrawLine
```quest
Grid_DrawLine (int x1, int y1, int x2, int y2, string border, int borderwidth)
```

On the map, draws a line of the specified border colour and thickness from (x1,y1) to (x2,y2). The line has no id, so it cannot be removed on its own later; use [Grid_DrawLineWithId](#grid_drawlinewithid) for that.

## Grid_DrawLineWithId
```quest
Grid_DrawLineWithId (string id, int x1, int y1, int x2, int y2, string border, int borderwidth)
```

Draws a line like [Grid_DrawLine](#grid_drawline), with an id. The id is arbitrary, and shared with arrows, grid lines, squares and shapes: if reused, the existing drawing with the same id is removed. Remove it with [Grid_RemoveDrawing](#grid_removedrawing). In the [classic interface](/customise/classic/) the id is ignored.

## Grid_DrawPlayerInRoom

```quest
Grid_DrawPlayerInRoom(room)
```

Draws the room, and marks the player in it: with the game's [mapplayerimage](/reference/attributes/all#mapplayerimage) picture if it has one, and with a dot if not.

## Grid_DrawRoom
```quest
Grid_DrawRoom (room, redraw, playerobject)
```

## Grid_DrawShape
```quest
Grid_DrawShape (string id, string border, string fill, double opacity)
```

On the map, draws an arbitrary shape. First, specify all points using [Grid\_AddNewShapePoint](#grid_addnewshapepoint). Then call this function to place the drawing on the grid, with the specified border and fill colour and opacity between 0 and 1. The id is arbitrary - if reused, an existing shape will be replaced with this one.

## Grid_DrawSquare
```quest
Grid_DrawSquare (string id, int x, int y, int width, int height, string text, string fill)
```

On the map, draws a square at (x,y) with the specified width and height. A fill colour and some text to display in the centre of the square can also be specified.

## Grid_DrawSvg
```quest
Grid_DrawSvg (string instance id, string symbol id, int x, int y, int width, int height)
```

On the map, draws the specified SVG file (the symbol id must have been previously loaded using [Grid\_LoadSvg](#grid_loadsvg)). As with [Grid\_DrawImage](#grid_drawimage), positions and sizes are in grid squares. The instance id is arbitrary - if you re-use the same instance id, the existing symbol is moved, resized and given the new SVG. In the [classic interface](/customise/classic/) it keeps its original SVG.

## Grid_FindRoomCoordinates

```quest
Grid_FindRoomCoordinates (object room)
```

Returns a dictionary of the room's x, y and z on the map for `game.pov`. It returns null if no exit goes to the room from a room on the map. Used by [Grid_GetRoomX](#grid_getroomx) and the functions like it.

## Grid_ForgetDrawings

```quest
Grid_ForgetDrawings (boolean custom)
```

Forgets the recorded drawings on the custom drawing layer, or on the map itself, so they aren't drawn again when a saved game loads. Used by [Grid_ClearCustomLayer](#grid_clearcustomlayer) and [Grid_ClearAllLayers](#grid_clearalllayers).

## Grid_GetGridCoordinateForPlayer
```quest
Grid_GetGridCoordinateForPlayer(playerobject, room, coordinate)
```

## Grid_GetPlayerCoordinateDictionary
```quest
Grid_GetPlayerCoordinateDictionary(playerobject)
```

## Grid_GetPlayerCoordinatesForRoom
```quest
Grid_GetPlayerCoordinatesForRoom(playerobject, room)
```

## Grid_GetRoomBooleanForPlayer
```quest
Grid_GetRoomBooleanForPlayer(playerobject, room, attribute)
```

## Grid_GetRoomCentreX
```quest
double Grid_GetRoomCentreX (object room)
```

Returns the x coordinate of the middle of the room on the map, in grid squares. See [Grid_GetRoomX](#grid_getroomx).

## Grid_GetRoomCentreY
```quest
double Grid_GetRoomCentreY (object room)
```

Returns the y coordinate of the middle of the room on the map, in grid squares. See [Grid_GetRoomX](#grid_getroomx).

## Grid_GetRoomX
```quest
double Grid_GetRoomX (object room)
```

Returns the x coordinate of the room's top-left corner on the map, in grid squares, for drawing on the map. [Grid_GetRoomY](#grid_getroomy) gives the y coordinate, and [Grid_GetRoomCentreX](#grid_getroomcentrex) and [Grid_GetRoomCentreY](#grid_getroomcentrey) the room's middle.

For a room that the player has not reached yet, it gives the position where the map will put it. It uses the exits from the rooms that are already on the map, and does not change the map. It is an error if no exit goes to the room from those rooms. The map only places such a room when the player gets there. See [Where a room is](/howto/rooms/map#where-a-room-is).

## Grid_GetRoomY
```quest
double Grid_GetRoomY (object room)
```

Returns the y coordinate of the room's top-left corner on the map, in grid squares. See [Grid_GetRoomX](#grid_getroomx).

## Grid_LoadSvg
```quest
Grid_LoadSvg (string data, string id)
```

Loads an SVG file and associates it with an id, so it can subsequently be drawn on the map using [Grid\_DrawSvg](#grid_drawsvg).

The data parameter is the raw file data for the SVG file - you can load a string with file data using the [GetFileData](/reference/functions/general#getfiledata) function.

## Grid_RecordDrawing

```quest
Grid_RecordDrawing (call, kind, id, args)
```

Used by the drawing functions to record a drawing, so it can be drawn again when a saved game is loaded.

## Grid_Redraw

```quest
Grid_Redraw
```

## Grid_RemoveDrawing
```quest
Grid_RemoveDrawing (string id)
```

Removes the drawing with this id from the map, on the custom layer or on a map level. The drawing can be an arrow, square, shape, SVG drawing or image. It can also be a line or grid lines from [Grid_DrawLineWithId](#grid_drawlinewithid) or [Grid_DrawGridLinesWithId](#grid_drawgridlineswithid). If an SVG drawing or image shares the id with one of the others, all of them are removed. Does nothing if nothing has the id, and in the [classic interface](/customise/classic/).

## Grid_ReplayDrawing

```quest
Grid_ReplayDrawing (drawing)
```

Draws one recorded drawing again. Used by [Grid_ReplayDrawings](#grid_replaydrawings).

## Grid_ReplayDrawings

```quest
Grid_ReplayDrawings
```

Draws again what the game's scripts drew on the map, each on its own layer. It also shows or hides the custom drawing layer, as it was before. Called when a saved game is loaded, after [Grid_Redraw](#grid_redraw).

## Grid_RoomNotOnMapMessage

```quest
string Grid_RoomNotOnMapMessage (object room)
```

The error message for a room that [Grid_GetRoomX](#grid_getroomx) and the functions like it cannot find on the map.

## Grid_SetCentre
```quest
Grid_SetCentre (int x, int y)
```

Scrolls the grid map so that (x, y) is centred in the view. The map goes back to following the player when they next move.

## Grid_SetGridCoordinateForPlayer
```quest
Grid_SetGridCoordinateForPlayer(playerobject, room, coordinate, value)
```

## Grid_SetRoomBooleanForPlayer
```quest
Grid_SetRoomBooleanForPlayer(playerobject, room, coordinate, value)
```

## Grid_SetScale

```quest
Grid_SetScale(scale)
```

## Grid_SetZoom

```quest
Grid_SetZoom (double zoom)
```

Zooms the map in or out. 1 is the size that the game's [mapscale](/reference/attributes/all#mapscale) gives, and 2 is twice as big. The zoom must be from 0.1 to 10. The player can still zoom in and out from there. The function stores the zoom in [mapzoom](/reference/attributes/all#mapzoom), so a saved game starts at it.

## Grid_ShowCustomLayer
```quest
Grid_ShowCustomLayer (boolean visible)
```

Shows or hides the custom drawing layer, which sits on top of the map. While it is shown, [Grid_DrawImage](#grid_drawimage), [Grid_DrawSquare](#grid_drawsquare), [Grid_DrawLine](#grid_drawline) and the other drawing functions draw onto it rather than onto the map. Hiding it hides what is on it without clearing it.

In the [classic interface](/customise/classic/) this has no effect. The custom layer stays hidden, and the drawing functions draw on the map itself, on the player's level.

## HandleCommand
```quest
HandleCommand (command)
```

Parses the specified command.

## HandleGiveTo
```quest
HandleGiveTo(object1, object2)
```

## HandleMenuTextResponse
```quest
HandleMenuTextResponse(input)
```

## HandleMultiVerb
```quest
HandleMultiVerb(object, property, object2, default)
```

## HandleNextCommandQueueItem
```quest
HandleNextCommandQueueItem()
```

## HandlePageTextResponse
```quest
HandlePageTextResponse(input)
```

## HandleSingleCommand
```quest
HandleSingleCommand(command)
```

## HandleSingleCommandPattern
```quest
HandleSingleCommandPattern(command, thiscommand, varlist)
```

## HandleUseOn
```quest
HandleUseOn(object1, object2)
```

## HasDarkColours
```quest
HasDarkColours()
```

## HasDefaultColours
```quest
HasDefaultColours()
```

## HasLightOnlyColours
```quest
HasLightOnlyColours()
```

## HasOwnColours
```quest
HasOwnColours()
```

## HasSurfaceColours
```quest
HasSurfaceColours()
```

## HideOutputSection
```quest
HideOutputSection(name)
```

## HidePreviousTurnOutput
```quest
HidePreviousTurnOutput()
```

Hides the output that was shown for the previous turn, leaving only the current turn's text visible in the transcript.

## InitAuthorHooks
```quest
InitAuthorHooks
```

Called by InitInterface. Applies again what the interface functions such as [SetPaneVisible](/reference/functions/user-interface#setpanevisible) and [AddPane](/reference/functions/user-interface#addpane) kept on the game, after starting or loading it.

Does not return a value.

## InitConjugation
```quest
InitConjugation()
```

## InitInterface
```quest
InitInterface
```

Does not return a value.

If the game or a library has a function called InitInterface, Quest Viva calls it when the game starts. It also calls it when a saved game loads.

Core.aslx defines an implementation of a InitInterface function. It does the following:

-   sets up the default game fonts and colours
-   sets up compass direction names
-   sets titles of panes ("Inventory", "Places and Objects" etc.)
-   shows or hides panes depending on the [showpanes](/reference/attributes/all#showpanes) option

## InitPOV
```quest
InitPOV(oldPOV, newPOV)
```

## InitStatusAttributes
```quest
InitStatusAttributes()
```

## InitTextDefaults
```quest
InitTextDefaults (tokens)
```

## InitVerbsList
```quest
InitVerbsList
```

## IsDefaultColour
```quest
IsDefaultColour(colour, default)
```

## IsGameRunning
```quest
IsGameRunning ()
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [boolean](/reference/attributes/types#boolean) indicating whether the game is currently running (i.e. false when the game has finished).

## IsLightOnlyColour
```quest
IsLightOnlyColour (attribute, darkattribute)
```

## JS_GridSquareClick
```quest
JS_GridSquareClick(parameterstring)
```

## JSSafe
```quest
JSSafe(s)
```

## ListObjectContents
```quest
ListObjectContents(object)
```

Lists the contents of the specified object, only if [isopen](/reference/attributes/all#isopen) and [listchildren](/reference/attributes/all#listchildren) are set.

## LocationBarImageToken
```quest
string LocationBarImageToken()
```

## MapPOVCoordinate
```quest
MapPOVCoordinate(sourcedata, targetdata, name, offset)
```

## MapPOVCoordinates
```quest
MapPOVCoordinates(source, target)
```

## MenuOptionKeyForText
```quest
MenuOptionKeyForText(input)
```

## MenuOptionText
```quest
MenuOptionText(key)
```

## MergePOVCoordinates
```quest
MergePOVCoordinates()
```

## NameHasWords
```quest
NameHasWords(name, words)
```

## ObjectForTextProcessor
```quest
ObjectForTextProcessor(objectname)
```

## ObjectLink
```quest
ObjectLink (object)
```

Returns a [string](/reference/attributes/types#string) containing the XML required to display a hyperlink for the specified object, with its display verbs.

See also: [CommandLink](#commandlink)

## OnEnterRoom
```quest
OnEnterRoom (oldRoom)
```

Does not return a value.

## OpenObject
```quest
OpenObject(object)
```

## P
```quest
P(s)
```

## ParamsForTextProcessor
```quest
ParamsForTextProcessor()
```

## Populate
```quest
Populate (string regex, string input)
```

There is also an optional cache ID parameter:

```quest
Populate (string regex, string input, string cache ID)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

The input must match the regular expression. If it doesn't, it's an error.

Returns a [stringdictionary](/reference/attributes/types#stringdictionary), keyed by the group names in the regular expression, with values set to the resolved regex groups.

Use a cache ID for improved performance if you repeatedly test strings against the same regular expression. The compiled regular expression will be cached and used again for subsequent calls to Populate (or [GetMatchStrength](/reference/functions/string#getmatchstrength) or [IsRegexMatch](/reference/functions/string#isregexmatch) ) using the same cache ID.

For example, given this regex which matches the text "put (object name) on (object name)":

```xml
put (<object1>.*) on (<object2>.*)
```

Passing this to the Populate function with an input "put book on shelf" will return a [stringdictionary](/reference/attributes/types#stringdictionary) where object1="book" and object2="shelf".

See also [GetMatchStrength](/reference/functions/string#getmatchstrength), [IsRegexMatch](/reference/functions/string#isregexmatch)

## PrintPageOptions
```quest
PrintPageOptions(page)
```

## ProcessTextCommand
```quest
ProcessTextCommand(section, data)
```

## ProcessTextCommand_Colour
```quest
ProcessTextCommand_Colour(section, data)
```

## ProcessTextCommand_Command
```quest
ProcessTextCommand_Command(section, data)
```

## ProcessTextCommand_Counter
```quest
ProcessTextCommand_Counter(section, data)
```

## ProcessTextCommand_Either
```quest
ProcessTextCommand_Either(section, data)
```

## ProcessTextCommand_Eval
```quest
ProcessTextCommand_Eval(section, data)
```

## ProcessTextCommand_Exit
```quest
ProcessTextCommand_Exit(section, data)
```

## ProcessTextCommand_Format
```quest
ProcessTextCommand_Format(section, data)
```

## ProcessTextCommand_GetNextLinkId
```quest
ProcessTextCommand_GetNextLinkId()
```

## ProcessTextCommand_Here
```quest
ProcessTextCommand_Here(section, data)
```

## ProcessTextCommand_If
```quest
ProcessTextCommand_If(section, data)
```

## ProcessTextCommand_Img
```quest
ProcessTextCommand_Img(section, data)
```

## ProcessTextCommand_NotFirst
```quest
ProcessTextCommand_NotFirst(section, data)
```

## ProcessTextCommand_Object
```quest
ProcessTextCommand_Object(section, data)
```

## ProcessTextCommand_Once
```quest
ProcessTextCommand_Once(section, data)
```

## ProcessTextCommand_Page
```quest
ProcessTextCommand_Page(section, data)
```

## ProcessTextCommand_Popup
```quest
ProcessTextCommand_Popup(section, data)
```

## ProcessTextCommand_Random
```quest
ProcessTextCommand_Random(section, data)
```

## ProcessTextCommand_RandomAlias
```quest
ProcessTextCommand_RandomAlias(section, data)
```

## ProcessTextCommand_Select
```quest
ProcessTextCommand_Select(section, data)
```

## ProcessTextSection
```quest
ProcessTextSection(text, data)
```

## RequestSave
```quest
RequestSave()
```

Deprecated.

## ResetCommandBarFormat
```quest
ResetCommandBarFormat()
```

## ResolveName
```quest
ResolveName (variable, value, objtype)
```

## ResolveNameFromList
```quest
ResolveNameFromList(variable, value, objtype, scope, secondaryscope)
```

## ResolveNameInternal
```quest
ResolveNameInternal (variable, value, objtype)
```

## ResolveNameList
```quest
ResolveNameList (value, objtype)
```

## ResolveNameListItem
```quest
ResolveNameListItem (value)
```

## ResolveNameListItemFinished
```quest
ResolveNameListItemFinished(result)
```

## ResolveNextName
```quest
ResolveNextName()
```

## ResolveNextNameListItem
```quest
ResolveNextNameListItem()
```

## RunTurnScripts
```quest
RunTurnScripts()
```

## ScoreStatusFormat
```quest
ScoreStatusFormat (element, attr, format)
```

## SetLinkForegroundColour
```quest
SetLinkForegroundColour(colour)
```

## ShowMenuResponse
```quest
ShowMenuResponse(option)
```

## StartGame
```quest
StartGame
```

Does not return a value.

If there is a function called StartGame, Quest Viva calls it when the game starts. It doesn't call it when a game loads from a `.quest-save` file.

Core.aslx defines an implementation of a StartGame function. It does the following:

-   updates status attributes
-   if the [game](/reference/elements#game) object has a "start" script attribute, runs that
-   displays the initial room description

## StartNewOutputSection
```quest
StartNewOutputSection()
```

## SplitIntoWords
```quest
SplitIntoWords(text)
```

## StartTurnOutputSection
```quest
StartTurnOutputSection()
```

## TestDropGlobal
```quest
TestDropGlobal(object, prefix)
```

## TestExitGlobal
```quest
TestExitGlobal(exit)
```

## TestTakeGlobal
```quest
TestTakeGlobal(object, prefix)
```

## TextFX_Typewriter_Internal
```quest
TextFX_Typewriter_Internal(text, speed, font, color, size)
```

## TextFX_Unscramble_Internal
```quest
TextFX_Unscramble_Internal(text, speed, reveal, font, color, size)
```

For both, an empty font, color or size leaves it as the rest of the game's text has it. [TextFX\_Typewriter](/reference/functions/user-interface#textfx_typewriter) and [TextFX\_Unscramble](/reference/functions/user-interface#textfx_unscramble) pass the game's starting font, colour and size that way.

## TryOpenClose
```quest
TryOpenClose (boolean open, object)
```

Does not return a value.
## Tsplit
```quest
Tsplit(splittext)
```

## UIValueOr
```quest
UIValueOr(value, fallback)
```

## UnescapeQuotes
```quest
UnescapeQuotes(s)
```

## UnresolvedCommand
```quest
UnresolvedCommand(objectname, varname)
```

## UpdateObjectLinks
```quest
UpdateObjectLinks()
```

## UpdateTranscriptString
```quest
UpdateTranscriptString(data)
```

