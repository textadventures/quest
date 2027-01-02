using System.Text;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.PlayerCore;

namespace QuestViva.PlayerCoreTests;

[TestClass]
public class CommandWordsTests
{
    private static async Task<WorldModel> LoadGame(string languageLibrary, string extra = "")
    {
        var aslx = $"""
            <asl version="610">
              <include ref="{languageLibrary}"/>
              <include ref="Core.aslx"/>
              <game name="Command words test"/>
              <object name="room">
                <inherit name="editor_room"/>
                <object name="player">
                  <inherit name="defaultplayer"/>
                </object>
              </object>
              {extra}
            </asl>
            """;
        var worldModel = new WorldModel(new GameData(Encoding.UTF8.GetBytes(aslx), "game.aslx"), null);
        Assert.IsTrue(await worldModel.InitialiseEdit());
        return worldModel;
    }

    [TestMethod]
    public async Task EnglishWords()
    {
        var game = await LoadGame("English.aslx");
        Assert.AreEqual("look", CommandWords.Get(game, "look"));
        Assert.AreEqual("i", CommandWords.Get(game, "inventory"));
        Assert.AreEqual("wait", CommandWords.Get(game, "wait"));
    }

    [TestMethod]
    public async Task TheGamesLanguage()
    {
        var game = await LoadGame("Deutsch.aslx");
        Assert.AreEqual("schau", CommandWords.Get(game, "look"));
        Assert.AreEqual("warte", CommandWords.Get(game, "wait"));
    }

    [TestMethod]
    public async Task SkipsAlternativesThatArentPlainWords()
    {
        var game = await LoadGame("English.aslx",
            """<command name="sing" pattern="^sing (?&lt;text&gt;.*)$|^hum$"><script/></command>""");
        Assert.AreEqual("hum", CommandWords.Get(game, "sing"));
    }

    [TestMethod]
    public async Task NoSuchCommand()
    {
        var game = await LoadGame("English.aslx");
        Assert.IsNull(CommandWords.Get(game, "dance"));
        Assert.IsNull(CommandWords.Get(game, "room"));
        Assert.IsNull(CommandWords.Get(null, "look"));
    }
}
