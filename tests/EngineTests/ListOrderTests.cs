using Moq;
using QuestViva.Common;
using QuestViva.Engine;
using Shouldly;

namespace QuestViva.EngineTests;

// Issue #3415: game.objectlistorder chooses the order of the Inventory and Places and Objects
// panes, the INVENTORY command and the objects listed in a room (SortListedObjects and
// SortListedObjectTree in CoreScopes). Each level is sorted on its own, so a container's
// contents stay straight after it.
[TestClass]
public class ListOrderTests
{
    private static readonly string[] Held = ["zebra", "satchel", "quill", "inkpot", "mango", "key", "apple", "rock"];
    private static readonly string[] InRoom = ["vase", "rock", "apple", "table", "coin"];

    private WorldModel _worldModel = null!;
    private List<string> _inventoryPane = [];
    private List<string> _objectsPane = [];

    [TestInitialize]
    public async Task Init()
    {
        var gameData = new GameData(File.ReadAllBytes("listordertest.aslx"), "listordertest.aslx");
        _worldModel = Helpers.CreateWorldModel(gameData);
        _worldModel.LogError += ex => throw ex;
        _worldModel.UpdateList += (listType, items) =>
        {
            var ids = items.Select(i => i.ElementId ?? "").ToList();
            if (listType == ListType.InventoryList)
            {
                _inventoryPane = ids.Where(Held.Contains).ToList();
            }
            else if (listType == ListType.ObjectsList)
            {
                _objectsPane = ids.Where(InRoom.Contains).ToList();
            }
        };

        var player = new Mock<IPlayer>();
        (await _worldModel.Initialise(player.Object)).ShouldBeTrue();
        await _worldModel.Begin();
    }

    private async Task AssertTextOrder(string function, params string[] names)
    {
        for (var i = 0; i < names.Length - 1; i++)
        {
            var expr = $"Instr({function}(), \"{names[i]}\") < Instr({function}(), \"{names[i + 1]}\")";
            (await _worldModel.AssertAsync($"Instr({function}(), \"{names[i]}\") > 0")).ShouldBeTrue(names[i]);
            (await _worldModel.AssertAsync(expr)).ShouldBeTrue(expr);
        }
    }

    [TestMethod]
    public async Task DefaultIsTheOrderTheyArrived()
    {
        _inventoryPane.ShouldBe(["zebra", "satchel", "quill", "inkpot", "mango", "key"]);
        _objectsPane.ShouldBe(["vase", "rock", "apple", "table", "coin"]);
        await AssertTextOrder("InvList", "zebra", "satchel", "quill", "inkpot", "mango", "key");
        await AssertTextOrder("RoomList", "vase", "rock", "apple");

        // An object the player picks up goes to the end
        await _worldModel.SendCommand("take apple");
        _inventoryPane.ShouldBe(["zebra", "satchel", "quill", "inkpot", "mango", "key", "apple"]);
    }

    [TestMethod]
    public async Task Alphabetical()
    {
        await _worldModel.SendCommand("setorder alphabetical");
        _inventoryPane.ShouldBe(["key", "mango", "satchel", "inkpot", "quill", "zebra"]);
        _objectsPane.ShouldBe(["apple", "rock", "table", "coin", "vase"]);
        await AssertTextOrder("InvList", "key", "mango", "satchel", "inkpot", "quill", "zebra");
        await AssertTextOrder("RoomList", "apple", "rock", "vase");

        // A scope that holds an object twice lists it once
        (await _worldModel.AssertAsync(
            "ListCount(SortListedObjectTree(ListCombine(ScopeInventory(), ScopeInventory()))) = ListCount(ScopeInventory())"))
            .ShouldBeTrue();
        (await _worldModel.AssertAsync(
            "ListCount(SortListedObjects(ListCombine(GetDirectChildren(player), GetDirectChildren(player)))) = ListCount(GetDirectChildren(player))"))
            .ShouldBeTrue();
    }

    [TestMethod]
    public async Task CustomPutsNumberedObjectsFirst()
    {
        await _worldModel.SendCommand("setorder custom");
        _inventoryPane.ShouldBe(["mango", "zebra", "satchel", "inkpot", "quill", "key"]);
        _objectsPane.ShouldBe(["rock", "vase", "apple", "table", "coin"]);
        await AssertTextOrder("InvList", "mango", "zebra", "satchel", "inkpot", "quill", "key");
        await AssertTextOrder("RoomList", "rock", "vase", "apple");

        // A picked-up object without a number goes after the numbered ones and those that
        // arrived before it
        await _worldModel.SendCommand("take apple");
        _inventoryPane.ShouldBe(["mango", "zebra", "satchel", "inkpot", "quill", "key", "apple"]);
        await _worldModel.SendCommand("take rock");
        _inventoryPane.ShouldBe(["mango", "rock", "zebra", "satchel", "inkpot", "quill", "key", "apple"]);
    }
}
