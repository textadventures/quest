using System.Text;
using QuestViva.Common;
using QuestViva.EditorCore;

namespace QuestViva.EditorCoreTests;

// A script command's <onlydisplayif> is evaluated against a brand-new game every time the Add
// script list is built. If it reads a game attribute that the game type gives no default, the
// expression throws. IsVisible then hides the command, so the command silently never shows, and
// before it did that the whole Add script list failed to build. The game's feature_* flags each
// need a false default in CoreTypes.aslx for this.
[TestClass]
public class ScriptCommandVisibilityTests
{
    [TestMethod]
    [DataRow("English.template")]
    [DataRow("Gamebook.template")]
    public async Task EveryScriptCommandVisibilityCheckWorksOnANewGame(string templateFile)
    {
        var controller = await LoadTemplateController(templateFile);
        try
        {
            foreach (var (name, data) in controller.GetScriptEditorData())
            {
                try
                {
                    await data.EvaluateVisibility();
                }
                catch (Exception ex)
                {
                    Assert.Fail($"Checking whether to show script command '{name}' threw: {ex.Message}");
                }
            }
        }
        finally
        {
            controller.Uninitialise();
        }
    }

    [TestMethod]
    public async Task ACommandWhoseVisibilityCheckFailsIsHidden()
    {
        var controller = await LoadTemplateController("English.template");
        try
        {
            // Not a boolean, so the check can't be evaluated.
            controller.GetEditorData("game")!.SetAttribute("feature_beforecommand", "not a boolean");
            var stopCommand = controller.GetScriptEditorData()["(function)StopCommand"];
            await Assert.ThrowsAsync<Exception>(stopCommand.EvaluateVisibility, "Expected a non-boolean feature_beforecommand to make the check throw");
            Assert.IsFalse(await stopCommand.IsVisible());
        }
        finally
        {
            controller.Uninitialise();
        }
    }

    private static async Task<EditorController> LoadTemplateController(string templateFile)
    {
        var templates = EditorController.GetAvailableTemplates();
        var template = templates.Values.Single(t => t.ResourceName.EndsWith(".Templates." + templateFile));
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
        controller.Dirty += (_, _) => { };

        var ok = await controller.Initialise(new GameData(bytes, "test.aslx"));
        Assert.IsTrue(ok, $"Initialisation failed for template '{templateFile}'");
        return controller;
    }
}
