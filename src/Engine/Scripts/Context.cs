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