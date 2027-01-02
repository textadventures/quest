---
title: Creating and using object types
description: Make your own object type in the editor, apply it to objects, override it on one of them, and combine several types
---

When several objects in your game behave the same way, such as a dozen spells, a shelf of books or every coin in the dungeon, you don't want to build each one by hand. An **object type** holds the attributes and scripts once, and every object that inherits it gets them.

This page shows how to make a type in the editor and give it to objects. It also shows how to change one object's behaviour without changing the others, and how to put two types on the same object.

If attributes and inheritance are new to you, read [Attributes and types](/understanding/attributes-and-types) first. It explains where an attribute's value comes from, which everything below relies on.

## Is a type the right tool?

| You want | Use |
|---|---|
| The same attributes and scripts on several objects | A type |
| The same behaviour available to several *games* | A [library](/customise/libraries), usually containing types |
| One piece of logic called from several places | A [function](/howto/scripting/functions) |
| To change how Quest Viva itself behaves everywhere | [Override the Core library](/customise/overriding) - including its `defaultobject` type, which every object inherits |

A type earns its place at about three objects. Below that, setting the attributes on each object is clearer.

## Creating a type

1. In the tree on the left, select **Advanced**.
2. Click **+ Add Type**.
3. In the "Add Type" dialog, type a **Name** and click **Add Type**.

A short lower-case name without spaces reads best here, since you will be typing it into `inherit` lists. The new type appears under _Advanced > Object Types_.

A type has one _Type_ tab, with its **Name** and the same attributes list as an object. _Inherited types_ is at the top, and _Attributes_ is below it. Everything that a type does, it does through those attributes.

Here's a `spell` type. Spells can't be taken or dropped in the usual way, and they can be learned:

| Attribute | Type | Value |
|---|---|---|
| `take` | Boolean | false |
| `drop` | Boolean | false |
| `known` | Boolean | false |
| `learnmsg` | String | The words settle into your memory. |
| `learn` | Script | see below |

Type each name into the **Add attribute...** box, click **Add**, then set its type and value on the right.

`learn` is a [verb](/howto/commands/verbs). A type has no _Verbs_ tab, so add the verb as an attribute here, with the verb's attribute name. The verb itself has to exist before objects respond to it, so if it's one of your own, add it once on any object's _Verbs_ tab to create it.

The script must work for all spells, so write it with `this`. In a script on a type, `this` is the object that the script runs on:

```quest
if (this.known) {
  msg ("You already know " + GetDisplayName(this) + ".")
}
else {
  this.known = true
  this.parent = game.pov
  msg (this.learnmsg)
}
```

For the same reason, avoid naming a specific object anywhere in a type's scripts, and avoid [text processor](/howto/text/text-processor) directives that name one.

## Applying a type to an object

Select the object, go to its _Attributes_ tab, and under _Inherited types_ pick your type from the **Add type...** dropdown and click **Add**.

The type's attributes immediately appear in the attributes list below, greyed out, with your type's name in the **Source** column. Add the type to as many objects as you like - `fireball`, `frostbolt`, `invisibility` - and each one is a working spell with no further setup.

To take a type off again, click the ✕ beside it in the _Inherited types_ list. Types that Quest Viva applies to every object, such as `defaultobject`, have no ✕ and can't be removed.

## Overriding an inherited attribute

One object can always disagree with its type. Set the attribute on the object itself, and the object's own value wins:

```quest
fireball.learnmsg = "The page bursts into flame as you read it."
```

In the editor, add the attribute on the object's _Attributes_ tab exactly as you would any other. The greyed inherited row is replaced by your own value, and the other objects of the type are untouched.

To go back to the type's value, delete the object's copy - click the ✕ on its row, or in a script set it to `null`. That removes the object's own attribute rather than blanking it, so the lookup falls through to the type again:

```quest
fireball.learnmsg = null   // back to the type's message
```

## Several types on one object

An object can inherit any number of types, and a type can inherit other types. A `cursed_spell` type can inherit `spell` and add to it:

```xml
<type name="cursed_spell">
  <inherit name="spell"/>
  <curse type="int">5</curse>
</type>
```

If two of an object's types define the same attribute, the one added most recently wins, which is the last `<inherit>` tag in the XML. Quest Viva searches that type and everything it inherits before it looks at the next type, so a value inherited indirectly through a later type still beats one defined directly on an earlier type.

You rarely have to work this out in your head: select the attribute on the _Attributes_ tab, and the **Source** column names the type whose value the object uses. If you find yourself relying on the order, that's usually a sign that the two types should be one type, or that the object should set the attribute itself.

## Testing for a type in a script

[`DoesInherit`](/reference/functions/objects#doesinherit) tells you whether an object is of a given type, directly or indirectly:

```quest
if (DoesInherit (fireball, "spell")) {
  msg ("You mutter the words under your breath.")
}
```

This is how the Core library decides whether an object is a container, wearable, switchable and so on, and it's the neatest way to write a command that applies to only some of your objects:

```quest
if (not DoesInherit (object, "spell")) {
  msg ("That isn't something you can cast.")
}
```

## Turning an existing object into a type

There's no command in the editor to make a type from an object. To move attributes from an object into a new type:

1. Open the **Raw XML code view** on the toolbar.
2. Cut the attribute elements out of the `<object>`.
3. Paste them into the `<type>`.

[Editing the raw XML](/howto/scripting/raw-xml) tells you how to apply changes safely. Or you can add the attributes to the type by hand, and then delete them from the object.

Either way, it's worth deciding up front which attributes belong to the type and which are only for that one object. The description and alias almost always stay on the object.

## Lists and dictionaries on types

A list or dictionary defined on a type is shared by every object that inherits it, so Quest Viva locks it: `list add (fireball.words, "zap")` raises an error rather than silently changing every spell in the game. For the one-line fix, see [Mutable attributes on inherited types](/understanding/attributes-and-types#mutable-attributes-on-inherited-types).

## See also

- [Attributes and types](/understanding/attributes-and-types) - what inheritance actually does
- [Verbs on types](/howto/commands/verbs#verbs-on-types)
- [Adding a tab for your type](/customise/editor-tabs) - give your type its own editor tab
- [Using libraries](/customise/libraries) - sharing types between games
