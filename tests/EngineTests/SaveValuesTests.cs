using System.Globalization;
using System.Text;
using Moq;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Engine.GameLoader;

namespace QuestViva.EngineTests;

// Values that used to be saved in a form the loader couldn't read back, or that failed the save:
// a very small or large double saved with an exponent (#3210), an int saved in the author's culture
// (#3212: sv-SE writes -5 with U+2212), and a string with a character XML can't hold (#3214).
[TestClass]
public class SaveValuesTests
{
    private CultureInfo _culture = null!;

    [TestInitialize]
    public void SaveCulture()
    {
        _culture = CultureInfo.CurrentCulture;
    }

    [TestCleanup]
    public void RestoreCulture()
    {
        CultureInfo.CurrentCulture = _culture;
    }

    // An Editor save is loaded again for editing, a saved game for playing.
    private static Task<bool> Initialise(WorldModel worldModel, SaveMode mode, IPlayer player)
    {
        return mode == SaveMode.Editor ? worldModel.InitialiseEdit() : worldModel.Initialise(player);
    }

    [TestMethod]
    [DataRow(SaveMode.SavedGame)]
    [DataRow(SaveMode.Editor)]
    public async Task ValuesSurviveSaveAndReload(SaveMode mode)
    {
        var player = new Mock<IPlayer>();
        var worldModel = Helpers.CreateWorldModel(
            new GameData(File.ReadAllBytes("savevaluestest.aslx"), "savevaluestest.aslx"));
        worldModel.LogError += ex => throw ex;
        Assert.IsTrue(await Initialise(worldModel, mode, player.Object), string.Join("; ", worldModel.Errors));
        // Set from here rather than by a script: Chr can't make half a surrogate pair.
        var fields = worldModel.Object("player").Fields;
        fields.Set("tiny", 1e-7);
        fields.Set("huge", 1e20);
        fields.Set("third", 1.0 / 3.0);
        fields.Set("negativeint", -5);
        fields.Set("negativedouble", -2.5);
        fields.Set("control", "a\u0001b");
        fields.Set("controlmarkup", "<b>\u0001\u001f</b>");
        fields.Set("lonesurrogate", "x\uD800y");
        fields.Set("surrogatepair", "x\uD83D\uDE00y");

        // Save as a Swedish author would: its culture writes a minus sign as U+2212.
        CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("sv-SE");
        var saveData = worldModel.Save(mode, html: null);
        CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;

        Assert.IsFalse(saveData.Contains("\u2212"), "The save contains U+2212");

        var reloaded = Helpers.CreateWorldModel(new GameData(Encoding.UTF8.GetBytes(saveData), "savevaluestest.aslx"));
        reloaded.LogError += ex => throw ex;
        Assert.IsTrue(await Initialise(reloaded, mode, player.Object), string.Join("; ", reloaded.Errors));

        var reloadedFields = reloaded.Object("player").Fields;
        Assert.AreEqual(1e-7, reloadedFields.Get("tiny"));
        Assert.AreEqual(1e20, reloadedFields.Get("huge"));
        Assert.AreEqual(1.0 / 3.0, reloadedFields.Get("third"));
        Assert.AreEqual(-5, reloadedFields.Get("negativeint"));
        Assert.AreEqual(-2.5, reloadedFields.Get("negativedouble"));
        // A character XML can't hold becomes U+FFFD, so that any XML parser can read the file.
        Assert.AreEqual("a\uFFFDb", reloadedFields.Get("control"));
        Assert.AreEqual("<b>\uFFFD\uFFFD</b>", reloadedFields.Get("controlmarkup"));
        Assert.AreEqual("x\uFFFDy", reloadedFields.Get("lonesurrogate"));
        Assert.AreEqual("x\uD83D\uDE00y", reloadedFields.Get("surrogatepair"));
    }

    // A file saved before the fix, with an int in a culture that writes U+2212 or puts a bidi mark
    // before the minus sign, still loads.
    [TestMethod]
    [DataRow("\u22125")]
    [DataRow("\u200E-5")]
    [DataRow("\u200F-5")]
    [DataRow("\u061C-5")]
    [DataRow("\u200E\u22125")]
    public async Task IntWithLocaleMinusSignLoads(string saved)
    {
        var game = File.ReadAllText("savevaluestest.aslx").Replace(
            "<inherit name=\"defaultplayer\" />",
            "<inherit name=\"defaultplayer\" />\n      <negativeint type=\"int\">" + saved + "</negativeint>");
        var worldModel = Helpers.CreateWorldModel(new GameData(Encoding.UTF8.GetBytes(game), "savevaluestest.aslx"));
        worldModel.LogError += ex => throw ex;
        Assert.IsTrue(await worldModel.Initialise(new Mock<IPlayer>().Object), "Initialisation failed");
        await worldModel.Begin();

        Assert.IsTrue(await worldModel.AssertAsync("player.negativeint = -5"));
    }
}
