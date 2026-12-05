using System.Text;
using System.Xml;

namespace QuestViva.Engine.GameLoader;

internal class GameXmlWriter
{
    public const string IndentChars = "  ";

    private readonly StringBuilder _output;
    private readonly XmlWriter _writer;

    public GameXmlWriter(SaveMode mode)
    {
        Mode = mode;
        _output = new StringBuilder();
        var settings = new XmlWriterSettings
        {
            Indent = true,
            IndentChars = IndentChars,
            OmitXmlDeclaration = true
        };
        _writer = XmlWriter.Create(_output, settings);
    }

    public int IndentLevel { get; private set; }

    public SaveMode Mode { get; }

    public void WriteComment(string text)
    {
        _writer.WriteComment(text);
    }

    public void WriteStartElement(string localName)
    {
        _writer.WriteStartElement(localName);
        IndentLevel++;
    }

    public void WriteEndElement()
    {
        _writer.WriteEndElement();
        IndentLevel--;
    }

    public void WriteAttributeString(string localName, string? value)
    {
        _writer.WriteAttributeString(localName, value == null ? null : ReplaceInvalidChars(value));
    }

    public void WriteString(string text)
    {
        // Written exactly as it is. The XmlWriter doesn't indent the ending tag after a string
        // with newlines in it, but padding the string to line the tag up made the padding part of
        // the value when it was loaded again, so a multi-line string grew by an indent each save.
        text = ReplaceInvalidChars(text);
        if (UseCDATA(text))
        {
            _writer.WriteCData(text);
        }
        else
        {
            _writer.WriteString(text);
        }
    }

    private static bool UseCDATA(string input)
    {
        // A CDATA section can't hold a character reference, so it would have a character XML
        // can't hold written as it is. Escape the whole string instead.
        return (input.Contains('>') || input.Contains('<') || input.Contains('&')) && !HasInvalidXmlChars(input);
    }

    // Called after ReplaceLoneSurrogates, so every surrogate is half of a pair, which XML can hold.
    private static bool HasInvalidXmlChars(string input)
    {
        foreach (var c in input)
        {
            if (!XmlConvert.IsXmlChar(c) && !char.IsSurrogate(c))
            {
                return true;
            }
        }

        return false;
    }

    // A string may hold a character XML 1.0 can't, such as Chr(1) or half of a surrogate pair,
    // which would make the XmlWriter fail the whole save. Even as a character reference (&#x1;)
    // most XML parsers reject it, including the browser's, which the player and editor use to
    // read a file's gameid. So it becomes U+FFFD, as a UTF-8 encoder makes half a surrogate pair.
    private static string ReplaceInvalidChars(string input)
    {
        StringBuilder? result = null;
        for (var i = 0; i < input.Length; i++)
        {
            var c = input[i];
            bool valid;
            if (char.IsHighSurrogate(c))
            {
                valid = i + 1 < input.Length && char.IsLowSurrogate(input[i + 1]);
                if (valid)
                {
                    // Keep the pair together.
                    result?.Append(c);
                    i++;
                    c = input[i];
                }
            }
            else
            {
                valid = XmlConvert.IsXmlChar(c);
            }

            if (!valid)
            {
                result ??= new StringBuilder(input, 0, i, input.Length);
                result.Append('\uFFFD');
            }
            else
            {
                result?.Append(c);
            }
        }

        return result?.ToString() ?? input;
    }

    public void WriteElementString(string localName, string? value)
    {
        _writer.WriteElementString(localName, value == null ? null : ReplaceInvalidChars(value));
    }

    public void Close()
    {
        _writer.Close();
    }

    public override string ToString()
    {
        return _output.ToString();
    }
}