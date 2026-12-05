---
title: "String functions"
sidebar:
  order: 9
---

## Asc
```quest
Asc (string input)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

The Asc function returns the character code of the first character of the input. The input must not be empty.

For a character in the Windows-1252 character set, the code is its Windows-1252 code, as in Quest 5. For example, `Asc("é")` returns 233 and `Asc("–")` (an en dash) returns 150. For any other character, the code is its Unicode code point. The result is the same in every language and region.

This includes a character such as an emoji, which a string stores as two halves (a surrogate pair). For example, `Asc("😀")` returns 128512. If the input starts with only one half of a pair, Asc returns the code of that half, and Chr gives an error for it. Other string functions, such as [LengthOf](#lengthof) and [Mid](#mid), count each half as one character. For example, `LengthOf(Chr(128512))` returns 2.

## CapFirst
```quest
CapFirst (input)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) with the first character of the input capitalised.

## Chr
```quest
Chr (int input)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

The Chr function returns the character with the character code of the input. For most characters, it is the opposite of [Asc](#asc). The Windows-1252 characters are an exception: `Chr(338)` returns "Œ", but `Asc("Œ")` returns its Windows-1252 code, 140.

Codes 128 to 159 give the Windows-1252 characters, as in Quest 5. For example, `Chr(150)` returns an en dash. Windows-1252 has no character for 129, 141, 143, 144 and 157. These codes give the Unicode control character with that value, which is not visible.

Other codes from 0 to 1114111 give the Unicode character with that code point. For example, `Chr(128512)` returns "😀". Codes 55296 to 57343 are half of a surrogate pair, and give an error.

## Conjugate
```quest
Conjugate (object, string verb)
```

Returns the correct form of the verb for the given object, based on the "gender" attribute of the object. This allows authors to create responses neutral with respect to the object.

```quest
Conjugate (crowd, "be")
-> "are"
Conjugate (crowd, "do")
-> "do"
Conjugate (crowd, "sit")
-> "sit"
Conjugate (dog, "be")
-> "is"
Conjugate (dog, "do")
-> "does"
Conjugate (dog, "sit")
-> "sits"
```

See also [WriteVerb](#writeverb)

## Decimalise
```quest
Decimalise (int input, int places)
```

Returns a [string](/reference/attributes/types#string) with the given number divided by 10^places and then displayed as a decimal. For example, if `places` is 2, the number is divided by 100, and then shown with two digits after the decimal point. If `places` is zero, the number is returns as a string (no decimal point).

This is useful for money. For example, you can count the player's pennies, and show the number of pounds.

```quest
Decimalise(1234, 2)
 -> "12.34"
Decimalise(1234, 1)
 -> "123.4"
Decimalise(1234, 0)
 -> "1234"
```

## DisplayMoney
```quest
DisplayMoney (int money)
```

Returns a [string](/reference/attributes/types#string) that is the given number, formatted according to the string in game.moneyformat. This allows money to be printed consistently across your game.

The string game.moneyformat can be formatted in three ways:

With a single !, the value will be inserted at that point.

```quest
game.moneyformat = "! credits"
DisplayMoney(1234)
  -> "1234 credits"
DisplayMoney(-1234)
  -> "-1234 credits"
```

With two !, the bit between the exclamation marks will be used to format the number, using [DisplayNumber](#displaynumber). The format is a number, a separator and a second number. The first number is the minimum number of digits before the decimal point, with zeroes added if necessary. The second number is the number of decimal places. If the format starts with +, a positive number starts with +.

```quest
game.moneyformat = "!3.2! credits"
DisplayMoney(1234)
  -> "012.34 credits"
DisplayMoney(-1234)
  -> "-012.34 credits"
game.moneyformat = "!+3,2! credits"
DisplayMoney(1234)
  -> "+012,34 credits"
DisplayMoney(-1234)
  -> "-012,34 credits"
