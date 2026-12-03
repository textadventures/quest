---
title: Asking the player
description: Ask the player for typed input, a yes/no answer or a choice from a menu, and wait for a key press
---

Sometimes a script needs an answer from the player before it can continue. For example, it needs their character's name, whether they really want to jump, or which flowers they want to buy. Quest Viva gives you four ways to ask:

| You want | Use | In the editor |
|---|---|---|
| Anything the player types | `GetInput()` | "Set a variable or attribute", then "player's typed input" |
| A yes or no | `Ask(question)` | "If", then "player answers a yes/no question" |
| A choice from a list | `ShowMenu(caption, options, allowCancel)` | "Set a variable or attribute", then "player's choice from a menu" |
| A key press before continuing | `WaitForKeyPress` | "Wait for key press" in the Output category |

Each of these stops the script until the player answers. Then the script continues from the next line. In games saved in Quest Viva, questions and menus show as numbered links in the game text. The player can click one, or type its number or its text.

For a conversation with a character, also look at [Pages](/tutorial/using-pages). Pages are usually better than a series of menus for a full conversation.

## Typed input

```quest
msg ("What is your name?")
player.alias = GetInput()
msg ("Pleased to meet you, " + player.alias + ".")
```

`GetInput()` waits until the player types something and presses Enter. Then it gives you the text as a string. The script sets the player's `alias`, not its `name`. An object's name cannot change during the game, because Quest Viva uses it to find the object. The text processor can then use the alias anywhere: `'Hi, {player.alias},' says the doll.`

The script waits, so to ask several questions, ask them one after the other:

```quest
msg ("What is your name?")
player.alias = GetInput()
msg ("How old are you?")
player.age = ToInt(GetInput())
```

`ToInt` changes the typed text into a number. If the player can type something that is not a number, check it first with `IsInt`.

### Checking the answer

To check for a specific answer, such as the answer to a riddle, compare the player's text with it. Players do not always type exactly what you expect. So change the text to lower case with `LCase`, and use a [regular expression](/howto/commands/regular-expressions), not an exact string:

```quest
msg ("'What walks on four legs in the morning, two in the afternoon, and three in the evening?'")
answer = GetInput()
if (IsRegexMatch("^(a )?(man|woman|person|human)$", LCase(answer))) {
  msg ("'Correct!' says the sphinx, and steps aside.")
}
else {
  msg ("'\"" + answer + "\"? No!'")
}
```

This accepts "man", "A woman", "human" and similar answers, but not "shaman". The `^` and `$` mean that all of the answer must match. `(a )?` makes the "a" optional.

## Yes or no

`Ask` shows a question with the options "Yes" and "No". It gives `true` or `false`:

```quest
if (Ask("Are you sure you want to jump into the volcano?")) {
  msg ("You jump. It is very hot.")
  finish
}
else {
  msg ("Very sensible.")
}
```

In the editor, add an "If", and select "player answers a yes/no question" as the condition.

## Menus

`ShowMenu` shows a list of options, and gives the option that the player chose. In this example, the player talks to Cindy, who sells flowers. Put this in a "speak to" verb on Cindy:

```quest
options = Split("Red roses;Lavender;Lilies", ";")
choice = ShowMenu("What flowers do you want to buy?", options, true)
switch (choice) {
  case ("Red roses") {
    msg ("You buy some red roses from Cindy.")
    MoveObject (roses, player)
  }
  case ("Lavender") {
    msg ("You buy some lavender from Cindy.")
    MoveObject (lavender, player)
  }
  case ("Lilies") {
    msg ("You buy some lilies from Cindy.")
    MoveObject (lilies, player)
  }
}
```

The third parameter tells Quest Viva if the player can ignore the menu:

- With `true`, the player can type something else, and not choose. Then the menu goes, and `ShowMenu` gives an empty string. The `switch` does not match it. When the rest of the script has run, the player's text runs as a usual command.
- With `false`, the player must select one of the options before they can do anything else. If they type something else, the game tells them to select an option.

### Showing different text from what you check

In the example above, you must type each option's text two times, one time in the list and one time in the `switch`. If they are not exactly the same, the choice does nothing, and there is no error. To prevent this, use a string dictionary, not a list. The player sees the values, and `ShowMenu` gives the key of their choice:

