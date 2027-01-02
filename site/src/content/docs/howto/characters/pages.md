---
title: Building a conversation with Pages
description: Start, redirect and end Pages conversations, link to them from text, and change their options as the game goes on
sidebar:
  order: 5
---

The [tutorial](/tutorial/using-pages) covers the basics of a Pages dialogue tree. This page covers some more advanced techniques, for when you've got the hang of it.

## When to use Pages

Quest Viva has several ways to let the player talk to a character. For a summary, see [Talking to characters](/howto/characters/talking).

Pages are the right choice for a structured conversation with several steps, where each reply leads to a fixed set of further choices. They're the Text Adventure equivalent of a gamebook's branching passages. For a single list of topics with no follow-up, a [menu](/howto/characters/talking#a-menu-of-topics) is simpler. If the player can ask about anything, use [Ask/Tell](/howto/characters/ask-tell).

Each choice is a complete, ordinary turn, so the player can save at any point in a conversation. To compare this with menus, see [Menus, Pages and saving](/howto/characters/talking#menus-pages-and-saving).

`UNDO` only works in a conversation if the player can leave it, and then it goes back one choice. If the player has to choose an option, Quest Viva doesn't accept `UNDO`, and tells them to choose.

## The page object

A page is an object that inherits the `dialoguepage` type. You usually create one with "Add Page" in the tree, which gives it that type, along with the editor's _Page_ tab.

Pages are invisible, so they don't clutter up "look", "take all" or the menus that ask which object the player means. It also doesn't matter where you put them in the tree: directly below the character they belong to, or gathered together in a folder of their own.

Each page has:

- A **description**: the text that Quest Viva shows for the page.
- An **options** dictionary: the object name of each linked page, and the text of its link.
- A **page type**. "Text" only shows the description. "Script" runs a script, and does not show text or options. "Script + Text" runs a script, and then shows the description and options as usual.

## Starting and redirecting

The simplest way to start a conversation is to give a character a start page. Set it below "Conversation" on the character's _Setup_ tab. `SPEAK TO` and `TALK TO` then show that page. See [Talking to characters](/howto/characters/talking#dialogue-trees-with-pages).

[ShowPage](/reference/functions/user-interface#showpage) starts a dialogue at a page from a script. Call it from wherever else you want the conversation to begin, such as a verb, a command, an Ask/Tell topic or a timer:

```quest
ShowPage (bob_chat, true, false)
```

A page with the type "Script" or "Script + Text" can redirect to a different page from its own script, with [GoToPage](/reference/functions/user-interface#gotopage). That's useful for skipping a page based on what has happened in the game, in the same way as you might branch a `SPEAK TO` reply:

```quest
if (not chest.locked) {
  GoToPage (bob_chest_open)
}
else {
  GoToPage (bob_chest_locked)
}
```

If the script doesn't go to a different page:

- A "Script + Text" page shows its description and options as usual.
- A "Script" page ends the dialogue after its script runs. It never shows its own description.

### Linking to a page from text

To start a conversation from a link in ordinary text, such as a room description or an object's "look at" description, use the `{page:}` text processor command. The Page button on the text editor's toolbar adds one, and lets you pick the page and type the link text:

```
Bob is leaning on the bar. You could {page:bob_chat:talk to him}.
```

When the player clicks "talk to him", the conversation starts at `bob_chat`. Once Quest Viva has shown the link, typing the page's name (`bob_chat`) does the same. Before that, the page's name isn't a command that the player can use.

A conversation that starts this way doesn't let the player leave by typing another command: Quest Viva tells them to choose one of the options. So give it a way out, such as a "Goodbye" option that goes to a page with no options. If you need different settings, use a [command link](/howto/text/text-processor#links) to a command whose script calls `ShowPage`.

## Ending early

A page with no options ends the dialogue automatically once Quest Viva has shown it. To end a conversation early, from partway through a page's own script, call [EndPageDialogue](/reference/functions/user-interface#endpagedialogue), for example if something in the game means that this conversation should be cut short. `EndPageDialogue` hides the current page's options and clears the dialogue, so the options of the page that the script belongs to are never shown.

## Building options dynamically

The editor's Options list is the easiest way to set up a page's links, but you can also add and remove links from a script. This is useful when a conversation changes shape as the game goes on, such as when a new topic is unlocked after the player finds some evidence. To do this, use [AddPageLink](/reference/functions/user-interface#addpagelink) and [RemovePageLink](/reference/functions/user-interface#removepagelink):

```quest
AddPageLink (bob_chat, bob_lab_report, "Ask about the lab report")
```

If the page already has a link to the same page, `AddPageLink` replaces it rather than adding a second one, and the new link goes at the end of the list. To remove an option later:

```quest
RemovePageLink (bob_chat, bob_lab_report)
```

Under the hood, the options are stored in the page's `options` attribute, a [stringdictionary](/reference/attributes/types#stringdictionary) whose keys are the object names of the linked pages. `AddPageLink` and `RemovePageLink` are just a convenient way of using `dictionary add` and `dictionary remove` on it, so for anything more unusual, you can use those directly.

### Options that only sometimes appear

To show an option only when something is true, such as "Ask about the lab report" once the player has found the report, set the page's type to "Script + Text", and add or remove the link in its script. The script runs every time that the page is shown, before Quest Viva lists its options. In the script, `this` is the page:

```quest
if (Got(lab_report)) {
  AddPageLink (this, bob_lab_report, "Ask about the lab report")
}
else {
  RemovePageLink (this, bob_lab_report)
}
```

Options that a script adds come after the ones that you set up in the editor. In the editor, the script commands are "Add page link" and "Remove page link" in the Pages category.

## Remembering what's been said

[HasSeenPage](/reference/functions/user-interface#hasseenpage) tells you whether a page has already been shown, based on its `visited` attribute, so a page's script can do something different the second time that the player reaches it. For an example, see the [tutorial](/tutorial/using-pages#varying-page-text).

## See also

- [Tutorial: Using Pages](/tutorial/using-pages)
- [Creating a gamebook](/tutorial/gamebook/), for the equivalent gamebook page mechanism
- [User interface functions](/reference/functions/user-interface) for the full ShowPage/GoToPage/EndPageDialogue/HasSeenPage reference
- [Talking to characters](/howto/characters/talking)
