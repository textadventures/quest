---
title: Building an Ask/Tell system
description: Set up Ask/Tell topics on a character, understand how topics are matched, and add TOPICS, ASK ABOUT and ASK commands
---

Ask/Tell lets the player ask characters about anything they like, such as `ASK MARY ABOUT DR BLACK` or `TELL MARY ABOUT THE POISON`, and give them orders, such as `TELL MARY TO DANCE`. It suits mysteries and investigations, where working out what to ask is part of the puzzle.

This page covers setting up topics, how Quest Viva matches what the player types to a topic, what happens when nothing matches, and some commands that help the player find topics.

If you're still deciding how the player should talk to your characters, start with [Talking to characters](/howto/characters/talking).

## Turning on Ask/Tell

1. Select the game in the tree.
2. On the _Features_ tab, select "Ask/Tell: players can ask or tell characters about selected topics".

Every object then has an _Ask/Tell_ tab, with three lists:

| List | Handles |
|---|---|
| "Ask about" | `ASK MARY ABOUT ...` |
| "Tell about" | `TELL MARY ABOUT ...` |
| "Tell to" (under "Order") | `TELL MARY TO ...`, `ASK MARY TO ...` and `MARY, ...` |

All three work in the same way, so the rest of this page applies to each of them.

## Adding topics

1. Select the character and open the _Ask/Tell_ tab.
2. Below "Ask about", type the topic's keywords in the "Add entry key..." box, with spaces between them. For example, type `dr doctor black murder`.
3. Click "Add".
4. Add the script that runs when the player asks about the topic:

```quest
msg ("'Me? I know nothing about the murder!'")
```

To change a topic's keywords later, select it and click "Edit Key".

In code, the topics are a script dictionary attribute called `ask`, `tell` or `tellto`, where each key is a set of keywords and each value is a script. In the script, `this` is the character.

## How topics are matched

When the player types `ASK MARY ABOUT THE BLACK CAT`, the subject is "the black cat". Quest Viva gives each topic in Mary's "Ask about" list a score for this subject:

- The subject is split into words, and so are the topic's keywords.
- A word matches a keyword if the word **starts with** the keyword. Capital letters don't matter.
- Each match adds the length of the keyword to the topic's score. Words that don't match anything, such as "the", add nothing.
- The topic with the highest score wins. If two topics have the same score, the topic lower in the list wins.

So with the keywords `dr doctor black murder`, all of these find the same topic:

```
> ASK MARY ABOUT DR BLACK
> ASK MARY ABOUT DOCTOR BLACK
> ASK MARY ABOUT THE MURDER
```

This has some consequences worth knowing:

- **Short keywords match a lot.** `dr` also matches "drinks" and "dress", because they start with "dr". Keep keywords reasonably distinctive.
- **You get some plurals and other forms for free, because the match is on the start of the word.** `report` matches "reports". But `black` also matches "blackmail", which might not be what you want.
- **Longer keywords score more than shorter ones.** If Mary has the topics `dr doctor black murder` and `cat`, then `ASK MARY ABOUT THE BLACK CAT` gets the murder topic, because "black" (5 letters) scores more than "cat" (3). To make sure the cat topic wins, give it the keywords `black cat`, and it then scores 8.

## Unknown topics

If no topic matches, the player sees that the character "does not reply" (or, for "Tell to", "does nothing"). To show something better:

1. Expand the "Advanced" section at the bottom of the _Ask/Tell_ tab.
2. Fill in "Script to run when asked about an unknown topic".

The other two lists have their own boxes: "Script to run when told about an unknown topic" and "Script to run when keywords not recognised".

The variable `text` holds what the player asked about, in lower case:

```quest
msg ("Mary shrugs. 'I know nothing about " + text + ".'")
```

```
> ASK MARY ABOUT PIES
Mary shrugs. 'I know nothing about pies.'
```

Players tend to try the same topics on every character, so it's worth giving each character a sensible reply to topics that they don't know about, especially the ones that matter to the plot.

## Varying the replies

