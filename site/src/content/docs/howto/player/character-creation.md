---
title: Character creation
description: Ask the player for a name, a class and other details when the game starts, and set up their character from the answers
---

In some games the player plays a character that the author has made up. In others, especially RPG-style games, the player gets to decide who they are. This page shows how to ask the player a few questions when the game starts, and set up their character from the answers.

You do this in the start script of the `game` object, using the functions described in [Asking the player](/howto/scripting/asking-the-player):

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

`GetInput()` waits until the player types something and presses Enter. Then it gives what they typed, and the script carries on from the next line. The script sets the player's `alias` rather than its `name`, because an object's name can't change during the game.

You can keep adding questions in the same way. If you want to limit the player to a set of choices, use a menu instead:

1. Add another "Set a variable or attribute" command.
2. Select "player's choice from a menu". In code view, this is `ShowMenu`.

Like `GetInput()`, the menu waits for the player to choose, and then the script carries on with the next line:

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

A menu needs a list of options, and `Split` is a quick way to make one from a string. Put the list in a variable, such as `classes` here, and give the variable to `ShowMenu`. The last parameter says whether the player can ignore the menu, which we don't want here.

`WaitForKeyPress` waits until the player presses a key, so they can read the summary before `ClearScreen` clears the screen.

For more about `GetInput`, `ShowMenu` and the other ways to ask questions, see [Asking the player](/howto/scripting/asking-the-player).

## Setting up the character

Once you know the answers, you can set up the player. A `switch` is a tidy way to do something different for each class:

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

Give every class a value for every attribute that you plan to use, even if it's zero. An attribute that you never set doesn't default to zero: it doesn't exist at all, and doing arithmetic with it gives an error.

Because each question waits for its answer, a later question can depend on an earlier one. Just ask it inside an `if`:

```quest
if (player.class = "Wizard") {
  schools = Split("Fire;Ice;Illusion", ";")
  player.school = ShowMenu("Which school of magic?", schools, false)
}
```

If the start script gets long, you can move parts of it into functions, such as `CharacterCreationClass`, and call them one after another from the start script.

Think carefully about whether you want the player to know what bonuses each choice gives. If you tell them, they're likely to pick the choices that maximise one attribute. If you don't, they might end up with a mediocre character who isn't good at anything.

## When the start script runs

The start script runs before the player sees the first room. While it's waiting for an answer, nothing else happens, and Quest Viva only shows the first room's description once the whole script has finished. So you don't need a separate "creation room" to keep the player busy: just start them in the real first room.

If the script ends with `ClearScreen`, as above, the room description is the first thing that the player sees after they press a key.

The player can't save the game until the start script has finished, because it's stopped part-way through while it waits. For a few quick questions, that doesn't matter. If you want the player to be able to save in the middle, see [Saving while a question is waiting](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting).

## The player's pronouns

Do not change the player object's `gender`, `article` or `possessive` attributes. While the object is the player, these are "you", "yourself" and "your", which is how Quest Viva's built-in messages come out as "You are in a room" and "You can't take yourself". If you set `player.gender` to "she", the game starts saying "She is in a room".

If other characters need to refer to the player, ask for the player's pronouns, and store them in `external_gender`, `external_article` and `external_possessive`. These are the attributes that Quest Viva uses for the player object when it's seen from outside:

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

You might be tempted to give the player random stats, as older tabletop games did. Bear in mind that they might end up with a character who can barely swing a sword, or one who sails past every challenge. Many players will keep restarting until they get a great one. If you do use random stats, think about letting the player choose which score goes to which stat, or letting them roll again a limited number of times.
