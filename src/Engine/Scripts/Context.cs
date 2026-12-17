using System.Collections;
using System.Diagnostics.CodeAnalysis;

namespace QuestViva.Engine.Scripts;

public class NoReturnValue
{
}

public class Context
{
    public Context()
    {
        ReturnValue = new NoReturnValue();
    }

    public Parameters? Parameters { get; set; }
    public object? ReturnValue { get; set; }
    public bool IsReturned { get; set; }

    // The script attribute this context was first created to run, such as an object's verb or a
    // function's script, for saying where a runtime error happened. A callback ('on ready', or the
    // script after a wait, get input, ask or show menu) runs later with the same context, so its
    // errors are put down to the script it's in.
    internal IScript? Source { get; set; }

    // The context whose script called this one's (with 'do', a function call, a delegate and so
    // on), for saying what led to a runtime error. Null for a script the engine ran itself, such as
    // a command's.
    internal Context? Caller { get; set; }

    // The caller's statement that made the call, noted then: the caller has moved on by the time a
    // callback here fails.
    internal IScript? CallerStatement { get; set; }

    // The statement this context's script is running, in the innermost block: MultiScript sets it
    // before each statement, and puts the block's own statement back once the block is done.
    internal IScript? CurrentStatement { get; set; }

    // How many runs of this context's script are under way, so a script the engine starts from a
    // finished script's flow (a deferred FinishTurn after a wait) isn't put down to it.
    internal int Running { get; set; }
}

[SuppressMessage("Microsoft.Usage", "CA2237:MarkISerializableTypesWithSerializable")]
public class Parameters : Dictionary<string, object?>
{
    public Parameters()
    {
    }

    public Parameters(string key, object? value)
    {
        Add(key, value);
    }

    public Parameters(IDictionary parameters)
    {
        foreach (var key in parameters.Keys)
        {
            if (key is string)
            {
                Add((string) key, parameters[key]);
            }
        }
    }
}