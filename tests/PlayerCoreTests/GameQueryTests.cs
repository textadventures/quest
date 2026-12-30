using System.IO.Compression;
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

    // Opens a file the way a caller with a game on disk does, and keeps count, so a test can tell
    // whether anything was left open.
    private class FileOpener(string path)
    {
        private readonly List<FileStream> _opened = [];
        public int OpenedCount => _opened.Count;
        public int StillOpenCount => _opened.Count(s => s.CanRead);

        public Stream Open()
        {
            var stream = File.OpenRead(path);
            _opened.Add(stream);
            return stream;
        }
    }

    [TestMethod]
    public async Task TestQuestFromFile()
    {
        var file = new FileOpener("resources.quest");
        var query = new GameQuery("resources.quest", file.Open);
        Assert.IsTrue(await query.Initialise(), string.Join("; ", query.Errors));
        Assert.AreEqual(1, file.OpenedCount);
        Assert.AreEqual(0, file.StillOpenCount);

        CollectionAssert.AreEquivalent(new[] {"game.aslx", "aw.jpg", "ta.png"}, query.GetResourceNames().ToList());
        Assert.AreEqual(1, file.OpenedCount);

        using var zip = ZipFile.OpenRead("resources.quest");
        foreach (var name in query.GetResourceNames())
        {
            using var expected = new MemoryStream();
            await using (var entryStream = zip.GetEntry(name)!.Open())
            {
                await entryStream.CopyToAsync(expected);
            }

            var openedBefore = file.OpenedCount;
            await using var resource = query.GetResource(name.ToUpperInvariant());
            // Read from the file when asked for, not kept from loading.
            Assert.AreEqual(openedBefore + 1, file.OpenedCount);
            Assert.AreEqual(0, file.StillOpenCount);
            Assert.IsNotNull(resource);
            Assert.IsTrue(resource.CanSeek);
            Assert.AreEqual(expected.Length, resource.Length);
            using var actual = new MemoryStream();
            await resource.CopyToAsync(actual);
            CollectionAssert.AreEqual(expected.ToArray(), actual.ToArray());
        }

        Assert.IsNull(query.GetResource("missing.png"));
    }

    [TestMethod]
    [DataRow("test1.quest", true)]
    [DataRow("test1.asl", true)]
    [DataRow("headless.aslx", true)]
    [DataRow("notes.quest", false)] // not a zip
    public async Task TestFromFileLeavesNothingOpen(string filename, bool valid)
    {
        var path = valid ? filename : "headless.aslx";
        var file = new FileOpener(path);
        var query = new GameQuery(filename, file.Open);
        Assert.AreEqual(valid, await query.Initialise(), string.Join("; ", query.Errors));
        Assert.AreNotEqual(0, file.OpenedCount);
        Assert.AreEqual(0, file.StillOpenCount);
    }

    private static byte[] Package(params (string Name, string Contents)[] entries)
    {
        using var stream = new MemoryStream();
        using (var zip = new ZipArchive(stream, ZipArchiveMode.Create, leaveOpen: true))
        {
            foreach (var (name, contents) in entries)
            {
                using var writer = new StreamWriter(zip.CreateEntry(name).Open());
                writer.Write(contents);
            }
        }

        return stream.ToArray();
    }

    private const string MinimalGame = "<asl version=\"580\"><game name=\"Test\" /></asl>";

    [TestMethod]
    public async Task TestFirstOfTwoResourcesWithTheSameNameWins()
    {
        var query = new GameQuery("game.quest",
            Package(("a.txt", "first"), ("game.aslx", MinimalGame), ("A.TXT", "the second")));
        Assert.IsTrue(await query.Initialise(), string.Join("; ", query.Errors));
        CollectionAssert.AreEqual(new[] {"a.txt", "game.aslx"}, query.GetResourceNames().ToList());
        using var reader = new StreamReader(query.GetResource("A.txt")!);
        Assert.AreEqual("first", await reader.ReadToEndAsync());
    }

    // Resources aren't kept when loading, but a damaged one is still found then.
    [TestMethod]
    public async Task TestDamagedResourceFailsToLoad()
    {
        var package = Package(("game.aslx", MinimalGame), ("asset.txt", new string('a', 1000)));
        // The entry's data comes straight after its name in the local header. 0xff starts a
        // deflate block of a type that doesn't exist.
        var data = package.AsSpan().IndexOf("asset.txt"u8) + "asset.txt".Length;
        package[data] = 0xff;

        var query = new GameQuery("game.quest", package);
        Assert.IsFalse(await query.Initialise());
        StringAssert.StartsWith(query.Errors.Single(), "Invalid game file");
    }

    [TestMethod]
    public async Task TestPackageReplacedAfterLoading()
    {
        var package = Package(("game.aslx", MinimalGame), ("asset.txt", "contents"));
        var query = new GameQuery("game.quest", () => new MemoryStream(package));
        Assert.IsTrue(await query.Initialise(), string.Join("; ", query.Errors));

        package = Package(("game.aslx", MinimalGame), ("other.txt", "contents"));
        Assert.ThrowsExactly<InvalidDataException>(() => query.GetResource("asset.txt"));
    }
}
