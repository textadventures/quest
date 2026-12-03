using QuestViva.Engine;

namespace QuestViva.PlayerCore;

// The script errors a play session has printed, latest last, for a debugger to list. Keeps only
// the last Capacity of them, so a game that fails every turn can't grow it without end; Total
// still counts them all.
public sealed class RecentErrors(int capacity = RecentErrors.DefaultCapacity)
{
    public const int DefaultCapacity = 50;

    private readonly Queue<RuntimeError> _errors = new();

    public int Capacity { get; } = capacity > 0
        ? capacity
        : throw new ArgumentOutOfRangeException(nameof(capacity), "Capacity must be positive");

    public int Total { get; private set; }

    public void Add(RuntimeError error)
    {
        _errors.Enqueue(error);
        Total++;
        while (_errors.Count > Capacity)
        {
            _errors.Dequeue();
        }
    }

    public void Clear()
    {
        _errors.Clear();
        Total = 0;
    }

    public RuntimeError[] ToArray() => _errors.ToArray();
}
