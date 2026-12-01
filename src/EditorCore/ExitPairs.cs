using QuestViva.Engine;

namespace QuestViva.EditorCore;

// Exits are one way, and a game stores each direction as an exit of its own. But an author
// thinks of "the door between the hall and the kitchen" as one thing, and the map can only draw
// it in one place if both exits agree on how long it is and where it starts. So the editor
// treats an exit and its return exit (the exit back from where it leads, the opposite way) as a
// pair where that helps: creating one can create the other, deleting one can delete both, and
// changing one's length or offset on the map changes the other's to match.
//
// Nothing in the game file links them: a pair is only ever found by its shape (FindReturnExit).
internal static class ExitPairs
{
    private static readonly Dictionary<string, string> Opposites = new()
    {
        ["north"] = "south", ["south"] = "north",
        ["east"] = "west", ["west"] = "east",
        ["northeast"] = "southwest", ["southwest"] = "northeast",
        ["northwest"] = "southeast", ["southeast"] = "northwest",
        ["up"] = "down", ["down"] = "up",
        ["in"] = "out", ["out"] = "in",
    };

    // The map attributes a pair has to agree on. An offset moves where an exit's line starts, and
    // the return exit has to start from the other end of the same line, so it's the negative.
    private static readonly Dictionary<string, bool> KeptInStep = new()
    {
        ["grid_length"] = false,
        ["grid_offset_x"] = true,
        ["grid_offset_y"] = true,
    };

    /// <summary>
    /// The exit back: from where this exit leads, to where it's from, the opposite way, and not
    /// one you can only look through. Null if there isn't exactly one.
    /// </summary>
    public static Element? FindReturnExit(WorldModel worldModel, Element exit)
    {
        if (exit.Type != ObjectType.Exit || exit.Fields.Get("lookonly") is true ||
            exit.Parent == null || exit.Fields.Get("to") is not Element to ||
            MapDataBuilder.DirectionOf(worldModel, exit) is not { } direction)
        {
            return null;
        }

        var opposite = Opposites[direction];
        var matches = worldModel.Elements.Objects
            .Where(e => e.Type == ObjectType.Exit && e != exit && e.Parent == to &&
                        e.Fields.Get("to") == exit.Parent && e.Fields.Get("lookonly") is not true &&
                        MapDataBuilder.DirectionOf(worldModel, e) == opposite)
            .Take(2)
            .ToList();
        return matches.Count == 1 ? matches[0] : null;
    }

    /// <summary>Whether changing this attribute of an exit is one its return exit keeps in step with.</summary>
    public static bool IsKeptInStep(string attribute) => KeptInStep.ContainsKey(attribute);

    /// <summary>
    /// What the return exit's attribute should be once this exit's has changed from oldValue to
    /// newValue: only if it matched before (so a pair the author made different on purpose is
    /// left alone), and only if it would change. Null to leave it.
    /// </summary>
    public static double? ReturnValue(string attribute, double oldValue, double newValue, double returnValue)
    {
        if (!KeptInStep.TryGetValue(attribute, out var negated))
        {
            return null;
        }

        var sign = negated ? -1 : 1;
        if (Math.Abs(returnValue - sign * oldValue) > 1e-9 || Math.Abs(oldValue - newValue) < 1e-9)
        {
            return null;
        }

        return sign * newValue;
    }

    /// <summary>What each kept-in-step attribute of an exit should be to match its return exit's value.</summary>
    public static IEnumerable<(string Attribute, double Value)> MatchingValues(Element returnExit) =>
        KeptInStep.Select(kv => (kv.Key, (kv.Value ? -1 : 1) * (Number(returnExit.Fields.Get(kv.Key)) ?? 0)));

    public static double? Number(object? value) => value switch
    {
        int i => i,
        double d => d,
        _ => null
    };
}
