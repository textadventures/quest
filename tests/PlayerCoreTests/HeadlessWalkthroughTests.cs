using QuestViva.Common;
using QuestViva.PlayerCore;

namespace QuestViva.PlayerCoreTests;

[TestClass]
public class HeadlessWalkthroughTests
{
    private static async Task<WalkthroughResult> RunAsync(string name, List<WalkthroughStep>? steps = null)
    {
        var session = await HeadlessSession.StartAsync(
            new GameData(File.ReadAllBytes("headless.aslx"), "headless.aslx"));
        return await HeadlessWalkthrough.RunAsync(session, name, steps == null ? null : steps.Add);
    }

    [TestMethod]
    public async Task ListsTheGamesWalkthroughs()
    {
        var session = await HeadlessSession.StartAsync(
            new GameData(File.ReadAllBytes("headless.aslx"), "headless.aslx"));
        CollectionAssert.Contains(HeadlessWalkthrough.Names(session).ToList(), "passes");
    }

    [TestMethod]
    public async Task CommandsMenusQuestionsAndAssertsPass()
    {
        var steps = new List<WalkthroughStep>();
        var result = await RunAsync("passes", steps);

        Assert.IsTrue(result.Passed, result.Failure);
        Assert.AreEqual(7, result.StepCount);
        Assert.AreEqual(7, result.StepsRun);
        Assert.IsTrue(steps.Single(s => s.Step.StartsWith("assert:")).AssertPassed);
        StringAssert.Contains(steps.Single(s => s.Step == "menu:g").Response!.Text, "chose g");
        StringAssert.Contains(steps.Single(s => s.Step == "answer:yes").Response!.Text, "answer True");
    }

    [TestMethod]
    public async Task TicksAndTheEndsOfWaitsAndMenusPass()
    {
        // A Preview saved as a walkthrough
        var steps = new List<WalkthroughStep>();
        var result = await RunAsync("savedpreview", steps);

        Assert.IsTrue(result.Passed, result.Failure);
        StringAssert.Contains(steps.Single(s => s.Step == "tick:10").Response!.Text, "tock");
        Assert.IsNull(steps.Single(s => s.Step == "wait:").Response);
        StringAssert.Contains(steps.Single(s => s.Step == "cancel:").Response!.Text, "chose");
    }

    [TestMethod]
    public async Task FailedAssertFailsAtThatStep()
    {
        var result = await RunAsync("failsassert");
        Assert.IsFalse(result.Passed);
        Assert.AreEqual(1, result.FailedStep);
        StringAssert.Contains(result.Failure, "lamp.parent = player");
    }

    [TestMethod]
    public async Task AssertThatCantBeEvaluatedFails()
    {
        var result = await RunAsync("badassert");
        Assert.AreEqual(1, result.FailedStep);
        StringAssert.Contains(result.Failure, "couldn't be evaluated");
    }

    [TestMethod]
    public async Task AssertFailedByAScriptErrorSaysSo()
    {
        var result = await RunAsync("asserterror");
        Assert.AreEqual(1, result.FailedStep);
        StringAssert.Contains(result.Failure, "Assert failed");
        StringAssert.Contains(result.Failure, "nosuchobject");
    }

    [TestMethod]
    public async Task ScriptErrorFails()
    {
        var result = await RunAsync("scripterror");
        Assert.AreEqual(1, result.FailedStep);
        StringAssert.StartsWith(result.Failure, "Script error:");
    }

    [TestMethod]
    public async Task MenuAnswerThatIsntAnOptionFails()
    {
        var result = await RunAsync("wrongmenukey");
        Assert.AreEqual(2, result.FailedStep);
        StringAssert.Contains(result.Failure, "isn't one of the menu's options");
    }

    [TestMethod]
    public async Task CommandWhileAMenuIsPendingFails()
    {
        var result = await RunAsync("unansweredmenu");
        Assert.AreEqual(2, result.FailedStep);
        StringAssert.Contains(result.Failure, "menu:<key>");
    }

