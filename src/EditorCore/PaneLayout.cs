namespace QuestViva.EditorCore;

// The Interface tab's list of the standard panes, in order, each shown or hidden. It's made from
// the attributes games already had, so a game keeps the panes it had, and SetPaneVisible, which
// changes these same attributes during play, still agrees with the editor:
// - whether a pane is shown: turnoffinventory, turnoffplacesandobjects, turnoffstatus and
//   turnoffcompass hide one, commandpane and customstatuspane show one
// - the order: paneorder, every standard pane separated by semicolons, which Core passes to
//   QuestUI.setPaneOrder. Without one, statusandcompassattop chooses between the two orders the
//   Interface tab used to offer.
// Core's InitInterface applies them, and AppShell's layout.ts mirrors this for the preview.
public sealed class PaneLayout : IOrderedList
{
    public const string OrderAttribute = "paneorder";
    private const string StatusFirstAttribute = "statusandcompassattop";

    private static readonly (string Pane, string Attribute, bool Hides)[] Visibility =
    [
        ("inventory", "turnoffinventory", true),
        ("objects", "turnoffplacesandobjects", true),
        ("status", "turnoffstatus", true),
        ("compass", "turnoffcompass", true),
        ("commands", "commandpane", false),
        ("customstatus", "customstatuspane", false),
    ];

    // statusandcompassattop's order: Core's setPaneOrder("commands;customstatus;status;compass"),
    // with the rest after in their places
    private static readonly string[] StatusFirstOrder = ["commands", "customstatus", "status", "compass", "inventory", "objects"];

    // After the tables above, which static initialisers run in order
    public static PaneLayout Instance { get; } = new();

    public IReadOnlyList<string> Items { get; } = [.. Visibility.Select(v => v.Pane)];

    public IReadOnlyList<string> Attributes { get; } =
        [.. Visibility.Select(v => v.Attribute), OrderAttribute, StatusFirstAttribute];

    // Every pane in order: those paneorder names first, then any it leaves out in the default order
    private IReadOnlyList<string> GetOrder(IEditorData game)
    {
        if (game.GetAttribute(OrderAttribute) is string order && order.Trim() != "")
        {
            var listed = order.Split(';').Select(p => p.Trim()).Where(Items.Contains);
            return [.. listed.Concat(Items).Distinct()];
        }

        return game.GetAttribute(StatusFirstAttribute) is true ? StatusFirstOrder : Items;
    }

    private static bool IsShown(IEditorData game, string pane)
    {
        var (_, attribute, hides) = Visibility.Single(v => v.Pane == pane);
        return (game.GetAttribute(attribute) is true) != hides;
    }

    public IReadOnlyList<OrderedListItem> Get(IEditorData game)
    {
        var items = GetOrder(game).Select(pane => new OrderedListItem(pane, IsShown(game, pane))).ToList();
        return [.. items.Where(i => i.Shown), .. items.Where(i => !i.Shown)];
    }

    public void Set(IEditorData game, IReadOnlyList<OrderedListItem> items)
    {
        OrderedLists.Check(this, items);
        foreach (var (pane, attribute, hides) in Visibility)
        {
            OrderedLists.SetIfChanged(game, attribute, items.Single(i => i.Id == pane).Shown != hides);
        }

        // Hidden panes keep their places too, for SetPaneVisible to show one in. paneorder takes
        // over from statusandcompassattop, so that's turned off rather than left contradicting it.
        var order = string.Join(";", items.Select(i => i.Id));
        if (order != string.Join(";", GetOrder(game)))
        {
            game.SetAttribute(OrderAttribute, order);
            OrderedLists.SetIfChanged(game, StatusFirstAttribute, false);
        }
    }
}
