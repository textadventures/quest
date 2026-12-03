---
title: Building a conversation with Pages
description: Start, redirect and end Pages conversations, link to them from text, and change their options as the game goes on
sidebar:
  order: 5
---

The [tutorial](/tutorial/using-pages) shows the basics of a Pages dialogue tree. This page shows some more advanced methods, for when you know the basics.

## When to use Pages

Quest Viva has several ways to let the player talk to a character. For a summary, see [Talking to characters](/howto/characters/talking).

Use Pages for a conversation with a structure and more than one step, where each reply leads to a fixed set of more choices. Pages are like a gamebook's branching passages, but in a Text Adventure. For one list of topics with no follow-up questions, a [menu](/howto/characters/talking#a-menu-of-topics) is easier. If the player can ask about anything, use [Ask/Tell](/howto/characters/ask-tell).

Each choice is a complete, ordinary turn, so the player can save at any point in a conversation. To compare this with menus, see [Menus, Pages and saving](/howto/characters/talking#menus-pages-and-saving).

`UNDO` works in a conversation only if the player can leave it. Then `UNDO` goes back one choice. If the player must choose an option, Quest Viva does not accept `UNDO`, and it tells the player to choose.

## The page object

A page is an object that inherits the `dialoguepage` type. Usually you make it with "Add Page" in the tree. This sets up the type, and the editor's _Page_ tab.

Pages are not visible. So they do not show in "look", in "take all" or in the menus that ask which object the player means. Also, it is not important where you put them in the tree. You can put them directly below their character, or together in a folder.

Each page has:

- A **description**: the text that Quest Viva shows for the page.
- An **options** dictionary: the object name of each linked page, and the text of its link.
- A **page type**. "Text" only shows the description. "Script" runs a script, and does not show text or options. "Script + Text" runs a script, and then shows the description and options as usual.

## Starting and redirecting

The easiest way to start a conversation is to give a character a start page. Set it below "Conversation" on the character's _Setup_ tab. `SPEAK TO` and `TALK TO` then show that page. See [Talking to characters](/howto/characters/talking#dialogue-trees-with-pages).

[ShowPage](/reference/functions/user-interface#showpage) starts a dialogue at a page from a script. Use it wherever else the conversation must start, such as a verb, a command, an Ask/Tell topic or a timer:

```quest
ShowPage (bob_chat, true, false)
```

A page with the type "Script" or "Script + Text" can go to a different page from its own script. To do this, use [GoToPage](/reference/functions/user-interface#gotopage). For example, skip a page if something in the game is true. This is like a branch in a `SPEAK TO` reply:

```quest
if (not chest.locked) {
  GoToPage (bob_chest_open)
}
else {
  GoToPage (bob_chest_locked)
}
```

If the script does not go to a different page:

- A "Script + Text" page shows its description and options as usual.
- A "Script" page ends the dialogue after its script runs. It never shows its own description.

### Linking to a page from text

You can start a conversation from a link in ordinary text, such as a room description or an object's "look at" description. To do this, use the `{page:}` text processor command. The Page button on the text editor's toolbar adds one. You select the page and type the link text:

```
Bob is leaning on the bar. You could {page:bob_chat:talk to him}.
```

When the player clicks "talk to him", the conversation starts at `bob_chat`. After Quest Viva shows the link, the player can also type the page's name (`bob_chat`) to start it. Before that, the page's name is not a command.

A conversation that starts in this way does not let the player leave with a different command. Quest Viva tells the player to choose one of the options. So give the conversation a way out, such as a "Goodbye" option that goes to a page with no options. For different settings, use a [command link](/howto/text/text-processor#links) to a command whose script calls `ShowPage`.

## Ending early

A page with no options ends the dialogue automatically after Quest Viva shows it. To end a conversation in the middle of a page's own script, call [EndPageDialogue](/reference/functions/user-interface#endpagedialogue). For example, do this if something in the game must stop the conversation. `EndPageDialogue` hides the current page's options and clears the dialogue. The options of the page that the script belongs to then do not show.

## Building options dynamically

The editor's Options list is the easiest way to set up a page's links. But you can also add and remove links from a script. This is useful when a conversation changes during the game. For example, a new topic becomes available after the player finds some evidence. To do this, use [AddPageLink](/reference/functions/user-interface#addpagelink) and [RemovePageLink](/reference/functions/user-interface#removepagelink):

```quest
AddPageLink (bob_chat, bob_lab_report, "Ask about the lab report")
```

If the page already has a link to the same page, `AddPageLink` replaces it. It does not add a second link. The new link goes at the end of the list. To remove an option later:

```quest
RemovePageLink (bob_chat, bob_lab_report)
```

The options are in the page's `options` attribute. This is a [stringdictionary](/reference/attributes/types#stringdictionary), and its keys are the object names of the linked pages. `AddPageLink` and `RemovePageLink` only make `dictionary add` and `dictionary remove` easier to use on this attribute. So for more unusual changes, you can use `dictionary add` and `dictionary remove` directly.

### Options that only sometimes appear

Sometimes an option must show only when something is true. For example, "Ask about the lab report" shows only after the player finds the report. To do this, set the page's type to "Script + Text", and add or remove the link in its script. The script runs each time that the page shows, before Quest Viva lists its options. In the script, `this` is the page:

```quest
if (Got(lab_report)) {
  AddPageLink (this, bob_lab_report, "Ask about the lab report")
}
else {
  RemovePageLink (this, bob_lab_report)
}
```

Options that a script adds come after the options that you set up in the editor. In the editor, the script commands are "Add page link" and "Remove page link" in the Pages category.

## Remembering what's been said

[HasSeenPage](/reference/functions/user-interface#hasseenpage) tells you if Quest Viva showed a page before. It uses the page's `visited` attribute. So a page's script can do something different the second time that the player gets to the page. For an example, see the [tutorial](/tutorial/using-pages#varying-page-text).

## See also

- [Tutorial: Using Pages](/tutorial/using-pages)
- [Creating a gamebook](/tutorial/gamebook/), for the equivalent gamebook page mechanism
- [User interface functions](/reference/functions/user-interface) for the full ShowPage/GoToPage/EndPageDialogue/HasSeenPage reference
- [Talking to characters](/howto/characters/talking)
