using QuestViva.Common;
using QuestViva.EditorCore;

namespace QuestViva.EditorCoreTests;

// CodeOf gives the code of some of a script's lines, as Code view shows them, for Copy for forum
// on a selection (#3486)
[TestClass]
public class ScriptsCodeOfTests
{
    private const string Game = """
        <asl version="580">
          <include ref="English.aslx" />
          <include ref="Core.aslx" />
          <game name="test" />
          <object name="room">
            <isroom />
          </object>
          <function name="myfn">
            msg ("one")
            if (game.flag) {
              msg ("two")
            }
            msg ("three")
          </function>
        </asl>
        """;

    private static async Task<EditorController> Load()
    {
        var controller = new EditorController();
        Assert.IsTrue(await controller.Initialise(new GameData(System.Text.Encoding.UTF8.GetBytes(Game), "test.aslx")));
        return controller;
    }

    private static EditableScripts Script(EditorController controller) =>
        (EditableScripts) controller.GetEditorData("myfn")!.GetAttribute("script")!;

    [TestMethod]
    public async Task CodeOfSelectedLinesIsIndentedAsInCodeView()
    {
        using var controller = await Load();
        var script = Script(controller);

        Assert.AreEqual("if (game.flag) {\n  msg (\"two\")\n}\nmsg (\"three\")",
            script.CodeOf([1, 2]).ReplaceLineEndings("\n"));
    }

    [TestMethod]
    public async Task CodeOfEveryLineIsTheWholeCode()
    {
        using var controller = await Load();
        var script = Script(controller);

        Assert.AreEqual(script.Code, script.CodeOf([0, 1, 2]));
    }

    [TestMethod]
    public async Task IndexesOutOfRangeAreLeftOut()
    {
        using var controller = await Load();
        var script = Script(controller);

        Assert.AreEqual("msg (\"one\")", script.CodeOf([0, 7, -1]).ReplaceLineEndings("\n"));
    }
}