```
  
With three !, the part between the first two exclamation marks is the format for positive numbers and zero. The next part is the format for negative numbers. Both use [DisplayNumber](#displaynumber).

```quest
game.moneyformat = "!+3.2!-3.2! credits"
DisplayMoney(1234)
  -> "+012.34 credits"
DisplayMoney(-1234)
  -> "-012.34 credits"
game.moneyformat = "!$1,2!($1,2)!"
DisplayMoney(1234)
  -> "$12,34"
DisplayMoney(-1234)
  -> "($12,34)"
```  
  
It will throw an error if game.moneyformat is not set or not understood.

The easiest way to set game.moneyformat is to tick "Money" on the _Features_ tab of the game object. Then set the format on the _Player_ tab. If you do not want money as a status attribute, untick "Money" again. The format stays set, but money does not show as a status attribute.

## DisplayNumber
```quest
DisplayNumber (int input, string format)
```

Returns a [string](/reference/attributes/types#string), the given number formatted. The format should consist of:

- any number of non-digits (optional)
- a number, the minimum number of digits left of the decimal point (padded with 0)
- a single character decimal separator
- a number, the number of digits after the decimal point
- any number of non-digits (optional)

Note that the input number will be made positive, and then divided by 10 to the power of the second number (see [Decimalise](#decimalise)).

```quest
DisplayNumber(1234, "+1.1")
  -> "+123.4"
DisplayNumber(1234, "3.2")
   -> "012.34"
DisplayNumber(1234, "(1.1)")
 -> "(123.4)"
DisplayNumber(1234, "(3,3)")
 -> "(001,234)"
```

## DynamicTemplate
```quest
DynamicTemplate (string  template name, object  object)
```

or

```quest
DynamicTemplate (string  template name, string  text)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) containing the requested text, based on the object or string passed in.

You can pass in multiple objects. If you only pass in one, you can refer to it using the variable "object". Otherwise you can use "object1", "object2" etc.

See [Changing templates](/howto/text/messages)

*Example:* We want to provide a templated message about a blocked exit.

First the dynamic template is defined as:

```xml
<dynamictemplate name="BlockedExit">"Your exit "+object.alias+" is blocked"</dynamictemplate>
```

Now we could add a message expression to the script in an exit, something like:

```quest
msg (DynamicTemplate("BlockedExit",this))
```

NOTE: As the script is defined in the *script* attribute of the *exit*, we use the "this" keyword to reference the current *exit* object

