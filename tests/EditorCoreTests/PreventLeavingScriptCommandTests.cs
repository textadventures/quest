using System.Text;
using QuestViva.Common;
using QuestViva.EditorCore;

namespace QuestViva.EditorCoreTests;

// The "Prevent player leaving" and "Allow player to leave" commands in the script editor's Player
// category (#2330), which set and clear game.pov.notallowedtoexit through Core functions, and
// "Prevent saving" and "Allow saving" beside them (#3026), which set game.cansave.
[TestClass]
public class PreventLeavingScriptCommandTests
{
    private static readonly string[] Functions = ["PreventPlayerLeaving", "AllowPlayerLeaving", "PreventSaving", "AllowSaving"];

    private static async Task<EditorController> LoadController(string templateName)
    {
        var template = EditorController.GetAvailableTemplates().Values.Single(t => t.TemplateName == templateName);
        var bytes = Encoding.UTF8.GetBytes(EditorController.CreateNewGameFile(template.ResourceName, "Test"));

        var controller = new EditorController();
        controller.ClearTree += (_, _) => { };
        controller.BeginTreeUpdate += (_, _) => { };
        controller.EndTreeUpdate += (_, _) => { };
        controller.AddedNode += (_, _) => { };
        Assert.IsTrue(await controller.Initialise(new GameData(bytes, "test.aslx")), $"Initialisation failed for '{templateName}'");
        return controller;
    }

    [TestMethod]
    [DataRow("English", "Player")]
    [DataRow("Deutsch", "Spieler")]
    [DataRow("Español", "Jugador")]
    public async Task EachCommand_IsInThePlayerCategory(string templateName, string category)
    {
        using var controller = await LoadController(templateName);
        var scripts = controller.GetScriptEditorData();

        foreach (var function in Functions)
        {
            Assert.IsTrue(scripts.TryGetValue($"(function){function}", out var data), $"no script command for {function}");
            Assert.AreEqual(category, data.Category, function);
            StringAssert.DoesNotMatch(data.AdderDisplayString!, new System.Text.RegularExpressions.Regex(@"\["),
                $"{function}'s caption isn't translated");
        }
    }

    [TestMethod]
    public async Task EachCommand_CreatesACallWithItsOwnEditor()
    {
        using var controller = await LoadController("English");
        var scripts = controller.GetScriptEditorData();

        foreach (var function in Functions)
        {
            var created = controller.CreateNewEditableScripts(null, null, scripts[$"(function){function}"].CreateString, false);

            Assert.AreEqual(1, created.Count, function);
            var script = created[0];
            Assert.AreEqual($"(function){function}", script.EditorName, $"{function} fell back to the generic call editor");
            Assert.IsTrue(controller.GetEditorDefinition(script).Controls.Any(), function);
        }
    }

    [TestMethod]
    public async Task Prevent_ReadsBackItsMessage()
    {
        using var controller = await LoadController("English");
        var created = controller.CreateNewEditableScripts(null, null, "PreventPlayerLeaving (\"You're tied up.\")", false);

        Assert.AreEqual("\"You're tied up.\"", created[0].GetParameter("0"));
    }
}
