using QuestViva.Common;
using QuestViva.Engine;
using Moq;

namespace QuestViva.EngineTests;

[TestClass]
public class TemplateTests
{
    private WorldModel _worldModel = null!;

    [TestInitialize]
    public void Init()
    {
        _worldModel = Helpers.CreateWorldModel();
        _worldModel.Template.AddTemplate("Test1", "my text", false);
        _worldModel.Template.AddTemplate("Test2", "other text", false);
    }

    [TestMethod]
    public void TestGetText()
    {
        Assert.AreEqual("my text", _worldModel.Template.GetText("Test1"));
        Assert.AreEqual("other text", _worldModel.Template.GetText("Test2"));
    }

    [TestMethod]
    public void TestReplaceTemplateText()
    {
        Assert.AreEqual("this is my text", _worldModel.Template.ReplaceTemplateText("this is [Test1]"));
        Assert.AreEqual("this is other text", _worldModel.Template.ReplaceTemplateText("this is [Test2]"));
        Assert.AreEqual("my text is my other text", _worldModel.Template.ReplaceTemplateText("[Test1] is my [Test2]"));
    }

    // A "$" in a template's text is plain text, not part of a regex replacement pattern.
    [TestMethod]
    [DataRow("It costs $0.50")]
    [DataRow("$$ and $& and ${name} and $1")]
    public void TestReplaceTemplateText_DollarInTemplateText(string templateText)
    {
        _worldModel.Template.AddTemplate("Price", templateText, false);
        Assert.AreEqual($"<{templateText}> then my text",
            _worldModel.Template.ReplaceTemplateText("<[Price]> then [Test1]"));
    }

    [TestMethod]
    public void TestReplaceTemplateText_InvalidTemplateNames()
    {
        Assert.AreEqual("[unknown]", _worldModel.Template.ReplaceTemplateText("[unknown]"));
        Assert.AreEqual("[unknown] and my text", _worldModel.Template.ReplaceTemplateText("[unknown] and [Test1]"));
        Assert.AreEqual("other text and [unknown]", _worldModel.Template.ReplaceTemplateText("[Test2] and [unknown]"));
        Assert.AreEqual("[unknown1], my text, [unknown2], other text",
            _worldModel.Template.ReplaceTemplateText("[unknown1], [Test1], [unknown2], [Test2]"));
    }

    // Regression test for a bug affecting games loaded as a bare .aslx (not a compiled .quest
    // package - e.g. WasmPlayer's ?id= route, which fetches an unpacked .aslx via the
    // textadventures.co.uk API rather than a .quest zip). Loading a bare .aslx runs
    // GameLoader.ScanForTemplates as a preliminary pass over the base file, which locks in
    // the *first* value it sees for each template name as an unoverridable "base template" so
    // that a later library file can't clobber a game's own override. Old Quest 5.8 desktop
    // exports inline a full language pack directly in the base file instead of as a separate
    // library (e.g. an English block followed by a German block, both defining the same
    // template names) - and the base-template guard was blocking the second, later
    // definition from winning even though both come from the base file itself, silently
    // keeping the first (English) text. duplicatetemplatetest.aslx reproduces that shape:
    // the same template name defined twice with no <include>d libraries at all, so the only
    // way "German value" can win is if later-in-file redefinitions of a base file's own
    // templates are honoured, matching ordinary top-to-bottom XML semantics.
    [TestMethod]
    public async Task DuplicateTemplateInBaseAslxFile_LaterDefinitionWins()
    {
        var data = new GameData(File.ReadAllBytes("duplicatetemplatetest.aslx"), "duplicatetemplatetest.aslx");
        var model = new WorldModel(data, null);

        var success = await model.Initialise(new Mock<IPlayer>().Object);

        Assert.IsTrue(success, string.Join("; ", model.Errors));
        Assert.AreEqual("German value", model.Template.GetText("DupeTemplate"));
    }

    // Quest 5.0 and 5.1 didn't check a dynamic template's quotes at load, so games published with them can
    // ship a malformed one (e.g. Nearco II's DefaultPull). It should only fail when it's used.
    [TestMethod]
    public async Task MalformedDynamicTemplate_DoesNotStopGameLoading()
    {
        var data = new GameData(File.ReadAllBytes("malformeddynamictemplatetest.aslx"), "malformeddynamictemplatetest.aslx");
        var model = new WorldModel(data, null);

        var success = await model.Initialise(new Mock<IPlayer>().Object);

        Assert.IsTrue(success, string.Join("; ", model.Errors));
        Assert.AreEqual("You said hello", await model.Template.GetDynamicTextAsync("GoodTemplate", "hello"));
        await Assert.ThrowsExactlyAsync<MismatchingQuotesException>(() =>
            model.Template.GetDynamicTextAsync("BrokenTemplate", "hello"));
    }
}
