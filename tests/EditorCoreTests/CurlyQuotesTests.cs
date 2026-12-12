using QuestViva.Common;
using QuestViva.EditorCore;

namespace QuestViva.EditorCoreTests;

// Script pasted into Code view from a text editor or a forum post can have curly quotes where ASL
// needs straight ones. A comma between them split the command's arguments, so the line became an
// unparsed script in the visual editor.
[TestClass]
public class CurlyQuotesTests
{
    [TestMethod]
    [DataRow("msg (“Hello, world”)", "msg (\"Hello, world\")")]
    [DataRow("msg (”Backwards“)", "msg (\"Backwards\")")]
    [DataRow("x = “a” + “b”", "x = \"a\" + \"b\"")]
    [DataRow("msg (“Say \"hi\"”)", "msg (\"Say \\\"hi\\\"\")")]
    [DataRow("msg (“a\\”b”)", "msg (\"a\\”b\")")]
    [DataRow("if (a) {\n  msg (“x”)\n}", "if (a) {\n  msg (\"x\")\n}")]
    public void CurlyQuotesOutsideStringsAreStraightened(string code, string expected)
    {
        Assert.AreEqual(expected, CurlyQuotes.Straighten(code));
    }

    [TestMethod]
    [DataRow("msg (\"He said “hi, there”\")")]
    [DataRow("msg (\"a \\\" “b”\")")]
    [DataRow("// say “hi”\nmsg (\"x\")")]
    [DataRow("msg (\"x\") // “comment”")]
    [DataRow("msg (\"No curly quotes\")")]
    public void CodeWithCurlyQuotesOnlyAsTextIsUnchanged(string code)
    {
        Assert.AreEqual(code, CurlyQuotes.Straighten(code));
    }

    [TestMethod]
    [DataRow("msg (“Hello)")]
    [DataRow("msg (“Hello\nworld”)")]
    public void AnUnpairedCurlyQuoteLeavesTheCodeUnchanged(string code)
    {
        Assert.AreEqual(code, CurlyQuotes.Straighten(code));
    }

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

    private static async Task<EditorController> Load(string xml)
    {
        var controller = new EditorController();
        Assert.IsTrue(await controller.Initialise(new GameData(System.Text.Encoding.UTF8.GetBytes(xml), "test.aslx")));
        return controller;
    }

    private static EditableScripts Script(EditorController controller) =>
        (EditableScripts) controller.GetEditorData("myfn")!.GetAttribute("script")!;

    [TestMethod]
    public async Task CodeViewReadsCurlyQuotesAsStraightOnes()
    {
        using var controller = await Load(Game);
        var script = Script(controller);

        script.Code = "msg (“Hello, world”)\nmsg (\"He said “hi”\")";

        Assert.AreEqual(2, script.Scripts.Count());
        Assert.AreEqual("msg", script.Scripts.First().EditorName);
        Assert.AreEqual("\"Hello, world\"", script.Scripts.First().GetParameter("0"));
        Assert.AreEqual("msg (\"Hello, world\")\nmsg (\"He said “hi”\")", script.Code.ReplaceLineEndings("\n"));
    }

    [TestMethod]
    public async Task AnUnpairedCurlyQuoteGivesAnErrorThatSaysSo()
    {
        using var controller = await Load(Game);
        var script = Script(controller);

        var ex = Assert.ThrowsExactly<Exception>(() => script.Code = "msg (\"Hello”)");

        StringAssert.Contains(ex.Message, "curly quotes");
        Assert.AreEqual("msg (\"x\")", script.Code);
    }
}
