using System.IO.Compression;
using System.Text;
using Moq;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Engine.GameLoader;

namespace QuestViva.EngineTests;

[TestClass]
public class PackagerTests
{
    [TestMethod]
    public async Task CreatePackage_RoundTripsGameAndAssets()
    {
        var gameData = new GameData(File.ReadAllBytes("savetest.aslx"), "savetest.aslx");
        var worldModel = Helpers.CreateWorldModel(gameData);
        worldModel.LogError += ex => throw ex;

        var player = new Mock<IPlayer>();
        Assert.IsTrue(await worldModel.Initialise(player.Object), "Initialisation failed");

        // savetest.aslx has no gameid; publish requires an IFID for metadata.iFiction.
        worldModel.Game.Fields.Set("gameid", "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");

        var assetBytes = "asset contents"u8.ToArray();
        var includeFiles = new[]
        {
            new WorldModel.PackageIncludeFile
            {
                Filename = "asset.txt",
                Content = new MemoryStream(assetBytes)
            }
        };

        using var packageStream = new MemoryStream();
        var success = worldModel.CreatePackage(null, out var error, includeFiles, packageStream);
        Assert.IsTrue(success, error);

        var packageBytes = packageStream.ToArray();
        var packageGameData = new GameData(packageBytes, "game.quest");
        var reloadedWorldModel = Helpers.CreateWorldModel(packageGameData);
        reloadedWorldModel.LogError += ex => throw ex;

        Assert.IsTrue(await reloadedWorldModel.Initialise(player.Object), "Reloaded package failed to initialise");

        var game = (IGame) reloadedWorldModel;
        CollectionAssert.Contains(game.GetResourceNames().ToList(), "asset.txt");

        using var reloadedAsset = game.GetResourceStream("asset.txt");
        Assert.IsNotNull(reloadedAsset);
        using var reader = new StreamReader(reloadedAsset);
        Assert.AreEqual("asset contents", await reader.ReadToEndAsync());

        // savetest.aslx's "VerifyCreatedExit" function carries folder="Verification" — asserts
        // the editor-only folder attribute (see FunctionSaver/FunctionLoaderBase) survives a
        // full save/reload round trip, not just the initial parse.
        var reloadedFunction = reloadedWorldModel.Elements.Get("VerifyCreatedExit");
        Assert.AreEqual("Verification", reloadedFunction.Fields[FieldDefinitions.EditorFolder]);
    }

    // Regression test for issue #3216: LoadPackage used to leave the archive open, handing back
    // game.aslx as a stream that still read from it. Everything should be copied out, so the
    // package's stream can go away as soon as LoadPackage returns.
    [TestMethod]
    public async Task LoadPackage_HoldsNothingOpenOnThePackage()
    {
        using var packageStream = new MemoryStream();
        using (var zip = new ZipArchive(packageStream, ZipArchiveMode.Create, leaveOpen: true))
        {
            await using (var writer = new StreamWriter(zip.CreateEntry("game.aslx").Open()))
            {
                await writer.WriteAsync("<asl version=\"580\" />");
            }

            await using (var writer = new StreamWriter(zip.CreateEntry("asset.txt").Open()))
            {
                await writer.WriteAsync("asset contents");
            }
        }

        var gameData = new GameData(packageStream.ToArray(), "game.quest");
        var result = await PackageReader.LoadPackage(gameData);
        Assert.IsFalse(gameData.Data.CanRead, "LoadPackage should close the package's stream");

        using (var reader = new StreamReader(result.GameFile))
        {
            Assert.AreEqual("<asl version=\"580\" />", await reader.ReadToEndAsync());
        }

        using var asset = result.GetFile("asset.txt");
        Assert.IsNotNull(asset);
        using (var reader = new StreamReader(asset))
        {
            Assert.AreEqual("asset contents", await reader.ReadToEndAsync());
        }
    }

    // A .quest that isn't a zip, or has no game.aslx, is a load error, not an exception.
    [TestMethod]
    [DataRow(false)]
    [DataRow(true)]
    public async Task LoadPackage_InvalidPackageIsALoadError(bool isZip)
    {
        byte[] bytes;
        if (isZip)
        {
            using var packageStream = new MemoryStream();
            using (var zip = new ZipArchive(packageStream, ZipArchiveMode.Create, leaveOpen: true))
            {
                zip.CreateEntry("other.txt");
            }

            bytes = packageStream.ToArray();
        }
        else
        {
            bytes = "not a zip"u8.ToArray();
        }

        var worldModel = Helpers.CreateWorldModel(new GameData(bytes, "game.quest"));
        var player = new Mock<IPlayer>();

        Assert.IsFalse(await worldModel.Initialise(player.Object));
        Assert.IsTrue(worldModel.Errors.Any(e => e.StartsWith("Invalid game file")),
            string.Join("; ", worldModel.Errors));
    }

