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
    [DataRow("msg (\u201CHello, world\u201D)", "msg (\"Hello, world\")")]
    [DataRow("msg (\u201DBackwards\u201C)", "msg (\"Backwards\")")]
    [DataRow("x = \u201Ca\u201D + \u201Cb\u201D", "x = \"a\" + \"b\"")]
    [DataRow("msg (\u201CSay \"hi\"\u201D)", "msg (\"Say \\\"hi\\\"\")")]
    [DataRow("msg (\u201Ca\\\u201Db\u201D)", "msg (\"a\\\u201Db\")")]
    [DataRow("if (a) {\n  msg (\u201Cx\u201D)\n}", "if (a) {\n  msg (\"x\")\n}")]
    public void CurlyQuotesOutsideStringsAreStraightened(string code, string expected)
    {
        Assert.AreEqual(expected, CurlyQuotes.Straighten(code));
    }

    [TestMethod]
    [DataRow("msg (\"He said \u201Chi, there\u201D\")")]
    [DataRow("msg (\"a \\\" \u201Cb\u201D\")")]
    [DataRow("// say \u201Chi\u201D\nmsg (\"x\")")]
    [DataRow("msg (\"x\") // \u201Ccomment\u201D")]
    [DataRow("msg (\"No curly quotes\")")]
    public void CodeWithCurlyQuotesOnlyAsTextIsUnchanged(string code)
    {
        Assert.AreEqual(code, CurlyQuotes.Straighten(code));
    }

    [TestMethod]
    [DataRow("msg (\u201CHello)")]
    [DataRow("msg (\u201CHello\nworld\u201D)")]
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

        script.Code = "msg (\u201CHello, world\u201D)\nmsg (\"He said \u201Chi\u201D\")";

        Assert.AreEqual(2, script.Scripts.Count());
        Assert.AreEqual("msg", script.Scripts.First().EditorName);
        Assert.AreEqual("\"Hello, world\"", script.Scripts.First().GetParameter("0"));
        Assert.AreEqual("msg (\"Hello, world\")\nmsg (\"He said \u201Chi\u201D\")", script.Code.ReplaceLineEndings("\n"));
    }

    [TestMethod]
    [DataRow("msg (\"Hello\u201D)")]
    [DataRow("if (x) {\n  msg (\u201CHello)")]
    public async Task AMisplacedCurlyQuoteGivesAnErrorThatSaysSo(string code)
    {
        using var controller = await Load(Game);
        var script = Script(controller);

        var ex = Assert.ThrowsExactly<Exception>(() => script.Code = code);

        StringAssert.Contains(ex.Message, "curly quotes");
        Assert.AreEqual("msg (\"x\")", script.Code);
    }

    [TestMethod]
    [DataRow("msg (\"He said \u201Chi\u201D\")\nif (x) {\n  msg (\"y\")")]
    [DataRow("msg (\u201Cfine\u201D)\nif (x) {\n  msg (\"y\")")]
    public async Task AnErrorElsewhereDoesNotBlameCurlyQuotes(string code)
    {
        using var controller = await Load(Game);
        var script = Script(controller);

        var ex = Assert.Throws<Exception>(() => script.Code = code);

        Assert.IsFalse(ex.Message.Contains("curly quotes"), ex.Message);
    }
}
