using QuestViva.PlayerCore;

namespace QuestViva.PlayerCoreTests;

[TestClass]
public class GameQueryTests
{
    private static GameQuery Query(string filename) => new(filename, File.ReadAllBytes(filename));

    [TestMethod]
    public async Task TestValidASL()
    {
        var query = Query("test1.asl");
        var result = await query.Initialise();
        Assert.IsTrue(result);
        Assert.AreEqual("Test ASL Game", query.GameName);
        Assert.AreEqual(410, query.ASLVersion);
        Assert.AreEqual(null, query.GameId);
        Assert.AreEqual(null, query.Category);
        Assert.AreEqual(null, query.Description);
        Assert.AreEqual(null, query.LanguageId);
        Assert.AreEqual(null, query.GameTextSample);
    }

    [TestMethod]
    public async Task TestInvalidASL()
    {
        var query = Query("test2.asl");
        var result = await query.Initialise();
        Assert.IsFalse(result);
    }

    [TestMethod]
    public async Task TestValidQuest()
    {
        var query = Query("test1.quest");
        var result = await query.Initialise();
        Assert.IsTrue(result);
        Assert.AreEqual("Test ASLX Game", query.GameName);
        Assert.AreEqual(520, query.ASLVersion);
        Assert.AreEqual("33cb328d-bf80-42f7-a136-e916e7b45ed8", query.GameId);
        Assert.AreEqual("Test Category", query.Category);
        Assert.AreEqual("Test Description", query.Description);
        Assert.AreEqual(null, query.LanguageId);
    }

    [TestMethod]
    public async Task TestLanguageId()
    {
        var query = Query("test-de.quest");
        var result = await query.Initialise();
        Assert.IsTrue(result);
        Assert.AreEqual("de", query.LanguageId);
        StringAssert.Contains(query.GameTextSample, "Ein kleines Zimmer");
    }

    [TestMethod]
    public async Task TestGameObjects()
    {
        var query = Query("test-de.quest");
        var result = await query.Initialise();
        Assert.IsTrue(result);

        var objects = query.GameObjects;
        Assert.IsNotNull(objects);

        var names = objects.Select(o => o.Name).ToList();
        CollectionAssert.Contains(names, "eingangshalle");
        CollectionAssert.Contains(names, "schluessel");
        CollectionAssert.Contains(names, "keller");
        CollectionAssert.Contains(names, "player");

        var halle = objects.Single(o => o.Name == "eingangshalle");
        Assert.AreEqual("Eingangshalle", halle.Alias);
        Assert.IsNull(halle.ParentName);
        StringAssert.Contains(halle.Description, "Zimmer");

        var schluessel = objects.Single(o => o.Name == "schluessel");
        Assert.AreEqual("eingangshalle", schluessel.ParentName);
    }

    [TestMethod]
    public async Task TestGameObjectsASL()
    {
        var query = Query("test1.asl");
        var result = await query.Initialise();
        Assert.IsTrue(result);
        Assert.IsNull(query.GameObjects);
    }

    [TestMethod]
    public async Task TestInvalidQuest()
    {
        var query = Query("test2.quest");
        var result = await query.Initialise();
        Assert.IsFalse(result);
    }

    [TestMethod]
    public async Task TestQuestResources()
    {
        var query = Query("resources.quest");
        var result = await query.Initialise();
        Assert.IsTrue(result);
        var resources = query.GetResourceNames()?.ToList();
        Assert.IsNotNull(resources);
        Assert.AreEqual(3, resources.Count);
        Assert.IsTrue(resources.Contains("game.aslx"));
        Assert.IsTrue(resources.Contains("aw.jpg"));
        Assert.IsTrue(resources.Contains("ta.png"));

        var stream = query.GetResource("aw.jpg");
        Assert.IsNotNull(stream);
        using var ms = new MemoryStream();
        await stream.CopyToAsync(ms);
        var bytes = ms.ToArray();
        Assert.AreEqual(0xd8, bytes[1]);
    }

    // An .aslx saved under another name, as a chat app's "game.aslx.xml" (#3387), is still played as ASLX.
    [TestMethod]
    public async Task TestAslxUnderAnotherExtension()
    {
        var query = new GameQuery("game.aslx.xml", File.ReadAllBytes("headless.aslx"));
        var result = await query.Initialise();
        Assert.IsTrue(result, string.Join("; ", query.Errors));
        Assert.AreEqual("headless", query.GameName);
    }

    [TestMethod]
    public async Task TestQuestPackageExtensionIgnoresCase()
    {
        var query = new GameQuery("TEST1.QUEST", File.ReadAllBytes("test1.quest"));
        var result = await query.Initialise();
        Assert.IsTrue(result, string.Join("; ", query.Errors));
        Assert.AreEqual("Test ASLX Game", query.GameName);
    }

    // A file that isn't a game fails with the loader's own error, not with none.
    [TestMethod]
    public async Task TestNotAGameHasAnError()
    {
        var query = new GameQuery("notes.txt", "Just some notes"u8.ToArray());
        var result = await query.Initialise();
        Assert.IsFalse(result);
        Assert.AreNotEqual(0, query.Errors.Count());
    }

    [TestMethod]
    public async Task TestZipSaysWhy()
    {
        var query = new GameQuery("game.zip", File.ReadAllBytes("test1.quest"));
        var result = await query.Initialise();
        Assert.IsFalse(result);
        StringAssert.Contains(query.Errors.Single(), "Zipped games");
    }
}