    [TestMethod]
    public async Task CreatePackage_EmbedsIfidAsZipArchiveComment()
    {
        var gameData = new GameData(File.ReadAllBytes("savetest.aslx"), "savetest.aslx");
        var worldModel = Helpers.CreateWorldModel(gameData);
        worldModel.LogError += ex => throw ex;

        var player = new Mock<IPlayer>();
        Assert.IsTrue(await worldModel.Initialise(player.Object), "Initialisation failed");

        worldModel.Game.Fields.Set("gameid", "1974a053-7db0-4103-93a1-767c1382c0b7");

        using var packageStream = new MemoryStream();
        var success = worldModel.CreatePackage(null, out var error,
            Array.Empty<WorldModel.PackageIncludeFile>(), packageStream);
        Assert.IsTrue(success, error);

        var packageBytes = packageStream.ToArray();
        const string expected = "UUID://1974A053-7DB0-4103-93A1-767C1382C0B7//\n";
        StringAssert.Contains(Encoding.ASCII.GetString(packageBytes), expected);

        packageStream.Position = 0;
        using var zip = new ZipArchive(packageStream, ZipArchiveMode.Read, leaveOpen: true);
        Assert.AreEqual(expected, zip.Comment);
    }

    [TestMethod]
    public async Task CreatePackage_OmitsWalkthroughs()
    {
        var gameData = new GameData(File.ReadAllBytes("savetest.aslx"), "savetest.aslx");
        var worldModel = Helpers.CreateWorldModel(gameData);
        worldModel.LogError += ex => throw ex;

        var player = new Mock<IPlayer>();
        Assert.IsTrue(await worldModel.Initialise(player.Object), "Initialisation failed");
        Assert.IsTrue(worldModel.Walkthroughs.Walkthroughs.Count > 0, "savetest.aslx should define a walkthrough");
        StringAssert.Contains(worldModel.Save(SaveMode.Editor), "<walkthrough");

        worldModel.Game.Fields.Set("gameid", "0b7c4d2e-1f3a-4b5c-8d6e-7f8091a2b3c4");

        using var packageStream = new MemoryStream();
        var success = worldModel.CreatePackage(null, out var error,
            Array.Empty<WorldModel.PackageIncludeFile>(), packageStream);
        Assert.IsTrue(success, error);

        packageStream.Position = 0;
        using var zip = new ZipArchive(packageStream, ZipArchiveMode.Read, leaveOpen: true);
        var entry = zip.GetEntry("game.aslx");
        Assert.IsNotNull(entry);
        using var reader = new StreamReader(entry.Open());
        var packagedXml = await reader.ReadToEndAsync();
        Assert.IsFalse(packagedXml.Contains("<walkthrough"), "Published .quest should not contain walkthroughs");
    }

    [TestMethod]
    public async Task CreatePackage_WritesEntriesWithoutByteOrderMark()
    {
        var gameData = new GameData(File.ReadAllBytes("savetest.aslx"), "savetest.aslx");
        var worldModel = Helpers.CreateWorldModel(gameData);
        worldModel.LogError += ex => throw ex;

        var player = new Mock<IPlayer>();
        Assert.IsTrue(await worldModel.Initialise(player.Object), "Initialisation failed");

        worldModel.Game.Fields.Set("gameid", "5d3c2a1b-0f9e-4d8c-b7a6-958473625140");

        using var packageStream = new MemoryStream();
        var success = worldModel.CreatePackage(null, out var error,
            Array.Empty<WorldModel.PackageIncludeFile>(), packageStream);
        Assert.IsTrue(success, error);

        packageStream.Position = 0;
        using var zip = new ZipArchive(packageStream, ZipArchiveMode.Read, leaveOpen: true);
        foreach (var name in (string[]) ["game.aslx", "metadata.iFiction"])
        {
            var entry = zip.GetEntry(name);
            Assert.IsNotNull(entry, $"Published .quest should contain {name}");
            using var entryStream = entry.Open();
            using var entryBytes = new MemoryStream();
            await entryStream.CopyToAsync(entryBytes);
            Assert.IsFalse(entryBytes.ToArray().AsSpan().StartsWith(Encoding.UTF8.Preamble),
                $"{name} should not start with a UTF-8 byte order mark");
        }
    }

