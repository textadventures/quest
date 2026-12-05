using System.Text;
using QuestViva.Common;
using QuestViva.EditorCore;

namespace QuestViva.EditorCoreTests;

// The script editor's "Make room dark" and "Make room light" commands summarise the room they
// change (#3244). SetDark and SetLight take one parameter, so their display text uses #0.
[TestClass]
public class DarknessScriptCommandTests
{
    private static async Task<EditorController> LoadController()
    {
        var template = EditorController.GetAvailableTemplates().Values.Single(t => t.TemplateName == "English");
        var bytes = Encoding.UTF8.GetBytes(EditorController.CreateNewGameFile(template.ResourceName, "Test"));

        var controller = new EditorController();
        controller.ClearTree += (_, _) => { };
        controller.BeginTreeUpdate += (_, _) => { };
        controller.EndTreeUpdate += (_, _) => { };
        controller.AddedNode += (_, _) => { };
        Assert.IsTrue(await controller.Initialise(new GameData(bytes, "test.aslx")), "Initialisation failed");
        return controller;
    }

    [TestMethod]
    [DataRow("SetDark (cellar)", "Make room (cellar) dark")]
    [DataRow("SetLight (cellar)", "Make room (cellar) light")]
    public async Task Summary_ShowsTheRoom(string code, string expected)
    {
        using var controller = await LoadController();
        var created = controller.CreateNewEditableScripts(null, null, code, false);

        Assert.AreEqual(1, created.Count);
        Assert.AreEqual(expected, created[0].DisplayString());
    }
}