A topic's script can check anything in the game, so a character can say something different the second time the player asks, or once they've found some evidence. See [Varying what characters say](/howto/characters/talking#varying-what-characters-say). Everything on that page works in an Ask/Tell topic.

## Starting a conversation from a topic

A topic's script can start a [Pages](/howto/characters/pages) conversation, so that asking about something leads into a dialogue tree. Add "Show a page" from the Pages category, or in code:

```quest
ShowPage (mary_heart, true, false)
```

`ASK MARY ABOUT HER HEART` then shows the `mary_heart` page and its options. To use this with a main conversation that `TALK TO` starts, see [Combining approaches](/howto/characters/talking#combining-approaches).

## Helping the player find topics

Guessing topics can be frustrating. The commands in this section make it easier. To add one:

1. In the tree, select "Commands" (below "game").
2. Click "+ Add Command".
3. Type the pattern.
4. Paste in the script.

All three commands use a `topics` attribute on each character: a string list of the subjects that the character can talk about, written the way the player should see them. Add it on the character's _Attributes_ tab as a "String List". Mary's list could have "Dr Black" and "the lab report", for example. Each item needs to match the keywords of one of her topics.

As the plot develops, add to the list:

```quest
list add (Mary.topics, "the poison bottle")
```

### A TOPICS command

With the pattern `topics`, this command lists the topics of each character in the room:

```quest
found = false
foreach (o, GetDirectChildren(game.pov.parent)) {
  if (HasAttribute(o, "topics")) {
    if (ListCount(o.topics) > 0) {
      msg ("You could ask " + GetDisplayName(o) + " about " + FormatList(o.topics, ", ", " or ", "") + ".")
      found = true
    }
  }
}
if (not found) {
  msg ("There's no one here to ask about anything.")
}
```

```
> TOPICS
You could ask Mary about Dr Black or the lab report.
You could ask Bob about the weather.
```

### ASK ABOUT without a character

With the pattern `ask about #text#`, the player can leave out who they're asking. If there's only one character in the room, they ask that one. If there are several, a menu asks who:

```quest
people = NewObjectList()
foreach (o, GetDirectChildren(game.pov.parent)) {
  if (HasAttribute(o, "ask")) {
    list add (people, o)
  }
}
if (ListCount(people) = 0) {
  msg ("There's no one here to ask.")
}
else if (ListCount(people) = 1) {
  DoAskTell (ObjectListItem(people, 0), text, "ask", "askdefault", "DefaultAsk")
}
else {
  names = NewStringDictionary()
  foreach (o, people) {
    dictionary add (names, o.name, GetDisplayName(o))
  }
  who = ShowMenu("Ask who?", names, true)
  if (who <> "") {
    DoAskTell (GetObject(who), text, "ask", "askdefault", "DefaultAsk")
  }
}
```

A character with "Ask about" topics has an `ask` attribute, so that's what the first part of the script looks for. `DoAskTell` is the function that the built-in `ASK` command uses: it matches the text against the character's topics and runs the right script, or the unknown-topic script. For `TELL ABOUT`, use `"tell", "telldefault", "DefaultTell"`.

`ShowMenu` needs a list of strings or a string dictionary rather than a list of objects, so the menu shows each character's display name and returns their object name. If the player types something else instead of choosing, `ShowMenu` returns an empty string, and nothing happens.

### ASK a character

With the pattern `ask #object#`, `ASK MARY` shows a menu of Mary's topics:

```quest
if (not HasAttribute(object, "topics")) {
  msg (CapFirst(GetDisplayName(object)) + " has nothing to tell you.")
}
else {
  topic = ShowMenu("Ask " + GetDisplayName(object) + " about...", object.topics, true)
  if (topic <> "") {
    DoAskTell (object, topic, "ask", "askdefault", "DefaultAsk")
  }
}
```

Quest Viva matches the text of the chosen topic against Mary's keywords, just as if the player had typed it, so "the lab report" finds the topic with the keywords `lab report`. `ASK MARY ABOUT ...` still works as usual alongside this command.

These menus use `ShowMenu()`, so the player can't save while one is waiting. For a quick choice like this, that's rarely a problem. If it matters, see [Saving while a question is waiting](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting).

## See also

- [Talking to characters](/howto/characters/talking)
- [Building a conversation with Pages](/howto/characters/pages)
- [Custom commands](/tutorial/custom-commands)
