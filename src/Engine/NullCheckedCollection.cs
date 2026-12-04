using QuestViva.Engine.Scripts;

namespace QuestViva.Engine;

// Object lists, object dictionaries and script dictionaries can't hold a null: the save format
// has no way to write one (an object list is saved as a "; "-joined string of names), and nothing
// that reads them expects one. So a script that adds a null is stopped there, with an error that
// says why, rather than when the game is next saved.
internal static class NullCheckedCollection<T>
{
    private static readonly string? ListName = typeof(T) == typeof(Element) ? "an object list" : null;

    private static readonly string? DictionaryName =
        typeof(T) == typeof(Element) ? "an object dictionary"
        : typeof(T) == typeof(IScript) ? "a script dictionary"
        : null;

    public static void CheckListItem(object? item)
    {
        if (item == null && ListName != null)
        {
            throw new Exception($"Cannot add null to {ListName}");
        }
    }

    public static void CheckDictionaryValue(object key, object? value)
    {
        if (value == null && DictionaryName != null)
        {
            throw new Exception($"Cannot add null to {DictionaryName} (key '{key}')");
        }
    }
}
