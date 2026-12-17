using System.Text;
using System.Xml;
using System.Xml.Linq;

namespace QuestViva.Cli;

// Writes walkthroughs' recorded output (PlayerCore's WalkthroughOutput) into an .aslx file, for
// `qv walkthrough --accept`. Only each walkthrough's <recordedoutput> element changes: the rest of
// the file is written back as it was read, its whitespace and comments included, except that an
// empty element is written <name />.
internal static class WalkthroughOutputFile
{
    private const string Indent = "  ";

    public static void Save(string path, IReadOnlyDictionary<string, IReadOnlyList<string>> outputs)
    {
        var text = File.ReadAllText(path);
        var doc = XDocument.Parse(text, LoadOptions.PreserveWhitespace);
        var walkthroughs = doc.Descendants("walkthrough").ToList();
        foreach (var (name, entries) in outputs)
        {
            var element = walkthroughs.FirstOrDefault(w => (string?) w.Attribute("name") == name)
                          ?? throw new InvalidOperationException(
                              $"The walkthrough '{name}' isn't in {Path.GetFileName(path)}, so its output can't be kept there.");
            SetOutput(element, entries);
        }

        var settings = new XmlWriterSettings
        {
            Encoding = new UTF8Encoding(false),
            OmitXmlDeclaration = true,
            NewLineHandling = NewLineHandling.None
        };
        using var stream = new MemoryStream();
        using (var writer = XmlWriter.Create(stream, settings))
        {
            doc.Root!.WriteTo(writer);
        }

        // The XML declaration as the file had it: XmlWriter would add an encoding to it.
        var declaration = doc.Declaration == null ? "" : text[..(text.IndexOf("?>", StringComparison.Ordinal) + 2)];
        var between = doc.Declaration == null ? "" : LeadingWhitespace(text[declaration.Length..]);
        var body = Encoding.UTF8.GetString(stream.ToArray());
        File.WriteAllText(path, declaration + between + body + TrailingWhitespace(text), new UTF8Encoding(false));
    }

    private static void SetOutput(XElement walkthrough, IReadOnlyList<string> entries)
    {
        var indent = (walkthrough.PreviousNode as XText)?.Value is { } before && before.LastIndexOf('\n') is var nl and >= 0
            ? before[(nl + 1)..]
            : "";
        var childIndent = indent + Indent;
        var output = new XElement("recordedoutput", new XAttribute("type", "stringlist"));
        foreach (var entry in entries)
        {
            output.Add(new XText("\n" + childIndent + Indent), new XElement("value", Text(entry)));
        }

        output.Add(new XText("\n" + childIndent));

        if (walkthrough.Element("recordedoutput") is { } existing)
        {
            existing.ReplaceWith(output);
            return;
        }

        // After its steps, as the editor writes it, or else first.
        var after = walkthrough.Element("steps") ?? walkthrough.Element("seed");
        if (after != null)
        {
            after.AddAfterSelf(new XText("\n" + childIndent), output);
        }
        else if (walkthrough.IsEmpty || !walkthrough.Nodes().Any())
        {
            walkthrough.Add(new XText("\n" + childIndent), output, new XText("\n" + indent));
        }
        else
        {
            walkthrough.AddFirst(new XText("\n" + childIndent), output);
        }
    }

    // As the editor writes it (GameXmlWriter.WriteString): in a CDATA section if it has markup in it.
    private static XText Text(string text) =>
        text.IndexOfAny(['<', '>', '&']) >= 0 && !text.Contains("]]>") ? new XCData(text) : new XText(text);

    private static string LeadingWhitespace(string text) => text[..(text.Length - text.TrimStart().Length)];

    private static string TrailingWhitespace(string text) => text[text.TrimEnd().Length..];
}
