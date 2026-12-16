---
title: Talking to characters
description: Choose how the player talks to your characters - SPEAK TO, Ask/Tell topics, a menu or a Pages dialogue tree - and vary what they say
---

Quest Viva gives you several ways to let the player talk to a character. This page helps you choose between them, shows the basics of each, and explains how to make characters say different things as the game goes on.

## Choosing an approach

| You want | Use | Good for | Watch out for |
|---|---|---|---|
| One thing to say, perhaps changing with the situation | A "speak to" verb | Minor characters, hints, simple reactions | The player can't choose what to talk about |
| The player to question characters about anything | Ask/Tell topics | Mysteries and investigations, where knowing what to ask is part of the puzzle | Players have to guess topics, and every character needs sensible replies to things they don't know about |
| A single choice from a list | A "speak to" verb that shows a menu | Buying something, a one-off question | The player can't save while the menu is waiting, and each follow-up question means another menu |
| A branching conversation, where each reply leads to more choices | Pages | Longer conversations with several steps | More objects to set up - one page per step |

You can mix these in one game, and even on one character (see [Combining approaches](#combining-approaches)). Try to be consistent, though: if some characters answer `ASK ABOUT` and others only `TALK TO`, players won't know which to try.

There is also `SAY`, where the player says something to whoever is there. Quest Viva doesn't have a built-in `SAY` command, but the [tutorial](/tutorial/custom-commands) shows how to add one. It's hard to do well beyond a few set phrases, because a character would need to reply sensibly to anything that the player types.

## Responding to SPEAK TO

Every character already responds to `SPEAK TO`, and to `SPEAK`, `TALK TO` and `TALK`, which all mean the same thing. Until you give a character something to say, the reply is "He says nothing." (or "She", and so on, depending on the character's type).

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

A character who says the same thing every time soon seems wooden. See [Varying what characters say](#varying-what-characters-say).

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

A topic matches when a word that the player types starts with one of its keywords, so `ASK MARY ABOUT BLACK`, `ASK MARY ABOUT DOCTOR BLACK` and `ASK MARY ABOUT THE MURDER` all find the same topic. If more than one topic matches, the one with the most matching letters wins. Keep keywords reasonably distinctive: `dr` also matches "drinks".

If nothing matches, the player sees that the character "does not reply". To show something better, expand the tab's "Advanced" section and fill in "Script to run when asked about an unknown topic" (each list has its own box). The variable `text` holds what the player asked about:

```quest
msg ("Mary shrugs. 'I know nothing about " + text + ".'")
```

For topic lists, `ASK ABOUT` without a character, and other extensions, see [Building an Ask/Tell system](/howto/characters/ask-tell).

## A menu of topics

If you'd rather the player picked from a list, show a menu:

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

The options show as numbered links, and the player clicks one or types its number. Because the last parameter is `true`, the player can ignore the menu and type a different command instead.

[Asking the player](/howto/scripting/asking-the-player#menus) covers menus in more detail, including how to show different text from what the script checks, and how to offer an option only under certain conditions.

A menu works well for a single question. If an answer should lead to more choices, use Pages instead.

## Dialogue trees with Pages

With Pages, you build a conversation as a set of linked steps. Each page is an object with some text and a list of options, and each option goes to another page:

```
> TALK TO BOB
Bob rubs his chest. "What do you want to know?"
1: Ask about the defibrillator
2: Ask about his heart attack
```

The player clicks an option or types its number, and Quest Viva shows the page that it leads to, with that page's options.

To make a page:

1. Click "+ Add" on the toolbar, and select "Add Page".
2. On its _Page_ tab, type the text.
3. Add options, and select the page that each option goes to.

A page with no options ends the conversation once it's been shown. [Using Pages](/tutorial/using-pages) shows how to build this conversation step by step.

To start the conversation:

1. Select the character, and open the _Setup_ tab.
2. Below "Conversation", set "Start page" to the first page.

`SPEAK TO` and `TALK TO` then show that page. Once you've selected a start page, two checkboxes appear:

- "Player must choose an option": this is clear by default, so if the player types a different command, the conversation ends and the command runs. If you select it, Quest Viva tells the player to choose one of the options instead. Make sure the conversation has a way out, such as a "Goodbye" option that goes to a page with no options.
- "Run turn scripts after each choice": you usually want to keep this clear, so that something like a hunger counter doesn't change for every line of the conversation.

If the character also has a "speak to" verb on the _Verbs_ tab, the verb wins, and Quest Viva doesn't use the start page.

In code, these are the character's `speakpage` attribute (an object) and its `speakpagemustchoose` and `speakpageturnscripts` attributes (Booleans).

You can also start a conversation from a script, such as a verb that does something first, an Ask/Tell topic or a timer. Add "Show a page" from the Pages category:

```quest
ShowPage (bob_chat, true, false)
```

The parameters are:

- The page to start at.
- Whether the player can leave the conversation. In the editor, this is "Allow the player to leave the dialogue (any other command ends it)". If it's `true`, a different command ends the conversation and then runs. If it's `false`, Quest Viva tells the player to choose one of the options. The option is clear when you add "Show a page", so select it if you want the player to be able to walk away.
- Whether turn scripts run for each choice ("Run turn scripts during the dialogue").

To change a conversation's options during the game, to go to a different page from a script, and more, see [Building a conversation with Pages](/howto/characters/pages).

### Menus, Pages and saving

The main practical difference between a menu and Pages is what happens while the player is deciding:

- While a script waits at `ShowMenu()`, the player can't save the game, because the script is stopped part-way through. The callback form of `ShowMenu` avoids this, but your code has to go in a separate block. See [Saving while a question is waiting](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting).
- With Pages, each choice is an ordinary, complete turn, so the player can save at any point in the conversation. If the player can leave the conversation, `UNDO` goes back one choice at a time.
- A conversation built from menus needs a new menu for every step, nested inside the one before. With Pages, each step is just another page.

So use a menu for a single choice, and Pages for anything with more than one step.

## Combining approaches

The approaches work together. For example, you could use Pages for the main conversation, started by `TALK TO`, and Ask/Tell topics for facts that the player might want to check again later:

- Bob's conversation start page is `bob_chat`, so `TALK TO BOB` starts there.
- Bob's "lab report" topic on the _Ask/Tell_ tab just shows a message.
- Bob's "heart attack" topic starts the conversation part-way through, with `ShowPage (bob_heart, true, false)`.

`ASK BOB ABOUT HIS HEART` then shows the `bob_heart` page and its options, just as if the player had reached it from the start of the conversation.

## Varying what characters say

Real people don't give the same answer to the same question fifteen times. There are three easy ways to vary a reply.

**The first time.** For a different reply the first time only, add "First time..." from the Scripts category in the script editor. In code:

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

You can combine checks like these, for example by putting the `firsttime` block in the last `else`. Put the most specific checks first, because only the first one that's true runs.

To remember something that has no object to check, such as whether Boris has told you about the troll, set an attribute like `boris.mentionedtroll = true`. Check it later with `GetBoolean(boris, "mentionedtroll")`, which gives `false` if the attribute has never been set.

**The text processor.** For small variations, you don't need a script at all. With "Print a message" as the verb's behaviour, `{once:...}` shows some text only the first time, and `{random:...:...}` picks one of several:

```
{once:The ghost looks startled to be spoken to. }{random:'Boo,' it says.:It moans softly.:It ignores you.}
```

See [The text processor](/howto/text/text-processor) for more.

All of these work in any script, so you can use them in Ask/Tell topics and menu replies too. In a Pages conversation, set a page's type to "Script + Text" to run a script before its text is shown, and use `HasSeenPage` to check whether the player has seen the page before. See [Using Pages](/tutorial/using-pages#varying-page-text).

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

Either works, but if different characters use different styles, the game reads oddly.

## Characters that move

Conversations are only one part of bringing a character to life. [Characters that move](/howto/characters/moving) shows how to make characters follow the player, patrol a route, wander at random or go somewhere with a purpose.
