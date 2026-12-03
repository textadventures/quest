---
title: Journals and player notes
description: Give the player a journal that the game and the player can both write in, and a REMEMBER command that looks up what the character already knows
---

In a long game, the player must remember a lot. This page shows two ways to help:

- A journal. The game writes in it when something important happens, and the player can add their own notes.
- A `REMEMBER` command. It tells the player what their character already knows about the world.

| You want | Use |
|---|---|
| A record of what has happened, which the player can add to | A [journal object](#the-journal) with a string list of entries |
| The player to be able to type notes | [`NOTE` and `-` commands](#letting-the-player-write-notes) |
| The player to look up people, places and things their character knows about | A [`REMEMBER` command](#remembering-and-looking-things-up) that searches a string dictionary |

## The journal

The journal is an ordinary object that the player carries. It has a list of entries.

1. Select the player object in the tree.
2. On the toolbar, click "+ Add", and then 'Add Object in "player"'. Call the new object "journal".
3. On its _Inventory_ tab, clear "Object can be dropped". Then the player always has it.
4. In "Drop message", you can type a message, such as "You'd better keep your journal."
5. On its _Attributes_ tab, add an attribute called "entries".
6. Set its type to "String List". Do not add items to the list.

Your game possibly shows object links or the Inventory pane. Then also remove "Drop" from the "Inventory verbs" list on the journal's _Object_ tab, so that the player does not see it.

### Reading the journal

On the journal's _Verbs_ tab, add a "read" verb. Set it to "Run a script", and type:

```quest
if (ListCount(this.entries) = 0) {
  msg ("You haven't written anything in your journal yet.")
}
else {
  msg ("You read your journal:")
  foreach (entry, this.entries) {
    msg ("<i>" + entry + "</i>")
  }
}
```

Now the player can type `READ JOURNAL`. Each entry shows in italics. To change how it looks, change the `msg` line.

It is a good idea to add a shorter `JOURNAL` command too:

1. In the tree, select "Commands" (below "game").
2. Click "+ Add Command".
3. In "Pattern", type `journal;notes`.
4. For its script, run the journal's "read" verb:

```quest
do (journal, "read")
```

Now only one script reads the journal. So if you change how it looks, you change it in only one place.

### Writing to the journal from the game

When something happens that the player must be able to find later, add an entry to the list. In the editor, use "Add a value to a list" from the Variables category. In code:

```quest
list add (journal.entries, "The old man said the treasure is buried under the oak tree.")
msg ("(You make a note of that in your journal.)")
```

You decide where to do this. For example, do it in the script that runs when the player talks to a character, finds a clue or solves a puzzle. Tell the player that the journal has a new entry, so that they remember that it is there.

## Letting the player write notes

To let the player add their own notes, add a command with this pattern:

```
note #text#;write #text#;-#text#
```

`#text#` matches all the text that the player types, and puts it in a variable called `text`. See [Commands](/howto/commands/how-commands-work). With the last pattern, each line that starts with a dash is a note. So the player can type `-the guard is lying`, with no command word. The script is:

```quest
list add (journal.entries, text)
msg ("You write in your journal: " + text)
```

```
> note the door code might be 1847
You write in your journal: the door code might be 1847

> -Bob is lying about the ring
You write in your journal: Bob is lying about the ring

> journal
You read your journal:
The old man said the treasure is buried under the oak tree.
the door code might be 1847
Bob is lying about the ring
```

If the player types only `NOTE`, this command does not match, because `#text#` needs some text. So add a second command with the pattern `note;write`. It asks what to write, with [`GetInput()`](/howto/scripting/asking-the-player#typed-input):

```quest
msg ("What do you want to write?")
text = Trim(GetInput())
if (text = "") {
  msg ("You decide not to write anything.")
}
else {
  list add (journal.entries, text)
  msg ("You write in your journal: " + text)
}
```

`Trim` removes the spaces from each end. So the `if` finds an answer that is empty or has only spaces, and the script does not add an empty entry.

Tell the player about these commands in a place where they will see them, such as the game's introduction. Players will not guess that a line that starts with a dash is a note.

## Remembering and looking things up

In a game with a detailed world, the player character knows things that the player does not. If a character talks about the Weddle-Hoots, the player must be able to find out who they are. A `REMEMBER` command can look for topics in a string dictionary. Each key is a topic, and each value is what the character remembers.

1. Select "game" in the tree, and open its _Attributes_ tab.
2. Add an attribute called "knowledge".
3. Set its type to "String dictionary".
4. Add an entry for each topic. For the key, type the words that the player can use for it, in lower case. Put semicolons between them, such as `weddle;hoots`.
5. For the value, type what the player sees, such as "The Weddle-Hoots are an old aristocratic family, and not to be trusted."

Then add a command with the pattern `remember #text#;recall #text#`, and this script:

```quest
found = false
foreach (key, game.knowledge) {
  foreach (keyword, Split(key, ";")) {
    if (not found and Instr(LCase(text), keyword) > 0) {
      msg (StringDictionaryItem(game.knowledge, key))
      found = true
    }
  }
}
if (not found) {
  msg ("You don't remember anything about " + text + ".")
}
```

The script looks at each topic, and at each word in its key. It checks if that word is anywhere in the text that the player typed. It shows the first topic that matches.

```
> remember the Weddle Hoots
The Weddle-Hoots are an old aristocratic family, and not to be trusted.

> recall hoots
The Weddle-Hoots are an old aristocratic family, and not to be trusted.

> remember bananas
You don't remember anything about bananas.
```

A keyword matches anywhere in the typed text. So a short keyword such as "ring" also matches "string". Use keywords that are not part of other words. A keyword can be a phrase, such as `gold ring`. It matches only when the player types those words together.

You can use the same method for any command that looks things up. Change only the pattern and the messages. For example, a science fiction game can have `wiki #text#`. A game with difficult commands can add `help #text#` for help topics. Core's `HELP` command matches only `HELP` on its own, so `HELP MAGIC` goes to your command.

### Adding topics during the game

You can add topics when the player learns things, for example when they read a book. Use "Add a value to a dictionary" from the Variables category, or in code:

```quest
if (not DictionaryContains(game.knowledge, "dagger;letros")) {
  dictionary add (game.knowledge, "dagger;letros", "According to legend, the Dagger of Letros was used to kill Queen Hef.")
}
```

A dictionary cannot have the same key two times. So without the `if`, the script fails if it runs a second time.

To change what the player remembers about a topic, remove the topic, and add it again with the new text. The key must be exactly the same as before:

```quest
dictionary remove (game.knowledge, "weddle;hoots")
dictionary add (game.knowledge, "weddle;hoots", "The Weddle-Hoots have lost their fortune.")
```

Be careful if you hide topics until later in the game. A player who once sees "You don't remember anything" possibly does not try again. For things that the player finds out, a journal entry is often clearer.

## See also

- [Asking the player](/howto/scripting/asking-the-player) - `GetInput()`, menus and yes/no questions
- [Using lists](/howto/scripting/lists) and [Using dictionaries](/howto/scripting/dictionaries)
