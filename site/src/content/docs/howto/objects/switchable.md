---
title: Items that can be switched on and off
description: Use the Switchable feature for lamps, machines and radios. Set the messages, the descriptions for each state, and the scripts that run when the player switches the object on or off.
sidebar:
  order: 4
---

Use the **Switchable** feature for an object that the player can turn on and off. Examples are a lamp, a radio, a generator or a control panel.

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

If the player switches on an object that is already on, Quest Viva shows "It is already switched on." You do not have to write a script for this.

## Descriptions that change with state

The two "Extra object description" boxes are the easiest way to show the state. For example, the description is "A funny looking machine." The switched-on box contains "It is chugging away to itself."

```
> look at machine
A funny looking machine. It is chugging away to itself.
```

These boxes always add a sentence to the end of the description. For better text, keep the two boxes empty. Then use the [text processor](/howto/text/text-processor) in the description on the _Setup_ tab. Use the object's name, not `this`. `this` is reliable only in scripts.

```quest
A funny looking machine{if machine.switchedon: chugging away}.
```

If the description is a script, Quest Viva does not use the two boxes. In the script, check the attribute:

```quest
if (this.switchedon) {
  msg ("A funny looking machine chugging away.")
}
else {
  msg ("A funny looking machine.")
}
```

## When it cannot be switched on

Sometimes the object must not switch on. For example, it has no power, a part is missing, or it is broken. For this, type a message in the "give a message if it cannot be turned on" box. When the player tries to switch on the object, Quest Viva shows that message. The object stays off.

```
> turn on machine
The machine is dead; it has no power.
```

When the problem is repaired, clear the attribute in the script that repairs it:

```quest
machine.cannotswitchon = null
```

If the object becomes unusable again, set the attribute again. The attribute only stops the player from switching the object on. It does not switch off an object that is already on. To switch it off, also set `switchedon` to false:

```quest
machine.cannotswitchon = "No power!"
machine.switchedon = false
```

Do not use "After switching on the object" to stop the player from switching the object on. That script runs *after* Quest Viva shows the success message. The player then sees "You turn the machine on. You can't turn it on, it has no power." Quest Viva checks `cannotswitchon` before it shows a message.

## Reacting to the switch

There are two ways to make the state have an effect.

**Other objects check the attribute.** Use this method for an effect that happens when the player does an action. It is the safest method, because the state is in one location only. For example, a crystal ball works only when the machine is on:

```quest
if (machine.switchedon) {
  msg ("You consult the crystal ball, and learn all sorts of stuff.")
}
else {
  msg ("The crystal ball is dark for some reason.")
}
```

**The switch changes other objects.** Use this method for a situation that continues. For example, a generator supplies power to a light and to the machine. Put this script in "After switching on the object" on the generator:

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

The `if` before the last line is necessary. It makes sure that the message shows only if the machine was on.

## Switching things from a script

`SwitchOn (object)` and `SwitchOff (object)` change the state. They do not show a message. They only set `switchedon`, and you can also set it in your script. In all of these cases, the "After switching on/off" scripts run, so the objects that these scripts change stay correct.

This lets you make a machine that does its task and then immediately switches itself off. Put this script in "After switching on the object":

```quest
CloneObjectAndMove (rabbit, game.pov.parent)
SwitchOff (this)
```

The player sees only the switch-on message and the text that the script shows. The player never has time to switch the machine off. So on the _Object_ tab, remove "Switch off" from the verb lists.

## Changing the display verbs

Quest Viva does not change the verb lists when the state changes, so a switchable object always shows "Switch on" and "Switch off". To show only the verb that applies:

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

Other objects can also change the state. For example, a generator stops the power to the machine. When a script sets `switchedon`, the object's own "After switching" scripts run too. So the machine's verbs stay correct, and the generator's script does not have to set them.

To test the object, switch it on and off many times. Also try an unexpected order. Make sure that the descriptions and the verbs always agree with the state.