## EndsWith
```quest
EndsWith (string input, string ending)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [boolean](/reference/attributes/types#boolean) - **true** if the input string finishes with the ending string.

## FormatList
```quest
FormatList (stringlist or object list, string joiner, string lastjoiner, string nothing)
```

Returns a [string](/reference/attributes/types#string), listing the entries in the given list. For an object list, the GetDisplayName function is used to get an appropriate string. The last two entries in the list are separated by `lastjoiner`, and other entries are separated by `joiner`. If the list is empty, it returns the string in `nothing`.

```quest
list = Split("one;two;three", ";") 
msg(FormatList(list, ",", "or", "nothing"))
// "one, two or three"
msg(FormatList(list, ";", "; and", "nothing"))
// "one; two; and three"
list = NewStringList()
msg(FormatList(list, ",", "and", "nothing"))
// "nothing"
```
  

## GetMatchStrength
```quest
GetMatchStrength (string regex, string input)
```

There is also an optional cache ID parameter:

```quest
GetMatchStrength (string regex, string input, string cache ID)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an [int](/reference/attributes/types#int) indicating how strongly the given input matches the regular expression.

The strength is the length of the "required" parts of the string. This is the total length of the string *minus* the total length of all named groups.

Use a cache ID for improved performance if you repeatedly test strings against the same regular expression. The compiled regular expression will be cached and used again for subsequent calls to GetMatchStrength (or [IsRegexMatch](#isregexmatch) or [Populate](/reference/functions/internal-core#populate) ) using the same cache ID.

For example, given this regex which matches the text "look at " followed by any object name:

```regex
look at (?<object>.*)
```

An input of "look at dog" has a strength of 8.

This is calculated as follows:

-   The string "look at dog" has a length of 11
-   The named group "object" matches the substring "dog", which has a length of 3
-   So the strength is 11 - 3 = 8

The strength is used by `HandleSingleCommand` in CoreParser.aslx to decide which command is the best match for a given input, when more than one matches.

See also [IsRegexMatch](#isregexmatch), [Populate](/reference/functions/internal-core#populate)

## Instr
```quest
Instr (string input, string search)
```

or

```quest
Instr (int start position, string input, string search)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an [int](/reference/attributes/types#int) representing the character position of the search string within the input, or zero if it is not found.

Maps to the VB.net [Instr function](https://learn.microsoft.com/en-us/dotnet/api/microsoft.visualbasic.strings.instr).

## InstrRev
```quest
InstrRev (string input, string search)
```

or

```quest
InstrRev (int start position, string input, string search)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an [int](/reference/attributes/types#int) representing the character position of the search string within the input, starting from the right side of the string.

Maps to the VB.net [InstrRev function](https://learn.microsoft.com/en-us/dotnet/api/microsoft.visualbasic.strings.instrrev).

## IsNumeric
```quest
IsNumeric (string input)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [boolean](/reference/attributes/types#boolean) - **true** if the input is numeric (i.e. a string which can be converted into a number).

## IsRegexMatch
```quest
IsRegexMatch (string regex, string)
```

There is also an optional cache ID parameter:

```quest
IsRegexMatch (string regex, string, string cache ID)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [boolean](/reference/attributes/types#boolean) - **true** if the string matches the specified regular expression.

Use a cache ID for improved performance if you repeatedly test strings against the same regular expression. The compiled regular expression will be cached and used again for subsequent calls to IsRegexMatch (or [Populate](/reference/functions/internal-core#populate) or [GetMatchStrength](#getmatchstrength) ) using the same cache ID.

See also [GetMatchStrength](#getmatchstrength), [Populate](/reference/functions/internal-core#populate)

## Join
```quest
Join (stringlist input, string split character)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) containing each element of the input, separated by the split character. This is the inverse of the [split](#split) function.

## LCase
```quest
LCase (string input)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) - the lower-case version of the input.

## Left
```quest
Left (string input, int character count)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) containing characters from the left of the input string.

Maps to the VB.net [Left function](https://learn.microsoft.com/en-us/dotnet/api/microsoft.visualbasic.strings.left).

## LengthOf
```quest
LengthOf (string input)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an [int](/reference/attributes/types#int) containing the number of characters in the string.

## LTrim
```quest
LTrim (input)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

The LTrim function removes spaces on the left side of a [string](/reference/attributes/types#string).

## Mid
```quest
Mid (string input, int start position)
```

or

```quest
Mid (string input, int start position, int character count)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) containing characters from the middle of the input string. The position counts from 1.

Maps to the VB.net [Mid function](https://learn.microsoft.com/en-us/dotnet/api/microsoft.visualbasic.strings.mid).

## PadString
```quest
PadString (string input, int length, string pad)
```

Returns a [string](/reference/attributes/types#string) that has been padded to the given length with the given padding.

```quest
PadString("23", 4, "0")
 -> "0023"
PadString("12345", 4, "0")
 -> "12345"
PadString("23", 4, "0")
 -> "0023"
```
  
You can use integers too:

```quest
PadString(23, 4, 0)
 -> "0023"
```

It will attempt to do it if the pad string is more than 1 character, but will be approximate. If the pad string is empty, it will throw an error.

## Possessive
```quest
Possessive (string possessive, object)
```

Returns a [string](/reference/attributes/types#string) combining **possessive** with the object's display name, e.g. `Possessive("your", box)` returns "your box". Note that in the current implementation, this does not inflect **possessive** itself for gender/number - it is a plain concatenation.

## ProcessText
```quest
ProcessText (string)
```

Returns an [string](/reference/attributes/types#string) - the result of passing the given string through the text processor. For what the text processor does, see [Text processor](/howto/text/text-processor).

## Replace
```quest
Replace (string input, string old text, string new text)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) where any text matching "old text" in the input has been replaced by "new text".

## ReverseDirection
```quest
ReverseDirection (string input)
```

Returns a [string](/reference/attributes/types#string), the reverse direction of the given string, so "northwest" becomes "southeast", and "in" becomes "out". In other languages, it uses the names in that language. It works only for the full name, not for "nw". It returns other strings unchanged.

## Right
```quest
Right (string input, int character count)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) containing characters from the right of the input string.

Maps to the VB.net [Right function](https://learn.microsoft.com/en-us/dotnet/api/microsoft.visualbasic.strings.right).

## RTrim
```quest
RTrim (input)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

The RTrim function removes spaces on the right side of a [string](/reference/attributes/types#string).

## SafeXML
```quest
SafeXML (string)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns an XML encoded version of the string that is safe for output (for example, replacing angle brackets with &amp;lt; and &amp;gt;).

## Spaces
```quest
Spaces (int)
```

Returns a [string](/reference/attributes/types#string) - a number of spaces equal to the given number. This is useful because HTML will collapse a string of spaces into just one.

## Split
```quest
Split (string input, string split character)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [stringlist](/reference/attributes/types#stringlist) where the input has been split into individual strings by the split character. Useful for turning a comma-separated string into a list of strings, for example.

As of version 5.7.2, you can omit the split character, and Quest Viva will assume it is a semicolon.

```quest
Split (string input, string split character)
```

These two lines are equivalent:

```quest
list = Split("one;two;three;four", ";")
list = Split("one;two;three;four")
```

## StartsWith
```quest
StartsWith (string input, string start)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [boolean](/reference/attributes/types#boolean) - **true** if the input string begins with the start string.

## Template
```quest
Template (string template name)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) containing the text for the requested template.

You can create a template in your ASLX file with a [\<template\> element](/reference/elements#template).

See [Changing templates](/howto/text/messages)

## ToRoman
```quest
ToRoman (int)
```

Returns a [string](/reference/attributes/types#string) - the given number in Roman numerals (i.e., I, II, III...). It is good for numbers from 1 to 3999. The Romans had no zero or negative numbers, so these give an empty string. For a number above 3999, it adds more Ms.

## ToWords
```quest
ToWords (int)
```

Returns a [string](/reference/attributes/types#string) - the given integer in word form (i.e., one, two...). Compound tens are hyphenated, so `ToWords(1999)` gives "one thousand nine hundred and ninety-nine", and negative numbers start with "minus". Numbers outside the range -1999 to 1999 are returned as the digits, but in a string (eg "2000" or "-2000").

This function is part of English.aslx, and is currently only available in English. We would welcome any code for other languages, to be added to later versions of Quest Viva.

## Trim
```quest
Trim (input)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

The Trim function removes spaces on both sides of a [string](/reference/attributes/types#string).

## UCase
```quest
UCase (string input)
```

<a href="/reference/functions/hardcoded" class="qv-badge">hard-coded</a>

Returns a [string](/reference/attributes/types#string) - the upper-case version of the input.

## WriteVerb
```quest
WriteVerb(obj, verb)
```

Returns the correct form of the verb for the given object, based on the "gender" attribute of the object, together with the object name, capitalised. This allows authors to create responses neutral with respect to the object.

```quest
WriteVerb (crowd, "be")
-> "A crowd are"
WriteVerb (crowd, "do")
-> "A crowd do"
WriteVerb (crowd, "sit")
-> "A crowd sit"
WriteVerb (dog, "be")
-> "A dog is"
WriteVerb (dog, "do")
-> "A dog does"
WriteVerb (dog, "sit")
-> "A dog sits"
```

See also [Conjugate](#conjugate)
