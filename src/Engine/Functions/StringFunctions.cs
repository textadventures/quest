using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using Microsoft.VisualBasic;

namespace QuestViva.Engine.Functions;

[SuppressMessage("ReSharper", "UnusedMember.Global")]
public static class StringFunctions
{
    public static string Left(string? input, int length)
    {
        return Strings.Left(input, length);
    }

    public static string Right(string? input, int length)
    {
        return Strings.Right(input, length);
    }

    public static string? Mid(string? input, int start)
    {
        return Strings.Mid(input, start);
    }

    public static string Mid(string? input, int start, int length)
    {
        return Strings.Mid(input, start, length);
    }

    public static string UCase(string? input)
    {
        ArgumentNullException.ThrowIfNull(input);
        return input.ToUpperInvariant();
    }

    public static string LCase(string? input)
    {
        ArgumentNullException.ThrowIfNull(input);
        return input.ToLowerInvariant();
    }

    public static int LengthOf(string? input)
    {
        return Strings.Len(input);
    }

    public static string? CapFirst(string? input)
    {
        return string.IsNullOrEmpty(input) ? input : input[..1].ToUpperInvariant() + input[1..];
    }

    public static int Instr(string? input, string? search)
    {
        return Strings.InStr(input, search);
    }

    public static int Instr(int start, string? input, string? search)
    {
        return Strings.InStr(start, input, search);
    }

    public static int InstrRev(string? input, string? search)
    {
        return Strings.InStrRev(input, search);
    }

    public static int InstrRev(int start, string? input, string? search)
    {
        return Strings.InStrRev(input, search, start);
    }

    public static bool StartsWith(string? input, string? search)
    {
        ArgumentNullException.ThrowIfNull(input);
        ArgumentNullException.ThrowIfNull(search);
        return input.StartsWith(search, StringComparison.Ordinal);
    }

    public static bool EndsWith(string? input, string? search)
    {
        ArgumentNullException.ThrowIfNull(input);
        ArgumentNullException.ThrowIfNull(search);
        return input.EndsWith(search, StringComparison.Ordinal);
    }

    public static QuestList<string> Split(string? input, string? splitChar)
    {
        ArgumentNullException.ThrowIfNull(input);
        ArgumentNullException.ThrowIfNull(splitChar);
        return [.. input.Split([splitChar], StringSplitOptions.None)];
    }

    public static QuestList<string> Split(string? input)
    {
        ArgumentNullException.ThrowIfNull(input);
        return [.. input.Split([";"], StringSplitOptions.None)];
    }

    public static string Join(IEnumerable<string>? input, string? joinChar)
    {
        ArgumentNullException.ThrowIfNull(input);
        return string.Join(joinChar, input);
    }

    // Close to what VB's IsNumeric accepts, but read in the invariant culture rather than the
    // player's, so a game gives the same answer everywhere: "1.5" is a number in every locale,
    // and "1,500" is one too (the comma is a thousands separator).
    private const NumberStyles IsNumericStyles =
        NumberStyles.AllowLeadingWhite | NumberStyles.AllowTrailingWhite |
        NumberStyles.AllowLeadingSign | NumberStyles.AllowTrailingSign |
        NumberStyles.AllowParentheses | NumberStyles.AllowDecimalPoint |
        NumberStyles.AllowThousands | NumberStyles.AllowExponent;

    public static bool IsNumeric(string? input)
    {
        if (input == null)
        {
            return false;
        }

        // Hex and octal ("&H1F", "&O17") don't depend on the culture.
        if (input.TrimStart().StartsWith('&'))
        {
            return Information.IsNumeric(input);
        }

        // TryParse also takes "Infinity" and "NaN", which VB's IsNumeric didn't.
        return double.TryParse(input, IsNumericStyles, CultureInfo.InvariantCulture, out var number) &&
               double.IsFinite(number);
    }

    public static string Replace(string? input, string? oldString, string? newString)
    {
        ArgumentNullException.ThrowIfNull(input);
        ArgumentNullException.ThrowIfNull(oldString);
        ArgumentNullException.ThrowIfNull(newString);
        return input.Replace(oldString, newString);
    }

    public static string Trim(string? input)
    {
        return Strings.Trim(input);
    }

    public static string LTrim(string? input)
    {
        return Strings.LTrim(input);
    }

    public static string RTrim(string? input)
    {
        return Strings.RTrim(input);
    }

    // Asc and Chr give the Windows-1252 code for a character that has one, as Quest 5 did on a Western
    // Windows, so Chr(150) is still an en dash. Any other character uses its Unicode code point, so a
    // character made of a surrogate pair, such as an emoji, is one code. Both use a fixed table, not the
    // player's ANSI code page: VB's Strings.Asc/Chr follow the current culture, and on .NET they throw
    // above 127 unless a code pages provider is registered.
    public static int Asc(string? input)
    {
        if (string.IsNullOrEmpty(input))
        {
            throw new ArgumentException("Asc needs a string of at least one character", nameof(input));
        }

        var c = input[0];
        if (input.Length > 1 && char.IsSurrogatePair(c, input[1]))
        {
            return char.ConvertToUtf32(c, input[1]);
        }

        // A lone half of a surrogate pair gives its own code, which Chr refuses
        return Windows1252FromUnicode.TryGetValue(c, out var code) ? code : c;
    }

    public static string Chr(int input)
    {
        if (input is < 0 or > 0x10FFFF)
        {
            throw new ArgumentOutOfRangeException(nameof(input), input, "Chr needs a number from 0 to 1114111");
        }

        if (input is >= 0xD800 and <= 0xDFFF)
        {
            throw new ArgumentOutOfRangeException(nameof(input), input,
                "Chr can't make half of a surrogate pair (55296 to 57343)");
        }

        return input is >= 0x80 and <= 0x9F
            ? Windows1252Specials[input - 0x80].ToString()
            : char.ConvertFromUtf32(input);
    }

    // Windows-1252 bytes 0x80-0x9F. The other bytes are the same as Unicode. The five bytes 1252 leaves
    // undefined map to the matching C1 control, as .NET's Windows-1252 encoding does.
    private static readonly char[] Windows1252Specials =
    [
        '\u20AC', '\u0081', '\u201A', '\u0192', '\u201E', '\u2026', '\u2020', '\u2021',
        '\u02C6', '\u2030', '\u0160', '\u2039', '\u0152', '\u008D', '\u017D', '\u008F',
        '\u0090', '\u2018', '\u2019', '\u201C', '\u201D', '\u2022', '\u2013', '\u2014',
        '\u02DC', '\u2122', '\u0161', '\u203A', '\u0153', '\u009D', '\u017E', '\u0178'
    ];

    private static readonly Dictionary<char, int> Windows1252FromUnicode = Windows1252Specials
        .Select((c, i) => (c, code: 0x80 + i))
        .ToDictionary(x => x.c, x => x.code);
}