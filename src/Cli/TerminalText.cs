using System.Globalization;
using System.Text;

namespace QuestViva.Cli;

// Prints a game's text, broken between words to fit when it's going to a terminal. Output going to
// a file or another program keeps the game's own lines.
internal static class TerminalText
{
    // Narrower than this, or when the terminal says it has no width, the terminal breaks the lines.
    private const int MinimumWidth = 10;

    public static void Write(string text) => Console.Write(Wrap(text, Width()));

    public static void WriteLine(string? line) => Console.WriteLine(Wrap(line, Width()));

    // Asked for each time, as the player can resize the window.
    private static int Width()
    {
        if (Console.IsOutputRedirected)
        {
            return 0;
        }

        try
        {
            return Console.WindowWidth;
        }
        catch (IOException)
        {
            return 0;
        }
    }

    // A menu from a game's script can have a null caption, which prints as an empty line.
    public static string? Wrap(string? text, int width) => text == null || width < MinimumWidth
        ? text
        : string.Join('\n', text.Split('\n').Select(line => WrapLine(line, width)));

    private static string WrapLine(string line, int width)
    {
        if (Columns(line) <= width)
        {
            return line;
        }

        // Some Windows consoles move to the next line as soon as one is full, so a line break
        // after a full line would leave a blank one.
        var limit = width - 1;
        var result = new StringBuilder();
        var column = 0;
        var i = 0;
        while (i < line.Length)
        {
            var start = i;
            while (i < line.Length && line[i] == ' ')
            {
                i++;
            }

            var spaces = i - start;
            var wordStart = i;
            while (i < line.Length && line[i] != ' ')
            {
                i++;
            }

            var word = line[wordStart..i];
            var columns = Columns(word);
            // The spaces at a break are dropped, but not a line's indentation.
            if (start > 0 && column + spaces + columns > limit)
            {
                result.Append('\n');
                column = 0;
            }
            else
            {
                result.Append(' ', spaces);
                column += spaces;
            }

            // A word longer than a line, such as a URL, or text in a language written without
            // spaces, is left for the terminal to break, so it can be copied whole.
            result.Append(word);
            column += columns;
            if (column > width)
            {
                column = (column - 1) % width + 1;
            }
        }

        return result.ToString();
    }

    // How many columns a terminal shows the text in: two for East Asian characters and emoji, and
    // none for accents that combine with the letter before.
    private static int Columns(string text) => text.EnumerateRunes().Sum(Columns);

    private static int Columns(Rune rune) => Rune.GetUnicodeCategory(rune) switch
    {
        UnicodeCategory.NonSpacingMark or UnicodeCategory.EnclosingMark or UnicodeCategory.Format => 0,
        _ => rune.Value is (>= 0x1100 and <= 0x115F) or (>= 0x2E80 and <= 0xA4CF) or (>= 0xAC00 and <= 0xD7A3)
            or (>= 0xF900 and <= 0xFAFF) or (>= 0xFE30 and <= 0xFE6F) or (>= 0xFF00 and <= 0xFF60)
            or (>= 0xFFE0 and <= 0xFFE6) or (>= 0x1F300 and <= 0x1F64F) or (>= 0x1F680 and <= 0x1F6FF)
            or (>= 0x1F900 and <= 0x1FAFF) or (>= 0x20000 and <= 0x3FFFD)
            ? 2
            : 1
    };
}
