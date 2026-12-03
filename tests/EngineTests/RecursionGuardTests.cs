using QuestViva.Engine;
using Shouldly;

namespace QuestViva.EngineTests;

// Regression test for a production incident: a "changed<field>" script that sets the field
// it's watching recurses through WorldModel.RunScriptAsync with no base case, eventually
// throwing a StackOverflowException. That exception can't be caught, so it killed the whole
// WebPlayer process - and every other player connected to it - instead of just failing the
// one script. WorldModel.RunScriptAsync now caps recursion depth and throws a normal,
// catchable exception once it's exceeded.
[TestClass]
public class RecursionGuardTests
{
    [TestMethod]
    public async Task ChangedFieldScript_SetsSameField_FailsGracefullyInsteadOfCrashing()
    {
        var driver = await GameDriver.LoadAsync("recursiontest.aslx");

        var ex = await Should.ThrowAsync<Exception>(() => driver.SendCommandAsync("triggerrecursion"));

        ex.InnerException.ShouldNotBeNull();
        ex.InnerException.Message.ShouldContain("Script execution depth exceeded");
    }

    // Repeated script errors must not end the game (#3226). The engine used to end a session
    // after its 20th script error, to protect the shared WebPlayer process from a session that
    // failed on every turn. Games now run client-side, so a recurring bug only costs the player
    // an error message per turn, not the whole session.
    [TestMethod]
    public async Task RepeatedScriptErrors_DoNotEndTheGame()
    {
        var driver = await GameDriver.LoadAsync("recursiontest.aslx");

        for (var i = 0; i < 30; i++)
        {
            var ex = await Should.ThrowAsync<Exception>(() => driver.SendCommandAsync("triggerrecursion"));
            ex.InnerException.ShouldNotBeNull();
            ex.InnerException.Message.ShouldContain("Script execution depth exceeded");
        }

        driver.State.ShouldNotBe(GameState.Finished);

        // Scripts still run after all those errors, rather than silently doing nothing.
        var output = await driver.SendCommandAsync("triggerrealchange");
        output.ShouldContain(line => line.Contains("after real change"));
    }
}
