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

    public static int Asc(string? input)
    {
        ArgumentNullException.ThrowIfNull(input);
        return Strings.Asc(input);
    }

    public static string Chr(int input)
    {
        return Strings.Chr(input).ToString();
    }
}