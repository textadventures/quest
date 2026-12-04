using System.Text;
using System.Text.RegularExpressions;
using Moq;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Engine.GameLoader;
using QuestViva.Engine.Scripts;
using QuestViva.Engine.Types;
using Shouldly;

namespace QuestViva.EngineTests;

// Regression tests for https://github.com/textadventures/quest/issues/3213 - a null in a list
// was dropped on save (moving every later item up one place), and a null in a dictionary was
// saved as an <item> with no <value>, which stopped the saved game loading.
[TestClass]
public class NullInCollectionsSaveTests
{
    private readonly Mock<IPlayer> _player = new();

    [TestMethod]
    public async Task NullsInListsAndDictionariesSurviveSaveAndReload()
    {
        var saveData = await SaveGameWithNulls();
        saveData.ShouldContain("type=\"null\"");

        var reloaded = await Reload(saveData);
        var playerObject = reloaded.Elements.Get("player");

        var list = playerObject.Fields.GetAsType<QuestList<object>>("nulllist");
        list.ShouldNotBeNull();
        list.Count.ShouldBe(3);
        list[0].ShouldBe("a");
        list[1].ShouldBeNull();
        list[2].ShouldBe("c");

        AssertDictionaryWithNull(playerObject);
    }

    [TestMethod]
    public async Task SaveWrittenBeforeTheFix_WithADictionaryItemMissingItsValue_StillLoads()
    {
        // Before the fix, the null dictionary item was saved as <item><key>target</key></item>
        var saveData = await SaveGameWithNulls();
        var oldSaveData = Regex.Replace(saveData, @"<value type=""null""\s*/>", "");
        Regex.IsMatch(oldSaveData, @"<key>target</key>\s*</item>").ShouldBeTrue();

        var reloaded = await Reload(oldSaveData);
        AssertDictionaryWithNull(reloaded.Elements.Get("player"));
    }

    [TestMethod]
    public async Task GameFile_WithADictionaryItemMissingItsValue_StillReportsTheError()
    {
        // Only a saved game reads a missing <value> as null; in a game file it is still a mistake
        var gameFile = Encoding.UTF8.GetString(File.ReadAllBytes("nullincollectionssavetest.aslx"))
            .Replace("<inherit name=\"defaultplayer\" />",
                "<inherit name=\"defaultplayer\" />\n      <broken type=\"dictionary\"><item><key>k</key></item></broken>");
        var worldModel = Helpers.CreateWorldModel(
            new GameData(Encoding.UTF8.GetBytes(gameFile), "nullincollectionssavetest.aslx"));

        (await worldModel.Initialise(_player.Object)).ShouldBeFalse();
        worldModel.Errors.ShouldContain(e => e.Contains("Missing value in dictionary"));
    }

    // https://github.com/textadventures/quest/issues/3282 - a null in a string list or string
    // dictionary was saved as an empty <value>, so it came back as ""
    [TestMethod]
    public async Task NullsInStringListsAndDictionariesSurviveSaveAndReload()
    {
        var saveData = await SaveGameWithNulls("addstringnulls");

        var reloaded = await Reload(saveData);
        var playerObject = reloaded.Elements.Get("player");

        var list = playerObject.Fields.GetAsType<QuestList<string>>("nullstringlist");
        list.ShouldNotBeNull();
        list.Count.ShouldBe(3);
        list[0].ShouldBe("a");
        list[1].ShouldBeNull();
        list[2].ShouldBe("c");

        var dictionary = playerObject.Fields.GetAsType<QuestDictionary<string>>("nullstringdictionary");
        dictionary.ShouldNotBeNull();
        dictionary.Count.ShouldBe(3);
        dictionary["before"].ShouldBe("x");
        dictionary.ContainsKey("target").ShouldBeTrue();
        dictionary["target"].ShouldBeNull();
        dictionary["after"].ShouldBe("y");
    }

    [TestMethod]
    public async Task SaveWrittenBeforeTheFix_WithAnEmptyStringForANull_StillLoadsAsAnEmptyString()
    {
        // Before the fix, a null in a string list or dictionary was saved as an empty <value>
        var saveData = await SaveGameWithNulls("addstringnulls");
        var oldSaveData = Regex.Replace(saveData, @"<value type=""null""\s*/>", "<value></value>");
        oldSaveData.ShouldNotContain("type=\"null\"");

        var reloaded = await Reload(oldSaveData);
        var playerObject = reloaded.Elements.Get("player");
        playerObject.Fields.GetAsType<QuestList<string>>("nullstringlist")![1].ShouldBe("");
        playerObject.Fields.GetAsType<QuestDictionary<string>>("nullstringdictionary")!["target"].ShouldBe("");
    }

    // A null in an object dictionary or script dictionary made the save throw
    [TestMethod]
    public async Task NullsInObjectAndScriptDictionariesSurviveSaveAndReload()
    {
        var saveData = await SaveGameWithNulls("addobjectandscriptnulls");

        var reloaded = await Reload(saveData);
        var playerObject = reloaded.Elements.Get("player");

        var objects = playerObject.Fields.GetAsType<QuestDictionary<Element>>("nullobjectdictionary");
        objects.ShouldNotBeNull();
        objects.Count.ShouldBe(3);
        objects["before"].ShouldBe(playerObject);
        objects.ContainsKey("target").ShouldBeTrue();
        objects["target"].ShouldBeNull();
        objects["after"].ShouldBe(reloaded.Elements.Get("start"));

        var scripts = playerObject.Fields.GetAsType<QuestDictionary<IScript>>("nullscriptdictionary");
        scripts.ShouldNotBeNull();
        scripts.ContainsKey("target").ShouldBeTrue();
        scripts["target"].ShouldBeNull();
    }

