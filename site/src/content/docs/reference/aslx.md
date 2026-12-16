---
title: ASLX file format
sidebar:
  order: 29
---

Quest Viva uses an XML file format, and files have an .aslx extension. To see the XML code of your game, click the "Raw XML code view" button on the editor's toolbar. See [Editing the raw XML](/howto/scripting/raw-xml).

You don't usually need to look at the full code, but sometimes it's useful, for example when you're making or editing a library, or checking spelling. It helps to know some XML then.

Here is a simple game, written the way the current editor saves it:

```quest
<!--Saved by Quest Viva 6.1.0-->
<asl version="620">
  <include ref="English.aslx" />
  <include ref="Core.aslx" />
  <game name="Test ASLX Game">
    <gameid>5d6e2a4c-6f0b-4c2e-9a51-3b7f1c8d2e90</gameid>
    <version>1.0</version>
    <firstpublished>2026</firstpublished>
  </game>
  <object name="lounge">
    <inherit name="editor_room" />
    <description>A comfortable lounge.</description>
    <object name="player">
      <inherit name="editor_object" />
      <inherit name="editor_player" />
    </object>
    <object name="sofa">
      <inherit name="editor_object" />
      <look>Just a sofa.</look>
      <take type="script">
        msg ("Example script attribute")
      </take>
      <attr name="feature_usegive" type="boolean">true</attr>
      <use type="script">
        msg ("You sit on the sofa for a while.")
      </use>
    </object>
    <exit alias="east" to="hall">
      <inherit name="eastdirection" />
    </exit>
  </object>
  <object name="hall">
    <inherit name="editor_room" />
    <exit alias="east" to="kitchen">
      <inherit name="eastdirection" />
    </exit>
    <exit alias="west" to="lounge">
      <inherit name="westdirection" />
    </exit>
  </object>
  <object name="kitchen">
    <inherit name="editor_room" />
    <object name="sink">
      <inherit name="editor_object" />
      <look>Just an ordinary sink.</look>
    </object>
    <exit alias="west" to="hall">
      <inherit name="westdirection" />
    </exit>
  </object>
</asl>
```

This example defines three "rooms" – a lounge, a hall and a kitchen. These "rooms" are defined as objects, and they themselves contain the objects "sofa" and "sink". The lounge also contains the "player" object.

By nesting \<object\> elements, you can define further objects inside objects.

## The asl element and its version

Everything in the file goes inside the `<asl>` element. Its `version` says which version of the file format the game was written for, and so which [behaviour fixes](/reference/asl-versions) apply to it.

The current editor saves version 620. Quest Viva 6.1 saves version 610, and Quest Viva 6.0 saves version 600. No player can open a version higher than its own, so use 610 if the game has to play on Quest Viva 6.1, or 600 for 6.0. A file without a version, or with a number that Quest Viva doesn't know, won't load.

The `<!--Saved by Quest Viva ...-->` comment on the first line is written by the editor so you can tell which version saved the file. Quest Viva ignores it when loading, so you can leave it out.

## What is required, and what is there for the editor

A lot of what the editor saves is only there for the editor. If you're writing a file by hand, here's what each part does:

-   `<include ref="English.aslx" />` and `<include ref="Core.aslx" />` – required for any normal game. See [Libraries](#libraries).
-   `<game name="...">` – required, exactly once.
-   `gameid`, `version` and `firstpublished` – the editor fills these in for a new game. They don't change how the game plays, but `gameid` identifies the game, so keep it the same for all versions, and give a different game its own. Any [UUID](https://en.wikipedia.org/wiki/Universally_unique_identifier) will do. See [game](/reference/elements#game) for these and the other details you can set.
-   `<inherit name="editor_room" />` and `<inherit name="editor_object" />` – tell the editor whether an object is a room or an object. A room gets the room tabs (Room, Exits) and a room icon in the tree, and an object gets the object tabs (Object, Inventory, Features and so on). An object with neither has "Object type not set" on its Setup tab, and gets both sets of tabs.

    Core.aslx defines these types, so they work in the player too, where all they do is set the `isroom` attribute: `true` for `editor_room`, `false` for `editor_object`. In the Core library, only the [AllRooms](/reference/functions/scope#allrooms) function reads `isroom`. A room that is also an object, such as a vehicle, uses `editor_room_object`. Some older saved games have `<isroom />` directly on a room, which means the same thing.
-   `<inherit name="editor_player" />` – gives the player object the Player tab in the editor. It's defined in an editor-only part of Core, and does nothing in the player.
-   An object called `player` – the game starts with the player as this object. If there's no such object, Quest Viva creates one inside the first object in the file. To start as a different object, set the game's `pov` attribute.
-   `<inherit name="eastdirection" />` and so on – the editor adds a direction type to each compass exit. The [map](/howto/rooms/map) uses it to work out where the room on the other side goes, and the editor uses it to put the exit on the Exits tab's compass. The exit works without it, so it only matters if the game shows a map, or if someone will edit it.
-   `feature_*` attributes – choose which tabs the editor shows. See [Feature flags](#feature-flags).

So a game written by hand will load and play without the `editor_*` types and feature flags. Put them in anyway if you, or someone else, will open the game in the editor later. Without them, the editor shows rooms as plain objects with every tab, and shows the tabs for the features that you used with a warning that the feature is turned off.

## Libraries

There are two libraries included in this example:

-   Core.aslx provides the default Quest Viva features. For example, it shows room descriptions, handles default verbs such as "take", "drop" and "use", opens and closes containers, and decides which objects are currently available to the player.
-   [English.aslx](/customise/other-languages) provides the English text for the built-in default responses, and the names of the verbs that Core.aslx defines. That means Core.aslx doesn't depend on a language: to make a game in a different language, translate English.aslx and use your translation in your game.

The game file doesn't contain a copy of either library: Quest Viva loads them from the version that's playing the game. When the game is published as a `.quest` file, the library code it uses is copied into it.

## Attributes

Each object's attributes are defined in the XML. Attributes define all the behaviour of an object. The XML "type" attribute is used to specify the type of the attribute. If no type is specified, the [string](/reference/attributes/types#string) type is assumed, as with the sink's "look" attribute in the above example. An exception is if there is no data in the XML tag, in which case a [boolean](/reference/attributes/types#boolean) "true" is assumed instead. So these two lines mean the same thing:

```xml
<take />
<take type="boolean">true</take>
```

A boolean that is `false` needs its type, `<take type="boolean">false</take>`, because without it `false` would be read as a string.

Some attributes have an implied type, set up with an [implied](/reference/elements#implied) element in a library. For example, an object's `alt` attribute is a list, so `<alt>telly; television</alt>` is read as a list of two names without needing a type.

The available types are listed on the [Attribute Types](/reference/attributes/types/) page.

The type of an attribute can determine the behaviour of an object. In the above example, the sofa's "take" attribute is a script, so that will run when the player types "take sofa". If the "take" attribute is a string, the object will be taken and the string will be printed. This behaviour is defined in Core.aslx.

Attributes can change type while the game is running, by simply setting them to a new value.

### The attr form

An attribute is usually written as an element with the attribute's name, as in `<look>Just a sofa.</look>`. That only works when the name is a valid XML element name, so there's a second form, with the name in a `name` attribute on an `<attr>` element:

```xml
<attr name="look">Just a sofa.</attr>
<attr name="feature_usegive" type="boolean">true</attr>
<attr name="_initialise_" type="script">
  this.worn = true
</attr>
```

Both forms mean the same thing, and you can use either for any attribute. The editor uses the `<attr>` form when the name has characters other than letters and numbers. That includes every name with an underscore, such as `feature_usegive` or `autodescription_youcango`, and names with spaces or accented letters.

The editor also uses it when the name is the same as an element name on the [XML elements](/reference/elements) page, such as `object` or `command`, which would otherwise be read as that element. When the editor writes a `true` boolean this way, it writes the type and value in full, so a saved file has both `<take />` and `<attr name="feature_usegive" type="boolean">true</attr>`. Games saved by older versions of Quest also use the short form, `<feature_usegive />`, for names with underscores. That still loads.

## Feature flags

Attributes whose names start with `feature_` turn tabs on and off in the editor. Each one is a checkbox. The flags for the whole game are on the game's Features tab, and the others are on an object's Features tab. They only affect the editor. What an object does in the game comes from its other attributes and types, so if you leave the flags out of a file that you write by hand, the game plays just the same.

On the game:

| Attribute | Shows |
| --- | --- |
| `feature_limitinventory` | volume and capacity settings on objects, containers and the player |
| `feature_lightdark` | the Light/Dark tab on rooms, the light options on exits, and the Light/Dark checkbox on objects' Features tab |
| `feature_asktell` | the Ask/Tell tab on objects |
| `feature_annotations` | the Notes tab on rooms, for notes that players don't see |
| `feature_advancedwearables` | the advanced options on the Wearable tab |
| `feature_advancedscripts` | the Advanced scripts tab on the game |
| `feature_pictureframe` | the picture frame options, including a picture for each room |

On an object:

| Attribute | Shows |
| --- | --- |
| `feature_usegive` | the Use/Give tab |
| `feature_container` | the Container tab |
| `feature_switchable` | the Switchable tab |
| `feature_edible` | the Edible tab |
| `feature_wearable` | the Wearable tab |
| `feature_lightdark` | the Light/Dark tab (only when it's also turned on for the game) |
| `feature_player` | the Player tab, for an object the player can become. `editor_player` sets this |
| `feature_startscript` | the Initialisation script tab, which sets the `_initialise_` script |

If an object has settings from a feature tab but its flag is off, the editor still shows the tab, with a warning that the settings work in the game anyway. See [Features](/howto/objects/features) for what each one is for.

## Additional attributes

When Quest Viva loads the game, it will set the following additional attributes on objects:

-   name – string, from the "name" attribute specified for the \<object\> tag
-   parent – reference to the containing object, or null if the object has no parent

## More on XML

A chunk of XML - called an element - typically consists of a start tag, possibly with attributes, the content, and the end tag. Tags are delineated by angle brackets, with a slash before the name in the end tag:
```xml
<tag name="value">The content</tag>
```
Elements can nest, but they cannot overlap, so this is allowed because the `inner` element is entirely nested inside the `outer` element:
```xml
<outer name="value">The content <inner>Some inner content</inner></outer>
```
This is not, because the two elements overlap:
```xml
<left name="value">The content <right>Some inner content</left></right>
```
If an element has no content, a reduced form can be used:
```xml
<tag name="value"/>
```
Valid XML can start with a link to a document type definition, which says which elements can go where, and with which attributes. Quest Viva has no such link, but it still has rules.

### XML and Quest Viva

The outermost element of a Quest Viva document is the `asl` element; everything goes inside there. Inside that are the various parts of a Quest Viva game: include (references to libraries), game, verb, command, object, function, turnscript, walkthrough. Every game has one game object, but can have any number of the other objects. All the attributes (in Quest Viva terms) are elements inside those elements, except the `name` attribute, which is a XML attribute.

In the `game` element of a new game, the name is an XML attribute, but `gameid`, `version` and `firstpublished` are XML elements.
```xml
<game name="blank">
  <gameid>35ccfb71-ef3a-4edc-aba6-7c556231626b</gameid>
  <version>1.0</version>
  <firstpublished>2016</firstpublished>
</game>
```
By default elements that hold Quest Viva attributes are strings, but the type attribute can state otherwise. Here is some XML that defines an integer attribute called "temp" and a string dictionary called "statusattributes", and gives the latter a single name-value pair.
```xml
<temp type="int">0</temp>
<statusattributes type="stringdictionary">
  <item>
    <key>temp</key>
    <value>Temperature: !°C</value>
  </item>
</statusattributes>
```


## What about HTML?

HTML is the mark-up language used on web pages to control how a browser will display the page.

Like XML, HTML comes from SGML, an older markup language, and uses the same kind of tags. There are differences, but recent versions of HTML have become more XML like, and the differences are not worth discussing here. If you follow the rules for XML when writing HTML you will be a step ahead of the game.


### Simple formatting

HTML has some tags to display text in bold, underline or italic:
```xml
HTML has some tags to display text in <b>bold</b>, <u>underline</u> or <i>italic</i>.
Also <strike>strike-through</strike>.
And <b><i>combinations</i></b> too, but remember they have to nest!
```

### Line breaks

HTML ignores line breaks and collapses all white space (spaces, tabs and returns) into a single space. If you want to have a line break, use the `<br/>` element. As with XML, the slash indicates this is an empty element (no content, no end tag). In fact HTML is not as strict as XML, and `<br>` will work too.

Where possible, though, it's better to put each paragraph in a separate `msg` statement, and let Quest Viva add the line breaks for you.

### More style options

For more involved styling, you are better using CSS. This can be associated with a section of HTML using `span` and `div` elements. Use `span` for a section within a single line, and use `div` for a section that includes several sections.

Whichever you use, give it a `style` attribute, and use CSS as the value. Here is an example that sets both the foreground and background colour. In CSS, a colon goes between the name and the value, and a semicolon goes between pairs. CSS uses the US spelling, "color".
```xml
How to do <span style="color:white;background-color:black">reverse video</span>.
```
CSS has very many options. For a list, see the [W3Schools CSS reference](https://www.w3schools.com/cssref/). CSS can be quite strict about the values that it accepts.

### CDATA

HTML is not compatible with XML. If you have HTML in your strings or scripts, Quest Viva tries to read the HTML as XML when it opens your file, and gives an error. The solution is to put the HTML (and any text with a `<` in it) inside a CDATA section. A CDATA section is just something tagged as not XML.

Generally Quest Viva does this for you. If you are coding directly in the XML, perhaps in a library, you need to start and end the text with `<![CDATA[` and `]]>` respectively. For example:
```xml
<take type="script"><![CDATA[
  msg("You can't take <i>that</i>!")
]]></take>
```