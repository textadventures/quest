---
title: Attribute Types
sidebar:
  order: 5
---

Variables and object attributes can be any of the following types.

## Null

If Booleans seem limited in have only two possible values, null can have only one!

For attributes, null is a special value that says the attribute does not exist. This is different for local variables, which can have the value `null` and still exist. Setting an attribute to null is the same as deleting it, and when the game is saved, null attributes aren't written.

You can check if an attribute is null using the "null" keyword:

```quest
if (someobject.parent = null) { ... }
```

Be careful here. Your object might have a type that gives an attribute one value, while the object itself gives it a different value. If you then set the attribute on the object to null, the object loses its own value, so the attribute goes back to the value from the type. This might not be what you expect.

## String

A string is a piece of text (string literal), a string variable is a variable that holds text.

```quest
myStringVar = "World"
```

Strings can be added together in any combination of string literal (enclosed in quotes) or variables.

```quest
myNewStringVar = "Hello " + myStringVar
```

They can also be used to show messages to the user with the *msg* command.

```quest
msg (myNewStringVar)
```

Also see String Functions

## Script

A script attribute contains code for Quest Viva to run, i.e., a list of  instructions for Quest Viva to carry out. Everything that happens in a game is controlled by script commands. Script commands can print messages, move objects around, show videos, start timers, change attributes, and much more.

Example:

```quest
<look type="script">
  if (fridge.isopen) {
    msg ("The fridge is open, casting its light out into the gloomy kitchen.")
  }
  else {
    msg ("A big old refrigerator sits in the corner, humming quietly.")
  }
</look>


```
Scripts can be created by adding script commands using the user interface, or by typing code in "code view". Behind the scenes, it is all the same, so you can flip between the two as you like.

