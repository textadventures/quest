---
title: Verbs
description: Add a verb to an object, set its default response, give it synonyms, and let it take a second object
sidebar:
  order: 2
---

A verb is a command that always applies to one object, such as `ROTATE DIAL`, `POLISH LAMP` or `SPEAK TO MARY`. You add it to the object that it belongs to, and Quest Viva takes care of matching the object's name for you. A [command](/howto/commands/how-commands-work) is more general. It can match anything that the player types, even things with no object at all, such as `JUMP` or `SING LOUDLY`.

| You want | Use |
|---|---|
| An action on one or two specific objects | A verb on the object |
| The same action on lots of objects, handled the same way | A command |
| An action with no object, or with fixed words | A command |
| The same response to several verbs, or to anything that involves an object | A [Before command script](/howto/commands/before-command) |

The [tutorial](/tutorial/verbs-in-depth) shows how to add a verb, how Quest Viva stores it as an attribute on the object, and how to call it from a command with `do`. This page picks up from there.

## The Verbs tab

1. Select an object. A room has no _Verbs_ tab, so do not select a room.
2. Open the object's _Verbs_ tab.
3. Below the list, type the verb in the box.
4. Click **Add Verb**.

The box suggests every verb that the game already has, so you can pick a built-in one from the list instead of typing it.

The list has a **Verb** column and a **Behaviour** column. When you select a verb in the list, the **Behaviour** panel shows on the right. Set its **Type** to one of these:

