---
title: Character creation
description: Ask the player for a name, a class and other details when the game starts, and set up their character from the answers
---

In some games, the player plays a character that the author made. In other games, especially RPG-style games, the player decides who they are. This page shows how to ask the player some questions when the game starts, and how to set up their character from the answers.

Do this in the start script of the `game` object. Use the functions in [Asking the player](/howto/scripting/asking-the-player):

- `GetInput()` for an answer that the player types.
- `ShowMenu()` for a choice from a list.
- `WaitForKeyPress` to wait for a key.

## Just a couple of questions

1. Select the `game` object, and open its _Scripts_ tab. The start script is at the top.
2. Add a "Print a message" command that asks the player a question.
3. Add a "Set a variable or attribute" command.
4. From the list of values, select "player's typed input". In code view, this is `GetInput()`.

Set it up like this:

![](/images/Creation1.png)

In code view, the script is:

```quest
msg ("Let's generate a character...")
msg ("First, what is your name?")
player.alias = GetInput()
msg ("Hi, " + player.alias)
```

`GetInput()` waits until the player types something and presses Enter. Then it gives what the player typed, and the script continues from the next line. The script sets the player's `alias`, not its `name`, because the game cannot change an object's name while it runs.

You can add more questions in the same way. To let the player choose only from a set of options, use a menu:

1. Add another "Set a variable or attribute" command.
2. Select "player's choice from a menu". In code view, this is `ShowMenu`.

Like `GetInput()`, the menu waits for the player to choose, and then the script continues from the next line:

![](/images/Creation2.png)

In code view, the script is:

```quest
msg ("Let's generate a character...")
msg ("First, what is your name?")
player.alias = GetInput()
msg ("Hi, " + player.alias)
classes = Split("Warrior;Wizard;Priest;Thief", ";")
player.class = ShowMenu("Your character class?", classes, false)
msg (player.alias + " is a " + LCase(player.class) + ".")
msg ("Now press a key to begin...")
WaitForKeyPress
ClearScreen
```

A menu needs a list of options. `Split` is a quick way to make a list from a string. Put the list in a variable, such as `classes` here, and give the variable to `ShowMenu`. The last parameter sets whether the player can ignore the menu. Here, the player must choose.

`WaitForKeyPress` waits until the player presses a key. So the player can read the summary before `ClearScreen` clears the screen.

For more about `GetInput`, `ShowMenu` and the other ways to ask questions, see [Asking the player](/howto/scripting/asking-the-player).

## Setting up the character

When you know the answers, you can set up the player. A `switch` is a neat way to do something different for each class:

```quest
switch (player.class) {
  case ("Warrior") {
    player.strength = 4
    player.agility = 1
    player.magic = 0
    sword.parent = player
  }
  case ("Wizard") {
    player.strength = 0
    player.agility = 1
    player.magic = 4
    black_robes.parent = player
  }
  case ("Priest") {
    player.strength = 2
    player.agility = 0
    player.magic = 2
    white_robes.parent = player
  }
  case ("Thief") {
    player.strength = 1
    player.agility = 4
    player.magic = 0
    black_catsuit.parent = player
  }
}
```

For every class, give a value to every attribute that you use, even if the value is zero. An attribute that you never set is not zero. It does not exist, and a calculation with it gives an error.

Each question waits for its answer. So a later question can depend on an earlier answer. Put the later question in an `if`:

```quest
if (player.class = "Wizard") {
  schools = Split("Fire;Ice;Illusion", ";")
  player.school = ShowMenu("Which school of magic?", schools, false)
}
```

If the start script becomes long, you can move parts of it into functions, such as `CharacterCreationClass`. Then call the functions, one after the other, from the start script.

Think carefully about whether to tell the player the bonuses for each choice. If you tell them, they are likely to make the choices that give the most of one attribute. If you do not tell them, they can get an average character who is not good at anything.

## When the start script runs

The start script runs before the player sees the first room. While it waits for an answer, nothing else happens. Quest Viva shows the first room's description only after the full script ends. So you do not need a separate "creation room" to keep the player busy. Start the player in the real first room.

If the script ends with `ClearScreen`, as above, the room description is the first thing that the player sees after they press a key.

The player cannot save the game until the start script ends, because the script stops in the middle while it waits. For a few quick questions, this is not important. If the player must be able to save during the questions, see [Saving while a question is waiting](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting).

## The player's pronouns

Do not change the player object's `gender`, `article` or `possessive` attributes. While the object is the player, these are "you", "yourself" and "your". This is how Quest Viva's built-in messages say "You are in a room" and "You can't take yourself". If you set `player.gender` to "she", the game starts to say "She is in a room".

Other characters possibly need to refer to the player. If so, ask for the player's pronouns. Keep them in `external_gender`, `external_article` and `external_possessive`. Quest Viva uses these attributes for the player object when other characters see it:

```quest
pronouns = NewStringDictionary()
dictionary add (pronouns, "she", "She/her")
dictionary add (pronouns, "he", "He/him")
dictionary add (pronouns, "they", "They/them")
choice = ShowMenu("Which pronouns should other characters use for you?", pronouns, false)
switch (choice) {
  case ("she") {
    player.external_gender = "she"
    player.external_article = "her"
    player.external_possessive = "her"
  }
  case ("he") {
    player.external_gender = "he"
    player.external_article = "him"
    player.external_possessive = "his"
  }
  case ("they") {
    player.external_gender = "they"
    player.external_article = "them"
    player.external_possessive = "their"
  }
}
```

You can then use them in text:

```
'Have you met {player.alias}? I like {player.external_article},' says the guard.
```

## Random stats

Older tabletop games often gave a character random stats, and you can do this too. But then the player can get a character who can hardly lift a sword, or one who easily wins every challenge. Also, many players start the game again and again until they get a very good character. If you use random stats, think about letting the player choose which score goes to which stat. Or let them roll again a limited number of times.
