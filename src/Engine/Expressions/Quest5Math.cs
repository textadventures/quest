namespace QuestViva.Engine.Expressions;

// Quest 5 (FLEE) imported System.Math and resolved its members before the game's variables,
// objects and functions, case-insensitively: "e" read as Math.E and "Max(1, 2)" called Math.Max
// even when the game had its own. Old games may rely on that, so the members .NET Framework's Math
// had keep that precedence. The members Math has gained since (Tau, Clamp, Cbrt, Log2 and so on)
// were free names in Quest 5, so a game's own variable, object or function with that name wins
// over them (#3219, #3220).
internal static class Quest5Math
{
    private static readonly HashSet<string> Constants =
        new(StringComparer.InvariantCultureIgnoreCase) { "E", "PI" };

    private static readonly HashSet<string> Methods = new(StringComparer.InvariantCultureIgnoreCase)
    {
        "Abs", "Acos", "Asin", "Atan", "Atan2", "BigMul", "Ceiling", "Cos", "Cosh", "DivRem", "Exp",
        "Floor", "IEEERemainder", "Log", "Log10", "Max", "Min", "Pow", "Round", "Sign", "Sin", "Sinh",
        "Sqrt", "Tan", "Tanh", "Truncate"
    };

    private static readonly HashSet<string> AllMethods = new(
        typeof(Math).GetMethods().Select(m => m.Name), StringComparer.InvariantCultureIgnoreCase);

    // Whether name is a Math constant that wins over a variable or object of the same name
    public static bool IsQuest5Constant(string name) => Constants.Contains(name);

    // Whether name is a Math method that Quest 5 didn't have, which an expression calls only when
    // the game has no function of that name
    public static bool IsNewMethod(string name) => AllMethods.Contains(name) && !Methods.Contains(name);
}
