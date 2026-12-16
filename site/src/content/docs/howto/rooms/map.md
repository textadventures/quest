---
title: Showing a map
description: Turn on the automatic map, set the size and colour of each room, draw on it from a script, and handle levels, teleporting and clicks on the map
sidebar:
  order: 7
---

Many players map a text adventure with pencil and paper as they go. Quest Viva can draw that map for them: each room appears on a grid the first time that the player goes there, with a dot showing where they are. This page shows you how to turn on the map and set how it draws each room and exit. It also covers what the automatic map can't work out by itself: levels, teleporting and clicks.

To turn on the map, select "game" in the tree, open the _Interface_ tab, and select "Show a map that draws itself as the player explores". You can also click the eye button at the top of the [editor's map](#seeing-the-map-in-the-editor) and select **Show it to players**. More settings appear below the checkbox:

- **Scale (pixels per grid square)**: the width and height of one grid square, in pixels (30 by default).
- **Starting zoom**: how far the map starts zoomed in (1 by default). At 2, everything on the map is twice as big. The player can still zoom in and out from there.
- **Picture for the player**: a picture to show in place of the dot, such as a small figure. See [A picture for the player](#a-picture-for-the-player).
- **Background picture**: a picture to show under the rooms, such as a drawing of the whole map. See [A background picture](#a-background-picture).
- **Height (pixels)**: the height of the map panel (300 by default).
- **Exit width** and **Exit colour**: how the map draws the lines between rooms.
- **Respond to clicks on the map**, below Advanced. See [Handling player clicks](#handling-player-clicks).

Scale and starting zoom both make the rooms bigger, but in different ways. Scale only changes the size of the grid: the text and the lines stay the same size, so the rooms get farther apart. Zoom makes everything bigger, including the text and the lines. So change the starting zoom to show the map bigger, and change the scale to make more space for the text in each room.

To change the zoom from a script, use [Grid_SetZoom](/reference/functions/internal-core#grid_setzoom), or set `game.mapzoom`. A saved game starts at whatever zoom it had.

Run your game and move between rooms. When the player first enters a room, the map draws it, and a dot shows the player's position. This is the map for the tutorial game:

![](/images/Map.png)

Quest Viva works out where each room goes from its exits, so a room to the north of the lounge is drawn above it, and so on. You don't place rooms by hand.

### A picture for the player

The map shows the player as a dot. To show a picture instead, such as a small figure, choose a picture file in **Picture for the player**. The map draws the picture 24 pixels across, in the centre of the player's room, and it gets bigger when the player zooms in. A square picture with a transparent background looks best.

To change the picture from a script, set `game.mapplayerimage` to the name of a picture file. For example, to show a different figure after the player drinks a potion:

```quest
game.mapplayerimage = "ghost.png"
```

To show the dot again, set it to `""`. The [classic interface](/customise/classic/) always shows the dot.

### A background picture

You can show a picture under the rooms, such as a drawing of the whole map. To make a map that's all pictures, use a background picture together with a picture for each room and a [picture for the player](#a-picture-for-the-player).

1. Choose a picture file in **Background picture**. More settings appear below it.
2. In **Background left** and **Background top**, type where the picture's top-left corner goes.
3. In **Background width** and **Background height**, type the size of the picture.

All four numbers are in [grid squares](#grid-squares), counted from the top-left corner of the room where the player starts, so a left of -2 is two squares to the left of that room. At first the picture covers 10 by 10 squares around the start room.

The map stretches the picture to fill the size that you give. To keep the picture's shape, give the width and height in the same proportion as the picture. For example, give a picture 800 pixels wide and 600 pixels high a width of 8 and a height of 6.

The [editor's map](#seeing-the-map-in-the-editor) shows the background picture, so you can see where it goes. To find a room's position in grid squares, hover over the room on the editor's map.

The map draws the picture under the rooms, and the rooms are white. If you want the picture to show through a room, give the room a transparent fill:

1. Select the room in the tree, and open its _Map_ tab.
2. In **Fill colour**, type `transparent`.

To hide the room's border too, set **Border width** to 0 on the same tab.

The picture is on one level of the map, level 0 by default, which is the level of the room where the player starts. To show the picture on another level, change **Background level**. The level is the `z` coordinate of the rooms on it. See [Vertical movement](#vertical-movement).

The map counts squares from the first room that it puts on the map for the player. If a script starts a new map, as in [Reset the map](#reset-the-map), the squares count from the first room of the new map instead. The same happens when the game changes to a different player object, which has a map of its own. In either case, set the picture's position again from the script.

To change the picture from a script, set `game.mapbackgroundimage` to the name of a picture file. To take the picture away, set it to `""`. You can also change `game.mapbackgroundx`, `game.mapbackgroundy`, `game.mapbackgroundwidth`, `game.mapbackgroundheight` and `game.mapbackgroundlevel`. The map shows the change straight away. The [classic interface](/customise/classic/) doesn't show a background picture.

### Seeing the map in the editor

You can see the whole map while you write, even if the map is off for players. It appears next to the room's properties, laid out from the exits just as the player's map would be, with a dot in the room where the player starts.

To show or hide the map, click the map button in the editor's toolbar (on a phone, it's in the ⋯ menu). The editor remembers whether you left the map open or closed in each game. When you open a game for the first time, the map is open if one of these is true:

- The game is new.
- The map is on for players.
- The exits agree with the map. In many older games they don't, so the map is closed at first, though you can still open it to see the problems.

On a phone, the map doesn't open by itself.

The eye button at the top of the map tells you whether players see a map: if it's crossed out, they don't. Click the eye to open its menu:

- If players don't see a map, **Show it to players** turns on the map.
- If players see a map, **Hide it from players** turns off the map.
- **Map settings** goes to the map's settings on the game's _Interface_ tab.

If your map is long and flat, or you want the space next to the properties, you can put the map above the properties' tabs. Click the panel button at the top of the map and select **Above the tabs**. While the Preview pane is open, the map is always above the tabs, so the panel button doesn't appear. Drag the bar below the map to change its height. The editor remembers where you put it, and its height.

To select a room, click it on the map. To select an exit, click its line. When you select a room in the tree, or something in a room, the map shows that room. If your game has rooms upstairs or downstairs, select a level at the top of the map.

The map also shows the objects in each room. When you zoom in, each room lists its objects below its name:

- Scenery and hidden objects are faded, because the player doesn't see them listed.
- Characters are in bold.
- To select an object, click it.

When you zoom out and there isn't space for the lists, a number in the room's corner shows how many objects there are, and hovering over it lists them. The map only shows what's directly in a room, not the player or what's inside a container. A room with its own label, or with another room inside it, only shows the number.

The editor's map also shows you where the layout goes wrong. A line below the map's header shows the number of problems. Click it to see the list, and click a problem to select its exit or room.

- If an exit and its exit back don't agree, because one is longer than the other, say, the map marks both lines in red. The list says how they differ, with a button for each way of making them agree.
- An exit might put a room somewhere else for another reason, such as a [loop](#loops) whose distances don't agree. The map draws a dashed square where that exit puts the room. Hover over the square to see which exit it is.
- Rooms that are drawn on top of each other have a red outline.
- Hidden exits are dashed.
- Some rooms have no exit to them, such as a room that the player only reaches by a script. The map can't know where they go, so it draws them next to the other rooms.

The map shows the game as you wrote it, so changes that a script makes to exits and map settings while the game runs aren't on it.

To see a room's position in [grid squares](#grid-squares), hover over the room. You need this position to [draw on the map](#drawing-on-the-map). The tooltip gives the room's top-left corner and its middle. Rooms that the player can't reach by exits from the start room don't show a position, because the player's map only places them once the player gets there.

### Adding rooms and exits on the map

You can make your game's rooms on the editor's map, as well as in the tree. When you select a room on the map, a **+** appears on each side and corner that has no exit yet. A bar for **up**, **down**, **in** and **out** appears at the bottom left.

- **Click a +** to add an exit in that direction. Type a name to make a new room there, or select "A room that exists" and pick one. To make the exit back too, keep "Also create the return exit" selected. The map then selects the new room, so you can carry on building from it. One Undo removes the room and both exits.
- **A hollow +** means that there's already a room where a new room in that direction would go. When you click it, the map offers to connect to that room, rather than putting a new one on top of it.
- **Drag a + onto a different room** to connect the two rooms, with an exit in that direction and the exit back. If the other room isn't on that side, the map shows the exit as disagreeing with the layout.
- **Click an exit's line** to select it, then press Delete, or click the **×** next to it, to delete it. If it has an exit back, the editor asks whether to delete that too.

A direction that already has an exit has no **+**, so you can't replace an exit by accident: delete the old one first. You can reach the **+** buttons with the Tab key from the map, and Enter opens them. On a phone, tap a room once to select it and show its **+** buttons, and tap it again to go to its properties.

The map only adds rooms and exits. A room's position still comes from its exits, so to move a room, change the length of the exits that go to it (see [Exits](#exits)).

By default, the map draws each room as a 1x1 square. To change this, select the room and open its _Map_ tab. This tab only appears when the map is on. There you can set:

- The room's **Width** and **Length**, in grid squares.
- Its **Fill colour**, **Border colour**, **Border width** and **Border type**.
- A **Label**, with its own **Label colour**.

This is the tutorial game with a 5x3 yellow lounge and a 2x2 sky blue kitchen, with labels:

![](/images/Map2.png)

### Exits

The map draws each exit as a line, one grid square long. To change this, select the exit in the tree, open its _Map_ tab, and set its **Length**. With a length of 0, the map draws the two rooms right next to each other with no line, which also means that the player can't see there's an exit there.

An exit and its exit back need the same length, or the rooms end up in different places depending on which way the player walked. So when you change an exit's length or offset in the editor, the exit back changes to match, as long as the two agreed before. If you've made them different on purpose, the editor leaves the exit back alone.

You can split a very large room into more than one location. Say the lobby is huge, and the player can be at its east end or its west end. To show this:

1. Set the **Border type** of the east end to "Path West".
2. Set the **Border type** of the west end to "Path East". The side where the two halves meet then has no border.
3. Give the exits between them a length of 0 in both directions.

In the illustration below, the border width of both rooms is 3, to show the effect more clearly:

![](/images/map7.png)

### Loops

If rooms connect in a loop, the distance has to be the same whichever way round the player goes. If it isn't, the player's dot is drawn a little further out of place each time they go round. This is especially tricky with diagonal exits, so in a loop it's best either to avoid diagonals or to make every room in the loop the same size of square.

In this example, the three rooms in the loop are all 2x2 squares, so the diagonal works:

![](/images/map3.png)

Here there's a second loop, but the distances don't agree, so the exits don't meet:

![](/images/map4.png)

To fix it, make the horizontal distances agree, then do the same for the vertical distances. The dot is in the middle of each room, so the distance between two rooms is half the width of each room plus the length of the exit between them.

- Along the bottom of the loop, the garden is 6 wide and the gazebo is 2 wide, so the distance is 3 + 1 + 1 = 5.
- Along the top, the kitchen is 2 wide and the garage is 1 wide, which gives halves of 1 and 0.5.

The map can't use fractions, so make the garage 2 wide too. The halves now add up to 2, so the exit between the kitchen and the garage needs a length of 3 (in both directions) to make 5.

Once the vertical distances agree too, the loop closes:

![](/images/map5.png)

### Up and down, in and out

The map copes with up and down exits, though it doesn't draw a line for them. When the player goes up or down, the map shows the rooms on other levels as faded, behind the current level. This only works if up and down exits are the only way between levels. If you have a staircase that goes north, see [Vertical movement](#vertical-movement).

![](/images/map6.png)

The map can only show seven levels up from the starting room, and seven levels down.

In and out exits put the other room on top of the current room, in its middle.

Sometimes two exits go to the same place, so that the player can go _east_ or _in_ to get to a shed, say. The map uses whichever exit comes last in the room's list of exits, so put the _in_ exit above the _east_ exit. In the shed, likewise, put the _out_ exit above the _west_ exit.

## Drawing on the map

As well as the rooms that the map draws by itself, your scripts can draw on it. For example, you can mark where the treasure is buried, draw the route that the player has been told to take, or put a ship in the harbour. The commands for this are in the **Drawing** category of "Add script". This category only appears when the map is on. It's listed below Advanced, at the bottom of the list of categories.

### Grid squares

Everything that you draw is placed in grid squares, not pixels, the same as the rooms. The top-left corner of the player's first room is at (0, 0). The map draws each room from its top-left corner, across and down.

X increases to the east (right), and Y increases to the south (down). So a room one exit north of a 1x1 starting room is at (0, -2), and its middle is at (0.5, -1.5). The size of a square in pixels is the map's **Scale** on the game's _Interface_ tab.

Positions can be fractions, such as 0.5 for the middle of a square. With the [classic interface](/customise/classic/), it's different:

- Squares, images and SVG drawings go only at whole numbers. The fraction is removed, so a width of 0.5 draws nothing.
- Grid lines start and end on whole squares.
- Lines and arrows can use fractions.

### Where a room is

You don't need to work out a room's position from room sizes and exit lengths. In the editor, hover over the room on the [editor's map](#seeing-the-map-in-the-editor) to see its top-left corner and its middle.

A script can get a room's position too, which saves you changing the numbers when you move a room or make an exit longer. These functions give a room's position on the map, in grid squares:

- `Grid_GetRoomX (room)` and `Grid_GetRoomY (room)`: its top-left corner.
- `Grid_GetRoomCentreX (room)` and `Grid_GetRoomCentreY (room)`: its middle.

To use one in a Drawing command, click **fx** next to a box, then type an expression there, such as `Grid_GetRoomCentreX (attic)`. You don't need these functions to draw an arrow between two rooms. **Draw arrow between rooms** (`Grid_DrawArrowBetweenRooms (id, from, to, colour, width)`) draws an arrow from the middle of one room to the middle of the other.

The functions work for rooms that the player hasn't reached yet too, giving the position where the map will put them, so you can show the way to somewhere the player hasn't been.

The map works that out through the exits from the rooms that are already on the map. That means it can't find a room that no exit leads to from those, such as one that the player only reaches by a script. If you ask for one before the player has been there, you get an error. Where exits disagree about a room's position (the editor's map warns you about these), the position depends on which way the player arrives.

### An example: marking the treasure

Say your game starts on a beach, with a hilltop to the north, and you want the map to show where the treasure is when the player climbs the hill. To do this:

1. Select the hilltop and open its _Scripts_ tab.
2. In "After entering the room", click "Add script" and select the **Drawing** category.
3. Add **Show/hide custom drawing layer**, with the box selected.
4. Add **Draw arrow**. Set the ID to `route`, X1 to `0.5`, Y1 to `-1.5`, X2 to `3` and Y2 to `-3.5`.
5. Set its colour to red and its border width to `2`.
6. Add **Draw custom layer grid square**. Set the ID to `treasure`, X to `3` and Y to `-4`.
7. Set its width and height to `1`, its label to `X` and its colour to gold.

Play the game and go north. An arrow now goes from the middle of the hilltop to a gold square marked X, a little to the north-east. In code, the script is:

```quest
Grid_ShowCustomLayer (true)
Grid_DrawArrow ("route", 0.5, -1.5, 3, -3.5, "red", 2)
Grid_DrawSquare ("treasure", 3, -4, 1, 1, "X", "gold")
```

The script runs each time that the player climbs the hill, but nothing is drawn twice, because drawing something with an ID that's already on the map replaces it. Use a different ID for each thing that you want to see at the same time.

### The custom drawing layer

The custom drawing layer sits on top of the map and moves with it. **Show/hide custom drawing layer** (`Grid_ShowCustomLayer`) shows it, and while it's showing, the drawing commands draw on it rather than on the map. To hide it again, clear the box (`Grid_ShowCustomLayer (false)`), which hides the drawings on it without removing them.

When the custom layer isn't showing, the drawing commands draw on the map itself, on the player's level. These drawings fade with that level when the player goes up or down, like the rooms around them.

To remove drawings:

- **Clear custom drawing layer** (`Grid_ClearCustomLayer`) removes all the drawings on the custom layer, and leaves the map alone.
- `Grid_ClearAllLayers` does the opposite: it removes the rooms and all the drawings on the map, and leaves the custom layer alone.
- **Remove drawing** (`Grid_RemoveDrawing (id)`) removes one drawing, on either layer, by its ID. For example, `Grid_RemoveDrawing ("route")` removes the arrow in the example above, but not the square.

**Center custom layer** (`Grid_SetCentre`) scrolls the map so that the point that you give is in the middle. For example, you can show the player where the treasure is even though it's far from where they're standing. It moves the whole map, not just the custom layer, and the map follows the player again the next time that they move.

The [classic interface](/customise/classic/) has no custom layer:

- Showing the custom layer has no effect, so all drawings go on the map, on the player's level.
- Clearing the custom layer has no effect.
- **Remove drawing** has no effect.
- Lines and grid lines with an ID do not replace each other.

### What you can draw

Colours can be any CSS colour, such as `red` or `#ffcc00`. Some commands below need an ID. A new drawing with the same ID replaces the old one.

- **Draw line** (`Grid_DrawLine (x1, y1, x2, y2, colour, width)`) draws a straight line from one point to another. The width is in pixels. This line has no ID, so you can't replace or remove it later. If you want to do that, use **Draw line with ID** (`Grid_DrawLineWithId (id, x1, y1, x2, y2, colour, width)`).
- **Draw arrow** (`Grid_DrawArrow (id, x1, y1, x2, y2, colour, width)`) draws a line with an arrowhead at its second point.
- **Draw arrow between rooms** (`Grid_DrawArrowBetweenRooms (id, from, to, colour, width)`) draws an arrow from the middle of one room to the middle of the other. See [Where a room is](#where-a-room-is).
- **Draw grid lines** (`Grid_DrawGridLines (x1, y1, x2, y2, colour)`) draws a grid, one pixel wide, in the area between two corners. It has a line along the edge of every square, which is handy while you're working out where things go. If you want to replace or remove the grid later, use **Draw grid lines with ID** (`Grid_DrawGridLinesWithId (id, x1, y1, x2, y2, colour)`).
- **Draw custom layer grid square** (`Grid_DrawSquare (id, x, y, width, height, label, colour)`) draws a filled rectangle from its top-left corner. The width and height are numbers of squares. It has an optional black label in the middle. The rectangle is one pixel inside the grid squares, so a row of them shows thin gaps.
- **Add custom shape point** (`Grid_AddNewShapePoint (x, y)`) and **Draw custom shape** (`Grid_DrawShape (id, border, fill, opacity)`) draw a shape with straight sides:
  - Add a point for each corner, in order around the shape.
  - Then draw it with a border colour, a fill colour and an opacity from 0 (invisible) to 1 (solid).
  - To draw no border or no fill, leave that colour empty.
  - Drawing the shape uses up the points, so the next shape starts afresh.
- **Load SVG data** (`Grid_LoadSvg (data, id)`) and **Draw SVG data** (`Grid_DrawSvg (id, svgid, x, y, width, height)`) draw an SVG picture. First load it, giving it an ID. Then draw it with an ID of its own and the ID that you loaded it with. You can draw one loaded picture as many times as you like, each with its own ID. The picture fills the width and height that you give, in squares.
- **Draw image** (`Grid_DrawImage (id, url, x, y, width, height)`) draws a picture, such as a PNG or JPEG. The picture fills the width and height that you give, in squares. Give it the address of the picture. For a picture in your game, use `GetFileURL`, for example `GetFileURL("ship.png")`. See [Pictures](/howto/media/pictures).

This draws a blue lake from five points:

```quest
Grid_AddNewShapePoint (2, 1)
Grid_AddNewShapePoint (4, 1)
Grid_AddNewShapePoint (5, 3)
Grid_AddNewShapePoint (3, 4)
Grid_AddNewShapePoint (1, 3)
Grid_DrawShape ("lake", "navy", "lightblue", 0.8)
```

This loads `anchor.svg`, a file in your game, and draws it over the square at (2, 0):

```quest
Grid_LoadSvg (GetFileData("anchor.svg"), "anchor")
Grid_DrawSvg ("harbour anchor", "anchor", 2, 0, 1, 1)
```

The SVG data is the text of the SVG file. `GetFileData` reads it for you. Quest Viva removes any scripts from it, so it can't run code. A `<style>` element in the SVG only changes that picture, not the map or other pictures.

On the classic interface, if you use an ID again to move a picture, the old picture stays, even if you give a new address or SVG ID. To change the picture there, give it a new ID.

### After loading a saved game

Quest Viva saves your scripts' drawings with the game. When the player loads a saved game, the map draws the rooms that they'd seen, then draws the drawings again, each on its own layer. If the custom layer was showing, it shows again.

Quest Viva saves pictures from **Draw image** by their address. If the address only works for a while, such as one that your own JavaScript made, the picture doesn't come back.

A game that was published with Quest Viva 6.1 or earlier keeps the version of the map that it was published with, which doesn't save drawings. Publish it again to get this feature.

## Planning your map with Trizbort

[Trizbort](https://trizbort.io/) is a free, browser-based tool for drawing text adventure maps. You can lay out rooms, exits and the objects in each room there, then export the design as a Quest game to carry on with in Quest Viva.

It's a one-way trip: once you start changing the game in Quest Viva, you can't take those changes back to Trizbort. Only the rooms, exits and objects come across, not Trizbort's layout, so the Quest Viva map is still worked out from the exits, as described above.

## Advanced options

The rest of this page uses code. You don't need to understand it to use it: you can paste it into the script editor's code view.

The map works by keeping a dictionary attribute, `grid_coordinates`, on the player object. Each time the player moves, the map adds the positions of the new room and of the rooms that its exits go to. If you get an error about a dictionary key in a game with a map, the map is the likely cause.

### Changing the colour of the map

Put this in the game's **Stylesheet** (below Advanced in the tree) to make the map's background red:

```css
[data-qv-part="map"] {
    background-color: red;
}
```

See [Styling the player with CSS](/customise/css). With the [classic interface](/customise/classic/), the map is `#gridPanel`.

### Turning the grid on and off

To show and hide the map during the game:

1. Turn on the map in the editor, as above, so that it is set up at the start.
2. Use the "Show/hide part of the interface" script command, in the Interface category, with the part `map`.

In code, this hides the map:

```quest
SetPaneVisible ("map", false)
```

This shows it again:

```quest
SetPaneVisible ("map", true)
```

The game remembers the setting, so the map stays hidden after the player loads a saved game. See [Changing the interface during play](/customise/interface-scripts).

### Vertical movement

A staircase might lead north from the hall to the landing, but you want the map to draw the landing on the level above. The map only changes level for up and down exits, so you have to set the level yourself. Each room's level is its `z` coordinate. Read it with `Grid_GetGridCoordinateForPlayer`, and change it with `Grid_SetGridCoordinateForPlayer`.

In each of the two rooms, set the *other* room's level in relation to this room. Select the room, and on its _Scripts_ tab, add this to "After entering the room". For `hall`:

```quest
Grid_SetGridCoordinateForPlayer (game.pov, landing, "z", Grid_GetGridCoordinateForPlayer(game.pov, hall, "z") + 1)
```

For `landing`:

```quest
Grid_SetGridCoordinateForPlayer (game.pov, hall, "z", Grid_GetGridCoordinateForPlayer(game.pov, landing, "z") - 1)
```

It has to be this way round. When the player enters a room, the map first puts the neighbouring rooms on the same level, and only then runs the room's scripts. So each room corrects its neighbour's level before the player walks there. A room that tries to set its own level is too late, and drifts up or down a level with each visit.

### Teleporting

Here, teleporting means moving the player to a room that isn't connected to the one they're in, because they've flown to another planet, been dragged off to prison, or cast a spell. If you move the player to a room that the map hasn't reached yet, the map doesn't know where to draw it, and the player sees a string of errors.

There are several ways round this, each suited to a different kind of game.

#### Limited teleportation

Restriction: _Can only move the player to a room the map already knows about._

The simplest answer is to only let the player teleport to rooms that they've visited, as many games do with fast travel. The [Fast travel](/howto/rooms/fast-travel#fast-travel-to-visited-rooms) page shows how to make a menu of visited rooms.

#### Mapping everywhere

Restriction: _Only maps rooms that can be reached from the start by exits._

Alternatively, you can work out where every room goes at the start of the game. Make a function called `VisitRoom` with one parameter, `room`, and paste in this code:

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

Now you can move the player to any room that they can reach from the start. The fourth line is commented out: remove the `//` and the whole map is drawn from the start, rather than being revealed as the player explores.

#### Reset the map

Restriction: _Best for separate regions the player can't come back to._

Another approach is to throw the map away and start again from the new room. This moves the player to `room` with a new map:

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

Instead of throwing the map away, you can keep it in an attribute and bring it back later. Say your game has three regions with no way to walk between them. When the player teleports from the first region to the second, save the first region's map and load the second's.

The hard part is knowing which region the player is leaving. This is much easier if each region has only one place to teleport from.

#### Save the map, single departure

Restriction: _Only for separate regions, each with a single room the player can teleport to and from._

If each region has just one departure point, the room itself tells you the region. Suppose there's a railway with a station in each region, called `station one`, `station two` and so on. Make a function called `TeleportTo` with one parameter, `to`, and paste in this code:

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

To go back, use `TeleportTo (station one)` in the same way. Each time the player arrives, they see the map of that region as they left it.

### Handling player clicks

To make the map respond when the player clicks it:

1. On the game's _Interface_ tab, below Advanced, select "Respond to clicks on the map".
2. Override the `GridSquareClick` function. See [Overriding functions](/customise/overriding).
3. In the tree options, turn on "Show Library Elements".
4. Select `GridSquareClick`, and click "Copy into your game".

The function gets the `x` and `y` of the grid square that the player clicked. Paste this into your copy of the function. It finds the room that the player clicked, if there is one, from the rooms already drawn on the current level:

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

Play the game and click a room on the map. Quest Viva shows its name. To make it do something useful, change the `msg` line. For example, to let the player go to a room on the map when they click it:

```quest
if (room <> game.pov.parent) {
  MoveObject (game.pov, room)
}
```

Because the player can only click rooms that are already on the map, this is safe to use with teleporting.
