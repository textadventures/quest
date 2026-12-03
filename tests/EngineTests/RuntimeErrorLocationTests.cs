using System.Text;
using QuestViva.Common;
using QuestViva.Engine;
using Shouldly;

namespace QuestViva.EngineTests;

// A script error says which element and attribute it happened in, and which statement (#2335),
// for the Editor's play-test to link to.
[TestClass]
public class RuntimeErrorLocationTests
{
    private static GameData Game() => new(Encoding.UTF8.GetBytes("""
        <asl version="620">
          <include ref="English.aslx" />
          <include ref="Core.aslx" />
          <game name="errortest"/>
          <type name="talker">
            <speak type="script"><![CDATA[
              msg ("Hello")
              msg (nosuchthing.alias)
            ]]></speak>
          </type>
          <object name="room">
            <isroom/>
            <object name="player"><inherit name="editor_player"/></object>
            <object name="cindy"><inherit name="talker"/></object>
            <object name="shop">
              <giveto type="scriptdictionary">
                <item key="coin"><![CDATA[
                  msg (nosuchcoin.alias)
                ]]></item>
              </giveto>
            </object>
          </object>
          <command name="nested">
            <pattern>nested</pattern>
            <script><![CDATA[
              if (true) {
                msg ("before")
                if (true) {
                  msg (nested.thing.alias)
                }
              }
            ]]></script>
          </command>
          <command name="speak">
            <pattern>speak</pattern>
            <script>do (cindy, "speak")</script>
          </command>
          <command name="give">
            <pattern>give</pattern>
            <script>invoke (ScriptDictionaryItem (shop.giveto, "coin"))</script>
          </command>
          <command name="callbroken">
            <pattern>callbroken</pattern>
            <script>broken</script>
          </command>
          <command name="later">
            <pattern>later</pattern>
            <script><![CDATA[
              on ready {
                msg (nosuchlater.alias)
              }
            ]]></script>
          </command>
          <function name="broken"><![CDATA[
            x = 1
            msg (nosuchfunctionthing.alias)
          ]]></function>
        </asl>
        """), "errortest.aslx");

    private static async Task<RuntimeError> ErrorFromAsync(string command)
    {
        var driver = await GameDriver.LoadAsync(Game());
        var errors = new List<RuntimeError>();
        driver.Model.RuntimeErrorPrinted += errors.Add;
        // GameDriver throws once the turn is over when a script logged an error
        await Should.ThrowAsync<Exception>(() => driver.SendCommandAsync(command));
        return errors.ShouldHaveSingleItem();
    }

    [TestMethod]
    public async Task ACommandsError_SaysTheCommandAndTheInnermostStatement()
    {
        var error = await ErrorFromAsync("nested");

        error.Kind.ShouldBe("command");
        error.Element.ShouldBe("nested");
        error.Attribute.ShouldBe("script");
        error.Filename.ShouldBeNull();
        error.Object.ShouldBeNull();
        error.Statement.ShouldBe("msg (nested.thing.alias)");
        error.Message.ShouldContain("nested.thing.alias");
    }

    [TestMethod]
    public async Task AFunctionsError_IsPutDownToTheFunction_NotItsCaller()
    {
        var error = await ErrorFromAsync("callbroken");

        error.Kind.ShouldBe("function");
        error.Element.ShouldBe("broken");
        error.Attribute.ShouldBe("script");
        error.Statement.ShouldBe("msg (nosuchfunctionthing.alias)");
    }

    [TestMethod]
    public async Task AnInheritedScriptsError_SaysTheTypeAndTheObject()
    {
        var error = await ErrorFromAsync("speak");

        error.Kind.ShouldBe("type");
        error.Element.ShouldBe("talker");
        error.Attribute.ShouldBe("speak");
        error.Object.ShouldBe("cindy");
        error.Statement.ShouldBe("msg (nosuchthing.alias)");
    }

    [TestMethod]
    public async Task AScriptDictionaryItemsError_SaysTheItem()
    {
        var error = await ErrorFromAsync("give");

        error.Kind.ShouldBe("object");
        error.Element.ShouldBe("shop");
        error.Attribute.ShouldBe("giveto[\"coin\"]");
    }

    [TestMethod]
    public async Task AnOnReadyCallbacksError_IsPutDownToTheScriptItIsIn()
    {
        var error = await ErrorFromAsync("later");

        error.Element.ShouldBe("later");
        error.Attribute.ShouldBe("script");
        error.Statement.ShouldBe("msg (nosuchlater.alias)");
    }
}
