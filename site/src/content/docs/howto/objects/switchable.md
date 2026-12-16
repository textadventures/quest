---
title: Items that can be switched on and off
description: Use the Switchable feature for lamps, machines and radios. Set the messages, the descriptions for each state, and the scripts that run when the player switches the object on or off.
sidebar:
  order: 4
---

Lamps, radios, generators, control panels: for anything that the player can turn on and off, use the **Switchable** feature.

To make an object switchable:

1. Open the object's [_Features_ tab](/howto/objects/features#object-features).
2. Select "Switchable: object can be switched on and off".
3. Open the _Switchable_ tab.
4. In the dropdown, select "Can be switched on/off".

The object then has these properties:

- The player can use the `TURN ON` and `TURN OFF` commands on it.
- Its verb lists contain "Switch on" and "Switch off".
- It has a `switchedon` boolean attribute. Quest Viva sets this attribute when the state changes.

![The Switchable tab](/images/switchbasic.png)

## The Switchable tab

| Option | What it does |
| --- | --- |
| Switched on at the start of the game | Sets `switchedon` to true before the game starts. |
| Message to print when switching on | Replaces the default message "You switch it on." |
| Message to print when switching off | Replaces the default message "You switch it off." |
| Leave blank to allow the object to be turned on; give a message if it cannot be turned on | Sets the `cannotswitchon` attribute. When this attribute contains a string, `TURN ON` shows that string. The object stays off. |
| Extra object description when switched on | Adds this text to the end of the object description when the object is on. |
| Extra object description when switched off | Adds this text to the end of the object description when the object is off. |
| After switching on the object | A script that runs after the object switches on. |
| After switching off the object | A script that runs after the object switches off. |

If the player switches on an object that's already on, Quest Viva shows "It is already switched on.", so you don't need to check for that yourself.

## Descriptions that change with state

The two "Extra object description" boxes are the quickest way to show the state. For example, say the description is "A funny looking machine." and the switched-on box contains "It is chugging away to itself."

```
> look at machine
A funny looking machine. It is chugging away to itself.
```

These boxes always tack a sentence on to the end of the description. For better prose, leave both boxes empty and use the [text processor](/howto/text/text-processor) in the description on the _Setup_ tab. Use the object's name rather than `this`, which is only reliable in scripts.

```quest
A funny looking machine{if machine.switchedon: chugging away}.
```

If the description is a script, Quest Viva ignores both boxes, so check the attribute in the script:

```quest
if (this.switchedon) {
  msg ("A funny looking machine chugging away.")
}
else {
  msg ("A funny looking machine.")
}
```

## When it cannot be switched on

You might not want the object to switch on, because it has no power, say, or a part is missing, or it's broken. To do that, type a message in the "give a message if it cannot be turned on" box. When the player tries to switch on the object, Quest Viva shows that message and the object stays off.

```
> turn on machine
The machine is dead; it has no power.
```

When the problem is repaired, clear the attribute in the script that repairs it:

```quest
machine.cannotswitchon = null
```

If the object becomes unusable again, set the attribute again. It only stops the player from switching the object on, though, and doesn't switch off one that's already on. To do that, set `switchedon` to false too:

```quest
machine.cannotswitchon = "No power!"
machine.switchedon = false
```

Do not use "After switching on the object" to stop the player from switching the object on. That script runs *after* Quest Viva has shown the success message, so the player would see "You turn the machine on. You can't turn it on, it has no power." Quest Viva checks `cannotswitchon` before it shows any message.

## Reacting to the switch

There are two ways to make the state matter.

**Other objects check the attribute.** This is best for anything that happens at the moment the player acts, and it's the safest, because the state is only kept in one place. For example, a crystal ball that only works while the machine is on:

```quest
if (machine.switchedon) {
  msg ("You consult the crystal ball, and learn all sorts of stuff.")
}
else {
  msg ("The crystal ball is dark for some reason.")
}
```

**The switch changes other objects.** This is better for an ongoing situation, such as a generator that supplies power to a light and to the machine. Put this script in "After switching on the object" on the generator:

```quest
light.lightsource = true
light.look = "A light, shining brightly."
machine.cannotswitchon = null
```

Put this script in "After switching off the object":

```quest
light.lightsource = false
light.look = "A light."
machine.cannotswitchon = "No power!"
if (machine.switchedon) {
  msg ("The machine stops when the power fails.")
}
machine.switchedon = false
```

Note the `if` before the last line, so that the message only shows if the machine was actually on.

## Switching things from a script

`SwitchOn (object)` and `SwitchOff (object)` change the state without showing a message. They simply set `switchedon`, which you can also do yourself. Either way, the "After switching on/off" scripts run, so the objects that those scripts change stay correct.

That makes it easy to create a machine that does its job and then switches itself straight off. Put this script in "After switching on the object":

```quest
CloneObjectAndMove (rabbit, game.pov.parent)
SwitchOff (this)
```

The player only sees the switch-on message and whatever the script shows. The machine is never on long enough for them to switch it off, so remove "Switch off" from the verb lists on the _Object_ tab.

## Changing the display verbs

Quest Viva doesn't update the verb lists for you, so a switchable object offers both "Switch on" and "Switch off" whatever state it's in. To show only the one that applies:

1. On the _Object_ tab, remove "Switch off" from the two verb lists. The object is off at the start.
2. In "After switching on the object", set the list:

   ```quest
   this.displayverbs = Split("Look at;Switch off", ";")
   ```

3. In "After switching off the object", set the list:

   ```quest
   this.displayverbs = Split("Look at;Switch on", ";")
   ```

If the player can take the object, keep "Take" in `displayverbs`. Also set `inventoryverbs`, with "Drop" in place of "Take".

Something else might change the state, such as a generator cutting the power to the machine. When a script sets `switchedon`, the object's own "After switching" scripts run too, so the machine's verbs stay correct without the generator's script having to set them.

To test the object, switch it on and off several times in a row, and out of the expected order. Check that the descriptions and verbs still match the state.
