using Shouldly;

namespace QuestViva.EngineTests;

// CancelTurnTimeout/CancelTimeout, and SetTurnTimeoutID/SetTimeoutID replacing a pending timeout
// with the same name (#2346).
[TestClass]
public class TimeoutTests
{
    private static async Task<GameDriver> Load()
    {
        var driver = await GameDriver.LoadAsync("timeouttest.aslx");
        driver.StartError.ShouldBeNull();
        return driver;
    }

    [TestMethod]
    public async Task TurnTimeoutRunsWhenNotCancelled()
    {
        var driver = await Load();
        (await driver.SendCommandAsync("arm")).ShouldNotContain("boom");
        (await driver.SendCommandAsync("wait")).ShouldContain("boom");
        (await driver.SendCommandAsync("wait")).ShouldNotContain("boom");
    }

    [TestMethod]
    public async Task CancelTurnTimeoutStopsItRunning()
    {
        var driver = await Load();
        await driver.SendCommandAsync("arm");
        (await driver.SendCommandAsync("cancel")).ShouldContain("pending: False");
        (await driver.SendCommandAsync("wait")).ShouldNotContain("boom");
        (await driver.SendCommandAsync("wait")).ShouldNotContain("boom");
    }

    [TestMethod]
    public async Task CancelledTurnTimeoutCanBeSetAgain()
    {
        var driver = await Load();
        await driver.SendCommandAsync("arm");
        await driver.SendCommandAsync("cancel");
        (await driver.SendCommandAsync("arm")).ShouldNotContain("boom");
        (await driver.SendCommandAsync("wait")).ShouldContain("boom");
    }

    [TestMethod]
    public async Task SettingAPendingTurnTimeoutAgainReplacesIt()
    {
        var driver = await Load();
        await driver.SendCommandAsync("arm");
        // Re-arming restarts the count, rather than raising an error.
        (await driver.SendCommandAsync("arm")).ShouldNotContain("boom");
        (await driver.SendCommandAsync("wait")).ShouldContain("boom");
        (await driver.SendCommandAsync("wait")).ShouldNotContain("boom");
    }

    [TestMethod]
    public async Task CancellingAMissingTimeoutDoesNothing()
    {
        var driver = await Load();
        (await driver.SendCommandAsync("cancelmissing")).ShouldContain("ok");
    }

    [TestMethod]
    public async Task CancelLeavesOtherElementsWithTheNameAlone()
    {
        var driver = await Load();
        var output = await driver.SendCommandAsync("cancelother");
        output.ShouldContain("lamp: True");
        output.ShouldContain("ordinary: True");
        output.ShouldContain("ordinarytimer: True");
    }

    [TestMethod]
    public async Task SettingATimeoutWithAnotherObjectsNameIsStillAnError()
    {
        var driver = await Load();
        var ex = await Should.ThrowAsync<Exception>(() => driver.SendCommandAsync("armlamp"));
        ex.InnerException!.Message.ShouldContain("There is already an existing object named lamp");
    }

    [TestMethod]
    public async Task TurnTimeoutCanReArmItselfByName()
    {
        var driver = await Load();
        await driver.SendCommandAsync("loop");
        for (var i = 0; i < 3; i++)
        {
            (await driver.SendCommandAsync("wait")).Count(line => line == "tick").ShouldBe(1);
        }
    }

    [TestMethod]
    public async Task TurnTimeoutCancelledByAnotherInTheSameTurnDoesNotRun()
    {
        var driver = await Load();
        var output = await driver.SendCommandAsync("sameturn");
        output.ShouldContain("aaa");
        output.ShouldNotContain("bbb");
        (await driver.SendCommandAsync("wait")).ShouldNotContain("bbb");
    }

    [TestMethod]
    public async Task TimeoutRunsWhenNotCancelled()
    {
        var driver = await Load();
        await driver.SendCommandAsync("armtimer");
        (await driver.TickUntilSuspendedAsync(6)).ShouldContain("bang");
        driver.Model.Elements.ContainsKey("bang").ShouldBeFalse();
    }

    [TestMethod]
    public async Task CancelTimeoutStopsItRunning()
    {
        var driver = await Load();
        await driver.SendCommandAsync("armtimer");
        (await driver.SendCommandAsync("canceltimer")).ShouldContain("pending: False");
        (await driver.TickUntilSuspendedAsync(6)).ShouldNotContain("bang");
    }

    [TestMethod]
    public async Task SettingAPendingTimeoutAgainReplacesIt()
    {
        var driver = await Load();
        await driver.SendCommandAsync("armtimer");
        await driver.SendCommandAsync("armtimer");
        var output = await driver.TickUntilSuspendedAsync(6);
        output.Count(line => line == "bang").ShouldBe(1);
    }

    [TestMethod]
    public async Task TimeoutCanReArmItselfByName()
    {
        var driver = await Load();
        await driver.SendCommandAsync("timerloop");
        for (var i = 0; i < 3; i++)
        {
            (await driver.TickUntilSuspendedAsync(6)).Count(line => line == "tock").ShouldBe(1);
        }
    }

    [TestMethod]
    public async Task TimeoutCancelledByAnotherDueOnTheSameTickDoesNotRun()
    {
        var driver = await Load();
        await driver.SendCommandAsync("samedue");
        var output = await driver.TickUntilSuspendedAsync(6);
        output.ShouldContain("first");
        output.ShouldNotContain("second");
    }
}
