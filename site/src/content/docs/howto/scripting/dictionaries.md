---
title: Using dictionaries
description: Store values you look up by name - for lookup tables, menus and passing parameters to scripts
sidebar:
  order: 5
---

A dictionary holds values that you find by name. Each entry has a key, which is always a string, and a value. Each key is different. A dictionary cannot have two entries with the same key, as a list cannot have two items at the same position.

Use a list when the order is important, or when you only want a group of things. Use a dictionary when you want to find something by its name.

There are four types:

| Kind | Values are | Create with |
|---|---|---|
| String dictionary | Strings | `NewStringDictionary()` |
| Object dictionary | Objects | `NewObjectDictionary()` |
| Script dictionary | Scripts | `NewScriptDictionary()` |
| Dictionary | Anything, including a mixture | `NewDictionary()` |

Use the specific type when you can. In the editor, select an object, open the _Attributes_ tab, and add an attribute of type "String dictionary" or "Script dictionary". The editor can keep only these two types. You make object dictionaries and general dictionaries in a script.

## Adding and removing entries

`dictionary add` takes the dictionary, the key and the value. `dictionary remove` takes the dictionary and the key. In the editor, they are "Add a value to a dictionary" and "Remove a value from a dictionary", in the Variables category.

```quest
prices = NewDictionary()
dictionary add (prices, "roses", 5)
dictionary add (prices, "lavender", 2)
dictionary remove (prices, "roses")
```

Dictionaries are strict about keys. If you add a key that is already there, or remove a key that is not there, the script stops with an error:

> Error adding key 'a' to dictionary: An item with the same key has already been added. Key: a

> The given key 'nope' was not present in the dictionary.

`DictionaryAdd` and `DictionaryRemove` do not give these errors. If the key is already there, `DictionaryAdd` replaces the entry. If the key does not exist, `DictionaryRemove` does nothing.

```quest
DictionaryAdd (prices, "lavender", 3)
DictionaryRemove (prices, "orchids")
```

## Looking things up

`StringDictionaryItem`, `ObjectDictionaryItem` and `ScriptDictionaryItem` take the dictionary and a key. `DictionaryItem` does the same for a general dictionary:

```quest
msg ("Lavender costs " + DictionaryItem(prices, "lavender") + " gold.")
```

If you ask for a key that is not there, you also get an error. So check first with `DictionaryContains`, or with the `in` operator, which is easier to read:

```quest
if ("orchids" in prices) {
  msg ("Orchids cost " + DictionaryItem(prices, "orchids") + " gold.")
}
else {
  msg ("Cindy doesn't sell orchids.")
}
```

When you use `not` with this test, put brackets around the test: `not ("orchids" in prices)`. Then it is clear that the `not` applies to all of it.

`DictionaryCount` gives the number of entries.

## Going through a dictionary

When `foreach` goes through a dictionary, it gives you each *key*. Find the value in the loop:

```quest
foreach (flower, prices) {
  msg (flower + ": " + DictionaryItem(prices, flower) + " gold")
}
```

The entries come in the order in which you added them. If you remove an entry and add it again, it goes to the end.

You can change a dictionary in a loop that goes through it. This is different from a list. The loop uses the keys as they were when it started. So the loop does not visit entries that you add during the loop. But it still visits entries that you remove during the loop, so do not look up these entries again.

## A menu whose options you can change

`ShowMenu` accepts a string dictionary, and also a list. The player sees the values, and the function gives the key of the player's choice. So the text that the player reads is separate from what your script tests. You can change the words of an option, and you do not have to change the rest of the script:

```quest
options = NewStringDictionary()
dictionary add (options, "roses", "Red roses (5 gold)")
dictionary add (options, "lavender", "Lavender (2 gold)")
choice = ShowMenu("What flowers do you want to buy?", options, true)
if (choice = "roses") {
  msg ("You buy some red roses from Cindy.")
}
```

If each key is the name of a script attribute on an object, you can run the player's choice without a `switch`:

```quest
options = NewStringDictionary()
dictionary add (options, "getthing", "Get the thing")
dictionary add (options, "jump", "Jump as high as you can")
choice = ShowMenu("What do you do?", options, false)
do (game.pov, choice)
```

For more about `ShowMenu`, see [Asking the player](/howto/scripting/asking-the-player). It includes the form that lets the player save the game while the menu is on the screen. For a conversation with several steps, [Pages](/tutorial/using-pages) are usually better than a series of menus.

## Passing parameters to a script

When you run a script with `do` or `invoke`, use a dictionary to give it values. Each key becomes a local variable in that script, and the value becomes the variable's value:

```quest
vars = NewDictionary()
dictionary add (vars, "weapon", sword)
dictionary add (vars, "success", "You hit the monster")
dictionary add (vars, "failure", "You missed!")
do (monster, "attack", vars)
```

Now the monster's `attack` script can use `weapon`, `success` and `failure` as usual local variables. For up to three parameters, `QuickParams` makes the dictionary in one line:

```quest
do (monster, "attack", QuickParams("weapon", sword, "success", "You hit the monster", "failure", "You missed!"))
```

## Keeping scripts in a dictionary

A script dictionary holds scripts. You run them with `invoke`. The value that you add is a script attribute of an object:

```quest
d = NewScriptDictionary()
dictionary add (d, "jump", player.jump)
invoke (ScriptDictionaryItem(d, "jump"))
```

In the editor, add a "Script dictionary" attribute. Use "Add entry key…" to add an entry, and then write its script there. Quest Viva's own ask/tell system keeps a character's answers in this way.

## Dictionaries in attributes

As with lists, a dictionary works differently when it is in an attribute. **When you set an attribute to a dictionary, the attribute gets a copy of it.** If you then change the original dictionary, the attribute does not change:

```quest
d = NewStringDictionary()
dictionary add (d, "roses", "Red roses")
game.options = d
dictionary add (d, "lilies", "Lilies")
msg (DictionaryCount(game.options))
// -> 1
```

**When you read the attribute, you get the real dictionary, not a copy.** So `dictionary add (game.options, ...)` changes the dictionary in the attribute. This is also true if you first read it into a variable and then add to the variable.

## See also

- [Dictionary functions](/reference/functions/dictionary) - the full reference
- [Using lists](/howto/scripting/lists) - for values in order rather than looked up by name
- [Asking the player](/howto/scripting/asking-the-player) - menus and questions in full
