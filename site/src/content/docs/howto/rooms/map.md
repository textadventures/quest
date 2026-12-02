---
title: Showing a map
description: Turn on the automatic map, set the size and colour of each room, draw on it from a script, and handle levels, teleporting and clicks on the map
sidebar:
  order: 7
---

Many players map a text adventure with pencil and paper as they go. Quest Viva can draw that map for them: each room appears on a grid the first time the player reaches it, with a dot showing where they are. This page shows you how to turn the map on, tune how each room and exit is drawn, and deal with the cases the automatic map can't work out by itself - levels, teleporting and clicks.

To turn the map on, select "game" in the tree, go to the _Interface_ tab, and tick "Show a map that draws itself as the player explores". More settings appear underneath:

- **Scale (pixels per grid square)** - the width and height of one grid square, in pixels (30 by default).
- **Height (pixels)** - the height of the map panel (300 by default).
- **Exit width** and **Exit colour** - how the lines between rooms are drawn.
- **Respond to clicks on the map**, under Advanced - see [Handling player clicks](#handling-player-clicks).

Run your game and move between rooms. When the player first enters a room, it's drawn on the map, and a dot shows where they are. This is what it looks like for the tutorial game:

![](/images/Map.png)

Quest Viva works out where each room goes from its exits: a room to the north of the lounge is drawn above it, and so on. You don't place rooms by hand.

### Seeing the map in the editor

You can see the whole map while you write, whether or not you've turned it on for players. Click the map button in the editor's toolbar (on a phone, it's in the ⋯ menu), and the map appears beside the room's properties, laid out from the exits just as the player's map would be, with a dot in the room the player starts in. If your map is long and flat, or you'd like the space beside the properties, it can go above the properties' tabs instead: click the panel button at the top of the map and choose **Above the tabs**, and drag the bar under the map to make it taller. The editor remembers where you put it. Click a room on the map to select it, or an exit's line to select the exit. Select a room, or anything in one, in the tree, and the map shows that room. If your game has rooms upstairs or downstairs, choose a level at the top of the map.

The map also shows what's in each room. Zoom in, and each room lists its objects under its name: scenery and hidden objects are faded, as the player doesn't see them listed, and characters are in bold. Click an object to select it. Zoomed out, where there isn't space to list them, a number in the room's corner says how many there are, and hovering over it lists them. Only what's directly in a room is shown, not the player or what's inside a container, and a room with a label of its own, or another room inside it, only shows the number.

The editor's map also shows you where the layout goes wrong. A line under the map's header counts the problems; click it for the list, and click a problem to select its exit or room.

- An exit and the exit back that don't match - one longer than the other, say - have both their lines marked in red. The list says how they differ, with a button for each way of making them match.
- An exit that would put a room somewhere else for any other reason, such as a [loop](#loops) whose distances don't add up, is drawn as a dashed square where it would put the room. Hover over it to see which exit it is.
- Rooms drawn on top of each other are outlined in red.
- Hidden exits are dashed.
- Rooms no exit leads to, such as a room the player only reaches by a script, are drawn beside the rest, as the map can't know where they go.

The map shows the game as you've written it: exits and map settings that a script changes while the game is running aren't on it.

Hover over a room to see where it is, in [grid squares](#grid-squares), for [drawing on the map](#drawing-on-the-map): the tooltip gives the room's top-left corner and its middle. Rooms no exit leads to from the start room don't show this, as the player's map only places them once the player gets there.

### Adding rooms and exits on the map

You can build your game's rooms on the editor's map, as well as in the tree. Select a room on the map, and a **+** appears on each side and corner that has no exit yet, with a bar for **up**, **down**, **in** and **out** at the bottom left.

- **Click a +** to add an exit that way. Type a name to make a new room there, or choose "A room that exists" and pick one. Leave "Also create the return exit" ticked for the exit back. The new room is then selected, so you can carry on building from it. Undo takes away the room and both exits in one go.
- **A hollow +** means there's a room already where a new room that way would go. Clicking it offers to connect to that room, rather than putting a new one on top of it.
- **Drag a + onto another room** to connect the two, with an exit that way and the exit back. If the other room isn't on that side, the map shows the exit as disagreeing with the layout, as it would for any exit.
- **Click an exit's line** to select it, then press Delete, or click the **×** beside it, to delete it. If it has a matching exit back, you're asked whether to delete that too.

A direction that already has an exit has no **+**, so you can't replace an exit by accident: delete the old one first. The **+** buttons can be reached with the Tab key from the map, and Enter opens them. On a phone, tap a room once to select it and show its **+** buttons, and tap it again to go to its properties.

The map only adds rooms and exits. Where a room appears still comes from its exits, so to move a room, change the length of the exits that lead to it (see [Exits](#exits)).

By default, each room is drawn as a 1x1 square. To change that, select the room and go to its _Map_ tab (it only appears once the map is turned on). There you can set the room's **Width** and **Length** in grid squares, its **Fill colour**, **Border colour**, **Border width** and **Border type**, and a **Label** with its own **Label colour**. Here's the tutorial game with a 5x3 yellow lounge and a 2x2 sky blue kitchen, with labels added:

![](/images/Map2.png)

### Exits

Each exit is drawn as a line one grid square long. To change that, select the exit in the tree and go to its _Map_ tab, where you can set its **Length**. A length of 0 draws the two rooms right next to each other with no line - which also means the player can't see there's an exit there.

An exit and the exit coming back the other way need the same length, or the rooms end up in different places depending on which way the player walked. So when you change an exit's length (or its offset) in the editor, the exit back changes to match, as long as the two matched before. If you've deliberately made them different, the exit back is left alone.

A very large room can be split into more than one location. Say the lobby is huge, and the player can be at its east end or its west end. Set the **Border type** of the east end to "Path West" and of the west end to "Path East", so the side where the two halves meet has no border, and give the exits between them a length of 0 in both directions. In the illustration below, the border width of both rooms is 3 to show the effect more clearly:

![](/images/map7.png)

### Loops

If rooms connect in a loop, the distance has to be the same whichever way round the player goes. If it isn't, the player's dot is drawn a little further out of place each time they go round. This is especially tricky with diagonal exits, so in a loop it's best either to avoid diagonals or to make every room in the loop the same size square.

In this example, the three rooms in the loop are all 2x2 squares, so the diagonal works:

![](/images/map3.png)

Here another loop has been added, but the distances don't match, so the exits don't meet:

![](/images/map4.png)

To fix it, make the distances match horizontally, then do the same vertically. The dot sits in the middle of each room, so the distance between two rooms is half the width of each plus the length of the exit between them. Along the bottom of the loop, the garden is 6 wide and the gazebo 2 wide, so the distance is 3 + 1 + 1 = 5. Along the top, the kitchen is 2 wide and the garage 1 wide, which gives halves of 1 and 0.5. The map can't use fractions, so make the garage 2 wide too; the halves now add up to 2, so the exit between kitchen and garage needs a length of 3 (in both directions) to make 5.

Once the vertical distances match as well, the loop closes:

![](/images/map5.png)

### Up and down, in and out

The map copes with up and down exits, though it doesn't draw a line for them. When the player goes up or down, the rooms on other levels are shown faded behind the current level. This assumes your game is strictly levelled - the only way between levels is by up and down exits. If you have a staircase that goes north, see [Vertical movement](#vertical-movement).

![](/images/map6.png)

You can only go seven levels up from the starting room, and seven levels down.

In and out exits put the other room on top of the current one, centred on it.

Sometimes two exits lead to the same place: a shed to the east might be reached by going _east_ or by going _in_. The map uses whichever exit comes last in the room's list of exits, so put the _in_ exit above the _east_ exit. In the shed, likewise, put the _out_ exit above the _west_ exit.

## Drawing on the map

As well as the rooms it draws by itself, your scripts can draw on the map: mark where the treasure is buried, draw the route the player has been told to take, or put a picture of a ship in the harbour. The commands for this are in the **Drawing** category of "Add script". It only appears once the map is turned on, and it's listed under Advanced, at the bottom of the list of categories.

### Grid squares

Everything you draw is placed in grid squares, not pixels, the same as the rooms. The first room the player is in has its top-left corner at (0, 0), and each room is drawn from its top-left corner across and down. X increases to the east (right) and Y increases to the south (down), so a room one exit north of a 1x1 starting room is at (0, -2), and its middle is at (0.5, -1.5). The size of a square in pixels is the map's **Scale** on the game's _Interface_ tab.

Positions can be fractions, such as 0.5 for the middle of a square. With the [classic interface](/customise/classic/), squares, images and SVG drawings are only placed at whole numbers, with any fraction dropped (so a width of 0.5 draws nothing), and grid lines start and end on whole squares. Lines and arrows can use fractions on both.

### Where a room is

You don't need to work out where a room is from room sizes and exit lengths. In the editor, hover over the room on the [editor's map](#seeing-the-map-in-the-editor) to see its top-left corner and its middle.

A script can ask too, which saves changing the numbers when you move a room or make an exit longer. These functions give a room's position on the map, in grid squares:

- `Grid_GetRoomX (room)` and `Grid_GetRoomY (room)`: its top-left corner.
- `Grid_GetRoomCentreX (room)` and `Grid_GetRoomCentreY (room)`: its middle.

To use one in a Drawing command, click **fx** beside a box to use an expression there, and type it in, such as `Grid_GetRoomCentreX (attic)`. To draw an arrow between two rooms, you don't need them at all: **Draw arrow between rooms** (`Grid_DrawArrowBetweenRooms (id, from, to, colour, width)`) draws one from the middle of one room to the middle of the other.

They work for rooms the player hasn't reached yet, giving where the map will put them, so you can point the way to somewhere the player hasn't been. That's worked out through the exits from the rooms already on the map, so a room that no exit leads to from those, such as a room the player only reaches by a script, can't be found until the player has been there: asking for one is an error. Where exits disagree about where a room goes (the editor's map warns about these), the room's position depends on which way the player arrives.

### An example: marking the treasure

Say your game starts on a beach, with a hilltop to the north, and you want the map to show where the treasure is when the player climbs the hill. Select the hilltop, go to its _Scripts_ tab, and in "After entering the room" click "Add script", choose the **Drawing** category, and add these three commands:

1. **Show/hide custom drawing layer**, with the box ticked.
2. **Draw arrow**, with the ID `route`, from X1 `0.5`, Y1 `-1.5` to X2 `3`, Y2 `-3.5`, colour red and border width `2`.
3. **Draw custom layer grid square**, with the ID `treasure`, at X `3`, Y `-4`, width `1`, height `1`, label `X` and colour gold.

Play the game and go north. An arrow now runs from the middle of the hilltop to a gold square marked X, a little to the north-east. In code, the same script is:

```quest
Grid_ShowCustomLayer (true)
Grid_DrawArrow ("route", 0.5, -1.5, 3, -3.5, "red", 2)
Grid_DrawSquare ("treasure", 3, -4, 1, 1, "X", "gold")
```

The script runs each time the player climbs the hill, but nothing is drawn twice: drawing something with an ID that's already on the map replaces it. Use a different ID for each thing you want to see at the same time.

### The custom drawing layer

The custom drawing layer sits on top of the map and moves with it. **Show/hide custom drawing layer** (`Grid_ShowCustomLayer`) shows it, and while it's shown the drawing commands draw onto it rather than onto the map itself. Untick the box (`Grid_ShowCustomLayer (false)`) to hide it again, which hides what's on it without clearing it.

Anything drawn while the custom layer isn't shown goes onto the map itself, on the level the player is on, so it fades with that level when the player goes up or down, like the rooms around it.

**Clear custom drawing layer** (`Grid_ClearCustomLayer`) removes everything on the custom layer and leaves the map alone. `Grid_ClearAllLayers` does the opposite: it removes the rooms and everything drawn on the map itself, and leaves the custom layer alone. To remove one drawing, wherever it was drawn, use **Remove drawing** (`Grid_RemoveDrawing (id)`) with its ID - for example `Grid_RemoveDrawing ("route")` takes away the arrow in the example above, and leaves the square.

**Center custom layer** (`Grid_SetCentre`) scrolls the map so that the point you give is in the middle of it - for example, to show the player where the treasure is even though it's far from where they're standing. It moves the whole map, not just the custom layer, and lasts until the map follows the player again when they next move.

With the [classic interface](/customise/classic/), there's no custom layer. Showing it has no effect, so everything is drawn onto the map itself, on the player's level, and clearing it has no effect either. **Remove drawing** has no effect there, and lines and grid lines drawn with an ID don't replace each other.

### What you can draw

Colours can be any CSS colour, such as `red` or `#ffcc00`. Each command needs an ID where the list below shows one, and drawing again with the same ID replaces the old one.

- **Draw line** (`Grid_DrawLine (x1, y1, x2, y2, colour, width)`) draws a straight line from one point to another. The width is in pixels. A line drawn this way has no ID, so you can't replace or remove it later; to do that, use **Draw line with ID** (`Grid_DrawLineWithId (id, x1, y1, x2, y2, colour, width)`) instead.
- **Draw arrow** (`Grid_DrawArrow (id, x1, y1, x2, y2, colour, width)`) draws a line with an arrowhead at its second point.
- **Draw arrow between rooms** (`Grid_DrawArrowBetweenRooms (id, from, to, colour, width)`) draws an arrow from the middle of one room to the middle of the other (see [Where a room is](#where-a-room-is)).
- **Draw grid lines** (`Grid_DrawGridLines (x1, y1, x2, y2, colour)`) draws a one-pixel grid over the area between two corners, with a line along every square's edge - handy while you're working out where things go. To be able to replace or remove them later, use **Draw grid lines with ID** (`Grid_DrawGridLinesWithId (id, x1, y1, x2, y2, colour)`) instead.
- **Draw custom layer grid square** (`Grid_DrawSquare (id, x, y, width, height, label, colour)`) draws a filled rectangle, the given number of squares across and down, from its top-left corner, with an optional label in black in the middle. It's drawn a pixel inside the grid squares, so a row of them shows thin gaps between.
- **Add custom shape point** (`Grid_AddNewShapePoint (x, y)`) and **Draw custom shape** (`Grid_DrawShape (id, border, fill, opacity)`) draw any shape with straight sides. Add a point for each corner, in order round the shape, then draw it with a border colour, fill colour and opacity from 0 (invisible) to 1 (solid). Drawing the shape uses up the points, so the next shape starts afresh. Leave the border or fill colour empty to draw no border or no fill.
- **Load SVG data** (`Grid_LoadSvg (data, id)`) and **Draw SVG data** (`Grid_DrawSvg (id, svgid, x, y, width, height)`) draw an SVG picture. Load it first, giving it an ID, then draw it with an ID of its own and the ID you loaded it with. You can draw one loaded picture as many times as you like, each with its own ID. It's stretched to fill the width and height you give, in squares.
- **Draw image** (`Grid_DrawImage (id, url, x, y, width, height)`) draws a picture, such as a PNG or JPEG, stretched to fill the width and height you give, in squares. Give it the address of the picture; for a picture in your game, use `GetFileURL`, as in `GetFileURL("ship.png")` (see [Pictures](/howto/media/pictures)).

This draws a blue lake from five points:

```quest
Grid_AddNewShapePoint (2, 1)
Grid_AddNewShapePoint (4, 1)
Grid_AddNewShapePoint (5, 3)
Grid_AddNewShapePoint (3, 4)
Grid_AddNewShapePoint (1, 3)
Grid_DrawShape ("lake", "navy", "lightblue", 0.8)
```

And this loads `anchor.svg`, a file in your game, and draws it over the square at (2, 0):

```quest
Grid_LoadSvg (GetFileData("anchor.svg"), "anchor")
Grid_DrawSvg ("harbour anchor", "anchor", 2, 0, 1, 1)
```

The SVG data is the text of the SVG file, which `GetFileData` reads for you. Any scripts in it are removed, and it can't run code.

Re-using an ID to move a picture keeps its old picture on the classic interface, even if you give a new address or SVG ID; to change the picture there, give it a new ID.

### After loading a saved game

What your scripts draw is saved with the game. When the player loads a saved game, the map draws it again, each drawing on the layer it was drawn on, after the rooms the player had seen, and shows the custom layer if it was showing.

Pictures from **Draw image** are saved by their address, so an address that only works for a while, such as one your own JavaScript made, won't bring the picture back.

A game published with Quest Viva 6.1 or earlier keeps the version of the map it was published with, which doesn't save drawings. Publish it again to pick this up.

## Planning your map with Trizbort

[Trizbort](https://trizbort.io/) is a free, browser-based tool for drawing text adventure maps. You can lay out rooms, exits and the objects in each room there, then export the design as a Quest game to carry on with in Quest Viva. It's a one-way trip: once you start changing the game in Quest Viva, you can't take those changes back to Trizbort. Only the rooms, exits and objects carry over, not Trizbort's layout - the Quest Viva map is still worked out from the exits, as described above.

## Advanced options

The rest of this page uses code. You don't need to understand it to use it - you can paste it into the script editor's code view.

The map works by keeping a dictionary attribute, `grid_coordinates`, on the player object. Each time the player moves, it's updated with the positions of the new room and the rooms its exits lead to. If you get an error about a dictionary key in a game with a map, the map is the likely cause.

### Changing the colour of the map

This, in the game's **Stylesheet** (under Advanced in the tree), makes the map's background red:

```css
[data-qv-part="map"] {
    background-color: red;
}
```

See [Styling the player with CSS](/customise/css). With the [classic interface](/customise/classic/), the map is `#gridPanel` instead.

### Turning the grid on and off

To show and hide the map during the game, turn it on in the editor as above, so it's set up at the start, and then use the "Show/hide part of the interface" script command, in the Interface category, with the part `map`. In code, this hides the map:

```quest
SetPaneVisible ("map", false)
```

And this shows it again:

```quest
SetPaneVisible ("map", true)
```

The game remembers, so the map stays hidden after the player loads a saved game. See [Changing the interface during play](/customise/interface-scripts).

### Vertical movement

A staircase might lead north from the hall to the landing, but you want the landing drawn on the level above. The map only changes level for up and down exits, so you have to set the level yourself. Each room's level is its `z` coordinate, which you can read with `Grid_GetGridCoordinateForPlayer` and change with `Grid_SetGridCoordinateForPlayer`.

In each of the two rooms, set the *other* room's level relative to this one. Select the room, and on its _Scripts_ tab add this to "After entering the room". For `hall`:

```quest
Grid_SetGridCoordinateForPlayer (game.pov, landing, "z", Grid_GetGridCoordinateForPlayer(game.pov, hall, "z") + 1)
```

And for `landing`:

```quest
Grid_SetGridCoordinateForPlayer (game.pov, hall, "z", Grid_GetGridCoordinateForPlayer(game.pov, landing, "z") - 1)
```

It has to be this way round. When the player enters a room, the map positions the neighbouring rooms, putting them on the same level, and only then runs the room's scripts - so each room corrects its neighbour's level before the player walks there. A room that tries to set its own level is too late, and drifts up or down a level with each trip.

### Teleporting

Teleporting here means moving the player to a room that isn't connected to where they are - they've flown to another planet, been dragged off to prison, or cast a spell. If you move the player to a room the map hasn't reached yet, it doesn't know where to draw it, and the player sees a string of errors.

There are several ways round this, each suited to a different kind of game.

#### Limited teleportation

Restriction: _Can only move the player to a room the map already knows about._

The simplest answer is to only let the player teleport to rooms they've already visited, as many games do with fast travel. The [Fast travel](/howto/rooms/fast-travel#fast-travel-to-visited-rooms) page shows how to offer a menu of visited rooms.

#### Mapping everywhere

Restriction: _Only maps rooms that can be reached from the start by exits._

Alternatively, work out where every room goes at the start of the game. Create a function called `VisitRoom` with one parameter, `room`, and paste in this code:

```quest
if (not GetBoolean(room, "genvisited")) {
  room.genvisited = true
  Grid_CalculateMapCoordinates (room, game.pov)
  // Grid_DrawRoom (room, false, game.pov)
  foreach (exit, AllExits()) {
    if (exit.parent = room) {
      VisitRoom (exit.to)
    }
  }
}
```

Then call it from the game's start script:

```quest
VisitRoom (game.pov.parent)
```

Now you can move the player to any room reachable from the start. The fourth line is commented out; remove the `//` and the whole map is drawn from the start, rather than being revealed as the player explores.

#### Reset the map

Restriction: _Best for separate regions the player can't come back to._

Another approach is to throw the map away and start again from the new room. This moves the player to `room` with a fresh map:

```quest
game.pov.grid_coordinates = null
MoveObject (game.pov, room)
Grid_ClearAllLayers
Grid_Redraw
Grid_DrawPlayerInRoom (game.pov.parent)
```

The player loses the old map, and if they can teleport back, they start mapping it again from scratch.

#### Save the map

Restriction: _Only for separate regions._

Instead of throwing the map away, you can save it in an attribute and bring it back later. Say your game has three regions with no way to walk between them: when the player teleports from the first region to the second, save the first region's map and load the second's. The hard part is knowing which region the player is leaving - which is much easier if each region has only one place to teleport from.

#### Save the map, single departure

Restriction: _Only for separate regions, each with a single room the player can teleport to and from._

With a single departure point in each region, the room itself identifies the region. Suppose a railway with a station in each region, called `station one`, `station two` and so on. Create a function called `TeleportTo` with one parameter, `to`, and paste in this code:

```quest
from = game.pov.parent
set (game.pov, "saved_map_for_" + from.name, game.pov.grid_coordinates)
if (HasAttribute(game.pov, "saved_map_for_" + to.name)) {
  game.pov.grid_coordinates = GetAttribute(game.pov, "saved_map_for_" + to.name)
}
else {
  game.pov.grid_coordinates = null
}
MoveObject (game.pov, to)
Grid_ClearAllLayers
Grid_Redraw
Grid_DrawPlayerInRoom (game.pov.parent)
```

Then, in the command or script that takes the train from station one:

```quest
TeleportTo (station two)
```

Going back works the same way, with `TeleportTo (station one)`. Each time the player arrives, they see the map of that region as they left it.

### Handling player clicks

To make the map respond when the player clicks it, tick "Respond to clicks on the map" under Advanced on the game's _Interface_ tab, then override the `GridSquareClick` function (see [Overriding functions](/customise/overriding)): in the tree options, turn on "Show Library Elements", select `GridSquareClick`, and click "Copy into your game". It's given the `x` and `y` of the grid square that was clicked.

Paste this into your copy of the function. It finds the room the player clicked on, if any, among the rooms already drawn on the current level:

```quest
z = Grid_GetGridCoordinateForPlayer(game.pov, game.pov.parent, "z")
foreach (room, AllObjects()) {
  if (Grid_GetRoomBooleanForPlayer(game.pov, room, "grid_isdrawn")) {
    left = Grid_GetGridCoordinateForPlayer(game.pov, room, "x")
    top = Grid_GetGridCoordinateForPlayer(game.pov, room, "y")
    if (Grid_GetGridCoordinateForPlayer(game.pov, room, "z") = z) {
      if (x < left + room.grid_width and x + 1 > left and y < top + room.grid_length and y + 1 > top) {
        msg ("You clicked on " + GetDisplayName(room) + ".")
      }
    }
  }
}
```

Play the game and click a room on the map, and its name is printed. To make it do something useful, change the `msg` line. For example, to let the player travel to any room on the map just by clicking it:

```quest
if (room <> game.pov.parent) {
  MoveObject (game.pov, room)
}
```

Because the player can only click rooms that are already on the map, this is safe to use with teleporting.
