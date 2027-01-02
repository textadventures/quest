using QuestViva.Engine;
using QuestViva.Engine.Scripts;
using Shouldly;

namespace QuestViva.EngineTests;

// Regression test for issue #2245: "do (obj, action)" with an action the object doesn't have
// used to fail with a bare NullReferenceException instead of a clear error naming the object
// and action.
[TestClass]
public class DoActionScriptTests
{
    [TestMethod]
    public async Task DoWithMissingActionThrowsClearError()
    {
        var worldModel = Helpers.CreateWorldModel();
        var scriptContext = new ScriptContext(worldModel);
        var scriptFactory = new ScriptFactory(worldModel);
        worldModel.GetElementFactory(ElementType.Object).Create("obj");

        var script = scriptFactory.CreateScript("do (obj, \"missingaction\")", scriptContext);

        var ex = await Should.ThrowAsync<Exception>(() => script.ExecuteAsync(new Context()));
        ex.Message.ShouldContain("obj");
        ex.Message.ShouldContain("missingaction");
    }

    // Issue #2329: a verb set to "Print a message" is a string attribute. "do" prints it, as
    // typing the verb does, instead of throwing "has no action called".
    [TestMethod]
    public async Task DoWithStringVerbPrintsTheMessageThroughTheTextProcessor()
    {
        var driver = await GameDriver.LoadAsync("doverbtest.aslx");

        // Skip the first line, the echoed command
        var output = string.Join("\n", (await driver.SendCommandAsync("dosit")).Skip(1));
        var typed = string.Join("\n", (await driver.SendCommandAsync("sit on sofa")).Skip(1));

        output.ShouldContain("The sofa is comfy.");
        output.ShouldNotContain("{object:sofa}");
        output.ShouldBe(typed);
    }

    [TestMethod]
    public async Task DoWithScriptVerbStillRunsTheScript()
    {
        var driver = await GameDriver.LoadAsync("doverbtest.aslx");

        string.Join("\n", await driver.SendCommandAsync("dokick")).ShouldContain("You kick the sofa.");
    }

    [TestMethod]
    public async Task DoWithScriptDictionaryVerbSaysWhyItCannotRunIt()
    {
        var driver = await GameDriver.LoadAsync("doverbtest.aslx");

        var ex = await Should.ThrowAsync<Exception>(() => driver.SendCommandAsync("dotie"));
        var message = (ex.InnerException ?? ex).Message;
        message.ShouldContain("'sofa' has no action called 'tie'");
        message.ShouldContain("used with another object");
    }
}
