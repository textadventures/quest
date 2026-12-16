---
title: "General functions"
sidebar:
  order: 12
---

## CurrentDateUTC
```quest
CurrentDateUTC()
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns the current Unix time in UTC, as an [int](/reference/attributes/types#int).

For more about Unix time, see [Wikipedia](https://en.wikipedia.org/wiki/Unix_time).

## DbgLog
```quest
DbgLog (string text)
```

If the `debugging` attribute on `game` is true, writes **text** to the browser's developer console with [Log](#log). The text starts with "DEBUGGING: ". If the attribute isn't true, does nothing. See also [DbgMsg](#dbgmsg).

## DbgMsg
```quest
DbgMsg (string text)
```

If the `debugging` attribute on `game` is true, prints **text** in the game as a styled paragraph. The text starts with "DEBUGGING: ". If the attribute isn't true, does nothing. Unlike [DbgLog](#dbglog), which only writes to the developer console, DbgMsg shows the text in the game, so you can see it while you're testing.

## DisableHtmlLog
```quest
DisableHtmlLog ()
```

Sets the `nohtmllog` attribute on `game` to true. Nothing in Quest Viva reads this attribute now, so this function has no effect. It is here for older games that call it.

## DisableTranscript
```quest
DisableTranscript ()
```

Turns off transcript recording. See also [EnableTranscript](#enabletranscript) and [KillTranscript](#killtranscript).

## EnableTranscript
```quest
EnableTranscript ()
```

Turns on transcript recording, and prints the transcript header. A transcript is a record of the game's text that the player can save. If the `notranscript` attribute on `game` is true, this function calls [KillTranscript](#killtranscript) instead. Usually, [InitiateTranscript](#initiatetranscript) calls this function. See also [DisableTranscript](#disabletranscript).

## Eval
```quest
Eval (string expression, dictionary parameters)
```

or

```quest
Eval (string expression)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns the result of the specified expression.

Use the parameters dictionary to give variables to the expression. Each key becomes a variable that the expression can use.

Example:

```quest
params = NewDictionary()
dictionary add(params, "x", 50)
dictionary add(params, "y", 100)
msg(Eval ("x + y", params))
```

This prints "150".

## GetFileData
```quest
GetFileData (string file name)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Loads the specified file and returns a [string](/reference/attributes/types#string) containing its contents.

## GetFileURL
```quest
GetFileURL(string filename)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) with the full URL of the specified file. The file must be in the same folder as the game. Use it to get the URL of a game's resource, such as a sound or picture, and give it to the player UI.

## InitiateTranscript
```quest
InitiateTranscript (string filename)
```

Starts to record a transcript with the given name. The player sees this name as the suggested name when they save the transcript. The function prints the name, and then calls [EnableTranscript](#enabletranscript). To use the game's name, give an empty string.

## KillTranscript
```quest
KillTranscript ()
```

Turns off transcript recording for the rest of the session. It sets the `notranscript` attribute on `game`, and then calls [DisableTranscript](#disabletranscript). After DisableTranscript, [EnableTranscript](#enabletranscript) can turn recording on again, but after KillTranscript it can't.

## Log
```quest
Log (string text)
```

Writes the [string](/reference/attributes/types#string) **text** to the browser's developer console. Use it to debug your game while you're making it. Players don't see it.

## RunDelegateFunction
```quest
RunDelegateFunction (object, string attribute name, any type parameters ...)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Runs the specified delegate function on an object. The delegate definition gives the return type.

See [Using delegates](/customise/delegates)

