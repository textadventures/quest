using System.Text;
using System.Text.RegularExpressions;
using System.Xml;
using System.Xml.Linq;
using QuestViva.Engine;

namespace QuestViva.Cli;

// Writes walkthroughs' recorded output (PlayerCore's WalkthroughOutput) into an .aslx file, for
// `qv walkthrough --accept`. The new <recordedoutput> elements are spliced into the file's text,
// so everything else stays exactly as it was: its line endings, a byte order mark, comments,
// character references and quoting.
internal static partial class WalkthroughOutputFile
{
    private static readonly byte[] Bom = [0xEF, 0xBB, 0xBF];

    // As the editor indents a game file
    private const string IndentChars = "  ";

    // The walkthroughs written in the file itself: one from a library it includes has nowhere here
    // to keep its output.
    public static ISet<string> Names(string path) =>
        Parse(Read(path).Text).Descendants("walkthrough")
            .Select(w => (string?) w.Attribute("name"))
            .OfType<string>()
            .ToHashSet();

    public static void Save(string path, IReadOnlyDictionary<string, IReadOnlyList<string>> outputs)
    {
        var (text, bom) = Read(path);
        var newline = text.Contains("\r\n") ? "\r\n" : "\n";
        var doc = Parse(text);
        var lineStarts = LineStarts(text);
        var walkthroughs = doc.Descendants("walkthrough").ToList();
        var edits = new List<(int Start, int End, string Text)>();

        foreach (var (name, entries) in outputs)
        {
            var element = walkthroughs.FirstOrDefault(w => (string?) w.Attribute("name") == name)
                          ?? throw new InvalidOperationException(
                              $"The walkthrough '{name}' isn't in {Path.GetFileName(path)}, so its output can't be kept there.");
            var start = Offset(element, lineStarts);
            var indent = IndentAt(text, start) + IndentChars;
            var xml = Walkthrough.RecordedOutputXml(entries, indent, newline);

            if (element.Element(Walkthrough.OutputAttribute) is { } existing)
            {
                var from = Offset(existing, lineStarts);
                edits.Add((from, EndOf(text, existing, from), xml));
            }
            else if (element.Element("steps") is { } steps)
            {
                var end = EndOf(text, steps, Offset(steps, lineStarts));
                edits.Add((end, end, newline + indent + xml));
            }
            else
            {
                throw new InvalidOperationException($"The walkthrough '{name}' has no steps in {Path.GetFileName(path)}.");
            }
        }

        // From the end, so each edit's offsets are still those of the text as it was read
        var result = new StringBuilder(text);
        foreach (var (start, end, xml) in edits.OrderByDescending(e => e.Start))
        {
            result.Remove(start, end - start).Insert(start, xml);
        }

        var bytes = new UTF8Encoding(false).GetBytes(result.ToString());
        File.WriteAllBytes(path, bom ? [..Bom, ..bytes] : bytes);
    }

    private static (string Text, bool Bom) Read(string path)
    {
        var bytes = File.ReadAllBytes(path);
        var bom = bytes.AsSpan().StartsWith(Bom);
        return (new UTF8Encoding(false).GetString(bytes, bom ? 3 : 0, bytes.Length - (bom ? 3 : 0)), bom);
    }

    private static XDocument Parse(string text) =>
        XDocument.Parse(text, LoadOptions.SetLineInfo | LoadOptions.PreserveWhitespace);

    // Where each line starts, counting line breaks as the XML reader does.
    private static List<int> LineStarts(string text)
    {
        var starts = new List<int> { 0 };
        foreach (Match m in LineBreakRegex().Matches(text))
        {
            starts.Add(m.Index + m.Length);
        }

        return starts;
    }

    [GeneratedRegex(@"\r\n|\n|\r")]
    private static partial Regex LineBreakRegex();

    // The offset of an element's '<': the reader gives the position of its name.
    private static int Offset(XElement element, List<int> lineStarts)
    {
        var info = (IXmlLineInfo) element;
        return lineStarts[info.LineNumber - 1] + info.LinePosition - 2;
    }

    // Just after an element ends: its end tag, or the end of an empty one's tag.
    private static int EndOf(string text, XElement element, int start)
    {
        if (element.IsEmpty)
        {
            return text.IndexOf("/>", start, StringComparison.Ordinal) + 2;
        }

        var endTag = "</" + element.Name.LocalName;
        var end = text.IndexOf(endTag, start, StringComparison.Ordinal);
        return text.IndexOf('>', end) + 1;
    }

    // The whitespace before the tag at start, if it's the first thing on its line.
    private static string IndentAt(string text, int start)
    {
        var lineStart = text.LastIndexOfAny(['\n', '\r'], Math.Max(start - 1, 0)) + 1;
        var before = text[lineStart..start];
        return before.Trim().Length == 0 ? before : "";
    }
}
