using System.Text;
using Moq;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Engine.Scripts;
using Shouldly;

namespace QuestViva.EngineTests;

// A scriptdictionary item can be written with a key attribute (what GameSaver writes) or with
// <key>/<value> children, the shape every other dictionary type uses (issue #2378).
[TestClass]
public class ScriptDictionaryLoaderTests
{
    [TestMethod]
    public async Task KeyAttributeFormLoads()
    {
        var useon = await LoadUseOn("""
                                    <useon type="scriptdictionary">
                                      <item key="knife">msg ("cut")</item>
                                      <item key="rope">msg ("tie")</item>
                                    </useon>
                                    """);

        useon.Keys.ShouldBe(["knife", "rope"]);
        useon["knife"].Save().ShouldContain("msg (\"cut\")");
        useon["rope"].Save().ShouldContain("msg (\"tie\")");
    }

    [TestMethod]
    public async Task KeyValueElementFormLoads()
    {
        var useon = await LoadUseOn("""
                                    <useon type="scriptdictionary">
                                      <item>
                                        <key>knife</key>
                                        <value>msg ("cut")</value>
                                      </item>
                                      <item><key>rope</key><value>msg ("tie")</value></item>
                                    </useon>
                                    """);

        useon.Keys.ShouldBe(["knife", "rope"]);
        useon["knife"].Save().ShouldContain("msg (\"cut\")");
        useon["rope"].Save().ShouldContain("msg (\"tie\")");
    }

    [TestMethod]
    public async Task BothFormsCanBeMixedInOneDictionary()
    {
        var useon = await LoadUseOn("""
                                    <useon type="scriptdictionary">
                                      <item key="knife">msg ("cut")</item>
                                      <item><key>rope</key><value>msg ("tie")</value></item>
                                    </useon>
                                    """);

        useon.Keys.ShouldBe(["knife", "rope"]);
    }

    [TestMethod]
    public async Task CDataScriptBodiesLoadInBothForms()
    {
        var useon = await LoadUseOn("""
                                    <useon type="scriptdictionary">
                                      <item key="knife"><![CDATA[if (1 < 2) { msg ("<b>cut</b>") }]]></item>
                                      <item>
                                        <key>rope</key>
                                        <value><![CDATA[if (1 < 2) { msg ("<i>tie</i>") }]]></value>
                                      </item>
                                    </useon>
                                    """);

        useon["knife"].Save().ShouldContain("<b>cut</b>");
        useon["rope"].Save().ShouldContain("<i>tie</i>");
    }

    [TestMethod]
    public async Task EmptyItemValueGivesEmptyScript()
    {
        var useon = await LoadUseOn("""
                                    <useon type="scriptdictionary">
                                      <item key="knife"/>
                                      <item><key>rope</key></item>
                                    </useon>
                                    """);

        useon.Keys.ShouldBe(["knife", "rope"]);
    }

    [TestMethod]
    public async Task NestedScriptDictionaryInsideDictionaryLoadsInBothForms()
    {
        var (worldModel, ok) = await LoadGame("""
                                              <nested type="dictionary">
                                                <item>
                                                  <key>byattribute</key>
                                                  <value type="scriptdictionary">
                                                    <item key="knife">msg ("cut")</item>
                                                  </value>
                                                </item>
                                                <item>
                                                  <key>byelement</key>
                                                  <value type="scriptdictionary">
                                                    <item>
                                                      <key>rope</key>
                                                      <value><![CDATA[msg ("<i>tie</i>")]]></value>
                                                    </item>
                                                  </value>
                                                </item>
                                              </nested>
                                              """);

        ok.ShouldBeTrue(string.Join("; ", worldModel.Errors));
        var nested = worldModel.Elements.Get("room").Fields.Get("nested").ShouldBeOfType<QuestDictionary<object>>();
        var byAttribute = nested["byattribute"].ShouldBeOfType<QuestDictionary<IScript>>();
        byAttribute["knife"].Save().ShouldContain("msg (\"cut\")");
        var byElement = nested["byelement"].ShouldBeOfType<QuestDictionary<IScript>>();
        byElement["rope"].Save().ShouldContain("<i>tie</i>");
    }

    [TestMethod]
    public async Task UnexpectedElementGivesErrorShowingBothShapes()
    {
        var (worldModel, ok) = await LoadGame("""
                                              <useon type="scriptdictionary">
                                                <entry key="knife">msg ("cut")</entry>
                                              </useon>
                                              """);

        ok.ShouldBeFalse();
        worldModel.Errors.ShouldContain(e =>
            e.Contains("Invalid element 'entry'")
            && e.Contains("room.useon")
            && e.Contains("<item key=\"name\">script</item> or <item><key>name</key><value>script</value></item>"));
    }

    [TestMethod]
    public async Task UnexpectedChildOfItemGivesErrorShowingBothShapes()
    {
        var (worldModel, ok) = await LoadGame("""
                                              <useon type="scriptdictionary">
                                                <item><name>knife</name><value>msg ("cut")</value></item>
                                              </useon>
                                              """);

        ok.ShouldBeFalse();
        worldModel.Errors.ShouldContain(e =>
            e.Contains("Invalid element 'name'")
            && e.Contains("<item><key>name</key><value>script</value></item>"));
    }

    [TestMethod]
    public async Task DuplicateKeyIsALoadError()
    {
        var (worldModel, ok) = await LoadGame("""
                                              <useon type="scriptdictionary">
                                                <item key="knife">msg ("cut")</item>
                                                <item><key>knife</key><value>msg ("again")</value></item>
                                              </useon>
                                              """);

        ok.ShouldBeFalse();
        worldModel.Errors.ShouldContain(e => e.Contains("Duplicate key 'knife'") && e.Contains("room.useon"));
    }

    private static async Task<QuestDictionary<IScript>> LoadUseOn(string attributeXml)
    {
        var (worldModel, ok) = await LoadGame(attributeXml);
        ok.ShouldBeTrue(string.Join("; ", worldModel.Errors));
        return worldModel.Elements.Get("room").Fields.Get("useon").ShouldBeOfType<QuestDictionary<IScript>>();
    }

    private static async Task<(WorldModel worldModel, bool ok)> LoadGame(string attributeXml)
    {
        var xml = $"""
                   <asl version="580">
                     <include ref="English.aslx" />
                     <include ref="Core.aslx" />
                     <game name="test"/>
                     <object name="room">
                       <object name="player">
                         <inherit name="defaultplayer" />
                       </object>
                       {attributeXml}
                     </object>
                   </asl>
                   """;

        var gameData = new GameData(Encoding.UTF8.GetBytes(xml), "test.aslx");
        var worldModel = Helpers.CreateWorldModel(gameData);

        var player = new Mock<IPlayer>();
        var ok = await worldModel.Initialise(player.Object);
        return (worldModel, ok);
    }
}
