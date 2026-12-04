using System.Text;
using System.Text.RegularExpressions;
using Moq;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Engine.GameLoader;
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

    private async Task<string> SaveGameWithNulls()
    {
        var gameData = new GameData(File.ReadAllBytes("nullincollectionssavetest.aslx"),
            "nullincollectionssavetest.aslx");
        var worldModel = Helpers.CreateWorldModel(gameData);
        worldModel.LogError += ex => throw ex;

        (await worldModel.Initialise(_player.Object)).ShouldBeTrue("Initialisation failed");
        await worldModel.Begin();
        await worldModel.SendCommand("addnulls");

        return worldModel.Save(SaveMode.SavedGame, html: null);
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
