---
title: "Timers and turnscripts"
sidebar:
  order: 4
---

## CancelTimeout
```quest
CancelTimeout (string name)
```

Cancels a timeout set up with [SetTimeoutID](#settimeoutid), so its script does not run. Does nothing if there is no pending timeout with that name, for example because it has already run.

## CancelTurnTimeout
```quest
CancelTurnTimeout (string name)
```

Cancels a timeout set up with [SetTurnTimeoutID](#setturntimeoutid), so its script does not run. Does nothing if there is no pending turn timeout with that name, for example because it has already run.

## DisableTimer
```quest
DisableTimer (timer)
```

Disables the specified timer, by setting its `enabled` attribute to false. See [EnableTimer](#enabletimer) to turn it back on.

## DisableTurnScript
```quest
DisableTurnScript (turn script)
```

Disables the specified turnscript, by setting its `enabled` attribute to false. See [EnableTurnScript](#enableturnscript) to turn it back on.

## EnableTimer
```quest
EnableTimer (timer)
```

Enables the specified timer. Note that this sets the `trigger` attribute as well as setting `enabled` to true.

## EnableTurnScript
```quest
EnableTurnScript (turn script)
```

Enables the specified turnscript, by setting its `enabled` attribute to true. See [DisableTurnScript](#disableturnscript) to turn it off again.

## GetTimer
```quest
GetTimer (string timer name)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns the [timer](/reference/elements#timer) of the specified name. Returns null if the timer does not exist.

## Pause
```quest
Pause (interval)
```

Pauses for the given number of seconds, then carries on with the rest of the script.

**Note:** Quest 5.5 stopped supporting this, because a pause blocked a real thread. Quest Viva suspends the script, so it works again in games with ASL version 600 or later. In a game with version 550 to 580, it still gives an error. To use it, change the game's version to 600 or later. Or use [SetTimeout](#settimeout).

## SetTimeout
```quest
SetTimeout (interval, script)
```

or

```quest
SetTimeout (interval){ script }
```

Runs the specified script after the specified time interval.

If you may need to cancel the timer after creation, you can create a named timer using [SetTimeoutID](#settimeoutid).

**Note:** This function is "non-blocking", and its script has no access to local variables. For a fuller discussion, see [Saving while a question is waiting](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting).

## SetTimeoutID
```quest
SetTimeoutID (integer interval, string name, script)
```

or

```quest
SetTimeoutID (integer interval, string name){ script }
```

Runs the specified script after the specified time interval.

The name specifies the name of the timer to create. Cancel it before it runs with [CancelTimeout](#canceltimeout). If a timeout with the same name is still waiting, the new one replaces it. The name must not be used by any other timer or object. The anonymous version of this function is [SetTimeout](#settimeout).

**Note:** This function is "non-blocking", and its script has no access to local variables. For a fuller discussion, see [Saving while a question is waiting](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting).

## SetTimerInterval
```quest
SetTimerInterval (timer, interval)
```

Sets the specified timer's interval, in seconds, between each time it fires - equivalent to setting its `interval` attribute directly.

## SetTimerScript
```quest
SetTimerScript (timer, script)
```

or

```quest
SetTimerScript (timer){ script }
```

Sets the specified timer script.

## SetTurnScript
```quest
SetTurnScript (turn script, script)
```

or

```quest
SetTurnScript (turn script){ script }
```

Sets the script for the specified turn script.

## SetTurnTimeout
```quest
SetTurnTimeout (turn count, script)
```

or

```quest
SetTurnTimeout (turn count){ script }
```

Runs the specified script after the specified number of turns.

If you may need to cancel the turnscript after creation, you can create a named turnscript using [SetTurnTimeoutID](#setturntimeoutid).

**Note:** This function is "non-blocking", and its script has no access to local variables. For a fuller discussion, see [Saving while a question is waiting](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting).

## SetTurnTimeoutID
```quest
SetTurnTimeoutID (integer turn count, string name, script)
```

or

```quest
SetTurnTimeoutID (integer turn count, string name){ script }
```

Runs the specified script after the specified number of turns.

The name specifies the name of the turnscript to create. Cancel it before it runs with [CancelTurnTimeout](#cancelturntimeout). If a turn timeout with the same name is still waiting, the new one replaces it. The name must not be used by any other turnscript or object. The anonymous version of this function is [SetTurnTimeout](#setturntimeout).

**Note:** This function is "non-blocking", and its script has no access to local variables. For a fuller discussion, see [Saving while a question is waiting](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting).

## SuppressTurnscripts
```quest
SuppressTurnscripts ()
```

Stops all turnscripts running for one turn.

For more about turn scripts, see [Time, turns and timers](/howto/time/time-turns-and-timers).
