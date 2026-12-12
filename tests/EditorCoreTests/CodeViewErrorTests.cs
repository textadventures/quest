using QuestViva.Common;
using QuestViva.EditorCore;

namespace QuestViva.EditorCoreTests;

// Code view refuses an edit that doesn't parse and says why. A command whose arguments were wrong
// used to slip through as an unparsed "@failed" script with no error, at the top level and inside
// a block (#3432).
[TestClass]
public class CodeViewErrorTests
{
    private const string Game = """
        <asl version="580">
          <include ref="English.aslx" />
          <include ref="Core.aslx" />
          <game name="test" />
          <object name="room">
            <isroom />
          </object>
          <function name="myfn">msg ("x")</function>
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
    [DataRow("msg (\"a\", \"b\")")]
    [DataRow("msg (\"ok\")\nmsg (\"a\", \"b\")")]
    [DataRow("if (true) {\n  msg (\"a\", \"b\")\n}")]
    [DataRow("if (true) {\n  msg (\"ok\")\n}\nelse {\n  msg (\"a\", \"b\")\n}")]
    [DataRow("foreach (o, AllObjects()) {\n  msg (\"a\", \"b\")\n}")]
    public async Task AnEditWithAWrongCommandIsRefused(string code)
    {
        using var controller = await Load();
        var script = Script(controller);

        Assert.Throws<Exception>(() => script.Code = code);

        Assert.AreEqual("msg (\"x\")", script.Code);
    }

    [TestMethod]
    public async Task TheErrorNamesTheLine()
    {
        using var controller = await Load();
        var script = Script(controller);

        var ex = Assert.Throws<Exception>(() => script.Code = "msg (\"a\", \"b\")");

        StringAssert.Contains(ex.Message, "msg (\"a\", \"b\")");
    }

    [TestMethod]
    public async Task AGoodEditWithBlocksIsKept()
    {
        using var controller = await Load();
        var script = Script(controller);
        const string code = "if (true) {\n  msg (\"a\")\n}\nelse {\n  foreach (o, AllObjects()) {\n    msg (o.name)\n  }\n}";

        script.Code = code;

        Assert.AreEqual(code, script.Code.ReplaceLineEndings("\n"));
        Assert.AreEqual("if", script.Scripts.Single().EditorName);
    }
}
