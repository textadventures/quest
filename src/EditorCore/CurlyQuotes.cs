using System.Text;

namespace QuestViva.EditorCore;

// Script pasted from a word processor or a forum post often has curly quotes (“ ”) where ASL needs
// straight ones ("). ASL doesn't treat a curly quote as a string delimiter, so the line fails to
// parse, or worse, a comma inside the "string" splits the command's arguments. Straighten turns a
// pair of curly quotes that sits outside any straight-quoted string into straight quotes, which is
// the only way to read such code that parses. Curly quotes inside a straight-quoted string are
// text, as in msg ("He said “hi”"), and stay as they are, as do comments.
public static class CurlyQuotes
{
    private const char Open = '“';
    private const char Close = '”';

    public static bool Contains(string code) => code.Contains(Open) || code.Contains(Close);

    // Returns the code unchanged if it has a curly quote that has no partner on the same line, so
    // the parse error that follows is about the code the author wrote.
    public static string Straighten(string code)
    {
        if (!Contains(code))
        {
            return code;
        }

        var result = new StringBuilder(code.Length);
        var inStraight = false;
        var inCurly = false;

        for (var i = 0; i < code.Length; i++)
        {
            var c = code[i];

            if (c == '\\' && i + 1 < code.Length && (inStraight || inCurly))
            {
                result.Append(c).Append(code[++i]);
                continue;
            }

            if (inStraight)
            {
                if (c == '"')
                {
                    inStraight = false;
                }

                result.Append(c);
            }
            else if (inCurly)
            {
                switch (c)
                {
                    case Open or Close:
                        inCurly = false;
                        result.Append('"');
                        break;
                    case '"':
                        // A straight quote inside what was meant as one string is part of its text.
                        result.Append("\\\"");
                        break;
                    case '\n':
                        return code;
                    default:
                        result.Append(c);
                        break;
                }
            }
            else if (c == '/' && i + 1 < code.Length && code[i + 1] == '/')
            {
                var end = code.IndexOf('\n', i);
                if (end == -1)
                {
                    end = code.Length;
                }

                result.Append(code, i, end - i);
                i = end - 1;
            }
            else if (c == '"')
            {
                inStraight = true;
                result.Append(c);
            }
            else if (c is Open or Close)
            {
                inCurly = true;
                result.Append('"');
            }
            else
            {
                result.Append(c);
            }
        }

        return inCurly ? code : result.ToString();
    }
}