- **Print a message** - the response is a string attribute. Use this when the verb just prints text. The **Value** box accepts the [text processor](/howto/text/text-processor), so you can write `The {this.colour} dial clicks round a notch.`
- **Run a script** - the response is a script attribute. Use this when the verb needs to do more than print text.
- **Require another object** - the response depends on a *second* object, as in `ATTACK GOBLIN WITH KNIFE`. See [Two-object verbs](#two-object-verbs).

![](/images/Addverb.png)

## Built-in verbs

Quest Viva already has about thirty verbs. Adding one of these to an object doesn't make a new verb: it just sets that object's response. The attribute that holds a verb's response isn't always the same as the verb's text, so check this table, or the object's _Attributes_ tab, before you call a verb with `do`:

| Verb | The player can type | Attribute |
|---|---|---|
| buy | buy, purchase | `buy` |
| climb | climb | `climb` |
| drink | drink | `drink` |
| eat | eat | `eat` |
| hit | hit | `hit` |
| kill | kill | `kill` |
| kiss | kiss | `kiss` |
| knock | knock | `knock` |
| lick | lick | `lick` |
| lie on | lie on, lie upon, lie down on, lie down upon | `lie` |
| listen to | listen to | `listen` |
| lock | lock | `lock` |
| look in | look in, look inside | `lookin` |
| move | move | `move` |
| pull | pull | `pull` |
| push | push | `push` |
| read | read | `read` |
| search | search | `search` |
| show | show | `show` |
| sit on | sit on, sit upon, sit down on, sit down upon | `sit` |
| smell | smell, sniff | `smell` |
| speak to | speak to, speak, talk to, talk | `speak` |
| taste | taste | `taste` |
| throw | throw | `throw` |
| tie | tie | `tie` |
| touch | touch | `touch` |
| turn | turn | `turn` |
| turn on | turn on, switch on, turn *x* on, switch *x* on | `turnon` |
| turn off | turn off, switch off, turn *x* off, switch *x* off | `turnoff` |
| unlock | unlock | `unlock` |
| untie | untie | `untie` |

Some actions that the player types aren't verbs, because a tab or a feature already handles them:

- LOOK AT is the object's description, on the _Setup_ tab.
- TAKE and DROP are on the _Inventory_ tab.
- OPEN, CLOSE and PUT are on the _Container_ tab.
- USE and GIVE are on the _Use/Give_ tab.
- ASK and TELL are on the _Ask/Tell_ tab.
- GO uses the room's exits.

The editor won't let you add these as verbs, and tells you which tab to use instead.

ENTER is the odd one out. It *is* a verb, and the player can also type GO IN, GO INTO, GET IN or GET INTO, but its attribute is `enterverb`, not `enter`. So don't type "enter" yourself. Select "enter; go in; go into; get in; get into" from the suggestions in the Add Verb box.

## Verbs on types

A verb on a [type](/customise/object-types) applies to every object that inherits the type, which saves you giving the same response to a dozen objects. A type has no _Verbs_ tab, only a _Type_ tab with a list of attributes, so add the verb there as an attribute:

1. Give the attribute the verb's attribute name, from the table above.
2. Make it a string, to print a message, or a script.

The verb has to exist first, so if it's one of your own, add it to any one object to create it.

Write the script with `this`, so that the same response works for every object of the type:

```quest
msg ("You kick " + GetDisplayName(this) + ". Nothing falls out.")
```

Any object of that type can still have its own response, if you add the same verb on its own _Verbs_ tab.

## Running a verb from a script

`do (sofa, "sit")` runs the sofa's response to a verb, as in the [tutorial](/tutorial/verbs-in-depth). If the verb's Behaviour is "Run a script", it runs the script. If the Behaviour is "Print a message", it prints the message. Use the verb's attribute name. When this is different from the text that you typed, the _Verbs_ tab shows it, for example "stored as sit".

`do` can't run a "Require another object" verb, because there's no second object to pick a script with. It also fails if the object has no response to the verb at all.

To run a verb just as the parser would, so that the verb's default response shows if the object has none, call the verb element itself. The element's name is in the **Name** box on the _Verb_ tab. The built-in "sit on" verb is called `siton`:

```quest
params = NewDictionary()
dictionary add (params, "object", sofa)
do (siton, "script", params)
```

That prints the message, runs the script or uses the verb's default response, as appropriate.

## Default responses

If the player uses a verb on an object that doesn't have a response for it, Quest Viva shows the verb's own default response, such as "You can't kick it.", rather than "I don't understand your command." The default response belongs to the verb, not the object, so there's only one place to change it.

Quest Viva keeps verbs as `verb` elements below _game_ in the tree, in a "Verbs" folder. It creates a verb element automatically when you first add a new verb to an object, which is easy to miss. Select the verb element to see the _Verb_ tab:

![](/images/verb_element.png)

- **Pattern** - the text that the player types. Put semicolons between synonyms: `rotate; turn; twist`. If you need a regular expression, change the dropdown from "Command pattern" to "Regular expression".
- **Attribute** - the attribute on each object that holds the response. If you change this on an existing verb, the game no longer finds any of the responses that you've already written.
- **Default** - what to show when the object has no response for this verb. Select **Text** for fixed text, **Template** for the name of a [template](/howto/text/messages), or **Expression** for an expression. For a new verb, Quest Viva fills in an expression: `WriteVerb(game.pov, "can't") + " rotate " + object.article + "."`. This gives "You can't rotate it.", and adapts to the object's gender and to the player character.
- **Name** - the element's own name. You only need it if your code refers to the verb element.
- **Scope** - which objects the verb prefers to match. If it's empty, the verb looks at everything that the player can see. See [Advanced scope](/howto/commands/scope).

## Two-object verbs

Every verb can take a second object, with the words in **Object separator** (`with; using` by default) joining the two, as in `ATTACK GOBLIN WITH KNIFE`.

Set the verb's Behaviour on the object to **Require another object**. You then get a list of entries, one for each second object, each with its own script:

1. Select the second object from the dropdown.
2. Click **Add**.
3. Expand the entry, and write its script.

In the script, `this` is the object that has the verb, and `object` is the second object.

If the player names a second object that has no entry, Quest Viva shows the verb's **Default text**, "That doesn't work." To handle those yourself, add an entry, click **Edit Key** and change the key to `default`. That script runs for any second object that isn't in the list, with `object` set to whatever the player named:

```quest
msg ("You flail at the goblin with " + GetDisplayName(object) + ", to no effect.")
```

If the player types just `ATTACK GOBLIN`, Quest Viva shows a menu of the objects near them, with the **Menu caption** ("With which object?") as its title. If there's nothing to offer, it shows the text in **If no objects available, show this message**.

## Limits

- A verb's pattern can put the object anywhere, such as `give #object# a hug` as well as plain `hug`, but the placeholder must be `#object#`. The order matters, because Quest Viva uses the first alternative that matches. With `hug; give #object# hug; give #object# a hug`, a player who types GIVE MARY A HUG gets "I can't see that. (mary a)". So put the longer alternative first.
- You can't use a regular-expression pattern with a second object, because Quest Viva adds the separator to the pattern. Use a [command with two objects](/howto/commands/two-objects) instead.
- A verb can't change the order of its objects, so `USE KNIFE TO ATTACK GOBLIN` also needs a command.
- When you add a new verb in the Add Verb box, Quest Viva checks it against the existing commands, so it won't let you add "look at", for example. But it doesn't check when you change the **Pattern** on the verb element. If you change a verb's pattern to `look at; examine`, LOOK AT stops working for every object in the game.

## Verbs the player can click

The verbs in an object's pop-up menu and in the panes are a separate list, which you set on the object's _Object_ tab. Adding a verb doesn't add it to that menu. See [Object verbs](/customise/object-verbs).
