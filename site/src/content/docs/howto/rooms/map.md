---
title: Showing a map
description: Turn on the automatic map, set the size and colour of each room, draw on it from a script, and handle levels, teleporting and clicks on the map
sidebar:
  order: 7
---

Many players draw a map of a text adventure on paper while they play. Quest Viva can draw that map for them. Each room appears on a grid the first time that the player goes there, and a dot shows where the player is. This page shows how to turn on the map and set how it draws each room and exit. It also shows what to do in the cases that the automatic map cannot handle by itself: levels, teleporting and clicks.

To turn on the map, select "game" in the tree, open the _Interface_ tab, and select "Show a map that draws itself as the player explores". You can also click the eye button at the top of the [editor's map](#seeing-the-map-in-the-editor) and select **Show it to players**. More settings appear below the checkbox:

- **Scale (pixels per grid square)**: the width and height of one grid square, in pixels (30 by default).
- **Starting zoom**: how far the map starts zoomed in (1 by default). At 2, everything on the map is twice as big. The player can still zoom in and out from there.
- **Picture for the player**: a picture to show in place of the dot, such as a small figure. See [A picture for the player](#a-picture-for-the-player).
- **Background picture**: a picture to show under the rooms, such as a drawing of the whole map. See [A background picture](#a-background-picture).
- **Height (pixels)**: the height of the map panel (300 by default).
- **Exit width** and **Exit colour**: how the map draws the lines between rooms.
- **Respond to clicks on the map**, below Advanced. See [Handling player clicks](#handling-player-clicks).

Scale and starting zoom both make the rooms bigger, but in different ways. Scale changes only the size of the grid. The text and the lines stay the same size, so the rooms get farther apart. Zoom makes everything bigger, including the text and the lines. To show the map bigger, change the starting zoom. To make more space for the text in each room, change the scale.

To change the zoom from a script, use [Grid_SetZoom](/reference/functions/internal-core#grid_setzoom), or set `game.mapzoom`. A saved game starts at the zoom that it had.

Run your game and move between rooms. When the player first enters a room, the map draws it, and a dot shows the player's position. This is the map for the tutorial game:

![](/images/Map.png)

Quest Viva calculates where each room goes from its exits. For example, it draws a room to the north of the lounge above the lounge. You do not place rooms yourself.

### A picture for the player

The map shows the player as a dot. To show a picture instead, such as a small figure, choose a picture file in **Picture for the player**. The map draws the picture 24 pixels across, in the centre of the player's room. When the player zooms in, the picture gets bigger. A square picture with a transparent background looks best.

To change the picture from a script, set `game.mapplayerimage` to the name of a picture file. For example, to show a different figure after the player drinks a potion:

```quest
game.mapplayerimage = "ghost.png"
```

To show the dot again, set it to `""`. The [classic interface](/customise/classic/) always shows the dot.

### A background picture

You can show a picture under the rooms, such as a drawing of the whole map. To make a map that is all pictures, use a background picture together with a picture for each room and a [picture for the player](#a-picture-for-the-player).

1. Choose a picture file in **Background picture**. More settings appear below it.
2. In **Background left** and **Background top**, type where the picture's top-left corner goes.
3. In **Background width** and **Background height**, type the size of the picture.

All four numbers are in [grid squares](#grid-squares). They count from the top-left corner of the room where the player starts. For example, a left of -2 is two squares to the left of that room. At first the picture covers 10 by 10 squares around the start room.

The map stretches the picture to fill the size that you give. To keep the picture's shape, give the width and height in the same proportion as the picture. For example, give a picture 800 pixels wide and 600 pixels high a width of 8 and a height of 6.

The [editor's map](#seeing-the-map-in-the-editor) shows the background picture, so you can see where it goes. To find a room's position in grid squares, hover over the room on the editor's map.

The map draws the picture under the rooms, and the rooms are white. To see the picture through a room, give the room a transparent fill:

1. Select the room in the tree, and open its _Map_ tab.
2. In **Fill colour**, type `transparent`.

To hide the room's border too, set **Border width** to 0 on the same tab.

The picture is on one level of the map, level 0 by default. That is the level of the room where the player starts. To show the picture on another level, change **Background level**. The level is the `z` coordinate of the rooms on it. See [Vertical movement](#vertical-movement).

The map counts squares from the first room that it puts on the map for the player. If a script starts a new map, as in [Reset the map](#reset-the-map), the first room of the new map is where the squares count from. This is also true when the game changes to a different player object, which has a map of its own. In these cases, set the picture's position again from the script.

To change the picture from a script, set `game.mapbackgroundimage` to the name of a picture file. To take the picture away, set it to `""`. You can also change `game.mapbackgroundx`, `game.mapbackgroundy`, `game.mapbackgroundwidth`, `game.mapbackgroundheight` and `game.mapbackgroundlevel`. The map shows the change at once. The [classic interface](/customise/classic/) does not show a background picture.

### Seeing the map in the editor

You can see the full map while you write, even if the map is off for players. The map appears next to the room's properties. Like the player's map, it uses the exits to lay out the rooms. A dot shows the room where the player starts.

To show or hide the map, click the map button in the editor's toolbar. On a phone, it is in the ⋯ menu. The editor remembers if you left the map open or closed in each game. When you open a game for the first time, the map is open if one of these is true:

- The game is new.
- The map is on for players.
- The exits agree with the map. In many older games they do not, so the map is closed at first. You can still open it to see the problems.

On a phone, the map does not open by itself.

The eye button at the top of the map tells you if players see a map. If the eye is crossed out, players do not see a map. Click the eye to open its menu:

- If players do not see a map, **Show it to players** turns on the map.
- If players see a map, **Hide it from players** turns off the map.
- **Map settings** goes to the map's settings on the game's _Interface_ tab.

If your map is long and flat, or you want the space next to the properties, you can put the map above the properties' tabs. Click the panel button at the top of the map and select **Above the tabs**. While the Preview pane is open, the map is always above the tabs, so the panel button does not appear. Drag the bar below the map to change its height. The editor remembers where you put it, and its height.

To select a room, click it on the map. To select an exit, click its line. When you select a room in the tree, or something in a room, the map shows that room. If your game has rooms upstairs or downstairs, select a level at the top of the map.

The map also shows the objects in each room. When you zoom in, each room lists its objects below its name:

- Scenery and hidden objects are faded, because the player does not see them in lists.
- Characters are in bold.
- To select an object, click it.

When you zoom out, there is no space for the list. Then a number in the room's corner shows how many objects there are. To see the list, hover over the number. The map shows only the objects directly in a room. It does not show the player or the objects in a container. A room with its own label, or with a room in it, shows only the number.

The editor's map also shows where the layout is wrong. A line below the map's header shows the number of problems. Click it to see the list, and click a problem to select its exit or room.

- If an exit and its exit back do not agree, for example one is longer than the other, the map marks both lines in red. The list says how they are different, and it has a button for each way to make them agree.
- Sometimes an exit puts a room in a different place for another reason, such as a [loop](#loops) whose distances do not agree. The map draws a dashed square where that exit puts the room. Hover over the square to see which exit it is.
- Rooms that are drawn on top of each other have a red outline.
- Hidden exits are dashed.
- Some rooms have no exit to them, such as a room that the player reaches only by a script. The map cannot know where they go, so it draws them next to the other rooms.

The map shows the game as you wrote it. It does not show changes that a script makes to exits and map settings while the game runs.

To see a room's position in [grid squares](#grid-squares), hover over the room. You need this position to [draw on the map](#drawing-on-the-map). The tooltip gives the room's top-left corner and its middle. A room that the player cannot reach by exits from the start room does not show a position. The player's map places them only when the player gets there.

### Adding rooms and exits on the map

You can make your game's rooms on the editor's map, as well as in the tree. When you select a room on the map, a **+** appears on each side and corner that has no exit yet. A bar for **up**, **down**, **in** and **out** appears at the bottom left.

- **Click a +** to add an exit in that direction. Type a name to make a new room there. Or select "A room that exists" and select a room. To also make the exit back, keep "Also create the return exit" selected. The map then selects the new room, so you can continue from it. One Undo removes the room and the two exits.
- **A hollow +** means that a room is already where a new room in that direction would go. When you click it, the map offers to connect to that room. It does not put a new room on top of it.
- **Drag a + onto a different room** to connect the two rooms, with an exit in that direction and the exit back. If the other room is not on that side, the map shows that the exit does not agree with the layout.
- **Click an exit's line** to select it. Then press Delete, or click the **×** next to it, to delete it. If it has an exit back, the editor asks if it must also delete that exit.

A direction that already has an exit has no **+**, so you cannot replace an exit by accident. Delete the old exit first. You can reach the **+** buttons with the Tab key from the map, and Enter opens them. On a phone, tap a room one time to select it and show its **+** buttons. Tap it again to go to its properties.

The map only adds rooms and exits. A room's position still comes from its exits. To move a room, change the length of the exits that go to it. See [Exits](#exits).

By default, the map draws each room as a 1x1 square. To change this, select the room and open its _Map_ tab. This tab appears only when the map is on. You can set these properties:

- The room's **Width** and **Length**, in grid squares.
- Its **Fill colour**, **Border colour**, **Border width** and **Border type**.
- A **Label**, with its own **Label colour**.

This is the tutorial game with a 5x3 yellow lounge and a 2x2 sky blue kitchen, with labels:

![](/images/Map2.png)

### Exits

The map draws each exit as a line, one grid square long. To change this, select the exit in the tree, open its _Map_ tab, and set its **Length**. With a length of 0, the map draws the two rooms next to each other with no line. Then the player cannot see that there is an exit there.

An exit and its exit back must have the same length. If they do not, the rooms go to different places, in relation to the direction that the player walked. So when you change an exit's length or offset in the editor, the exit back changes to match. This happens only if the two exits agreed before. If you made them different on purpose, the editor does not change the exit back.

You can split a very large room into more than one location. For example, the lobby is very large, and the player can be at its east end or its west end. To show this:

1. Set the **Border type** of the east end to "Path West".
2. Set the **Border type** of the west end to "Path East". The side where the two halves meet then has no border.
3. Give the exits between them a length of 0 in the two directions.

In the illustration below, the border width of the two rooms is 3, to show the effect more clearly:

![](/images/map7.png)

### Loops

If rooms connect in a loop, the distance must be the same in the two directions around the loop. If it is not, the player's dot moves a little more out of position each time the player goes around. This is especially difficult with diagonal exits. In a loop, do not use diagonals, or make every room in the loop the same size of square.

In this example, the three rooms in the loop are all 2x2 squares, so the diagonal works:

![](/images/map3.png)

Here, there is a second loop, but the distances do not agree. So the exits do not meet:

![](/images/map4.png)

To correct this, make the horizontal distances agree, then do the same for the vertical distances. The dot is in the middle of each room. So the distance between two rooms is half the width of each room plus the length of the exit between them.

- Along the bottom of the loop, the garden is 6 wide and the gazebo is 2 wide. So the distance is 3 + 1 + 1 = 5.
- Along the top, the kitchen is 2 wide and the garage is 1 wide. The halves are 1 and 0.5.

The map cannot use fractions, so make the garage 2 wide too. The halves now add up to 2. So the exit between the kitchen and the garage needs a length of 3, in the two directions, to make 5.

When the vertical distances also agree, the loop closes:

![](/images/map5.png)

### Up and down, in and out

The map can handle up and down exits, but it does not draw a line for them. When the player goes up or down, the map shows the rooms on other levels as faded, behind the current level. This works only if the only way between levels is up and down exits. If you have a staircase that goes north, see [Vertical movement](#vertical-movement).

![](/images/map6.png)

The map can show only seven levels up from the starting room, and seven levels down.

In and out exits put the other room on top of the current room, in its middle.

Sometimes two exits go to the same place. For example, the player can go _east_ or _in_ to get to a shed. The map uses the exit that is last in the room's list of exits. So put the _in_ exit above the _east_ exit. In the shed, also put the _out_ exit above the _west_ exit.

## Drawing on the map

Your scripts can also draw on the map, as well as the rooms that the map draws by itself. For example, you can mark the treasure, draw the route that the player must take, or put a ship in the harbour. The commands for this are in the **Drawing** category of "Add script". This category appears only when the map is on. It is below Advanced, at the bottom of the list of categories.

### Grid squares

You place all drawings in grid squares, not pixels, in the same way as the rooms. The top-left corner of the player's first room is at (0, 0). The map draws each room from its top-left corner, across and down.

X increases to the east (right), and Y increases to the south (down). So a room one exit north of a 1x1 starting room is at (0, -2), and its middle is at (0.5, -1.5). The size of a square in pixels is the map's **Scale** on the game's _Interface_ tab.

Positions can be fractions, such as 0.5 for the middle of a square. With the [classic interface](/customise/classic/), it is different:

- Squares, images and SVG drawings go only at whole numbers. The fraction is removed, so a width of 0.5 draws nothing.
- Grid lines start and end on whole squares.
- Lines and arrows can use fractions.

### Where a room is

You do not have to calculate a room's position from room sizes and exit lengths. In the editor, hover over the room on the [editor's map](#seeing-the-map-in-the-editor) to see its top-left corner and its middle.

A script can also get a room's position. Then you do not have to change the numbers when you move a room or make an exit longer. These functions give a room's position on the map, in grid squares:

- `Grid_GetRoomX (room)` and `Grid_GetRoomY (room)`: its top-left corner.
- `Grid_GetRoomCentreX (room)` and `Grid_GetRoomCentreY (room)`: its middle.

To use one in a Drawing command, click **fx** next to a box, so you can type an expression there. Then type it, for example `Grid_GetRoomCentreX (attic)`. To draw an arrow between two rooms, you do not need these functions. **Draw arrow between rooms** (`Grid_DrawArrowBetweenRooms (id, from, to, colour, width)`) draws an arrow from the middle of one room to the middle of the other.

The functions also work for rooms that the player has not reached yet. They give the position where the map will put the room. So you can show the way to a place where the player has not been.

The map calculates this position through the exits from the rooms that are already on the map. So it cannot find a room if no exit from those rooms goes there. An example is a room that the player reaches only by a script. If you ask for such a room before the player goes there, you get an error. If exits do not agree about a room's position, the position depends on the direction that the player arrives from. The editor's map warns you about these exits.

### An example: marking the treasure

In this example, your game starts on a beach, with a hilltop to the north. When the player climbs the hill, the map must show where the treasure is. To do this:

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

The script runs each time that the player climbs the hill, but the map never draws a thing two times. A drawing with an ID that is already on the map replaces the old drawing. Use a different ID for each thing that must show at the same time.

### The custom drawing layer

The custom drawing layer is on top of the map, and it moves with the map. **Show/hide custom drawing layer** (`Grid_ShowCustomLayer`) shows it. While it shows, the drawing commands draw on it, not on the map. To hide it again, clear the box (`Grid_ShowCustomLayer (false)`). This hides the drawings on it, but it does not remove them.

When the custom layer does not show, the drawing commands draw on the map, on the player's level. So these drawings fade with that level when the player goes up or down, like the rooms around them.

To remove drawings:

- **Clear custom drawing layer** (`Grid_ClearCustomLayer`) removes all drawings on the custom layer. It does not change the map.
- `Grid_ClearAllLayers` does the opposite. It removes the rooms and all drawings on the map. It does not change the custom layer.
- **Remove drawing** (`Grid_RemoveDrawing (id)`) removes one drawing, on either layer, by its ID. For example, `Grid_RemoveDrawing ("route")` removes the arrow in the example above, but not the square.

**Center custom layer** (`Grid_SetCentre`) scrolls the map, so that the point that you give is in the middle. For example, use it to show the player the treasure when it is far from the player. It moves the full map, not only the custom layer. The map follows the player again the next time that the player moves.

The [classic interface](/customise/classic/) has no custom layer:

- Showing the custom layer has no effect, so all drawings go on the map, on the player's level.
- Clearing the custom layer has no effect.
- **Remove drawing** has no effect.
- Lines and grid lines with an ID do not replace each other.

### What you can draw

Colours can be any CSS colour, such as `red` or `#ffcc00`. Some commands below need an ID. A new drawing with the same ID replaces the old one.

- **Draw line** (`Grid_DrawLine (x1, y1, x2, y2, colour, width)`) draws a straight line from one point to another. The width is in pixels. This line has no ID, so you cannot replace or remove it later. If you must do that, use **Draw line with ID** (`Grid_DrawLineWithId (id, x1, y1, x2, y2, colour, width)`).
- **Draw arrow** (`Grid_DrawArrow (id, x1, y1, x2, y2, colour, width)`) draws a line with an arrowhead at its second point.
- **Draw arrow between rooms** (`Grid_DrawArrowBetweenRooms (id, from, to, colour, width)`) draws an arrow from the middle of one room to the middle of the other. See [Where a room is](#where-a-room-is).
- **Draw grid lines** (`Grid_DrawGridLines (x1, y1, x2, y2, colour)`) draws a grid, one pixel wide, in the area between two corners. It has a line along the edge of every square. This is useful when you find where to put things. If you must replace or remove the grid later, use **Draw grid lines with ID** (`Grid_DrawGridLinesWithId (id, x1, y1, x2, y2, colour)`).
- **Draw custom layer grid square** (`Grid_DrawSquare (id, x, y, width, height, label, colour)`) draws a filled rectangle from its top-left corner. The width and height are numbers of squares. It has an optional black label in the middle. The rectangle is one pixel inside the grid squares, so a row of them shows thin gaps.
- **Add custom shape point** (`Grid_AddNewShapePoint (x, y)`) and **Draw custom shape** (`Grid_DrawShape (id, border, fill, opacity)`) draw a shape with straight sides:
  - Add a point for each corner, in order around the shape.
  - Then draw it with a border colour, a fill colour and an opacity from 0 (invisible) to 1 (solid).
  - To draw no border or no fill, keep that colour empty.
  - When the shape is drawn, Quest Viva removes the points, so the next shape starts with none.
- **Load SVG data** (`Grid_LoadSvg (data, id)`) and **Draw SVG data** (`Grid_DrawSvg (id, svgid, x, y, width, height)`) draw an SVG picture. First load it, and give it an ID. Then draw it with a new ID and the ID that you loaded it with. You can draw one loaded picture many times, each with its own ID. The picture fills the width and height that you give, in squares.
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

The SVG data is the text of the SVG file. `GetFileData` reads it for you. Quest Viva removes all scripts from it, so it cannot run code. A `<style>` element in the SVG changes only that picture. It does not change the map or other pictures.

On the classic interface, if you use an ID again to move a picture, the old picture stays. This is true also if you give a new address or SVG ID. To change the picture there, give it a new ID.

### After loading a saved game

Quest Viva saves your scripts' drawings with the game. When the player loads a saved game, the map draws the rooms that the player saw. Then it draws the drawings again, each on its own layer. If the custom layer showed, it shows again.

Quest Viva saves pictures from **Draw image** by their address. If the address works only for a short time, such as an address that your own JavaScript made, the picture does not come back.

A game that was published with Quest Viva 6.1 or earlier keeps the version of the map that it was published with. That version does not save drawings. To get this feature, publish the game again.

## Planning your map with Trizbort

[Trizbort](https://trizbort.io/) is a free tool in the browser that draws text adventure maps. You can lay out rooms, exits and the objects in each room. Then you can export the design as a Quest game, and continue in Quest Viva.

This works in one direction only. When you start to change the game in Quest Viva, you cannot take those changes back to Trizbort. Only the rooms, exits and objects come across, not Trizbort's layout. The Quest Viva map still calculates positions from the exits, as described above.

## Advanced options

The rest of this page uses code. You do not have to understand the code to use it. You can paste it into the script editor's code view.

The map keeps a dictionary attribute, `grid_coordinates`, on the player object. Each time the player moves, the map adds the positions of the new room and of the rooms that its exits go to. If you get an error about a dictionary key in a game with a map, the map is the probable cause.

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

The game remembers the setting. So the map stays hidden after the player loads a saved game. See [Changing the interface during play](/customise/interface-scripts).

### Vertical movement

A staircase can go north from the hall to the landing, but you want the map to draw the landing on the level above. The map changes level only for up and down exits, so you must set the level yourself. Each room's level is its `z` coordinate. Read it with `Grid_GetGridCoordinateForPlayer`, and change it with `Grid_SetGridCoordinateForPlayer`.

In each of the two rooms, set the *other* room's level in relation to this room. Select the room, and on its _Scripts_ tab, add this to "After entering the room". For `hall`:

```quest
Grid_SetGridCoordinateForPlayer (game.pov, landing, "z", Grid_GetGridCoordinateForPlayer(game.pov, hall, "z") + 1)
```

For `landing`:

```quest
Grid_SetGridCoordinateForPlayer (game.pov, hall, "z", Grid_GetGridCoordinateForPlayer(game.pov, landing, "z") - 1)
```

It must be this way around. When the player enters a room, the map first puts the next rooms on the same level. Only then does it run the room's scripts. So each room corrects the level of the next room before the player walks there. If a room sets its own level, it is too late. Then the room moves up or down one level each time that the player goes there.

### Teleporting

Here, teleporting means moving the player to a room that is not connected to the player's room. For example, the player flies to a different planet, goes to prison, or casts a spell. If you move the player to a room that the map has not reached yet, the map does not know where to draw it. The player then sees many errors.

There are different ways to prevent this, each for a different type of game.

#### Limited teleportation

Restriction: _Can only move the player to a room the map already knows about._

The easiest solution is to let the player teleport only to rooms that they have visited. Many games do this with fast travel. The [Fast travel](/howto/rooms/fast-travel#fast-travel-to-visited-rooms) page shows how to make a menu of visited rooms.

#### Mapping everywhere

Restriction: _Only maps rooms that can be reached from the start by exits._

Or you can calculate where every room goes at the start of the game. Make a function called `VisitRoom` with one parameter, `room`, and paste in this code:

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

You can now move the player to any room that the player can reach from the start. The fourth line is a comment. If you remove the `//`, the map shows all rooms from the start. It does not show them only when the player explores.

#### Reset the map

Restriction: _Best for separate regions the player can't come back to._

You can also remove the map and start again from the new room. This moves the player to `room` with a new map:

```quest
game.pov.grid_coordinates = null
MoveObject (game.pov, room)
Grid_ClearAllLayers
Grid_Redraw
Grid_DrawPlayerInRoom (game.pov.parent)
```

The player loses the old map. If the player can teleport back, they must map the old region again from the start.

#### Save the map

Restriction: _Only for separate regions._

You can also keep the map in an attribute, and bring it back later. For example, your game has three regions, and the player cannot walk between them. When the player teleports from the first region to the second, save the first region's map and load the second region's map.

The difficult part is to know which region the player leaves. This is much easier if each region has only one place to teleport from.

#### Save the map, single departure

Restriction: _Only for separate regions, each with a single room the player can teleport to and from._

If each region has one departure point, the room tells you the region. For example, a railway has a station in each region, called `station one`, `station two` and so on. Make a function called `TeleportTo` with one parameter, `to`, and paste in this code:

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

The player can click only rooms that are already on the map. So you can safely use this with teleporting.