```quest
options = NewStringDictionary()
dictionary add (options, "roses", "Red roses (5 gold)")
dictionary add (options, "lavender", "Lavender (2 gold)")
choice = ShowMenu("What flowers do you want to buy?", options, true)
if (choice = "roses") {
  ...
}
```

Now you can change the text that the player sees, for example to add a price. You do not have to change the rest of the script.

### Options that are only sometimes available

Make the list or dictionary with a usual script. Add an option only when it applies:

```quest
options = Split("Red roses;Lavender;Lilies", ";")
if (GetBoolean(Cindy, "orchidsinstock")) {
  list add (options, "Orchids")
}
choice = ShowMenu("What flowers do you want to buy?", options, true)
```

Give "Orchids" its own `case` in the `switch`, as usual. You do not have to check again if there are orchids, because the player cannot choose an option that they did not see.

## Waiting for a key press

`WaitForKeyPress` stops the script until the player presses a key. Use it to let the player read something before you clear the screen:

```quest
msg ("And so your adventure begins...")
WaitForKeyPress
ClearScreen
```

## Saving while a question is waiting

While a script waits at `GetInput()`, `Ask()`, `ShowMenu()` or `WaitForKeyPress`, the player cannot save the game. The script stopped in the middle, and a saved game cannot record this. For a quick question, this is not often a problem. But it can be a problem for a menu that the player looks at for a long time.

`ShowMenu` and `Ask` also have a second form, which does not have this problem. It does not give back the answer. You give it a block of script, which runs when the player chooses. The answer is in a variable called `result`:

```quest
ShowMenu ("What flowers do you want to buy?", options, true) {
  switch (result) {
    case ("Red roses") {
      msg ("You buy some red roses from Cindy.")
    }
  }
}
```

The editor adds this form when you select "Show a menu" or "Ask a question" from the Output category. The menu shows, and the turn ends immediately. So the player can save while the menu is on the screen. The block runs when the player chooses.

But in this form, the script does not wait. Everything after the `ShowMenu (...) { }` runs immediately, while the menu is still on the screen. The block runs later, as a separate script:

```quest
ShowMenu ("Paint it what colour?", options, false) {
  msg ("You paint it " + LCase(result) + ".")
}
msg ("(this line is printed before the player has chosen)")
```

The block is a separate script. So it cannot see the local values of the script that showed the menu. These include local variables, such as `options` above, `this`, a command's `object` or `text`, and a function's parameters. If you use one, the script stops with "Unknown object or variable 'object'". First, put everything that the block needs in a place that stays after the turn. This is an attribute on `game` or on an object:

```quest
game.objecttopaint = object
ShowMenu ("Paint it what colour?", options, false) {
  msg ("You paint the " + GetDisplayAlias(game.objecttopaint) + " " + LCase(result) + ".")
  game.objecttopaint.colour = result
}
```

For the same reason, to ask a second question, you must put a second menu in the first block, and so on. The `on ready` script command waits for blocks to finish before it runs its own block. But it does not help here, because it cannot know that a menu is waiting.

So, as a general rule:

- Use `GetInput()`, `Ask()` and `ShowMenu()` for most questions. The script reads in order, and it is easy to follow.
- Use the block forms when it is really important that the player can save. An example is a menu that stays on the screen at an important moment.
- Use [Pages](/tutorial/using-pages) for conversations with several steps. Each choice is its own turn, so saving and UNDO always work.

## Older games

Games written for Quest 5 often use the `get input`, `ask`, `show menu` and `wait` script commands. These work like the block form above. The answer is in `result`, in a block. They still work, and you can still edit them. But the editor does not offer them when you add a new script command.

There is one difference to know about. `get input`, `ask` and `show menu` end the turn immediately when they ask. So the game's [turn scripts](/howto/time/time-turns-and-timers#turn-scripts) run while the question is still waiting, before the player answers. `GetInput()`, `Ask()` and `ShowMenu()`, and the block forms of `Ask` and `ShowMenu`, run turn scripts after the player answers. If a turn script in an older game seems to run too early, use the newer function.

`GetInput()`, `Ask()` and `ShowMenu()` need a game saved in Quest Viva. In a game that is still marked as Quest 5.4 to 5.8, they stop with an error that suggests the older command. To upgrade the game, open it in the Quest Viva editor and save it.
