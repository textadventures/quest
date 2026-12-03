using QuestViva.Engine;

namespace QuestViva.PlayerCore;

// The errors a play session has reported, latest last, for a debugger to list. Keeps only the last
// Capacity of them, so a game that fails every turn can't grow it without end; Total still counts
// them all.
//
// An error reaches a player in up to two steps: IGame.LogError for every error, including those
// from handling a command or ending a turn, then for a script error WorldModel.RuntimeErrorPrinted
// with where it happened. Add the first and Locate the second, and a script error is listed once,
// with its location.
public sealed class RecentErrors(int capacity = RecentErrors.DefaultCapacity)
{
    public const int DefaultCapacity = 50;

    private readonly LinkedList<Entry> _errors = new();

    public int Capacity { get; } = capacity > 0
        ? capacity
        : throw new ArgumentOutOfRangeException(nameof(capacity), "Capacity must be positive");

    public int Total { get; private set; }

    // An error as logged, which may yet be located.
    public void Add(RuntimeError error) => Append(new Entry(error, AwaitingLocation: true));

    // Where a logged error happened: replaces the latest error still waiting for its location, when
    // it has the same message; otherwise it's a new error. Either way, the errors before it are
    // left as they were logged.
    public void Locate(RuntimeError error)
    {
        LinkedListNode<Entry>? match = null;
        for (var node = _errors.Last; node != null; node = node.Previous)
        {
            if (node.Value.AwaitingLocation && node.Value.Error.Message == error.Message)
            {
                match = node;
                break;
            }
        }

        for (var node = _errors.First; node != null; node = node.Next)
        {
            node.Value = node.Value with { AwaitingLocation = false };
        }

        if (match != null)
        {
            match.Value = new Entry(error, AwaitingLocation: false);
        }
        else
        {
            Append(new Entry(error, AwaitingLocation: false));
        }
    }

    public void Clear()
    {
        _errors.Clear();
        Total = 0;
    }

    public RuntimeError[] ToArray() => _errors.Select(e => e.Error).ToArray();

    private void Append(Entry entry)
    {
        _errors.AddLast(entry);
        Total++;
        while (_errors.Count > Capacity)
        {
            _errors.RemoveFirst();
        }
    }

    private sealed record Entry(RuntimeError Error, bool AwaitingLocation);
}