You can use [do](/reference/script-commands#do) or [invoke](/reference/script-commands#invoke) to have Quest Viva run a script.

Let us suppose the above script is attached to an object called "fridge". You could run the script:

```quest
do(fridge, "look")

invoke(fridge.look)
```

If you use the `do` command, your script gets a local variable called `this`, which is the object that the script belongs to. This is very useful for generic scripts: you can add one script to many objects, and when it runs, it can find out which object it belongs to.

You can send other values to a script by adding them to a dictionary. For each key and value in the dictionary, the script gets a local variable, with the key as its name and the value as its value.

```quest
dict = NewDictionary()
dictionary add (dict, "npc", mary)
dictionary add (dict, "obj", sandwich)
do(fridge, "look", dict)
```

Now the "look" script will have access to local variables called "npc" and "obj", as well as "this". There is a shortcut to do that:

```quest
do(fridge, "look", QuickParams("npc", mary, "obj", sandwich))
```

The `QuickParams` function can take either 2, 4 or 6 parameters, allowing you to add 1, 2 or 3 variables.

You can use the `IsDefined` function within a script to determine if it has access to a certain variable. Note that it takes a string.

```quest
if (IsDefined("npc")) {
```

You can't change a string into a script during play, but you can do something similar with the [Eval](/reference/functions/general#eval) function.

## Boolean

A Boolean can be either `true` or `false`. When using the GUI to create a script, they are called flags, and can be on or off. Boolean attributes are extremely useful, as they can tell us the current state of an object. Is the torch on or off? Is the hat worn or not? Has the room been visited?

Note that you don't need to compare a Boolean to `true` or `false`, because it's already one or the other. Instead of:

```quest
if (player.is_successful = true) {
```

Just do:

```quest
if (player.is_successful) {
```

If you want to test that it is not true, just add the `not` keyword:

```quest
if (not player.is_successful) {
```

Make sure that the Boolean has a value at the start of the game. If `player.is_successful` isn't set, `if (player.is_successful)` gives an error. The other two forms don't give an error, but `not player.is_successful` is then true. If the attribute isn't always set, use [GetBoolean](/reference/functions/attributes#getboolean).

Alternatively, use `GetBoolean`, which returns `true` if the attribute is `true`, or `false` if it is `false` or `null` (i.e., has not been set).

```quest
if (GetBoolean(player, "is_successful")) {
```

Or:

```quest
if (not GetBoolean(player, "is_successful")) {
```

## Int

An "int" (integer) attribute represents a whole number (which can be positive or negative).

Examples: 1, 2, -167, 37835685, 0.

Quest Viva stores an "int" attribute as a signed 32-bit number, so it can be from -2147483648 to 2147483647 (just over 2 billion, which is probably enough for most games). A value outside that range wraps around: if you set an attribute to 2147483647 + 1, it becomes -2147483648. An intermediate result inside an expression may print the larger number, but it wraps as soon as it is stored.

## Double

A "double" attribute represents a number with a decimal point. It can be positive or negative.

Examples: 1.23, 5.8214, -0.12421, 0.0.

For more, see [Whole numbers and decimals](/howto/scripting/maths#whole-numbers-and-decimals).

## Object

An object attribute points to another object by name.

For example:

```xml
<parent type="object">lounge</parent>
```

would be another way of setting the [parent](/reference/attributes/all#parent) attribute of an object, if you didn't want to nest the XML definition.

## Stringlist

A stringlist is a [list](#list) that can contain a number of elements, all have to be of type [string](#string).

In Quest 5.3 and earlier, the format in an ASLX file was this:

```xml
<mylist type="list">one; two; three</mylist>
```

From Quest 5.4 on, that same list is written with nested values, and the type is `stringlist`:

```xml
<mylist type="stringlist">
  <value>one</value>
  <value>two</value>
  <value>three</value>
</mylist>
```

You can still use the semicolon-separated format by asking for "simplestringlist":

```xml
<mylist type="simplestringlist">one; two; three</mylist>
```

Note that the old `type="list"` semicolon form is only converted for games whose ASL version is 530 or earlier. A current game reads it as a generic [list](#list), so a semicolon string on one line gives a list with only one item.

See [Using Lists](/howto/scripting/lists).

## Objectlist

An objectlist is a [list](#list) that can contain any number of elements, all of which have to be of type [object](#object).

The format in an ASLX file is:

```xml
<mylist type="objectlist">player; object1; thing</mylist>
```

 See [Using Lists](/howto/scripting/lists) for more information.

## List

"list" is a sequence of any attribute type. The format is in the ASLX file:

```xml
<myattribute type="list">
  <value type="string">a string value</value>
  <value type="int">123</value>
</myattribute>
```

It's usually better to use a [stringlist](#stringlist) if all the elements are strings, or an [objectlist](#objectlist) if all the elements are objects.

For more about lists, see [Using lists](/howto/scripting/lists).

## Objectdictionary

An objectdictionary is a dictionary where keys are [strings](#string) and values are [objects](#object).

The format is "key = value", separated by semicolons.

For example, for Quest 5.3 and earlier the format looks like this:

```xml
<myattribute type="objectdictionary">first = player; second = lounge</myattribute>
```

For Quest 5.4 and later the format is:

```xml
<myattribute type="objectdictionary">
  <item>
    <key>first</key>
    <value>player</value>
  </item>
  <item>
    <key>second</key>
    <value>lounge</value>
  </item>
</myattribute>
```

You can still use the semicolon-separated format by specifying "simpleobjectdictionary":

```xml
<myattribute type="simpleobjectdictionary">first = player; second = lounge</myattribute>
```

If you get this wrong, there's no error. Quest Viva converts the old semicolon form only for games with ASL version 530 or earlier, so in a current game, `type="objectdictionary"` with a semicolon string gives an empty dictionary.

This defines:

|key|value|
|---|-----|
|first|player|
|second|lounge|

See [Using Dictionaries](/howto/scripting/dictionaries)

## Scriptdictionary

A scriptdictionary is a dictionary which has [string](#string) keys and [script](#script) values.

It is defined with nested \<item\> keys for each key/value pair.

For example:

```quest
<useon type="scriptdictionary">
  <item key="object1">
    msg ("you use object1")
  </item>
  <item key="object2">
    msg ("you use object2")
  </item>
</useon>
```

That is the form the editor saves. If you're writing the XML by hand, an item can also use separate `<key>` and `<value>` elements, as the other dictionary types do:

```quest
<useon type="scriptdictionary">
  <item>
    <key>object1</key>
    <value>msg ("you use object1")</value>
  </item>
</useon>
```

See [Using Dictionaries](/howto/scripting/dictionaries)

## Dictionary

"dictionary" is a mapping of string keys to values of any attribute type.

If all the values have the same type, it's usually better to use a more specific dictionary type. These more specific types are [stringdictionary](#stringdictionary), [objectdictionary](#objectdictionary) and [scriptdictionary](#scriptdictionary).

Here is an example dictionary containing a variety of different types:

```quest
<example type="dictionary">
  <item>
    <key>key1</key>
    <value type="string">A string value.</value>
  </item>
  <item>
    <key>key2</key>
    <value type="int">12</value>
  </item>
  <item>
    <key>key3</key>
    <value type="script">
      msg ("This is a script")
    </value>
  </item>
  <item>
    <key>key4</key>
    <value type="dictionary">
      <item>
        <key>subkey1</key>
        <value type="string">This is a string inside a dictionary inside another dictionary.</value>
      </item>
    </value>
  </item>
</example>
```

See [Using Dictionaries](/howto/scripting/dictionaries)

## Stringdictionary

A stringdictionary is a dictionary where both keys and values are [strings](#string).

The format is "key = value", separated by semicolons.

For example (for Quest 5.3 and earlier):

```xml
<statusattributes type="stringdictionary">turns = You have taken ! turns; health = Health !%</statusattributes>
```

For Quest 5.4 and later the format is:

```xml
<statusattributes type="stringdictionary">
  <item>
    <key>turns</key>
    <value>You have taken ! turns</value>
  </item>
  <item>
    <key>health</key>
    <value>Health !%</value>
  </item>
</statusattributes>
```

You can still use the semicolon-separated format with "simplestringdictionary". As with an object dictionary, Quest Viva converts the plain `type="stringdictionary"` semicolon form only for games with ASL version 530 or earlier:

```xml
<statusattributes type="simplestringdictionary">turns = You have taken ! turns; health = Health !%</statusattributes>
```

This defines:

|key|value|
|---|-----|
|turns|You have taken ! turns|
|health|Health !%|

See [Using Dictionaries](/howto/scripting/dictionaries)

## Command pattern

Quest Viva uses regular expressions to compare commands with what the player typed. It makes the regular expression from a string (see [Regular expressions](/howto/commands/regular-expressions)), but there's also a simpler form, the "command pattern".

A command pattern is a string, such as `tie #object1# to #object2#`. When the game starts, Quest Viva converts it to a regular expression string, here `^tie (?<object1>.*) to (?<object2>.*)$`. There isn't much point to command patterns outside of commands.
