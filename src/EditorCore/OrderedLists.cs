namespace QuestViva.EditorCore;

// An item in an "orderedlist" control: its ID, whether it's shown, and whether it's always shown,
// with no checkbox to hide it (the map, among the panes)
public record OrderedListItem(string Id, bool Shown, bool Fixed = false);

// What an "orderedlist" control (OrderedList.svelte) edits: some things in an order, each shown or
// hidden, kept in whatever attributes the game already uses for them. The control names one by its
// <source>.
public interface IOrderedList
{
    // Every item, in its default order
    IReadOnlyList<string> Items { get; }

    // Every attribute the list is made from, for the editor to send a running Preview
    IReadOnlyList<string> Attributes { get; }

    // The items in order, the shown ones first
    IReadOnlyList<OrderedListItem> Get(IEditorData data);

    // Keeps a new order. The caller makes it one undo step.
    void Set(IEditorData data, IReadOnlyList<OrderedListItem> items);
}

public static class OrderedLists
{
    public static IOrderedList? Get(string? source) => source switch
    {
        "panes" => PaneLayout.Instance,
        "roomdescription" => RoomDescriptionLayout.Instance,
        _ => null
    };

    // The items a Set is given, checked: every one of the list's items exactly once
    internal static void Check(IOrderedList list, IReadOnlyList<OrderedListItem> items) => Check(list.Items, items);

    // ... or every one of these
    internal static void Check(IReadOnlyList<string> expected, IReadOnlyList<OrderedListItem> items)
    {
        var ids = items.Select(i => i.Id).ToList();
        if (ids.Count != expected.Count || ids.Distinct().Count() != ids.Count || ids.Except(expected).Any())
        {
            throw new ArgumentException($"expected each of {string.Join(", ", expected)} once, not {string.Join(", ", ids)}");
        }
    }

    // Sets an attribute only if it's changing, so a game doesn't get its own copy of every value
    // the editor shows, just the ones the author changed
    internal static void SetIfChanged(IEditorData data, string attribute, object value)
    {
        if (!Equals(data.GetAttribute(attribute), value))
        {
            data.SetAttribute(attribute, value);
        }
    }
}
