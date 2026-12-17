using QuestViva.Common;

namespace QuestViva.Engine;

public sealed class Walkthroughs : IWalkthroughs
{
    private readonly Dictionary<string, IWalkthrough> _walkthroughs = [];

    public Walkthroughs(WorldModel worldModel)
    {
        foreach (var walkthroughElement in worldModel.Elements.GetElements(ElementType.Walkthrough))
        {
            _walkthroughs.Add(walkthroughElement.Name, new Walkthrough(walkthroughElement, this));
        }
    }

    IDictionary<string, IWalkthrough> IWalkthroughs.Walkthroughs => _walkthroughs;
}

public class Walkthrough : IWalkthrough
{
    private readonly Element _element;
    private readonly IWalkthroughs _walkthroughs;

    public Walkthrough(Element element, Walkthroughs walkthroughs)
    {
        _element = element;
        _walkthroughs = walkthroughs;
    }

    public string[] Steps
    {
        get
        {
            if (_element.Parent == null)
            {
                return ThisSteps();
            }

            var result = new List<string>();
            result.AddRange(_walkthroughs.Walkthroughs[_element.Parent.Name].Steps);
            result.AddRange(ThisSteps());
            return result.ToArray();
        }
    }

    public int? Seed => GetSeed(_element);

    // A sub-walkthrough runs its parent's steps first, so it uses its parent's seed unless it has
    // one of its own.
    internal static int? GetSeed(Element element)
    {
        for (var e = element; e != null; e = e.Parent)
        {
            if (e.Fields.Get(SeedAttribute) is int seed)
            {
                return seed;
            }
        }

        return null;
    }

    internal const string SeedAttribute = "seed";

    // The output of the walkthrough's last accepted run (IWalkthrough.Output), as a stringlist.
    public const string OutputAttribute = "recordedoutput";

    public string[] OwnSteps => ThisSteps();

    // A <recordedoutput> element for these entries, as the editor saves it, for a tool that writes
    // it into a game file's text itself (`qv walkthrough --accept`). indent is the element's own
    // indent, and newline the file's line ending, which the entries' line breaks get too.
    public static string RecordedOutputXml(IEnumerable<string> entries, string indent, string newline)
    {
        var result = new System.Text.StringBuilder();
        result.Append('<').Append(OutputAttribute).Append(" type=\"stringlist\">");
        foreach (var entry in entries)
        {
            var text = GameLoader.GameXmlWriter.ReplaceInvalidChars(entry.Replace("\r\n", "\n"));
            text = GameLoader.GameXmlWriter.UseCDATA(text) && !text.Contains("]]>")
                ? "<![CDATA[" + text + "]]>"
                : System.Security.SecurityElement.Escape(text).Replace("&apos;", "'").Replace("&quot;", "\"");
            result.Append(newline).Append(indent).Append(GameLoader.GameXmlWriter.IndentChars)
                .Append("<value>").Append(text.Replace("\n", newline)).Append("</value>");
        }

        result.Append(newline).Append(indent).Append("</").Append(OutputAttribute).Append('>');
        return result.ToString();
    }

    public string[] Output => _element.Fields.Get(OutputAttribute) is IEnumerable<string?> output
        ? output.Select(entry => entry ?? "").ToArray()
        : [];

    // Steps that aren't a list are an error, not an empty walkthrough: a <steps> element with no
    // type attribute in a game whose libraries don't imply one (a gamebook saved before
    // GamebookCore.aslx implied simplestringlist) loads as one string, and reading that as no
    // steps would let a walkthrough that tests nothing pass.
    private string[] ThisSteps()
    {
        return _element.Fields.Get(FieldDefinitions.Steps.Property) switch
        {
            null => [],
            IEnumerable<string> steps => steps.ToArray(),
            var other => throw new InvalidOperationException(
                $"Walkthrough '{_element.Name}' has steps that aren't a list ({TypeName(other)}). " +
                "Give its <steps> element type=\"simplestringlist\", with one step on each line.")
        };
    }

    private static string TypeName(object value) => value is string ? "a string" : value.GetType().Name;
}