    [TestMethod]
    public async Task InlineMenuAndQuestionAcceptTheNumberALinkSends()
    {
        // What recording captures when the player clicks a v600+ menu or question's links (#2377).
        var result = await RunAsync("inlinenumbers");
        Assert.IsTrue(result.Passed, result.Failure);
    }

    [TestMethod]
    public async Task CommandDismissesAnInlineMenuThatCanBeCancelledAndRuns()
    {
        var result = await RunAsync("inlinecancel");
        Assert.IsTrue(result.Passed, result.Failure);
    }

    [TestMethod]
    public async Task InlineMenuNumberThatIsntAnOptionFails()
    {
        var result = await RunAsync("inlinewrongnumber");
        Assert.AreEqual(2, result.FailedStep);
        StringAssert.Contains(result.Failure, "menu:<key>");
    }

    [TestMethod]
    public async Task MenuStepAnswersAScriptBlockMenu()
    {
        // ShowMenu (...) { } never calls IPlayer.ShowMenu, and a menu: step used to be swallowed by
        // its intercept along with every step after it (#2377).
        var result = await RunAsync("blockmenu");
        Assert.IsTrue(result.Passed, result.Failure);
    }

    [TestMethod]
    public async Task ScriptBlockMenuAnswerThatIsntAnOptionFails()
    {
        var result = await RunAsync("blockmenuwrongkey");
        Assert.AreEqual(2, result.FailedStep);
        StringAssert.Contains(result.Failure, "isn't one of the menu's options");
    }

    [TestMethod]
    public async Task MenuStepWithNoMenuFails()
    {
        var result = await RunAsync("menuwithnomenu");
        Assert.AreEqual(1, result.FailedStep);
        StringAssert.Contains(result.Failure, "No menu");
    }

    [TestMethod]
    public async Task AnswerStepForAScriptBlockAskFails()
    {
        var result = await RunAsync("answerwithnoquestion");
        Assert.AreEqual(2, result.FailedStep);
        StringAssert.Contains(result.Failure, "event:ShowMenuResponse");
    }

    [TestMethod]
    public async Task GameEndingBeforeTheLastStepFails()
    {
        var result = await RunAsync("endsearly");
        Assert.IsFalse(result.Passed);
        Assert.IsNull(result.FailedStep);
        Assert.AreEqual(1, result.StepsRun);
        StringAssert.Contains(result.Failure, "ended after step 1");
    }

    [TestMethod]
    public async Task DelayAdvancesTheClockAfterEachStep()
    {
        var steps = new List<WalkthroughStep>();
        var result = await RunAsync("delayticks", steps);

        Assert.IsTrue(result.Passed, result.Failure);
        // The clock timer's interval is 10 seconds: 5 after the delay step itself, 5 more after look.
        Assert.DoesNotContain("tock", steps[1].Response!.Text);
        StringAssert.Contains(steps[2].Response!.Text, "tock");
    }

    [TestMethod]
    public async Task StepsThatArentAListFail()
    {
        // A gamebook saved before GamebookCore.aslx implied simplestringlist for <steps> has them as
        // one string. That isn't a walkthrough with no steps that passes.
        const string game = """
            <asl version="610" templatetype="gamebook">
              <include ref="GamebookCore.aslx"/>
              <game name="Gamebook"/>
              <object name="Page1">
                <object name="player"><inherit name="defaultplayer"/></object>
                <description>Start.</description>
              </object>
              <walkthrough name="stringsteps">
                <steps type="string">assert:false</steps>
              </walkthrough>
            </asl>
            """;
        var session = await HeadlessSession.StartAsync(
            new GameData(System.Text.Encoding.UTF8.GetBytes(game), "gamebook.aslx"));

        var result = await HeadlessWalkthrough.RunAsync(session, "stringsteps");

        Assert.IsFalse(result.Passed);
        Assert.AreEqual(0, result.StepCount);
        StringAssert.Contains(result.Failure, "aren't a list");
    }

    [TestMethod]
    public async Task UnknownWalkthroughThrows()
    {
        await Assert.ThrowsAsync<ArgumentException>(() => RunAsync("nosuchwalkthrough"));
    }
}
