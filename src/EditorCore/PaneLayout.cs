namespace QuestViva.EditorCore;

// The Interface tab's list of the standard panes, in order, each shown or hidden. It's made from
// the attributes games already had, so a game keeps the panes it had, and SetPaneVisible, which
// changes these same attributes during play, still agrees with the editor:
// - whether a pane is shown: turnoffinventory, turnoffplacesandobjects, turnoffstatus and
//   turnoffcompass hide one, commandpane and customstatuspane show one
// - the order: paneorder, every standard pane separated by semicolons, which Core passes to
//   QuestUI.setPaneOrder. Without one, statusandcompassattop chooses between the two orders the
//   Interface tab used to offer.
// - the map, when mapposition puts it in the panes: it has a place in paneorder too, but no
//   checkbox, since the Map section shows it or moves it above the game. Where it isn't in the
//   panes the list leaves it out, and a new order keeps any place paneorder has for it.
// Core's InitInterface applies them, and AppShell's layout.ts mirrors this for the preview.
public sealed class PaneLayout : IOrderedList
{
    public const string OrderAttribute = "paneorder";
    private const string StatusFirstAttribute = "statusandcompassattop";
    private const string Map = "map";

    private static readonly (string Pane, string Attribute, bool Hides)[] Visibility =
    [
        ("inventory", "turnoffinventory", true),
        ("objects", "turnoffplacesandobjects", true),
        ("status", "turnoffstatus", true),
        ("compass", "turnoffcompass", true),
        ("commands", "commandpane", false),
        ("customstatus", "customstatuspane", false),
    ];

    // The player puts the map first (setMapPosition), then paneorder's panes before it
    private static readonly string[] DefaultOrder = [Map, .. Visibility.Select(v => v.Pane)];

    // statusandcompassattop's order: Core's setPaneOrder("commands;customstatus;status;compass"),
    // with the rest after in their places
    private static readonly string[] StatusFirstOrder = ["commands", "customstatus", "status", "compass", Map, "inventory", "objects"];

    // After the tables above, which static initialisers run in order
    public static PaneLayout Instance { get; } = new();

    // The map is only in the list while it's in the panes (Get)
    public IReadOnlyList<string> Items => DefaultOrder;

    public IReadOnlyList<string> Attributes { get; } =
        [.. Visibility.Select(v => v.Attribute), OrderAttribute, StatusFirstAttribute];

    // Core's InitInterface only calls setMapPosition for a game with a map
    private static bool MapInPanes(IEditorData game) =>
        game.GetAttribute("gridmap") is true && game.GetAttribute("mapposition") is "panes";

    // Every pane and the map in order: those paneorder names first, then any it leaves out in the
    // default order
    private static IReadOnlyList<string> GetOrder(IEditorData game)
    {
        if (game.GetAttribute(OrderAttribute) is string order && order.Trim() != "")
        {
            var listed = order.Split(';').Select(p => p.Trim()).Where(DefaultOrder.Contains);
            return [.. listed.Concat(DefaultOrder).Distinct()];
        }

        return game.GetAttribute(StatusFirstAttribute) is true ? StatusFirstOrder : DefaultOrder;
    }

    private static bool IsShown(IEditorData game, string pane)
    {
        if (pane == Map) return true;
        var (_, attribute, hides) = Visibility.Single(v => v.Pane == pane);
        return (game.GetAttribute(attribute) is true) != hides;
    }

    public IReadOnlyList<OrderedListItem> Get(IEditorData game)
    {
        var mapInPanes = MapInPanes(game);
        var items = GetOrder(game)
            .Where(pane => pane != Map || mapInPanes)
            .Select(pane => new OrderedListItem(pane, IsShown(game, pane), Fixed: pane == Map))
            .ToList();
        return [.. items.Where(i => i.Shown), .. items.Where(i => !i.Shown)];
    }

    public void Set(IEditorData game, IReadOnlyList<OrderedListItem> items)
    {
        var mapInPanes = MapInPanes(game);
        OrderedLists.Check(mapInPanes ? DefaultOrder : [.. DefaultOrder.Where(p => p != Map)], items);
        if (mapInPanes && !items.Single(i => i.Id == Map).Shown)
        {
            throw new ArgumentException("the map can't be hidden from the pane list");
        }

        foreach (var (pane, attribute, hides) in Visibility)
        {
            OrderedLists.SetIfChanged(game, attribute, items.Single(i => i.Id == pane).Shown != hides);
        }

        // Hidden panes keep their places too, for SetPaneVisible to show one in. paneorder takes
        // over from statusandcompassattop, so that's turned off rather than left contradicting it.
        var previous = GetOrder(game).ToList();
        var panes = items.Select(i => i.Id).ToList();
        if (!mapInPanes)
        {
            // A place for the map that paneorder already has is kept for when it's moved into
            // the panes. Otherwise it's left out, so a game with no map has no map in paneorder.
            var mapListed = game.GetAttribute(OrderAttribute) is string listed && listed.Split(';').Any(p => p.Trim() == Map);
            if (mapListed)
            {
                panes.Insert(Math.Min(previous.IndexOf(Map), panes.Count), Map);
            }
            else
            {
                previous.Remove(Map);
            }
        }

        var order = string.Join(";", panes);
        if (order != string.Join(";", previous))
        {
            game.SetAttribute(OrderAttribute, order);
            OrderedLists.SetIfChanged(game, StatusFirstAttribute, false);
        }
    }
}
