using QuestViva.Common;
using QuestViva.EditorCore;

namespace QuestViva.EditorCoreTests;

// Editing a list or dictionary that an element inherits from its type first copies it onto the
// element. The copy and the edit happen in one transaction, so one Undo takes back both and the
// element inherits the type's value again (#3257).
[TestClass]
public class InheritedListUndoTests
{
    private const string Game = """
        <asl version="580">
          <include ref="English.aslx" />
          <include ref="Core.aslx" />
          <game name="test" />
          <type name="shoptype">
            <stock type="simplestringlist">apple; pear</stock>
            <prices type="simplestringdictionary">apple = 1; pear = 2</prices>
          </type>
          <object name="shop">
            <inherit name="shoptype" />
          </object>
        </asl>
        """;

    private static async Task<EditorController> Load()
    {
        var controller = new EditorController();
        Assert.IsTrue(await controller.Initialise(new GameData(System.Text.Encoding.UTF8.GetBytes(Game), "test.aslx")));
        return controller;
    }

    private static bool IsInherited(EditorController controller, string attribute)
    {
        var data = (IEditorDataExtendedAttributeInfo)controller.GetEditorData("shop")!;
        return data.GetAttributeData().Single(a => a.AttributeName == attribute).IsInherited;
    }

    private static string[] ListValues(EditorController controller) =>
        ((IEditableList<string>)controller.GetEditorData("shop")!.GetAttribute("stock")!).ItemsList
        .Select(i => i.Value).ToArray();

    private static async Task EditList(EditorController controller, Action<IEditableList<string>> edit)
    {
        var data = controller.GetEditorData("shop")!;
        controller.StartTransaction("edit");
        try
        {
            edit(controller.EnsureLocalList(data, "stock", (IEditableList<string>)data.GetAttribute("stock")!));
        }
        finally
        {
            controller.EndTransaction();
        }

        Assert.IsFalse(IsInherited(controller, "stock"), "the edit should copy the list onto the element");
        await controller.Undo();
    }

    private static async Task EditDictionary(EditorController controller, Action<IEditableDictionary<string>> edit)
    {
        var data = controller.GetEditorData("shop")!;
        controller.StartTransaction("edit");
        try
        {
            edit(controller.EnsureLocalDictionary(data, "prices",
                (IEditableDictionary<string>)data.GetAttribute("prices")!));
        }
        finally
        {
            controller.EndTransaction();
        }

        Assert.IsFalse(IsInherited(controller, "prices"), "the edit should copy the dictionary onto the element");
        await controller.Undo();
    }

    [TestMethod]
    public async Task UndoAdd_InheritsTheListAgain()
    {
        using var controller = await Load();
        await EditList(controller, list => list.Add("plum"));

        Assert.IsTrue(IsInherited(controller, "stock"));
        CollectionAssert.AreEqual(new[] { "apple", "pear" }, ListValues(controller));
        Assert.AreEqual(1, controller.WorldModel.UndoLogger.RedoList().Count(), "the copy and the add are one step");
    }

    [TestMethod]
    public async Task UndoRemove_InheritsTheListAgain()
    {
        using var controller = await Load();
        await EditList(controller, list => list.Remove(list.ItemsList.First().Key));

        Assert.IsTrue(IsInherited(controller, "stock"));
        CollectionAssert.AreEqual(new[] { "apple", "pear" }, ListValues(controller));
    }

    [TestMethod]
    public async Task UndoUpdate_InheritsTheListAgain()
    {
        using var controller = await Load();
        await EditList(controller, list => list.Update(list.ItemsList.First().Key, "plum"));

        Assert.IsTrue(IsInherited(controller, "stock"));
        CollectionAssert.AreEqual(new[] { "apple", "pear" }, ListValues(controller));
    }

    [TestMethod]
    public async Task UndoDictionaryEdits_InheritTheDictionaryAgain()
    {
        using var controller = await Load();

        await EditDictionary(controller, dict => dict.Add("plum", "3"));
        Assert.IsTrue(IsInherited(controller, "prices"), "after undoing Add");

        await EditDictionary(controller, dict => dict.Remove("apple"));
        Assert.IsTrue(IsInherited(controller, "prices"), "after undoing Remove");

        await EditDictionary(controller, dict => dict.Update("apple", "5"));
        Assert.IsTrue(IsInherited(controller, "prices"), "after undoing Update");

        await EditDictionary(controller, dict => dict.Move("pear", 0));
        Assert.IsTrue(IsInherited(controller, "prices"), "after undoing Move");
    }

    [TestMethod]
    public async Task EditOnItsOwn_IsStillItsOwnUndoStep()
    {
        using var controller = await Load();
        var data = controller.GetEditorData("shop")!;
        controller.StartTransaction("copy");
        var local = controller.EnsureLocalList(data, "stock", (IEditableList<string>)data.GetAttribute("stock")!);
        controller.EndTransaction();
        var before = controller.WorldModel.UndoLogger.UndoList().Count();

        local.Add("plum");

        Assert.AreEqual(before + 1, controller.WorldModel.UndoLogger.UndoList().Count());
        CollectionAssert.AreEqual(new[] { "apple", "pear", "plum" }, ListValues(controller));
    }

    [TestMethod]
    public async Task CopyingWithNoTransaction_IsRefused()
    {
        using var controller = await Load();
        var data = controller.GetEditorData("shop")!;

        Assert.ThrowsExactly<InvalidOperationException>(() =>
            controller.EnsureLocalList(data, "stock", (IEditableList<string>)data.GetAttribute("stock")!));
        Assert.IsTrue(IsInherited(controller, "stock"));
    }

    [TestMethod]
    public async Task AFailedEdit_DoesNotLeaveItsTransactionOpen()
    {
        using var controller = await Load();
        var data = controller.GetEditorData("shop")!;
        var list = (IEditableList<string>)data.GetAttribute("stock")!;

        Assert.ThrowsExactly<ArgumentOutOfRangeException>(() => list.Remove("no such key"));

        Assert.IsFalse(controller.WorldModel.UndoLogger.InTransaction);
    }

    [TestMethod]
    public async Task EditingAnItem_FindsItInTheCopy()
    {
        using var controller = await Load();
        // Edits to the type's own list give its items keys the copy's won't have
        var typeList = (IEditableList<string>)controller.GetEditorData("shoptype")!.GetAttribute("stock")!;
        typeList.Remove(typeList.ItemsList.First().Key);
        typeList.Add("plum");

        var data = controller.GetEditorData("shop")!;
        var inherited = (IEditableList<string>)data.GetAttribute("stock")!;
        CollectionAssert.AreEqual(new[] { "pear", "plum" }, inherited.ItemsList.Select(i => i.Value).ToArray());
        var pear = inherited.ItemsList.First().Key;

        controller.StartTransaction("remove");
        var (local, localKey) = controller.EnsureLocalList(data, "stock", inherited, pear);
        local.Remove(localKey);
        controller.EndTransaction();

        CollectionAssert.AreEqual(new[] { "plum" }, ListValues(controller));
    }
}
