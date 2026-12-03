---
title: Time, turns and timers
description: Run scripts every turn, a number of turns later, or after a number of real seconds, and keep a turn counter or game clock
---

A game that only reacts to the player can seem static. This page shows how to make things happen by themselves. For example, a guard comes back three turns after he leaves, or hunger increases every turn. Or a clock moves on as the player acts, or a bee buzzes past every 20 seconds.

Quest Viva measures time in two ways. Turns pass when the player does something. Real seconds pass whatever the player does.

| You want | Use | In the editor |
|---|---|---|
| Something to happen every turn | A turn script | "+ Add Turn Script" in the turn scripts list on a _Scripts_ tab |
| Something to happen once, a number of turns from now | `SetTurnTimeout` or `SetTurnTimeoutID` | "Run script after a number of turns", in the Turn Scripts category |
| Something to happen every few seconds of real time | A timer | "+ Add Timer", when you select "Advanced" in the tree |
| Something to happen once, a number of seconds from now | `SetTimeout` or `SetTimeoutID` | "Run script after a number of seconds", in the Timers category |

Turns are usually the better choice. A player who stops to think, reads slowly or uses a screen reader loses nothing. Also, the game works in the same way every time that someone plays it.

## Turn scripts

A turn script runs at the end of every turn, after Quest Viva handles the player's command. Use turn scripts for hunger, a burning candle, the weather, and other characters' turns. To do something *before* a command runs, and possibly stop it, use a [Before command script](/howto/commands/before-command).

Where you make a turn script sets when it runs:

- **For the full game**, add it to the list at the bottom of the game's _Scripts_ tab: "Turn scripts - run after every turn the player takes in this game". It runs every turn, wherever the player is.
- **For one room**, add it to the list at the bottom of that room's _Scripts_ tab. It runs only while the player is in that room. If a turn script never seems to run, make sure that you did not put it in a room by mistake.

The turn script editor has three settings:

- **Name**: optional. But to turn the turn script on and off from a script, it needs a name.
- **Enabled when the game begins**: a turn script is off at the start unless you select this.
- **Script**: what to do each turn.

To turn a named turn script on or off during the game, use "Enable turn script" and "Disable turn script" from the Turn Scripts category:

```quest
EnableTurnScript (hungerturnscript)
DisableTurnScript (hungerturnscript)
```

When more than one turn script is on, they run in the alphabetical order of their names.

Turn scripts first run at the end of the player's first turn, not when the game starts. To run them one time before the player types anything, call `RunTurnScripts` at the end of the game's start script. But this runs all turn scripts that are on, not only one.

### What counts as a turn

Most commands count as a turn, including LOOK, INVENTORY and WAIT. These commands do not, and turn scripts do not run after them:

- A command that Quest Viva does not understand ("I don't understand your command.").
- A command that refers to something that is not there ("I can't see that.").
- HELP, SAVE, UNDO, OOPS, VERSION, RESTART and the transcript commands.
- A comment: anything that starts with `*`.

UNDO also reverses everything that the previous turn changed. This includes a counter that a turn script increased.

In a [Pages](/tutorial/using-pages) dialogue, turn scripts do not run by default. They do not run for the command that starts the conversation, or for the choices. To make every choice count as a turn:

- For a character's start page, select "Run turn scripts after each choice" on the character's _Setup_ tab.
- For the "Show a page" script command, select "Run turn scripts during the dialogue". In code, this is the third parameter of `ShowPage`.

### Commands that shouldn't take a turn

You can add your own commands that must not count as a turn, such as HINTS or CREDITS. Add "Suppress turn scripts" from the Turn Scripts category to the command's script:

```quest
msg ("This game was written by...")
SuppressTurnscripts
```

This only changes the turn where you call it.

## Something happening a number of turns later

To make something happen one time, a number of turns from now, use "Run script after a number of turns". Here, the player lights a fuse:

```quest
msg ("You light the fuse.")
SetTurnTimeout (3) {
  msg ("BANG!")
}
```

When you call `SetTurnTimeout` from a command or verb, that turn is the first of the three. So the bang comes at the end of the player's second command after they light the fuse. `SetTurnTimeout (1)` runs the script at the end of the current turn. Turns that do not count, as described above, do not count here either.

`SetTurnTimeout` makes a turn script that counts down, runs your script, and then deletes itself. To make events in a series, call `SetTurnTimeout` again in the script. For example, call `SetTurnTimeout (2)` to make the next event happen two turns later. When you call it in a turn script like this, the count starts from the next turn.

### Cancelling it

To be able to cancel the event, give it a name with "Run script after a number of turns (with name)":

```quest
msg ("The guard leaves, saying he'll be back soon.")
SetTurnTimeoutID (3, "guardreturns") {
  msg ("The guard comes back.")
}
```

Then cancel it with "Cancel a turn timeout set up with a name", from the same category:

