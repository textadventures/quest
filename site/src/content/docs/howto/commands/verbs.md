---
title: Verbs
description: Add a verb to an object, set its default response, give it synonyms, and let it take a second object
sidebar:
  order: 2
---

A verb is a command that always applies to one object, such as `ROTATE DIAL`, `POLISH LAMP` or `SPEAK TO MARY`. You add it to its object, and Quest Viva matches the object's name for you. A [command](/howto/commands/how-commands-work) is more general. It can match any text that the player types, also text with no object, such as `JUMP` or `SING LOUDLY`.

| You want | Use |
|---|---|
| An action on one or two specific objects | A verb on the object |
| The same action on lots of objects, handled the same way | A command |
| An action with no object, or with fixed words | A command |
| The same response to several verbs, or to anything that involves an object | A [Before command script](/howto/commands/before-command) |

The [tutorial](/tutorial/verbs-in-depth) shows how to add a verb, and how Quest Viva keeps it as an attribute on the object. It also shows how to call a verb from a command with `do`. This page continues from there.

## The Verbs tab

1. Select an object. A room has no _Verbs_ tab, so do not select a room.
2. Open the object's _Verbs_ tab.
3. Below the list, type the verb in the box.
4. Click **Add Verb**.

The box suggests each verb that the game already has. So you can select a built-in verb from the list, and you do not have to type it.

The list has a **Verb** column and a **Behaviour** column. When you select a verb in the list, the **Behaviour** panel shows on the right. Set its **Type** to one of these:

