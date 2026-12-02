using System.Text;
using Moq;
using QuestViva.Common;
using QuestViva.Engine;
using QuestViva.Engine.Scripts;
using Shouldly;

namespace QuestViva.EngineTests;

// A script attribute is only parsed the first time it runs (#2864). Loading used to parse every
// one anyway, because Fields.Set asked each new LazyLoadScript questions that made it parse.
[TestClass]
public class LazyScriptParsingTests
{
    private static GameData Game(string extra) => new(Encoding.UTF8.GetBytes($$"""
        <asl version="620">
          <include ref="English.aslx" />
          <include ref="Core.aslx" />
          <game name="lazytest"/>
          <object name="room">
            <isroom/>
            <object name="player"><inherit name="editor_player"/></object>
            <object name="box">
              <shout type="script"><![CDATA[
                if (true) {
                  msg ("box shouts")
                }
              ]]></shout>
            </object>
          </object>
          <function name="neverrun"><![CDATA[
            if (true) {
              msg ("never")
            }
            else {
              msg ("still never")
            }
          ]]></function>
          <function name="shout" parameters="o"><![CDATA[
            do (o, "shout")
          ]]></function>
          {{extra}}
        </asl>
        """), "lazytest.aslx");

    private static LazyLoadScript Script(WorldModel model, string element, string attribute) =>
        model.Elements.Get(element).Fields.Get(attribute).ShouldBeOfType<LazyLoadScript>();

    [TestMethod]
    public async Task ScriptsThatHaveNotRun_AreStillUnparsed_AfterTheGameStarts()
    {
        var driver = await GameDriver.LoadAsync(Game(""));

        Script(driver.Model, "neverrun", "script").UnparsedScript.ShouldNotBeNull();
        Script(driver.Model, "box", "shout").UnparsedScript.ShouldNotBeNull();
    }

    [TestMethod]
    public async Task AScript_IsParsedWhenItFirstRuns_AndKeepsWhatFieldsSetGaveIt()
    {
        var driver = await GameDriver.LoadAsync(Game(""));
        var model = driver.Model;
        var shout = Script(model, "box", "shout");
        var owner = shout.Owner;
        var undoLog = shout.UndoLog;
        owner.ShouldBe(model.Elements.Get("box"));

        shout.UnparsedScript.ShouldNotBeNull();
        await model.EvaluateAsync("shout(box)");

        shout.UnparsedScript.ShouldBeNull();
        shout.Owner.ShouldBe(owner);
        shout.UndoLog.ShouldBe(undoLog);
        shout.Locked.ShouldBeFalse();
    }

    [TestMethod]
    public async Task CloningAnObject_WhoseScriptHasNotRun_GivesAWorkingScript()
    {
        var driver = await GameDriver.LoadAsync(Game(""));
        var model = driver.Model;

        var clone = (Element) (await model.EvaluateAsync("CloneObject(box)"))!;
        var cloned = Script(model, clone.Name, "shout");
        cloned.UnparsedScript.ShouldNotBeNull();

        await model.EvaluateAsync($"shout({clone.Name})");

        cloned.UnparsedScript.ShouldBeNull();
    }

    [TestMethod]
    public async Task AnUnrecognisedCommand_FailsWhenTheScriptRuns_NotWhenTheGameLoads()
    {
        // Until #2864 a top-level unrecognised command stopped the game loading, though the same
        // line inside an "if" only failed when it ran. Now both fail when they run.
        var model = new WorldModel(Game("""
            <function name="broken"><![CDATA[
              this is not a command
            ]]></function>
            """), null);
        var errors = new List<Exception>();
        model.LogError += errors.Add;

        (await model.Initialise(new Mock<IPlayer>().Object)).ShouldBeTrue();
        await model.BeginAsync();
        errors.ShouldBeEmpty();

        await model.EvaluateAsync("broken()");
        errors.ShouldContain(e => e.Message.Contains("this is not a command"));
    }
}
