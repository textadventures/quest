using System.Text;
using QuestViva.Common;
using QuestViva.EditorCore;

namespace QuestViva.EditorCoreTests;

// Undo and Redo change the game, so they must raise Dirty like any other edit. Before #3256 only
// UndoLogger.TransactionCommitted raised it, which Undo/Redo never fire, so an Undo made after an
// autosave was never saved and the undone change came back on reopening.
[TestClass]
public class UndoRedoDirtyTests
{
    [TestMethod]
    public async Task UndoAndRedo_AfterSave_RaiseDirty()
    {
        var dirtyCount = 0;
        var controller = await LoadTemplateController("English", () => dirtyCount++);

        controller.CreateNewRoom("aRoom", "game", "A Room");
        Assert.AreEqual(1, dirtyCount, "Creating a room should raise Dirty once");

        var savedWithRoom = controller.Save();
        dirtyCount = 0;

        await controller.Undo();
        Assert.IsFalse(controller.ElementExists("aRoom"));
        Assert.AreEqual(1, dirtyCount, "Undo changes the game, so it should raise Dirty");
        Assert.AreNotEqual(savedWithRoom, controller.Save());

        dirtyCount = 0;
        controller.Redo();
        Assert.IsTrue(controller.ElementExists("aRoom"));
        Assert.AreEqual(1, dirtyCount, "Redo changes the game, so it should raise Dirty");

        controller.Uninitialise();
    }

    private static async Task<EditorController> LoadTemplateController(string templateName, Action onDirty)
    {
        var templates = EditorController.GetAvailableTemplates();
        var template = templates.Values.Single(t => t.TemplateName == templateName);
        var initialFileText = EditorController.CreateNewGameFile(template.ResourceName, "Test");
        var bytes = Encoding.UTF8.GetBytes(initialFileText);

        var controller = new EditorController();
        controller.ClearTree += (_, _) => { };
        controller.BeginTreeUpdate += (_, _) => { };
        controller.EndTreeUpdate += (_, _) => { };
        controller.AddedNode += (_, _) => { };
        controller.RemovedNode += (_, _) => { };
        controller.RenamedNode += (_, _) => { };
        controller.RetitledNode += (_, _) => { };
        controller.ElementsUpdated += (_, _) => { };
        controller.Dirty += (_, _) => onDirty();

        var ok = await controller.Initialise(new GameData(bytes, "test.aslx"));
        Assert.IsTrue(ok, $"Initialisation failed for template '{templateName}'");

        controller.UpdateTree();

        return controller;
    }
}