- **Print a message** - the response is a string attribute. Use this when the verb only prints text. The **Value** box accepts the [text processor](/howto/text/text-processor), so you can write `The {this.colour} dial clicks round a notch.`
- **Run a script** - the response is a script attribute. Use this when the verb must do more than print text.
- **Require another object** - the response depends on a *second* object, as in `ATTACK GOBLIN WITH KNIFE`. See [Two-object verbs](#two-object-verbs).

![](/images/Addverb.png)

## Built-in verbs

Quest Viva already has about thirty verbs. When you add one of these to an object, you do not make a new verb. You only set that object's response. The attribute for a verb's response is not always the same as the verb's text. So before you call a verb with `do`, look at this table, or at the object's _Attributes_ tab:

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

Some actions that the player types are not verbs, because a tab or a feature already handles them:

- LOOK AT is the object's description, on the _Setup_ tab.
- TAKE and DROP are on the _Inventory_ tab.
- OPEN, CLOSE and PUT are on the _Container_ tab.
- USE and GIVE are on the _Use/Give_ tab.
- ASK and TELL are on the _Ask/Tell_ tab.
- GO uses the room's exits.

The editor does not let you add these as verbs. It tells you which tab to use.

ENTER is different. It *is* a verb, and the player can also type GO IN, GO INTO, GET IN or GET INTO. But its attribute is `enterverb`, not `enter`. So do not type "enter" yourself. Select "enter; go in; go into; get in; get into" from the suggestions in the Add Verb box.

## Verbs on types

A verb on a [type](/customise/object-types) applies to each object that inherits the type. So you do not have to give the same response to many objects. A type has no _Verbs_ tab. It has only a _Type_ tab, with a list of attributes. So add the verb there as an attribute:

1. Give the attribute the verb's attribute name, from the table above.
2. Make it a string, to print a message, or a script.

The verb must already exist. If it is one of your own verbs, first add it to any one object.

Write the script with `this`, so that the same response works for each object of the type:

```quest
msg ("You kick " + GetDisplayName(this) + ". Nothing falls out.")
```

An object of that type can still have its own response. Add the same verb on its own _Verbs_ tab.

## Running a verb from a script

`do (sofa, "sit")` runs the sofa's response to a verb, as in the [tutorial](/tutorial/verbs-in-depth). If the verb's Behaviour is "Run a script", it runs the script. If the Behaviour is "Print a message", it prints the message. Use the verb's attribute name. When this is different from the text that you typed, the _Verbs_ tab shows it, for example "stored as sit".

`do` cannot run a "Require another object" verb, because there is no second object to select a script. It also fails if the object has no response to the verb.

To run a verb as the parser does, call the verb element itself. Then, if the object has no response, the verb's default response shows. The element's name is in the **Name** box on the _Verb_ tab. The built-in "sit on" verb is called `siton`:

```quest
params = NewDictionary()
dictionary add (params, "object", sofa)
do (siton, "script", params)
```

This prints the message, runs the script or uses the verb's default response, as necessary.

## Default responses

Sometimes the player uses a verb on an object that does not have a response for it. Then Quest Viva shows the verb's own default response, such as "You can't kick it.", not "I don't understand your command." The default response is on the verb, not on the object. So you change it in only one place.

Quest Viva keeps verbs as `verb` elements below _game_ in the tree, in a "Verbs" folder. It makes a verb element automatically when you first add a new verb to an object. This is easy to miss. Select the verb element to see the _Verb_ tab:

![](/images/verb_element.png)

- **Pattern** - the text that the player types. Put semicolons between synonyms: `rotate; turn; twist`. If you need a regular expression, change the dropdown from "Command pattern" to "Regular expression".
- **Attribute** - the attribute on each object that holds the response. If you change this on an existing verb, the game no longer finds the responses that you already wrote.
- **Default** - what to show when the object has no response for this verb. Select **Text** for fixed text, **Template** for the name of a [template](/howto/text/messages), or **Expression** for an expression. For a new verb, Quest Viva sets an expression: `WriteVerb(game.pov, "can't") + " rotate " + object.article + "."`. This gives "You can't rotate it.", and it changes for the object's gender and for the player character.
- **Name** - the element's own name. You need it only if your code refers to the verb element.
- **Scope** - which objects the verb prefers to match. If it is empty, the verb looks at everything that the player can see. See [Advanced scope](/howto/commands/scope).

## Two-object verbs

Each verb can take a second object. The words in **Object separator** join the two objects. By default, these are `with; using`, for example `ATTACK GOBLIN WITH KNIFE`.

Set the verb's Behaviour on the object to **Require another object**. You then get a list of entries, one for each second object, and each entry has its own script:

1. Select the second object from the dropdown.
2. Click **Add**.
3. Expand the entry, and write its script.

In the script, `this` is the object that has the verb, and `object` is the second object.

Sometimes the player names a second object that has no entry. Then Quest Viva shows the verb's **Default text**, "That doesn't work." To handle these objects yourself, add an entry, click **Edit Key** and change the key to `default`. That script runs for each second object that is not in the list. `object` is the object that the player named:

```quest
msg ("You flail at the goblin with " + GetDisplayName(object) + ", to no effect.")
```

If the player types only `ATTACK GOBLIN`, Quest Viva shows a menu of the objects near them. The menu's title is the **Menu caption**, "With which object?". If there are no objects, Quest Viva shows the text in **If no objects available, show this message**.

## Limits

- A verb's pattern can put the object anywhere, for example `give #object# a hug`, and also only `hug`. But the placeholder must be `#object#`. The order is important, because Quest Viva uses the first alternative that matches. For example, the pattern is `hug; give #object# hug; give #object# a hug`. If the player types GIVE MARY A HUG, they get "I can't see that. (mary a)". So put the longer alternative first.
- You cannot use a regular-expression pattern with a second object, because Quest Viva adds the separator to the pattern. Use a [command with two objects](/howto/commands/two-objects).
- A verb cannot change the order of its objects. So `USE KNIFE TO ATTACK GOBLIN` also needs a command.
- When you add a new verb in the Add Verb box, Quest Viva checks it against the existing commands. For example, it does not let you add "look at". But it does not check when you change the **Pattern** on the verb element. So if you change a verb's pattern to `look at; examine`, LOOK AT stops working for every object in the game.

## Verbs the player can click

An object's pop-up menu and the panes show a different list of verbs. You set this list on the object's _Object_ tab. When you add a verb, Quest Viva does not add it to that menu. See [Object verbs](/customise/object-verbs).
