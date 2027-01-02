---
title: Handling light and dark
description: Make rooms dark, give the player a torch or a light switch, and check whether the player can see
sidebar:
  order: 5
---

Quest Viva has a built-in system for darkness. A dark room hides its description, its contents and its exits until the player brings a light, or finds the switch.

Start by selecting "Lightness and darkness: rooms can be dark, and objects can light them up" on the game object's [_Features_ tab](/howto/objects/features#game-features). Every room then gets a _Light/Dark_ tab. Each object's _Features_ tab also has a "Lightness and darkness: objects can light up a room" checkbox.

## Making a room dark

Rooms are lit by default. On the room's _Light/Dark_ tab:

| Option | What it does |
| --- | --- |
| Room is initially dark | Sets the room's `dark` attribute. |
| Description to display when the room is dark | "Use default room description", "Text" or "Run script". Quest Viva never uses the room's normal description while it's dark. |

Play the game, and you'll find two things. First, you get the default message for a dark room:

```
> west

You are in a cellar.
It is too dark to make anything out.
```

Second, you're stuck. Nothing in the room is listed, you can't examine or take anything, and the exits aren't shown either, so there's no way out.

## Letting light in through an exit

To let some light in:

1. Select the exit out of the dark room.
2. On its _Options_ tab, select "This object is a lightsource".
3. Keep Brightness set to "Weak (shown when room is dark)".

The player can now see and use the exit in the dark, as a little light spills in from the room beyond.

Then, on the room's _Light/Dark_ tab, type a dark description, so the player knows what they can see:

```
> west

You are in a cellar.
You can go east.
It is dark, but you can just make out an exit to the east.
```

## Weak and strong

There are three levels of light: none, weak and strong.

- **Strong** lights the whole room, so the player can see and reach everything in it.
- **Weak** lights only the light source itself. In a dark room, the player can see and examine a weak light source, but nothing else.

That's why the exit above is weak: it shows the way out without lighting up the room.

## Giving the player a torch

To make a torch:

1. Make an object called "torch". On its _Inventory_ tab, select "Take".
2. On its _Features_ tab, select "Lightness and darkness: objects can light up a room".
3. On the _Light/Dark_ tab, select "This object is a lightsource".
4. Set Brightness to "Strong (illuminates room)".

When the player carries the torch into the dark room, the room is lit. They don't have to be carrying it, though, as a strong light source sitting in the room works just as well.

### Light sources in containers

A light source in an [open or transparent container](/howto/objects/containers) still lights the room. Put it in a closed container that isn't transparent and the light goes out, because the player can't see it any more.

## A light switch

Make a `lightswitch` object in the dark room, and make it [switchable](/howto/objects/switchable). In "After switching on the object", put:

```quest
darkroom.dark = false
```

In "After switching off the object", put:

```quest
darkroom.dark = true
```

The player needs a light to find the switch in the first place, so you might want to make the switch a weak light source, or put it in the lit room next door.

## A torch that can be switched on and off

Make the torch switchable too. It's off at the start, so keep "This object is a lightsource" clear, but still set Brightness to "Strong (illuminates room)". Then, in "After switching on the object":

```quest
this.lightsource = true
```

In "After switching off the object":

```quest
this.lightsource = false
```

## A battery that runs down

To make the battery run down:

1. On the torch's _Attributes_ tab, add an integer attribute `battery`. While you test, set it to 5.
2. On the game's _Scripts_ tab, add a [turn script](/howto/time/time-turns-and-timers), and name it `torchturnscript`.
3. Keep "Enabled when the game begins" clear.
4. Give the turn script this script:

```quest
torch.battery = torch.battery - 1
if (torch.battery < 1) {
  torch.switchedon = false
  torch.lightsource = false
  DisableTurnScript (torchturnscript)
  msg ("Your torch flickers and dies.")
  torch.cannotswitchon = "You cannot turn the torch on, the battery is dead."
}
```

The script checks for less than one rather than zero, so that the torch still fails if something odd makes it skip a value. The last line uses the switchable feature's `cannotswitchon` attribute. While it holds a string, `TURN ON` shows that string and the torch stays off, so the switch-on script doesn't need to check the battery. When the script sets `switchedon` to false, the torch's own "After switching off" script also runs.

The torch's switch scripts now start and stop the turn script. Switching on:

```quest
this.lightsource = true
EnableTurnScript (torchturnscript)
```

Switching off:

```quest
this.lightsource = false
DisableTurnScript (torchturnscript)
```

To recharge or replace the battery, reset the two attributes:

```quest
torch.battery = 5
torch.cannotswitchon = null
```

## Checking whether it is dark

`CheckDarkness()` returns true if the player's current room is dark and has no visible strong light source. Use it in any script that should behave differently in the dark, such as a `SEARCH` command:

```quest
if (CheckDarkness()) {
  msg ("It is too dark to search.")
}
else {
  msg ("You search but find nothing of interest.")
}
```

## Descriptions: text or script

For **rooms**, Quest Viva checks the light before it shows anything. If the room is dark, it uses the "Description to display when the room is dark", as text or a script. The normal description never runs.

For **objects**, the result depends on the type of description:

- If the description is *text*, and the room is dark, Quest Viva shows "It is too dark to make anything out." But if the object is a light source, Quest Viva shows its description.
- If the description is a *script*, it always runs, in light or dark.

This only matters for objects that the player is carrying, because nothing else in a dark room can be examined. You might decide that it doesn't matter, as the player knows what they're holding. If you do want the check, write it yourself:

```quest
if (CheckDarkness()) {
  msg (DynamicTemplate("LookAtDarkness", this))
}
else {
  msg ("A sturdy metal torch, with a switch on the side.")
}
```

`DynamicTemplate("LookAtDarkness", this)` gives the standard text, so your game stays consistent and can be translated.

## Setting light and dark in code

| Function | What it does |
| --- | --- |
| `SetDark (room)` | Makes the room dark. |
| `SetLight (room)` | Makes the room lit. |
| `SetObjectLightstrength (object, strength)` | Sets `lightstrength` to `"weak"`, `"strong"` or `""` for none, and sets `lightsource` to match. |
| `SetExitLightstrength (exit, strength)` | The same, for an exit. |
