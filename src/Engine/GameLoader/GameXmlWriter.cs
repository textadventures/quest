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
            OmitXmlDeclaration = true,
            // A string may hold a character XML 1.0 can't, such as Chr(1). With this off the writer
            // writes it as a character reference (&#x1;) instead of failing the whole save, and
            // GameLoader's XmlTextReader, which doesn't check character references, reads it back.
            CheckCharacters = false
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
        _writer.WriteAttributeString(localName, value == null ? null : ReplaceLoneSurrogates(value));
    }

    public void WriteString(string text)
    {
        // Written exactly as it is. The XmlWriter doesn't indent the ending tag after a string
        // with newlines in it, but padding the string to line the tag up made the padding part of
        // the value when it was loaded again, so a multi-line string grew by an indent each save.
        text = ReplaceLoneSurrogates(text);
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

    // Half of a surrogate pair can't be written to XML at all, even as a character reference, nor
    // encoded in UTF-8, so it becomes U+FFFD, as a UTF-8 encoder would make it anyway.
    private static string ReplaceLoneSurrogates(string input)
    {
        StringBuilder? result = null;
        for (var i = 0; i < input.Length; i++)
        {
            var c = input[i];
            var lone = char.IsHighSurrogate(c)
                ? i + 1 >= input.Length || !char.IsLowSurrogate(input[i + 1])
                : char.IsLowSurrogate(c) && (i == 0 || !char.IsHighSurrogate(input[i - 1]));
            if (lone)
            {
                result ??= new StringBuilder(input, 0, i, input.Length);
                result.Append('\uFFFD');
            }
            else if (result != null)
            {
                result.Append(c);
            }
        }

        return result?.ToString() ?? input;
    }

    public void WriteElementString(string localName, string? value)
    {
        _writer.WriteElementString(localName, value == null ? null : ReplaceLoneSurrogates(value));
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