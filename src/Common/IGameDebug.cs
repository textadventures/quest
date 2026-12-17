namespace QuestViva.Common;

public class ObjectsUpdatedEventArgs : EventArgs
{
    public string? Added { get; set; }
    public string? Removed { get; set; }
}

public interface IGameDebug
{
    bool DebugEnabled { get; }
    List<string> DebuggerObjectTypes { get; }
    IWalkthroughs Walkthroughs { get; }
    event EventHandler<ObjectsUpdatedEventArgs>? ObjectsUpdated;
    List<string> GetObjects(string type);
    DebugData GetDebugData(string tab, string obj);
    Task<bool> AssertAsync(string expression);

    // Debugger attribute override — runs `{element}.{attribute} = {valueExpression}`
    // through the game's own script engine, so it gets the same type coercion
    // (quoted strings, numbers, booleans, bare-identifier object references)
    // as a script the game itself could run. Returns null on success, or an
    // error message (bad syntax, unknown element, ...) on failure.
    Task<string?> SetAttributeAsync(string element, string attribute, string valueExpression);

    // For the walkthrough runner, which runs the player's timer ticks itself between steps: like
    // Tick, but returns as soon as the timer scripts finish or stop at a prompt, the way
    // SendCommand does for a command - Tick itself doesn't return until a blocking prompt in a
    // timer script is answered, which the runner can only do once this returns.
    Task TickUntilSuspended(int elapsedTime);
}

public class DebugDataItem
{
    public DebugDataItem(string value)
        : this(value, false)
    {
    }

    public DebugDataItem(string value, bool isInherited)
        : this(value, isInherited, null)
    {
    }

    public DebugDataItem(string value, bool isInherited, string? source)
    {
        Value = value;
        IsInherited = isInherited;
        Source = source;
    }

    public string Value { get; private set; }

    // A version of Value pre-formatted as valid script syntax (quoted string,
    // lowercase true/false, bare object name, ...) rather than a
    // human-readable label — what the WasmPlayer debugger's attribute
    // override pre-fills its input with, so most edits are a direct Apply
    // instead of the user having to hand-quote/rewrite Value themselves. Null
    // for callers that don't populate it (e.g. Legacy's V4Game), in which
    // case Value is the only thing available to pre-fill with.
    public string? EditValue { get; set; }

    // Whether the WasmPlayer debugger should offer an override control for
    // this attribute at all — false for value kinds with no simple literal
    // syntax to write back (lists, dictionaries, scripts, ...), where an
    // override textbox would just be a dead end. True by default so callers
    // that don't populate it (e.g. Legacy's V4Game) keep the old behaviour.
    public bool CanOverride { get; set; } = true;

    public bool IsInherited { get; set; }

    public string? Source { get; set; }

    public bool IsDefaultType { get; set; }
}

public class DebugData
{
    public static readonly DebugData Empty = new();

    public Dictionary<string, DebugDataItem> Data { get; set; } = [];
}

public interface IWalkthroughs
{
    IDictionary<string, IWalkthrough> Walkthroughs { get; }
}

public interface IWalkthrough
{
    string[] Steps { get; }

    /// <summary>
    /// The random seed the walkthrough's author chose for it, so it plays the game with the same random
    /// numbers a player had (for a bug report, say), or null to use the runner's own default.
    /// </summary>
    int? Seed => null;

    /// <summary>
    /// The walkthrough's own steps, without its parent's, which Steps plays first.
    /// </summary>
    string[] OwnSteps => Steps;

    /// <summary>
    /// The output of the walkthrough's own steps from the run its author last accepted, one entry for
    /// each step: the step's line, then the game's text on the lines after it (see PlayerCore's
    /// WalkthroughOutput). Empty when none has been accepted.
    /// </summary>
    string[] Output => [];
}