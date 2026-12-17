using QuestViva.Engine.Scripts;

namespace QuestViva.Engine;

// A script error as it was printed ("Error running script: <Message>"), and where it happened,
// when that's known. Kind, Element, Attribute and Filename are as in CheckProblem, so the Editor
// can show the attribute the same way: Attribute is "giveto[\"Shopkeeper\"]" for a script
// dictionary's item. Object is the object the script ran for, when the script comes from a type
// (Element) the object inherits it from. Statement is the first line of the statement that failed.
// CalledFrom is what called that script, nearest first (see RuntimeErrorFrame), when anything did.
public sealed record RuntimeError(
    string Message,
    string? Kind = null,
    string? Element = null,
    string? Attribute = null,
    string? Filename = null,
    string? Object = null,
    string? Statement = null,
    RuntimeErrorFrame[]? CalledFrom = null)
{
    private const string StatementKey = "QuestViva.Statement";
    private const int MaxStatementLength = 100;

    // Enough to get from Core back to the author's own script, without a recursing script listing
    // hundreds of calls.
    internal const int MaxFrames = 5;

    // CalledFrom by its frames, not the array, so two errors with the same callers are equal
    public bool Equals(RuntimeError? other) =>
        other is not null &&
        Message == other.Message && Kind == other.Kind && Element == other.Element &&
        Attribute == other.Attribute && Filename == other.Filename && Object == other.Object &&
        Statement == other.Statement &&
        (CalledFrom ?? []).SequenceEqual(other.CalledFrom ?? []);

    public override int GetHashCode()
    {
        var hash = new HashCode();
        hash.Add(Message);
        hash.Add(Kind);
        hash.Add(Element);
        hash.Add(Attribute);
        hash.Add(Filename);
        hash.Add(Object);
        hash.Add(Statement);
        foreach (var frame in CalledFrom ?? [])
        {
            hash.Add(frame);
        }

        return hash.ToHashCode();
    }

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
            // Even when the script itself can't be found (invoke on a script in a variable), its
            // callers say where it came from.
            var frames = CallersOf(world, c);
            if (frames.Length > 0)
            {
                error = error with { CalledFrom = frames };
            }

            if (Where(world, c) is not { } where)
            {
                return error;
            }

            return error with
            {
                Kind = where.Kind,
                Element = where.Element,
                Attribute = where.Attribute,
                Filename = where.Filename,
                Object = where.Object
            };
        }
        catch (Exception)
        {
            // Saying where is a nicety: never let it get in the way of reporting the error itself.
            return error;
        }
    }

    // The scripts that called c's, nearest first, each at the statement that made the call. One
    // that can't be found (a script the engine made up to run) is left out. So are the library
    // scripts beyond the last of the game's own: the engine runs a command through Core's parser,
    // and those calls only say how every command is run.
    private static RuntimeErrorFrame[] CallersOf(WorldModel world, Context c)
    {
        var frames = new List<RuntimeErrorFrame>();
        var ownCount = 0;
        // Bounded by the script execution depth, as every caller was running when it called. Once
        // there are MaxFrames, the first of the game's own scripts settles what's kept.
        for (var callee = c; callee.Caller is { } caller; callee = caller)
        {
            if (Where(world, caller) is not { } where)
            {
                continue;
            }

            frames.Add(where with { Statement = StatementText(callee.CallerStatement) });
            if (where.Filename == null)
            {
                ownCount = frames.Count;
                if (ownCount >= MaxFrames)
                {
                    break;
                }
            }
        }

        return frames.Take(Math.Min(ownCount, MaxFrames)).ToArray();
    }

    // Where c's script is, as a frame with no statement yet
    private static RuntimeErrorFrame? Where(WorldModel world, Context c)
    {
        if (c.Source is not { } source || Find(world, source) is not { } found)
        {
            return null;
        }

        var (element, attribute) = found;
        var obj = element.ElemType == ElementType.ObjectType &&
                  c.Parameters?.GetValueOrDefault("this") is Element thisElement
            ? thisElement.Name
            : null;
        return new RuntimeErrorFrame(GameChecker.Kind(element), element.Name, attribute,
            GameChecker.LibraryFilename(element), obj);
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

// A script that led to a runtime error by calling the one that failed, or one that called it. Its
// fields are as in RuntimeError; Statement is the one that made the call.
public sealed record RuntimeErrorFrame(
    string? Kind,
    string Element,
    string? Attribute,
    string? Filename,
    string? Object,
    string? Statement = null);
