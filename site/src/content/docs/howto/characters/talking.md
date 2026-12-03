---
title: Talking to characters
description: Choose how the player talks to your characters - SPEAK TO, Ask/Tell topics, a menu or a Pages dialogue tree - and vary what they say
---

Quest Viva has several ways to let the player talk to a character. This page helps you choose one, and it shows the basics of each. It also shows how to make characters say different things as the game continues.

## Choosing an approach

| You want | Use | Good for | Watch out for |
|---|---|---|---|
| One thing to say, perhaps changing with the situation | A "speak to" verb | Minor characters, hints, simple reactions | The player can't choose what to talk about |
| The player to question characters about anything | Ask/Tell topics | Mysteries and investigations, where knowing what to ask is part of the puzzle | Players have to guess topics, and every character needs sensible replies to things they don't know about |
| A single choice from a list | A "speak to" verb that shows a menu | Buying something, a one-off question | The player can't save while the menu is waiting, and each follow-up question means another menu |
| A branching conversation, where each reply leads to more choices | Pages | Longer conversations with several steps | More objects to set up - one page per step |

You can use more than one of these in a game, and even on one character. See [Combining approaches](#combining-approaches). But try to be consistent. If some characters answer `ASK ABOUT` and others only `TALK TO`, players do not know which to try.

There is also `SAY`, where the player says something to the characters who are there. Quest Viva does not have a built-in `SAY` command, but the [tutorial](/tutorial/custom-commands) shows how to add one. It is difficult to do well with more than a few set phrases, because a character must reply sensibly to anything that the player types.

## Responding to SPEAK TO

Every character already responds to `SPEAK TO`, and to `SPEAK`, `TALK TO` and `TALK`, which mean the same. Until you give a character something to say, the reply is "He says nothing." The word "He" changes with the character's type, for example to "She".

To give a character something to say:

1. Select the character in the tree, and open the _Verbs_ tab.
2. In the box at the bottom, select or type "speak to".
3. Click "Add Verb".
4. Set the behaviour to "Print a message", and type the text:

```
> TALK TO BORIS
'Can you help me find the key to this door?' you ask.
'Try the bedroom,' says Boris.
```

For more than a fixed message, select "Run a script". In code, the verb is a `speak` script on the character:

```quest
msg ("'Can you help me find the key to this door?' you ask.")
msg ("'Try the bedroom,' says Boris.")
```

A character that says the same thing every time soon seems wooden. See [Varying what characters say](#varying-what-characters-say).

## Ask/Tell topics

With Ask/Tell, the player chooses the subject:

```
> ASK MARY ABOUT DR BLACK
'Me? I know nothing about the murder!'
> TELL MARY ABOUT THE POISON BOTTLE
Mary goes pale.
> TELL MARY TO DANCE
Mary dances a jig.
```

First, turn it on:

1. Select the game in the tree.
2. On the _Features_ tab, select "Ask/Tell: players can ask or tell characters about selected topics".

Each character then has an _Ask/Tell_ tab with three lists: "Ask about", "Tell about" and "Tell to". The last list is for orders, such as `TELL MARY TO DANCE`, `ASK MARY TO DANCE` and `MARY, DANCE`.

To add a topic:

1. Below a list, type the topic's keywords in the "Add entry key..." box, with spaces between them. For example, type `dr doctor black murder`.
2. Click "Add".
3. Type the script that runs when the player asks about the topic.

A topic matches when a word that the player types starts with one of its keywords. So `ASK MARY ABOUT BLACK`, `ASK MARY ABOUT DOCTOR BLACK` and `ASK MARY ABOUT THE MURDER` all find the same topic. If more than one topic matches, the topic with the most matching letters wins. Use keywords that are not too short: `dr` also matches "drinks".

If nothing matches, the player sees that the character "does not reply". To show something better, expand the tab's "Advanced" section. Then fill in "Script to run when asked about an unknown topic". Each list has its own box. The variable `text` holds what the player asked about:

```quest
msg ("Mary shrugs. 'I know nothing about " + text + ".'")
```

For topic lists, `ASK ABOUT` without a character, and other extensions, see [Building an Ask/Tell system](/howto/characters/ask-tell).

## A menu of topics

If you want the player to select from a list, show a menu:

1. Give the character a "speak to" verb, with "Run a script" as its behaviour.
2. In the script editor, add "Set a variable or attribute", and select "player's choice from a menu".

```quest
topics = Split("Where is the key?;Who is the Queen?;How do I beat the troll?", ";")
topic = ShowMenu("Ask Cindy...", topics, true)
switch (topic) {
  case ("Where is the key?") {
    msg ("'Try the bedroom,' says Cindy.")
  }
  case ("Who is the Queen?") {
    msg ("'Just some girl,' says Cindy.")
  }
  case ("How do I beat the troll?") {
    msg ("'Fire stops it regenerating,' says Cindy.")
  }
}
```

The options show as numbered links. The player clicks one or types its number. The last parameter is `true`, so the player can ignore the menu and type a different command.

[Asking the player](/howto/scripting/asking-the-player#menus) gives more information about menus. It shows how to show different text from what the script checks, and how to show an option only at some times.

A menu works well for one question. If an answer must lead to more choices, use Pages.

## Dialogue trees with Pages

With Pages, you make a conversation as a set of linked steps. Each page is an object with some text and a list of options. Each option goes to another page:

```
> TALK TO BOB
Bob rubs his chest. "What do you want to know?"
1: Ask about the defibrillator
2: Ask about his heart attack
```

The player clicks an option or types its number. Quest Viva then shows the page for that option, with its own options.

To make a page:

1. Click "+ Add" on the toolbar, and select "Add Page".
2. On its _Page_ tab, type the text.
3. Add options, and select the page that each option goes to.

A page with no options ends the conversation after Quest Viva shows it. [Using Pages](/tutorial/using-pages) shows how to make this conversation, one step at a time.

To start the conversation:

1. Select the character, and open the _Setup_ tab.
2. Below "Conversation", set "Start page" to the first page.

`SPEAK TO` and `TALK TO` then show that page. When you select a start page, two checkboxes appear:

- "Player must choose an option": this is clear by default. Then, if the player types a different command, the conversation ends and the command runs. When you select it, Quest Viva tells the player to choose one of the options. So the conversation needs a way out, such as a "Goodbye" option that goes to a page with no options.
- "Run turn scripts after each choice": usually, keep this clear. Then, for example, a hunger counter does not change for each line of the conversation.

If the character also has a "speak to" verb on the _Verbs_ tab, the verb wins, and Quest Viva does not use the start page.

In code, these are the character's `speakpage` attribute (an object) and its `speakpagemustchoose` and `speakpageturnscripts` attributes (Booleans).

You can also start a conversation from a script. For example, use a verb that does something first, an Ask/Tell topic or a timer. Add "Show a page" from the Pages category:

```quest
ShowPage (bob_chat, true, false)
```

The parameters are:

- The page to start at.
- Whether the player can leave the conversation. In the editor, this is "Allow the player to leave the dialogue (any other command ends it)". If it is `true`, a different command ends the conversation, and then the command runs. If it is `false`, Quest Viva tells the player to choose one of the options. When you add "Show a page", this option is clear. So select it if the player must be able to leave.
- Whether turn scripts run for each choice ("Run turn scripts during the dialogue").

To change a conversation's options during the game, to go to a different page from a script, and more, see [Building a conversation with Pages](/howto/characters/pages).

### Menus, Pages and saving

The main difference between a menu and Pages is what happens while the player decides:

- While a script waits at `ShowMenu()`, the player cannot save the game, because the script has stopped in the middle. The callback form of `ShowMenu` does not have this problem, but your code must go in a separate block. See [Saving while a question is waiting](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting).
- With Pages, each choice is an ordinary, complete turn. The player can save at any point in the conversation. If the player can leave the conversation, `UNDO` goes back one choice at a time.
- A conversation made from menus needs a new menu for each step, in the menu before it. With Pages, each step is one more page.

So use a menu for one choice, and Pages for a conversation with more than one step.

## Combining approaches

You can use the approaches together. For example, use Pages for the main conversation, which `TALK TO` starts. Then use Ask/Tell topics for facts that the player possibly wants to check later:

- Bob's conversation start page is `bob_chat`, so `TALK TO BOB` starts there.
- Bob's "lab report" topic on the _Ask/Tell_ tab only shows a message.
- Bob's "heart attack" topic starts the conversation in the middle, with `ShowPage (bob_heart, true, false)`.

`ASK BOB ABOUT HIS HEART` then shows the `bob_heart` page and its options. This is the same as when the player gets there from the start of the conversation.

## Varying what characters say

Real people do not give the same answer to the same question fifteen times. There are three easy ways to change a reply.

**The first time.** To give a different reply the first time only, add "First time..." from the Scripts category in the script editor. In code:

```quest
firsttime {
  msg ("'Can you help me find the key to this door?' you ask.")
  msg ("'Try the bedroom,' says Boris.")
}
otherwise {
  msg ("'Have you looked in the bedroom yet?' says Boris.")
}
```

**The state of the game.** Use an "If" to check what the player has done:

```quest
if (not bedroom_door.locked) {
  msg ("'I see you finally managed to unlock the door,' says Boris.")
}
else if (Got(key)) {
  msg ("'You found the key, then,' says Boris.")
}
else {
  msg ("'Try the bedroom,' says Boris.")
}
```

You can use these checks together. For example, put the `firsttime` block in the last `else`. Put the most specific checks first, because only the first check that is true runs.

Sometimes there is no object to check, for example to know if Boris told you about the troll. Then set an attribute, such as `boris.mentionedtroll = true`. Check it later with `GetBoolean(boris, "mentionedtroll")`. This gives `false` if the attribute is not set.

**The text processor.** For small changes, you do not need a script. With "Print a message" as the verb's behaviour, `{once:...}` shows some text the first time only. `{random:...:...}` selects one of several texts:

```
{once:The ghost looks startled to be spoken to. }{random:'Boo,' it says.:It moans softly.:It ignores you.}
```

See [The text processor](/howto/text/text-processor) for more.

All of these work in any script, so you can use them in Ask/Tell topics and menu replies too. In a Pages conversation, set a page's type to "Script + Text". Its script then runs before Quest Viva shows its text. To check if the player saw the page before, use `HasSeenPage`. See [Using Pages](/tutorial/using-pages#varying-page-text).

## Showing both sides

Decide at the start whether the output shows what the player says, or only the character's reply:

```
> TALK TO BORIS
'Can you help me find the key to this door?' you ask.
'Try the bedroom,' says Boris.
```

```
> TALK TO BORIS
'Looking for the key?' says Boris. 'Try the bedroom.'
```

Both work, but if different characters use different styles, the game reads strangely.

## Characters that move

Conversations are only one part of making a character seem alive. [Characters that move](/howto/characters/moving) shows how to make characters follow the player, patrol a route, wander at random, or go somewhere for a reason.