    // An object list has no way to save a null. In a 620 or later game, one that belongs to an
    // attribute refuses it, so the error is on the line that added it. An older game takes it, as
    // it did before 620, and only the save fails, with an error that names the attribute. An
    // object list in a local variable takes one in any game.
    [TestMethod]
    [DataRow("580")]
    [DataRow("620")]
    public async Task ALocalObjectList_StillTakesANull(string aslVersion)
    {
        var worldModel = await StartGame(aslVersion);
        var errors = new List<string>();
        worldModel.LogError += ex => errors.Add(ex.Message);

        await worldModel.SendCommand("addnulltolocalobjectlist");

        errors.ShouldBeEmpty();
    }

    [TestMethod]
    [DataRow("addnulltostoredobjectlist", "Cannot add null to an object list that belongs to 'player'")]
    [DataRow("storeobjectlistwithnull", "Cannot store an object list that contains null in 'player.nullobjectlist'")]
    public async Task From620_AnObjectListInAnAttribute_RefusesANull_AndTheGameStillSaves(
        string command, string expectedError)
    {
        var worldModel = await StartGame("620");
        var errors = new List<string>();
        worldModel.LogError += ex => errors.Add(ex.Message);

        await worldModel.SendCommand(command);

        errors.ShouldHaveSingleItem();
        errors[0].ShouldContain(expectedError);

        var saveData = worldModel.Save(SaveMode.SavedGame, html: null);
        var reloaded = await Reload(saveData);
        var stored = reloaded.Elements.Get("player").Fields.Get("nullobjectlist");
        (stored is null or QuestList<Element> { Count: 0 }).ShouldBeTrue();
    }

    [TestMethod]
    [DataRow("addnulltostoredobjectlist")]
    [DataRow("storeobjectlistwithnull")]
    public async Task Before620_AnObjectListInAnAttribute_TakesANull_AndTheSaveNamesTheAttribute(
        string command)
    {
        var worldModel = await StartGame("580");
        var errors = new List<string>();
        worldModel.LogError += ex => errors.Add(ex.Message);

        await worldModel.SendCommand(command);

        errors.ShouldBeEmpty();
        worldModel.Elements.Get("player").Fields.GetAsType<QuestList<Element>>("nullobjectlist")!
            .ShouldContain((Element) null!);

        var ex = Should.Throw<Exception>(() => worldModel.Save(SaveMode.SavedGame, html: null));
        ex.Message.ShouldContain("Cannot save 'player.nullobjectlist': an object list can't hold null");
    }

    [TestMethod]
    [DataRow("580")]
    [DataRow("620")]
    public async Task AnObjectListNestedInAList_WithANull_TheSaveSaysWhy(string aslVersion)
    {
        var worldModel = await StartGame(aslVersion);
        var errors = new List<string>();
        worldModel.LogError += ex => errors.Add(ex.Message);

        await worldModel.SendCommand("nestobjectlistwithnull");

        errors.ShouldBeEmpty();
        var ex = Should.Throw<Exception>(() => worldModel.Save(SaveMode.SavedGame, html: null));
        ex.Message.ShouldContain("Cannot save an object list that holds null");
    }

    private async Task<string> SaveGameWithNulls(string command = "addnulls")
    {
        var worldModel = await StartGame();
        worldModel.LogError += ex => throw ex;
        await worldModel.SendCommand(command);

        return worldModel.Save(SaveMode.SavedGame, html: null);
    }

    // The game file is ASL 580; aslVersion runs it as another version
    private async Task<WorldModel> StartGame(string aslVersion = "580")
    {
        var gameFile = Encoding.UTF8.GetString(File.ReadAllBytes("nullincollectionssavetest.aslx"))
            .Replace("<asl version=\"580\">", $"<asl version=\"{aslVersion}\">");
        var gameData = new GameData(Encoding.UTF8.GetBytes(gameFile), "nullincollectionssavetest.aslx");
        var worldModel = Helpers.CreateWorldModel(gameData);

        (await worldModel.Initialise(_player.Object)).ShouldBeTrue("Initialisation failed");
        await worldModel.Begin();
        return worldModel;
    }

    private async Task<WorldModel> Reload(string saveData)
    {
        var reloaded = Helpers.CreateWorldModel(
            new GameData(Encoding.UTF8.GetBytes(saveData), "nullincollectionssavetest.quest-save"));
        reloaded.LogError += ex => throw ex;
        (await reloaded.Initialise(_player.Object)).ShouldBeTrue("Initialisation failed after reload");
        await reloaded.Begin();
        return reloaded;
    }

    private static void AssertDictionaryWithNull(Element playerObject)
    {
        var dictionary = playerObject.Fields.GetAsType<QuestDictionary<object>>("nulldictionary");
        dictionary.ShouldNotBeNull();
        dictionary.Count.ShouldBe(3);
        dictionary["before"].ShouldBe(1);
        dictionary.ContainsKey("target").ShouldBeTrue();
        dictionary["target"].ShouldBeNull();
        dictionary["after"].ShouldBe(2);
    }
}
