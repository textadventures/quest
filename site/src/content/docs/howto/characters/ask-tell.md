---
title: Building an Ask/Tell system
description: Set up Ask/Tell topics on a character, understand how topics are matched, and add TOPICS, ASK ABOUT and ASK commands
---

With Ask/Tell, the player can ask characters about anything, such as `ASK MARY ABOUT DR BLACK` or `TELL MARY ABOUT THE POISON`. The player can also give orders, such as `TELL MARY TO DANCE`. Ask/Tell is good for mysteries and investigations, where the puzzle is to find the right questions.

This page shows how to set up topics, and how Quest Viva matches what the player types to a topic. It also shows what happens when no topic matches, and some commands that help the player find topics.

If you have not decided how the player talks to your characters, start with [Talking to characters](/howto/characters/talking).

## Turning on Ask/Tell

1. Select the game in the tree.
2. On the _Features_ tab, select "Ask/Tell: players can ask or tell characters about selected topics".

Every object then has an _Ask/Tell_ tab, with three lists:

| List | Handles |
|---|---|
| "Ask about" | `ASK MARY ABOUT ...` |
| "Tell about" | `TELL MARY ABOUT ...` |
| "Tell to" (under "Order") | `TELL MARY TO ...`, `ASK MARY TO ...` and `MARY, ...` |

The three lists work in the same way, so the rest of this page applies to each of them.

## Adding topics

1. Select the character and open the _Ask/Tell_ tab.
2. Below "Ask about", type the topic's keywords in the "Add entry key..." box, with spaces between them. For example, type `dr doctor black murder`.
3. Click "Add".
4. Add the script that runs when the player asks about the topic:

```quest
msg ("'Me? I know nothing about the murder!'")
```

To change a topic's keywords later, select the topic and click "Edit Key".

In code, the topics are a script dictionary attribute called `ask`, `tell` or `tellto`. Each key is a set of keywords, and each value is a script. In the script, `this` is the character.

## How topics are matched

When the player types `ASK MARY ABOUT THE BLACK CAT`, the subject is "the black cat". Quest Viva gives each topic in Mary's "Ask about" list a score for this subject:

- Quest Viva splits the subject into words, and it splits the topic's keywords in the same way.
- A word matches a keyword if the word **starts with** the keyword. Capital letters do not matter.
- Each match adds the length of the keyword to the topic's score. Words that match nothing, such as "the", add nothing.
- The topic with the highest score wins. If two topics have the same score, the topic lower in the list wins.

So with the keywords `dr doctor black murder`, all of these find the same topic:

```
> ASK MARY ABOUT DR BLACK
> ASK MARY ABOUT DOCTOR BLACK
> ASK MARY ABOUT THE MURDER
```

This has some results that you must know about:

- **Short keywords match many words.** `dr` also matches "drinks" and "dress", because they start with "dr". Use keywords that are not too short.
- **Some plurals and other forms match too, because the match is on the start of the word.** `report` matches "reports". But `black` also matches "blackmail", which is possibly not what you want.
- **Longer keywords get higher scores than shorter ones.** Mary has the topics `dr doctor black murder` and `cat`. `ASK MARY ABOUT THE BLACK CAT` gets the murder topic, because "black" (5 letters) scores more than "cat" (3). To make the cat topic win, give it the keywords `black cat`. It then scores 8.

## Unknown topics

If no topic matches, the player sees that the character "does not reply". For "Tell to", the character "does nothing". To show something better:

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

Players often try the same topics on every character. So give each character a good reply to topics that they do not know about, especially the topics that are important to the plot.

## Varying the replies

A topic's script can check anything in the game. So a character can say something different the second time, or after the player finds some evidence. See [Varying what characters say](/howto/characters/talking#varying-what-characters-say). Everything on that page works in an Ask/Tell topic.

## Starting a conversation from a topic

A topic's script can start a [Pages](/howto/characters/pages) conversation. Then a question can lead into a dialogue tree. Add "Show a page" from the Pages category, or in code:

```quest
ShowPage (mary_heart, true, false)
```

`ASK MARY ABOUT HER HEART` then shows the `mary_heart` page and its options. To use this with a main conversation that `TALK TO` starts, see [Combining approaches](/howto/characters/talking#combining-approaches).

## Helping the player find topics

It is not fun to guess topics. The commands in this section help the player. To add one:

1. In the tree, select "Commands".
2. Click "+ Add" and select "Add Command".
3. Type the pattern.
4. Paste in the script.

All three commands use a `topics` attribute on each character. This is a string list of the subjects that the character can talk about, written as the player must see them. Add it on the character's _Attributes_ tab as a "String List". For example, Mary's list can have "Dr Black" and "the lab report". Each item must match the keywords of one of her topics.

As the story continues, add to the list:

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

With the pattern `ask about #text#`, the player does not have to say who they ask. If there is one character in the room, the player asks that character. If there are more, a menu asks the player to choose:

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

A character with "Ask about" topics has an `ask` attribute, so the first part of the script looks for that attribute. The built-in `ASK` command uses the `DoAskTell` function too. It matches the text to the character's topics and runs the correct script, or the unknown-topic script. For `TELL ABOUT`, use `"tell", "telldefault", "DefaultTell"`.

`ShowMenu` needs a list of strings or a string dictionary, not a list of objects. So the menu shows each character's display name and returns the character's object name. If the player types something else and does not choose, `ShowMenu` returns an empty string, and nothing happens.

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

Quest Viva matches the text of the selected topic to Mary's keywords, as if the player typed it. So "the lab report" finds the topic with the keywords `lab report`. `ASK MARY ABOUT ...` still works as usual with this command.

These menus use `ShowMenu()`, so the player cannot save while a menu waits. For a quick choice like this, that is not usually a problem. If it is important, see [Saving while a question is waiting](/howto/scripting/asking-the-player#saving-while-a-question-is-waiting).

## See also

- [Talking to characters](/howto/characters/talking)
- [Building a conversation with Pages](/howto/characters/pages)
- [Custom commands](/tutorial/custom-commands)