    [TestMethod]
    public async Task CreatePackage_EmbedsMetadataIFiction()
    {
        var gameData = new GameData(File.ReadAllBytes("savetest.aslx"), "savetest.aslx");
        var worldModel = Helpers.CreateWorldModel(gameData);
        worldModel.LogError += ex => throw ex;

        var player = new Mock<IPlayer>();
        Assert.IsTrue(await worldModel.Initialise(player.Object), "Initialisation failed");

        worldModel.Game.Fields.Set("gameid", "1652e7ec-2d7d-4b59-95ed-e65d79edf257");
        worldModel.Game.Fields.Set("author", "Test Author");
        worldModel.Game.Fields.Set("subtitle", "An Interactive Test");
        worldModel.Game.Fields.Set("category", "Fantasy");
        worldModel.Game.Fields.Set("firstpublished", "2026");
        worldModel.Game.Fields.Set("version", "1.0");
        worldModel.Game.Fields.Set("versioncode", 3);
        worldModel.Game.Fields.Set("description", "Line one.<br/>Line two.");
        worldModel.Game.Fields.Set("cover", "cover.png");

        // Minimal 1x1 PNG
        var png = Convert.FromBase64String(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==");
        var includeFiles = new[]
        {
            new WorldModel.PackageIncludeFile
            {
                Filename = "cover.png",
                Content = new MemoryStream(png)
            }
        };

        using var packageStream = new MemoryStream();
        var success = worldModel.CreatePackage(null, out var error, includeFiles, packageStream);
        Assert.IsTrue(success, error);

        packageStream.Position = 0;
        using var zip = new ZipArchive(packageStream, ZipArchiveMode.Read, leaveOpen: true);
        var entry = zip.GetEntry("metadata.iFiction");
        Assert.IsNotNull(entry, "Published .quest should contain metadata.iFiction");

        using var entryStream = entry.Open();
        using var reader = new StreamReader(entryStream, Encoding.UTF8);
        var ifiction = await reader.ReadToEndAsync();

        StringAssert.Contains(ifiction, "<ifid>1652E7EC-2D7D-4B59-95ED-E65D79EDF257</ifid>");
        StringAssert.Contains(ifiction, "<format>quest</format>");
        StringAssert.Contains(ifiction, "<title>savetest</title>");
        StringAssert.Contains(ifiction, "<author>Test Author</author>");
        StringAssert.Contains(ifiction, "<headline>An Interactive Test</headline>");
        StringAssert.Contains(ifiction, "<genre>Fantasy</genre>");
        StringAssert.Contains(ifiction, "<firstpublished>2026</firstpublished>");
        StringAssert.Contains(ifiction, "<description>Line one.<br/>Line two.</description>");
        StringAssert.Contains(ifiction, "<language>en</language>");
        StringAssert.Contains(ifiction, "<cover>");
        StringAssert.Contains(ifiction, "<format>png</format>");
        StringAssert.Contains(ifiction, "<height>1</height>");
        StringAssert.Contains(ifiction, "<width>1</width>");
        StringAssert.Contains(ifiction, "<generator>Quest Viva</generator>");
        StringAssert.Contains(ifiction, "<quest>");
        StringAssert.Contains(ifiction, "<style>Text Adventure</style>");
        StringAssert.Contains(ifiction, "<version>1.0</version>");
        StringAssert.Contains(ifiction, "<coverleafname>cover.png</coverleafname>");
        StringAssert.Contains(ifiction, "<releases>");
        StringAssert.Contains(ifiction, "<attached>");
        StringAssert.Contains(ifiction, "<version>3</version>");
        StringAssert.Contains(ifiction, "<compiler>Quest Viva</compiler>");
        StringAssert.Contains(ifiction, $"<compilerversion>{VersionInfo.Version}</compilerversion>");
        StringAssert.Contains(ifiction, "<releasedate>");

        // metadata.iFiction is a bibliographic sidecar, not a playable game resource
        var packageGameData = new GameData(packageStream.ToArray(), "game.quest");
        var reloaded = Helpers.CreateWorldModel(packageGameData);
        Assert.IsTrue(await reloaded.Initialise(player.Object), "Reloaded package failed to initialise");
        CollectionAssert.DoesNotContain(((IGame)reloaded).GetResourceNames().ToList(), "metadata.iFiction");
        CollectionAssert.Contains(((IGame)reloaded).GetResourceNames().ToList(), "cover.png");
    }
}
