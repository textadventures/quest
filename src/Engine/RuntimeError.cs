using QuestViva.Engine.Scripts;

namespace QuestViva.Engine;

// A script error as it was printed ("Error running script: <Message>"), and where it happened,
// when that's known. Kind, Element, Attribute and Filename are as in CheckProblem, so the Editor
// can show the attribute the same way: Attribute is "giveto[\"Shopkeeper\"]" for a script
// dictionary's item. Object is the object the script ran for, when the script comes from a type
// (Element) the object inherits it from. Statement is the first line of the statement that failed.
public sealed record RuntimeError(
    string Message,
    string? Kind = null,
    string? Element = null,
    string? Attribute = null,
    string? Filename = null,
    string? Object = null,
    string? Statement = null)
{
    private const string StatementKey = "QuestViva.Statement";
    private const int MaxStatementLength = 100;

    // Remembers the statement ex came out of, unless a statement inside it already has.
    internal static void NoteStatement(Exception ex, IScript statement)
    {
        try
        {
            if (!ex.Data.Contains(StatementKey))
            {
                ex.Data[StatementKey] = statement;
            }
        }
        catch (NotSupportedException)
        {
            // Data can be read-only for some exception types; the location just goes without it.
        }
    }

    internal static RuntimeError Locate(WorldModel world, Exception ex, Context c)
    {
        var error = new RuntimeError(ex.Message);
        try
        {
            error = error with { Statement = StatementText(ex.Data[StatementKey] as IScript) };
            if (c.Source is not { } source || Find(world, source) is not { } found)
            {
                return error;
            }

            var (element, attribute) = found;

            var obj = element.ElemType == ElementType.ObjectType &&
                      c.Parameters?.GetValueOrDefault("this") is Element thisElement
                ? thisElement.Name
                : null;
            return error with
            {
                Kind = GameChecker.Kind(element),
                Element = element.Name,
                Attribute = attribute,
                Filename = GameChecker.LibraryFilename(element),
                Object = obj
            };
        }
        catch (Exception)
        {
            // Saying where is a nicety: never let it get in the way of reporting the error itself.
            return error;
        }
    }

    // The element and attribute that hold script: its owner's, or failing that (an item in a
    // script dictionary has no owner of its own) any element's.
    private static (Element Element, string Attribute)? Find(WorldModel world, IScript script)
    {
        if (script.Owner is { } owner && FindIn(owner, script) is { } ownAttribute)
        {
            return (owner, ownAttribute);
        }

        foreach (var element in world.Elements.GetElements())
        {
            if (FindIn(element, script) is { } attribute)
            {
                return (element, attribute);
            }
        }

        return null;
    }

    private static string? FindIn(Element element, IScript script)
    {
        foreach (var attribute in element.Fields.FieldNames)
        {
            switch (element.Fields.Get(attribute))
            {
                case IScript value when ReferenceEquals(value, script):
                    return attribute;
                case QuestDictionary<IScript> dictionary:
                    foreach (var (key, value) in dictionary)
                    {
                        if (ReferenceEquals(value, script))
                        {
                            return $"{attribute}[\"{key}\"]";
                        }
                    }

                    break;
            }
        }

        return null;
    }

    private static string? StatementText(IScript? statement)
    {
        var line = statement?.Line?.Trim();
        if (string.IsNullOrEmpty(line))
        {
            return null;
        }

        var newline = line.IndexOfAny(['\r', '\n']);
        if (newline >= 0)
        {
            line = line[..newline].TrimEnd();
        }

        return line.Length > MaxStatementLength ? line[..MaxStatementLength] + "…" : line;
    }
}
