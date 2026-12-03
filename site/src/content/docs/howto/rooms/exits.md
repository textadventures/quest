---
title: Exits
description: Create exits between rooms, control what the player sees and can use, run a script when they go that way, and make exits that appear during the game
---

An exit is the link between two rooms. It has a direction, a destination, and some settings. The settings control whether the player can see the exit, whether they can use it, and what happens when they use it.

| You want | Use |
|---|---|
| A normal way from one room to another | The room's [_Exits_ tab](#creating-an-exit) |
| A bit of description when the player goes that way | ["Print message when used"](#print-message-when-used) |
| To decide at the time whether the player may pass | ["Run a script"](#run-a-script) |
| A way that opens up later in the game | An [invisible exit](#an-exit-that-appears-later) you make visible |
| A way called "kitchen" rather than "north" | A [non-directional exit](#non-directional-exits) |
| A lock, a key or a door | [Doors, locks and keys](/howto/rooms/doors) |

## Creating an exit

The room's _Exits_ tab has a compass grid with twelve directions: the eight points of the compass, and up, down, in and out. To make an exit:

1. Select the room and open its _Exits_ tab.
2. Click an empty direction. A small panel appears, with the title "Create exit: north".
3. Select the destination room.
4. To also make an exit back, keep "Also create the return exit" selected.
5. Click "Create exit".

If the destination room does not exist yet, select "A new room" and type its name. Quest Viva makes the new room next to this one, in the same place in the tree. It also makes the exit to it, and the exit back if that option is selected. So you can lay out a game one room at a time on the _Exits_ tab. One Undo removes all of it.

The destination list shows all rooms in the game except this room. Sometimes the destination already has an exit in the opposite direction. Then Quest Viva makes this exit and warns you. It does not overwrite the exit that is there.

Below the grid, "+ Add Exit" makes an exit with no direction. See [Non-directional exits](#non-directional-exits). The list below it shows all of the room's exits:

- Use the arrows to change the order of the list.
- Use the pencil to edit an exit.
- Use × to delete an exit.

If an exit has a return exit, and you delete it here or in the tree, the editor offers to delete both.

Like everything else in Quest Viva, an exit is an object. It appears in the tree below its room.

The room's _Exits_ tab also has an "Exits list prefix" field, in the _Advanced_ section at the bottom. It replaces "You can go" for this room only:

> **Ways out lead** through an arched doorway to the south, to the kitchen or east.

## The _Exit_ tab

To open an exit's _Exit_ tab, select the exit in the tree, or click the pencil next to it.

![](/images/exitscript1.png)

### To

The destination of the exit. The dropdown shows all rooms in the game, including the exit's own room. This is useful for a maze, or for a corridor that goes back to where it starts.

### Type and alias

The **type** is the direction of the exit when you made it. It sets the exit's alias, and gives the exit its short form. For example, the player can use an exit of type "north" with `N`.

The **alias** is the text that the player sees and types. It also sets the compass button for the exit. It is in the _Advanced_ section at the bottom of the tab, because usually it is the same as the direction.

If you change the alias but not the type, both work. For example, an exit with the alias "east" and the type "north" shows as "east" in the room description. It uses the east button on the compass, and it accepts `EAST`, `E` and `N`. This is sometimes useful. But usually, set the type to the direction that you want, and let the alias follow it.

### Prefix and suffix

Text before and after the direction in the room's list of exits. For example, a south exit with the prefix "through an arched doorway to the" gives:

> You can go **through an arched doorway to the** south.

The suffix comes after the direction in the same way. When hyperlinks are on, only the direction is a link. The prefix and suffix are plain text.

### Name

Exits do not need a name. Quest Viva gives an internal name to exits without one when the game starts. But a script can refer to an exit only by its name. To unlock or show an exit, or change its destination during the game, type a name here, such as "garden exit". If you select "Locked" or clear "Visible" on an exit with no name, a note above the box reminds you.

### Visible, Scenery and Locked

These three settings control what the player can see and do. It is easy to confuse them:

| Setting | In the room description | On the compass | Can the player use it? |
|---|---|---|---|
| Normal | Listed | Lit | Yes |
| **Visible** unticked | No | No | No |
| **Scenery** ticked | No | No | Yes |
| **Locked** ticked | Listed | Lit | No - shows the locked message |

The player cannot know about an exit that is not visible. So this is the easiest way to open a route later in the game. See [An exit that appears later](#an-exit-that-appears-later).

Use scenery for an exit that must work but that the room description must not list. For example, a staircase goes up and to the east. Make two exits, so that `UP` and `EAST` both work. Then mark one as scenery, so the player does not see two separate exits.

### Print message when locked

When the exit is locked, the player sees this message and does not move. If it is empty, the player sees "That way is locked." For locked exits, keys and doors, see [Doors, locks and keys](/howto/rooms/doors).

### Print message when used

By default, an exit shows no message, and the player sees only the new room. If you type text here, Quest Viva shows it first:

```
> down
You scramble down the ladder.

You are in a cellar.
```

When "Run a script" is selected, this field is hidden, because the script moves the player.

### Run a script

When you select "Run a script (instead of moving the player automatically)", a script box appears. **When the player uses the exit, only the script runs.** If the player must move, your script must move them.

### Look directions

This option is in the _Advanced_ section at the bottom of the tab. When you select "Exit is a look direction only (players can't move this way)", the exit is no longer a way out. The room description does not list it, the compass does not show it, and `NORTHEAST` gives "You can't go there." Only the "Look" box stays. `LOOK NORTHEAST` shows its text:

> Rolling hills stretch away to the northeast.

Use it for the view from a clifftop, or for a corridor that the player can see but not reach. On the _Exits_ tab, "Create a look exit instead" makes a look exit directly.

You can also fill in "Look" on an ordinary exit. `LOOK EAST` then shows that text, not the default "You are looking east." If the exit is locked, Quest Viva adds the locked message after it.

### The _Map_ and _Options_ tabs

The _Map_ tab appears only when the grid map is on. It sets how the map shows this exit. "Length" is the number of squares in the corridor. "Offset X" and "Offset Y" move the destination room a little on the grid. See [Showing a map](/howto/rooms/map).

The _Options_ tab appears only when the light/dark feature is on. It lets an exit be a light source. For example, a room is dark, but light comes from the doorway. See [Handling light and dark](/howto/rooms/light-and-darkness).

## An exit that appears later

Do not make the exit during the game. Instead, make it in the editor, clear "Visible" and give it a name. Then, at the correct time, make it visible:

```quest
hall to attic.visible = true
msg ("A trapdoor opens in the ceiling.")
```

After this, the room description lists the exit, the compass shows it, and the player can use it.

## A one-way exit

When you make the exit, clear "Also create the return exit". Or delete the return exit after the editor makes it. The player cannot come back, because there is no exit back.

## A script that decides whether the player can pass

Select "Run a script" and test the condition. Show the message first, then move the player, because the move shows the room description:

```quest
if (Got(talisman)) {
  msg ("The talisman hums as you pass through the portal.")
  MoveObject (game.pov, this.to)
}
else {
  msg ("For some reason you cannot get through the portal.")
}
```

`this` is the exit that has the script, and `this.to` is its destination. So the same script works on all exits, and it still works if you change the exit's destination.

To make something happen only the first time that the player goes that way, put it in `firsttime`. Move the player at the end:

```quest
firsttime {
  msg ("As you walk down the path, the sky darkens alarmingly.")
}
MoveObject (game.pov, this.to)
```

Use a script for a condition that can change, such as carrying something or having talked to someone. For a change that happens one time, such as a door that becomes unlocked and stays unlocked, use the `locked` attribute.

![](/images/exitscript2.png)

## Non-directional exits

An exit does not have to be a compass direction. To make one:

1. On the room's _Exits_ tab, click "+ Add Exit". The new exit has no direction and no destination.
2. Open the exit and set "To".
3. In the _Advanced_ section, set the alias to the name that you want, such as "kitchen", "the old mill" or "down the rabbit hole".

You can also change an exit with a compass direction into one of these. Set "Type" to "Non-directional exit" and change the alias.

The player cannot type `KITCHEN` alone, because Quest Viva only accepts the twelve compass words as commands without a verb. The player types `GO KITCHEN` or `GO TO KITCHEN`, or clicks the exit. A non-directional exit appears in the _Places and Objects_ pane, not on the compass. A prefix of "to the" makes the room description read naturally:

> You can go **to the** kitchen.

## Changing exits from a script

Every field on the tab is an attribute. A script can change a named exit's attributes at any time:

```quest
// lock and unlock
hall to tower.locked = true
hall to tower.locked = false

// reveal it
hall to attic.visible = true

// send it somewhere else
hall to kitchen.to = garden
```

`LockExit` and `UnlockExit` set `locked` in the same way. The editor adds them from the Objects category.

## Creating and finding exits from a script

Sometimes you cannot make an exit before the game starts, for example in a random maze. For this, use the [create exit](/reference/script-commands#create-exit) script command. Its first argument is the direction that the player types, and its fourth argument is the direction type:

```quest
create exit ("up", hall, attic, "updirection")
```

[CreateBiExits](/reference/functions/objects#createbiexits) makes a pair of exits, and finds the return direction for you:

```quest
CreateBiExits ("down", hall, cellar)
```

To find an exit, use [GetExitByName](/reference/functions/objects#getexitbyname) with a room and a direction, or [GetExitByLink](/reference/functions/objects#getexitbylink) with two rooms. They return the exit's name, or `null`:

```quest
exitname = GetExitByName(hall, "east")
if (not exitname = null) {
  ext = GetObject(exitname)
  msg ("The exit east goes to " + ext.to.name + ".")
}
```

These functions give a room's exits:

- [ScopeExits](/reference/functions/scope#scopeexits) gives the visible exits of the player's room.
- [ScopeExitsForRoom](/reference/functions/scope#scopeexitsforroom) does the same for any room.
- [ScopeUnlockedExitsForRoom](/reference/functions/scope#scopeunlockedexitsforroom) does not include locked exits.
- [PickOneExit](/reference/functions/random#pickoneexit) and [PickOneUnlockedExit](/reference/functions/random#pickoneunlockedexit) select a random exit. This is all you need for an NPC that moves around.

## See also

- [Doors, locks and keys](/howto/rooms/doors) - locked exits, keys, doors that open and close, and stopping the player leaving
- [Objects and rooms](/howto/rooms/objects-and-rooms) - the _Setup_, _Room_ and _Objects_ tabs
- [Showing a map](/howto/rooms/map) - the grid map and the _Map_ tab
