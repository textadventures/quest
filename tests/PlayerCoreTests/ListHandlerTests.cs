using QuestViva.Common;
using QuestViva.PlayerCore;

namespace QuestViva.PlayerCoreTests;

[TestClass]
public class ListHandlerTests
{
    private readonly List<(string Function, object?[]? Args)> _sent = [];

    private ListHandler NewHandler() => new((function, args) => _sent.Add((function, args)));

    private static List<ListData> Items(params string[] names) =>
        names.Select(n => new ListData(n, ["Look at", "Drop"], n, n)).ToList();

    // #3388: an object pane's list goes to the UI with its pane's ID, only when it changes
    [TestMethod]
    public void PaneListIsSentWithItsIdOnlyWhenItChanges()
    {
        var handler = NewHandler();

        handler.UpdatePaneList("holdall", Items("comb"));
        handler.UpdatePaneList("holdall", Items("comb"));
        handler.UpdatePaneList("satchel", Items("comb"));
        handler.UpdatePaneList("holdall", Items("comb", "lamp"));

        CollectionAssert.AreEqual(
            new[] { "updatePaneList holdall", "updatePaneList satchel", "updatePaneList holdall" },
            _sent.Select(s => $"{s.Function} {s.Args![0]}").ToArray());
        Assert.HasCount(2, (Dictionary<string, string>) _sent[^1].Args![1]!);
    }

    // A UI swapped in afresh gets every pane's list again
    [TestMethod]
    public void ResetSendsPaneListsAgain()
    {
        var handler = NewHandler();
        handler.UpdatePaneList("holdall", Items("comb"));
        handler.Reset();
        handler.UpdatePaneList("holdall", Items("comb"));

        Assert.HasCount(2, _sent);
    }
}
