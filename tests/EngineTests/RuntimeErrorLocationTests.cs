using System.Text;
using QuestViva.Common;
using QuestViva.Engine;
using Shouldly;

namespace QuestViva.EngineTests;

// A script error says which element and attribute it happened in, and which statement (#2335),
// for the Editor's play-test to link to, and what called that script (#3403).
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
          <command name="callouter">
            <pattern>callouter</pattern>
            <script><![CDATA[
              msg ("start")
              if (true) {
                outer
              }
            ]]></script>
          </command>
          <command name="callremove">
            <pattern>callremove</pattern>
            <script><![CDATA[
              object = NewObjectList()
              do (remove, "script")
            ]]></script>
          </command>
          <command name="callwait">
            <pattern>callwait</pattern>
            <script><![CDATA[
              waiter
              msg ("done")
            ]]></script>
          </command>
          <command name="loop">
            <pattern>loop</pattern>
            <script><![CDATA[
              while (checkonce ()) {
                msg ("in body")
              }
            ]]></script>
          </command>
          <function name="waiter"><![CDATA[
            wait {
              msg (nosuchwait.alias)
            }
          ]]></function>
          <function name="checkonce" type="boolean"><![CDATA[
            if (GetBoolean (game, "checked")) {
              msg (nosuchcheck.alias)
            }
            game.checked = true
            return (true)
          ]]></function>
          <function name="outer"><![CDATA[
            y = 2
            broken
          ]]></function>
          <function name="broken"><![CDATA[
            x = 1
            msg (nosuchfunctionthing.alias)
          ]]></function>
        </asl>
        """), "errortest.aslx");

    private static async Task<RuntimeError> ErrorFromAsync(string command)
    {
        var (_, errors) = await ErrorsFromAsync(command);
        return errors.ShouldHaveSingleItem();
    }

    private static async Task<(GameDriver Driver, List<RuntimeError> Errors)> ErrorsFromAsync(string command,
        GameData? game = null)
    {
        var driver = await GameDriver.LoadAsync(game ?? Game());
        var errors = new List<RuntimeError>();
        driver.Model.RuntimeErrorPrinted += errors.Add;
        // GameDriver throws once the turn is over when a script logged an error
        await Should.ThrowAsync<Exception>(() => driver.SendCommandAsync(command));
        return (driver, errors);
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
        // Core's parser ran the command, which says nothing about this game
        error.CalledFrom.ShouldBeNull();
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

    [TestMethod]
    public async Task AFunctionCalledByAFunction_SaysBothCallers_NearestFirst()
    {
        var error = await ErrorFromAsync("callouter");

        error.Element.ShouldBe("broken");
        error.Statement.ShouldBe("msg (nosuchfunctionthing.alias)");
        var frames = error.CalledFrom.ShouldNotBeNull();
        frames.Length.ShouldBe(2);
        frames[0].ShouldBe(new RuntimeErrorFrame("function", "outer", "script", null, null, "broken"));
        frames[1].ShouldBe(new RuntimeErrorFrame("command", "callouter", "script", null, null, "outer"));
    }

    [TestMethod]
    public async Task ACoreScriptRunByTheGame_SaysTheGamesCall()
    {
        // As reported: the game runs the remove command's script without the 'multiple' variable
        // that matching the command sets, so the error is in Core, and the fault in the caller.
        var error = await ErrorFromAsync("callremove");

        error.Element.ShouldBe("remove");
        error.Filename.ShouldNotBeNull();
        error.Message.ShouldContain("multiple");
        var frame = error.CalledFrom.ShouldNotBeNull().ShouldHaveSingleItem();
        frame.ShouldBe(new RuntimeErrorFrame("command", "callremove", "script", null, null, "do (remove, \"script\")"));
    }

    [TestMethod]
    public async Task AWaitCallbacksError_QuotesTheCallAsItWasMade()
    {
        var driver = await GameDriver.LoadAsync(Game());
        var errors = new List<RuntimeError>();
        driver.Model.RuntimeErrorPrinted += errors.Add;
        await driver.SendCommandAsync("callwait");
        await Should.ThrowAsync<Exception>(() => driver.FinishWaitAsync());

        var error = errors.ShouldHaveSingleItem();
        error.Element.ShouldBe("waiter");
        error.Statement.ShouldBe("msg (nosuchwait.alias)");
        // Not "msg (\"done\")", which the command had moved on to by the time the wait ended
        error.CalledFrom.ShouldNotBeNull().ShouldHaveSingleItem().Statement.ShouldBe("waiter");
    }

    [TestMethod]
    public async Task AWhileConditionCalledAfterItsBody_IsQuotedAsTheWhile()
    {
        var (_, errors) = await ErrorsFromAsync("loop");

        var error = errors.First();
        error.Element.ShouldBe("checkonce");
        var frame = error.CalledFrom.ShouldNotBeNull().ShouldHaveSingleItem();
        frame.Element.ShouldBe("loop");
        frame.Statement!.ShouldStartWith("while (checkonce ())");
    }

    [TestMethod]
    public async Task AScriptTheEngineRunsAfterAWait_HasNoCaller()
    {
        // Before v580 the engine's FinishTurn waits for the wait to end, and then runs from the
        // wait's own task, which started in the command's script. Its turn script isn't called
        // from the command.
        var game = new GameData(Encoding.UTF8.GetBytes("""
            <asl version="550">
              <include ref="English.aslx" />
              <include ref="Core.aslx" />
              <game name="turnerror"/>
              <object name="room">
                <isroom/>
                <object name="player"><inherit name="editor_player"/></object>
              </object>
              <turnscript name="failing">
                <enabled/>
                <script><![CDATA[
                  if (GetBoolean (game, "waited")) {
                    msg (nosuchturn.alias)
                  }
                ]]></script>
              </turnscript>
              <command name="waitcmd">
                <pattern>waitcmd</pattern>
                <script><![CDATA[
                  wait {
                    game.waited = true
                    // Core's HandleCommand has run the turn scripts already: run them again
                    game.runturnscripts = true
                  }
                ]]></script>
              </command>
            </asl>
            """), "turnerror.aslx");
        var driver = await GameDriver.LoadAsync(game);
        var errors = new List<RuntimeError>();
        driver.Model.RuntimeErrorPrinted += errors.Add;
        await driver.SendCommandAsync("waitcmd");
        await Should.ThrowAsync<Exception>(() => driver.FinishWaitAsync());

        var error = errors.ShouldHaveSingleItem();
        error.Element.ShouldBe("failing");
        error.CalledFrom.ShouldBeNull();
    }

    [TestMethod]
    public void ErrorsWithTheSameCallers_AreEqual()
    {
        RuntimeError Error() => new("bad", CalledFrom: [new RuntimeErrorFrame("command", "c", "script", null, null, "f")]);

        Error().ShouldBe(Error());
        Error().GetHashCode().ShouldBe(Error().GetHashCode());
        Error().ShouldNotBe(Error() with { CalledFrom = null });
    }
}
