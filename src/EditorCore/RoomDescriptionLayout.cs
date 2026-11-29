namespace QuestViva.EditorCore;

// The Room Descriptions tab's list of the lines of the automatic room description, in order, each
// shown or hidden. Core's ShowRoomDescription prints, for each number from 1 to 4, the lines whose
// autodescription_ attribute has that number, so any other number, 0 included, hides a line, and
// lines with the same number come in this list's default order. Setting the list numbers the
// shown lines 1, 2, ... and gives the hidden ones 0.
public sealed class RoomDescriptionLayout : IOrderedList
{
    public static RoomDescriptionLayout Instance { get; } = new();

    private const int Lines = 4;

    public IReadOnlyList<string> Items { get; } = ["youarein", "youcansee", "youcango", "description"];

    public IReadOnlyList<string> Attributes => [.. Items.Select(Attribute)];

    private static string Attribute(string line) => $"autodescription_{line}";

    private static int Number(IEditorData game, string line) =>
        game.GetAttribute(Attribute(line)) is int number and >= 1 and <= Lines ? number : 0;

    public IReadOnlyList<OrderedListItem> Get(IEditorData game)
    {
        var shown = Items.Where(line => Number(game, line) > 0).OrderBy(line => Number(game, line));
        var hidden = Items.Where(line => Number(game, line) == 0);
        return [.. shown.Select(line => new OrderedListItem(line, true)), .. hidden.Select(line => new OrderedListItem(line, false))];
    }

    public void Set(IEditorData game, IReadOnlyList<OrderedListItem> items)
    {
        OrderedLists.Check(this, items);
        var next = 1;
        foreach (var item in items)
        {
            if (item.Shown)
            {
                OrderedLists.SetIfChanged(game, Attribute(item.Id), next++);
            }
            else if (Number(game, item.Id) > 0)
            {
                game.SetAttribute(Attribute(item.Id), 0);
            }
        }
    }
}