```quest
CancelTurnTimeout ("guardreturns")
```

If the event already happened, or you never set it up, cancelling it does nothing.

The name becomes the name of the turn script that counts down. So no other object in the game can use the same name. To check if the event still waits, use `GetObject("guardreturns") <> null`.

You can set up an event with the same name again while it still waits. Then the new event replaces the old one, and the count starts again. An event can also set itself up again by its name, in its own script, to repeat.

## Counting turns

Quest Viva does not count turns for you, but a turn script can:

1. On the game's _Attributes_ tab, add an integer attribute called `turns`.
2. Add a game turn script, and select "Enabled when the game begins".
3. Give it this script:

```quest
game.turns = game.turns + 1
```

To show the count to the player, add `turns` to the game's [status attributes](/reference/attributes/status). It is a turn script, so it counts only commands that are really turns.

## A game clock

A clock is a turn counter that also calculates the time of day. Here, each turn is one minute, and `game.clock` holds the number of minutes since midnight.

1. On the game's _Attributes_ tab, add an integer attribute called `clock`, and set it to 600. This is 10 am (10 × 60).
2. Add a string attribute called `timeofday`, and set it to "10:00 am".
3. Add a function called `ClockTime`, with one parameter, `clock`.
4. Set its "Return type" to string, and give it this script:

```quest
hours = (clock / 60) % 24
minutes = clock % 60
if (hours < 12) {
  suffix = "am"
}
else {
  suffix = "pm"
}
hours = hours % 12
if (hours = 0) {
  hours = 12
}
return (hours + ":" + Right("0" + minutes, 2) + " " + suffix)
```

This gives times such as "10:05 am", "12:30 pm", and "12:00 am" for midnight. `Right("0" + minutes, 2)` makes sure that the minutes always have two digits.

Then add a game turn script that is on at the start:

```quest
game.clock = game.clock + 1
game.timeofday = ClockTime(game.clock)
```

To show the clock, add `timeofday` to the game's status attributes with the format "Time: !". Or use `{game.timeofday}` in any text.

Some actions take longer than others. For example, to make it take ten minutes to mend the car, add the extra time in its script. The turn script adds the last minute:

```quest
msg ("You spend ten minutes mending the car.")
game.clock = game.clock + 9
```

To make a command take no time, use `SuppressTurnscripts`, as described above.

## Real-time timers

A timer runs a script after a number of real seconds, whatever the player does. To add one, select "Advanced" in the tree, and click "+ Add Timer". The timer editor has:

- **Start timer when the game begins**: keep this clear to start the timer from a script.
- **Interval (sec)**: the number of seconds between each run.
- **Script**: what to do each time.

A timer runs its script after each interval until you stop it. Use "Enable timer" and "Disable timer" from the Timers category:

```quest
EnableTimer (beetimer)
DisableTimer (beetimer)
```

When you enable a timer, its interval starts again from that time. A timer is not a turn, so it does not make turn scripts run.

A timer runs wherever the player is. If its message makes sense only in one room, check where the player is in its script:

```quest
if (game.pov.parent = kitchen) {
  msg ("The bee buzzes past you.")
}
```

### A time-limited puzzle

To run a script one time after a number of seconds, use "Run script after a number of seconds". In this example, the player opens a cupboard, which wakes a hungry alien. The player then has ten seconds to deal with it. On the cupboard's _Container_ tab, add this to "After opening the object":

```quest
msg ("A hungry alien wakes up and stares at you.")
SetTimeoutID (10, "alienattack") {
  if (ListContains(ScopeVisible(), alien)) {
    msg ("The alien leaps at you. It really was very hungry.")
    finish
  }
}
```

Then give the player a way to win:

1. On the flame thrower's _Use/Give_ tab, find "Use this on (other object)".
2. Add a script for the alien that shows a message and removes the alien with `RemoveObject (alien)`.

After ten seconds, the script checks if the alien is still there. So a player who removed the alien, or ran away, stays alive.

Like `SetTurnTimeoutID`, `SetTimeoutID` gives a name to the timer that it makes:

- To cancel the timer before it runs, use `CancelTimeout ("alienattack")`. In the Timers category, this is "Cancel a timeout set up with a name".
- To check if it still waits, use `GetTimer("alienattack") <> null`.
- If you set it up again with the same name, the new timer replaces the old one, and the count starts again.

`SetTimeout` does the same, but without a name.

Think carefully before you use real time for a puzzle like this. Players who read slowly, use a screen reader or go away from the keyboard can lose, and it is not their fault. The same puzzle with `SetTurnTimeout (3)`, which gives three turns to act, is just as exciting, and it is fairer.

## See also

- [Turns and timers](/tutorial/turns-and-timers) - the tutorial's step-by-step introduction
- [Change scripts](/reference/attributes/change-scripts) - run a script whenever an attribute changes, rather than checking every turn
- [When scripts run](/understanding/when-scripts-run)
