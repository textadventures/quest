using QuestViva.Common;
using QuestViva.PlayerCore;

namespace QuestViva.PlayerCoreTests;

[TestClass]
public class HeadlessSessionTests
{
    private static Task<HeadlessSession> StartAsync(string filename = "headless.aslx") =>
        HeadlessSession.StartAsync(new GameData(File.ReadAllBytes(filename), filename));

    // As qv play starts a game: it saves games and keeps transcripts itself.
    private static readonly HeadlessOptions SaveAndTranscripts = new() { Saving = true, Transcripts = true };

    private static Task<HeadlessSession> StartWithOptionsAsync(string filename = "headless.aslx", byte[]? saveData = null) =>
        HeadlessSession.StartAsync(new GameData(File.ReadAllBytes(filename), filename),
            options: SaveAndTranscripts, saveData: saveData);

    [TestMethod]
    public async Task OpeningHasStartText()
    {
        var session = await StartAsync();
        StringAssert.Contains(session.Opening.Text, "Welcome.");
        StringAssert.Contains(session.Opening.Text, "A plain room.");
        Assert.IsFalse(session.Opening.Finished);
    }

    [TestMethod]
    [DataRow("1")]
    [DataRow("yes")]
    [DataRow(" Yes ")]
    public async Task CoreAskIsAnsweredByNumberOrText(string answer)
    {
        var session = await StartAsync();
        var step = await session.SendAsync("testcoreask");
        StringAssert.Contains(step.Text, "Sure?");

        step = await session.SendAsync(answer);
        StringAssert.Contains(step.Text, "answer True");
    }

    [TestMethod]
    public async Task CoreAskTellsThePlayerToChooseAnOption()
    {
        var session = await StartAsync();
        await session.SendAsync("testcoreask");

        var step = await session.SendAsync("look");
        StringAssert.Contains(step.Text, "Please choose one of the options above.");
        Assert.DoesNotContain("A plain room.", step.Text);

        step = await session.SendAsync("no");
        StringAssert.Contains(step.Text, "answer False");
    }

    [TestMethod]
    [DataRow("2")]
    [DataRow("green")]
    public async Task CoreMenuIsAnsweredByNumberOrText(string answer)
    {
        var session = await StartAsync();
        await session.SendAsync("testcoremenu");

        var step = await session.SendAsync(answer);
        StringAssert.Contains(step.Text, "chose g");
    }

    // A dictionary's keys and objects' names aren't what the player sees, so they don't count.
    [TestMethod]
    [DataRow("testcoremenu", "g")]
    [DataRow("testcoremenuobjects", "crate")]
    public async Task CoreMenuIsCancelledByAHiddenKey(string command, string key)
    {
        var session = await StartAsync();
        await session.SendAsync(command);

        var step = await session.SendAsync(key);
        Assert.DoesNotContain("chose", step.Text);
    }

    [TestMethod]
    [DataRow("wooden crate", "crate")]
    [DataRow("sack", "sack")]
    public async Task CoreMenuOfObjectsIsAnsweredByDisplayAlias(string answer, string chosen)
    {
        var session = await StartAsync();
        await session.SendAsync("testcoremenuobjects");

        var step = await session.SendAsync(answer);
        StringAssert.Contains(step.Text, "chose " + chosen);
    }

    [TestMethod]
    public async Task RestartBeginsTheGameAgain()
    {
        var session = await StartAsync();
        await session.SendAsync("take lamp");
        await session.SendAsync("south");

        // v600+ Core asks in the game's own text, answered by the option's number or text.
        var step = await session.SendAsync("restart");
        StringAssert.Contains(step.Text, "Are you sure you want to restart the game?");
        Assert.IsFalse(step.Restarted);

        step = await session.SendAsync("1");
        Assert.IsTrue(step.Restarted);
        StringAssert.Contains(step.Text, "Welcome.");
        StringAssert.Contains(step.Text, "A plain room.");
        CollectionAssert.DoesNotContain(step.Inventory.ToList(), "lamp");
        Assert.AreEqual("room", await session.EvaluateAsync("player.parent.name"));
    }

    [TestMethod]
    public async Task ObjectPanesListTheirObjects()
    {
        var session = await StartAsync("headlessobjectpane.aslx");
        var pane = session.Opening.ObjectPanes.Single();
        Assert.AreEqual("holdall", pane.Id);
        Assert.AreEqual("Hold-all", pane.Title);
        CollectionAssert.AreEqual(new[] { "comb" }, pane.Objects.ToList());
        // hidefrominventory takes the hold-all and its contents out of the inventory, so the pane
        // is the only place they show.
        CollectionAssert.AreEqual(new[] { "brass lamp" }, session.Opening.Inventory.ToList());

        var step = await session.SendAsync("pack");
        CollectionAssert.AreEqual(new[] { "comb", "brass lamp" }, step.ObjectPanes.Single().Objects.ToList());

        step = await session.SendAsync("hidepane");
        Assert.IsEmpty(step.ObjectPanes);
    }

    // The engine never raises the list of a pane whose function fails, but a browser player still
    // shows the pane, empty.
    [TestMethod]
    public async Task AnObjectPaneWhoseFunctionFailsIsEmpty()
    {
        var session = await StartAsync("headlessobjectpane.aslx");
        var step = await session.SendAsync("brokenpane");
        StringAssert.Contains(step.Text, "The pane is broken");
        CollectionAssert.AreEqual(new[] { "holdall", "broken" }, step.ObjectPanes.Select(p => p.Id).ToList());
        Assert.IsEmpty(step.ObjectPanes[1].Objects);
    }

    [TestMethod]
    public async Task ObjectPaneTitlesAreOneLineOrTheirId()
    {
        var session = await StartAsync("headlessobjectpane.aslx");
        var step = await session.SendAsync("otherpanes");
        CollectionAssert.AreEqual(new[] { "Hold-all", "untitled", "Big bag" }, step.ObjectPanes.Select(p => p.Title).ToList());
    }

    [TestMethod]
    public async Task ObjectPanesAreKeptThroughARestart()
    {
        var session = await StartAsync("headlessobjectpane.aslx");
        await session.SendAsync("pack");
        await session.SendAsync("restart");
        var step = await session.SendAsync("1");
        Assert.IsTrue(step.Restarted);
        CollectionAssert.AreEqual(new[] { "comb" }, step.ObjectPanes.Single().Objects.ToList());
    }

    [TestMethod]
    public async Task ObjectPanesComeBackWithASavedGame()
    {
        var session = await StartWithOptionsAsync("headlessobjectpane.aslx");
        await session.SendAsync("pack");
        var save = await session.SaveAsync();

        var loaded = await StartWithOptionsAsync("headlessobjectpane.aslx", save);
        CollectionAssert.AreEqual(new[] { "comb", "brass lamp" }, loaded.Opening.ObjectPanes.Single().Objects.ToList());
    }

    // Games published with Quest 5's Core keep its restart command, which restarts through JS.eval.
    [TestMethod]
    public async Task OlderCoresRestartIsFollowed()
    {
        var session = await StartAsync();
        await session.SendAsync("south");

        var step = await session.SendAsync("testoldrestart");
        Assert.IsTrue(step.Restarted);
        Assert.AreEqual("room", await session.EvaluateAsync("player.parent.name"));
    }

    [TestMethod]
    public async Task RestartCanBeDeclined()
    {
        var session = await StartAsync();
        await session.SendAsync("south");
        await session.SendAsync("restart");

        var step = await session.SendAsync("2");
        Assert.IsFalse(step.Restarted);
        Assert.AreEqual("hall", await session.EvaluateAsync("player.parent.name"));
    }

    [TestMethod]
    public async Task CommandReturnsOnlyThatTurnsText()
    {
        var session = await StartAsync();
        var step = await session.SendAsync("testtimeout");
        Assert.DoesNotContain("Welcome.", step.Text);
        StringAssert.Contains(step.Text, "set");
    }

    [TestMethod]
    public async Task WaitIsAdvancedAutomatically()
    {
        var session = await StartAsync();
        var step = await session.SendAsync("testwait");
        Assert.AreEqual("> testwait\nbefore wait\nafter wait\n", step.Text);
    }

    [TestMethod]
    public async Task NoBrTextRunsOnToTheNextOutput()
    {
        // v540+ games send text through JS.QuestUI.addText; only OutputText adds a <br/>.
        var session = await StartAsync();
        var step = await session.SendAsync("testnobr");
        Assert.AreEqual("> testnobr\none... two.\nnext line\n", step.Text);
    }

    [TestMethod]
    public async Task NoBrTextRunsOnToTheNextOutputBeforeV540()
    {
        // Older games send text through PrintText as <output> or <output nobr="true">.
        var session = await StartAsync("headless530.aslx");
        StringAssert.Contains(session.Opening.Text, "\none... two.\nnext line\n");
    }

    [TestMethod]
    public async Task PicturesShowAsMarkers()
    {
        var session = await StartAsync();
        var step = await session.SendAsync("testpicture");
        Assert.AreEqual("> testpicture\n[Picture: map.png]\n[Picture: A red door] stands here.\nafter the rule\n", step.Text);
    }

    [TestMethod]
    public async Task PicturesShowAsMarkersBeforeV540()
    {
        // Older games show a picture through IPlayer.ShowPictureAsync rather than as HTML.
        var session = await StartAsync("headless530.aslx");
        StringAssert.Contains(session.Opening.Text, "\nnext line\n[Picture: map.png]\nafter the picture\n");
    }

    [TestMethod]
    [DataRow("<table><tr><td>LOOK</td><td>Look around</td></tr><tr><td>TAKE</td><td>Pick up</td></tr></table><br/>",
        "LOOK  Look around\nTAKE  Pick up\n")]
    // Text around the table, and a table that ends the output.
    [DataRow("Commands:<table><tr><td>LOOK</td></tr></table>", "Commands:\nLOOK\n")]
    [DataRow("Commands:<br/><br/><table><tr><td>LOOK</td></tr></table>Done", "Commands:\n\nLOOK\nDone")]
    [DataRow("<span><table><tr><td>LOOK</td></tr></table></span><br/>Done", "LOOK\nDone")]
    // The HTML's own layout, sections, a caption, attributes and capitals.
    [DataRow("<TABLE class=\"a>b\">\n  <caption>Help</caption>\n  <thead>\n    <tr>\n      <th>Word</th>\n      <th>Use</th>\n    </tr>\n  </thead>\n  <tbody><tr><td> <b>LOOK</b> </td><td>Look</td></tr></tbody>\n</TABLE>",
        "Help\nWord  Use\nLOOK  Look\n")]
    // End tags are optional.
    [DataRow("<table><tr><td>A<td>B<tr><td>C<td>D</table>", "A  B\nC  D\n")]
    // An empty cell still leaves a gap.
    [DataRow("<table><tr><td></td><td>N</td></tr><tr><td>W</td><td></td><td>E</td></tr></table>", "  N\nW    E\n")]
    [DataRow("<table><tr><td>A</td><td><table><tr><td>B</td><td>C</td></tr></table></td><td>D</td></tr></table>",
        "A\nB  C\nD\n")]
    [DataRow("<table><tr><td><img src=\"a.png\" /></td><td>a &lt; b</td></tr></table>", "[Picture: a.png]  a < b\n")]
    // Stray angle brackets in different cells aren't a tag, and a comment isn't shown.
    [DataRow("<table><tr><td>< 5</td><td>weak</td></tr><tr><td>> 5</td><td>strong</td></tr></table>",
        "< 5  weak\n> 5  strong\n")]
    [DataRow("<!-- <table><tr><td>Hidden</td></tr></table> -->Shown", "Shown")]
    public void HtmlToTextPutsTableRowsOnLines(string html, string expected) =>
        Assert.AreEqual(expected, HeadlessSession.HtmlToText(html));

    [TestMethod]
    public async Task ATableStartsOnItsOwnLineAfterUnfinishedText()
    {
        var session = await StartAsync();
        StringAssert.Contains((await session.SendAsync("testtable")).Text, "Commands:\nLOOK  Look around\n> 5  strong\nafter\n");
        Assert.AreEqual("Commands:\nLOOK",
            WalkthroughOutput.FromHtml(["Commands: ", "<table><tr><td>LOOK</td></tr></table>", "<br/>"]));
    }

    [TestMethod]
    public async Task LoadingASaveDoesNotTakeATableRowForACommand()
    {
        var session = await StartAsync();
        await session.SendAsync("testtable");
        // As a browser player saves it, with the command above the table.
        var html = "&gt; look<br/>A room.<br/>&gt; testtable<br/><table><tr><td>LOOK</td><td>Look around</td></tr>" +
                   "<tr><td>&gt; 5</td><td>strong</td></tr></table><br/>";
        var save = await ((QuestViva.Common.IGame) session.Game).SaveAsync(html);
        var loaded = await StartWithOptionsAsync(saveData: save);
        StringAssert.StartsWith(loaded.Opening.Text, "> testtable\nLOOK  Look around\n> 5  strong\n");
        Assert.DoesNotContain("\uE000", loaded.Opening.Text);
    }

    [TestMethod]
    [DataRow("<img src=\"map.png\" />", "[Picture: map.png]")]
    [DataRow("<IMG SRC='pics/map%20one.png?v=2'>", "[Picture: map one.png]")]
    [DataRow("<img src=\"https://example.com/a/b.jpg#x\"/>", "[Picture: b.jpg]")]
    [DataRow("<img src=\"data:image/png;base64,AAAA\" />", "[Picture]")]
    [DataRow("<img class=\"x\" />", "[Picture]")]
    [DataRow("<img src=\"a.png\" alt=\"Fish &amp; chips\" />", "[Picture: Fish & chips]")]
    [DataRow("<img alt=\"a > b\" src=\"a.png\" />!", "[Picture: a > b]!")]
    [DataRow("<img src=\"a.png\" alt=\"&lt;b&gt;\" />", "[Picture: <b>]")]
    [DataRow("<img src=\"a.png\" alt=\"\" />x", "x")]
    [DataRow("<img src=\"a.png\" data-alt=\"no\" />", "[Picture: a.png]")]
    public void HtmlToTextShowsPictures(string html, string expected) =>
        Assert.AreEqual(expected, HeadlessSession.HtmlToText(html));

    // A browser hides <noscript>, so a game can use it for text that only shows in a terminal.
    [TestMethod]
    public void HtmlToTextKeepsNoscript() =>
        Assert.AreEqual("Type HINT for a hint.\nNext",
            HeadlessSession.HtmlToText("<noscript>Type <b>HINT</b> for a hint.<br/></noscript>Next"));

    [TestMethod]
    public async Task SynchronousSoundIsAdvancedAutomatically()
    {
        var session = await StartAsync();
        var step = await session.SendAsync("testsound");
        StringAssert.Contains(step.Text, "after sound");
    }

    [TestMethod]
    public async Task SetTimeoutIsDrainedWithTheStep()
    {
        var session = await StartAsync();
        var step = await session.SendAsync("testtimeout");
        StringAssert.Contains(step.Text, "timeout fired");
    }

    [TestMethod]
    public async Task OtherTimersOnlyRunOnTick()
    {
        var session = await StartAsync();
        var step = await session.SendAsync("testclock");
        Assert.DoesNotContain("tock", step.Text);

        step = await session.TickAsync(10);
        StringAssert.Contains(step.Text, "tock");
    }

    [TestMethod]
    [DataRow("g")]
    [DataRow("green")]
    [DataRow("2")]
    public async Task MenuAnswerByKeyTextOrNumber(string answer)
    {
        var session = await StartAsync();
        var step = await session.SendAsync("testmenu");
        Assert.IsNotNull(step.PendingMenu);
        Assert.AreEqual("Pick one", step.PendingMenu.Caption);

        step = await session.SendAsync(answer);
        Assert.IsNull(step.PendingMenu);
        StringAssert.Contains(step.Text, "chose g");
    }

    [TestMethod]
    public async Task UnmatchedAnswerCancelsACancellableMenu()
    {
        var session = await StartAsync();
        await session.SendAsync("testmenu");
        var step = await session.SendAsync("blue");
        Assert.IsNull(step.PendingMenu);
        Assert.DoesNotContain("chose r", step.Text);
        Assert.DoesNotContain("chose g", step.Text);
    }

    [TestMethod]
    public async Task UnmatchedAnswerLeavesAnUncancellableMenuPending()
    {
        var session = await StartAsync();
        await session.SendAsync("testmenunocancel");
        var step = await session.SendAsync("blue");
        Assert.IsNotNull(step.PendingMenu);
        Assert.IsEmpty(step.Output);

        step = await session.SendAsync("1");
        Assert.IsNull(step.PendingMenu);
        StringAssert.Contains(step.Text, "chose r");
    }

    [TestMethod]
    public async Task QuestionAnswer()
    {
        var session = await StartAsync();
        var step = await session.SendAsync("testask");
        Assert.AreEqual("Sure?", step.PendingQuestion);

        step = await session.SendAsync("y");
        Assert.IsNull(step.PendingQuestion);
        StringAssert.Contains(step.Text, "answer True");
    }

    [TestMethod]
    public async Task ScriptErrorsAreReportedInOrder()
    {
        var session = await StartAsync();
        var step = await session.SendAsync("testerror");
        var kinds = step.Output.Select(o => o.Kind).ToList();
        var beforeError = step.Output.ToList().FindIndex(o => o.Text.Contains("before error"));
        Assert.IsGreaterThanOrEqualTo(0, beforeError);
        Assert.AreEqual(beforeError + 1, kinds.IndexOf(HeadlessOutputKind.Error));
        Assert.AreEqual(1, step.Errors.Count());
    }

    [TestMethod]
    public async Task FinishEndsTheSession()
    {
        var session = await StartAsync();
        var step = await session.SendAsync("testend");
        StringAssert.Contains(step.Text, "The end.");
        Assert.IsTrue(step.Finished);
        await Assert.ThrowsAsync<InvalidOperationException>(() => session.SendAsync("look"));
    }

    [TestMethod]
    public async Task SameSeedGivesSameResults()
    {
        var a = await StartAsync();
        var b = await StartAsync();
        Assert.AreEqual(await a.EvaluateAsync("GetRandomInt(1, 1000000)"), await b.EvaluateAsync("GetRandomInt(1, 1000000)"));
    }

    [TestMethod]
    public async Task EvaluateReturnsWhatTheGamePrintedAndLogged()
    {
        var session = await StartAsync();
        Assert.AreEqual("", (await session.EvaluateWithOutputAsync("1 + 1")).Text);
        var evaluation = await session.EvaluateWithOutputAsync("Broken()");
        Assert.IsNull(evaluation.Value);
        StringAssert.StartsWith(evaluation.Text, "about to fail\n");
        StringAssert.Contains(evaluation.Errors.Single(), "nosuchobject");

        // Taken by the evaluation, so not left for the next step.
        var next = await session.SendAsync("look");
        Assert.IsEmpty(next.Errors);
        Assert.DoesNotContain("about to fail", next.Text);
    }

    [TestMethod]
    public async Task OutputWrittenSeesEverything()
    {
        var seen = new List<HeadlessOutput>();
        var session = await HeadlessSession.StartAsync(
            new GameData(File.ReadAllBytes("headless.aslx"), "headless.aslx"), onOutput: seen.Add);
        await session.SendAsync("testwait");
        CollectionAssert.IsSubsetOf(session.Opening.Output.ToList(), seen);
        Assert.AreEqual("after wait", seen[^1].Text.Trim());
    }

    // examples/test.asl, a Quest 4 game with one of each kind of prompt.
    [TestMethod]
    public async Task Quest4GamePlays()
    {
        var session = await StartAsync("quest4.asl");
        StringAssert.Contains(session.Opening.Text, "You are in room.");
        CollectionAssert.AreEqual(new[] { "east" }, session.Opening.Exits.ToList());

        var step = await session.SendAsync("take red book");
        StringAssert.Contains(step.Text, "You pick it up.");
        Assert.HasCount(1, step.Inventory);
        Assert.IsTrue(await session.AssertAsync("got <book>"));

        step = await session.SendAsync("quit");
        Assert.IsTrue(step.Finished);
    }

    [TestMethod]
    public async Task Quest4PromptsAreHandled()
    {
        var session = await StartAsync("quest4.asl");
        Assert.AreEqual("> test2\nPress a key please...\nDone!\nNow press a key again...\nFinished!\n",
            (await session.SendAsync("test2")).Text);

        var step = await session.SendAsync("ask");
        Assert.AreEqual("test question", step.PendingQuestion);
        step = await session.SendAsync("yes");
        StringAssert.Contains(step.Text, "You answered YES.");
        Assert.AreEqual("another question", step.PendingQuestion);
        await session.SendAsync("no");

        step = await session.SendAsync("menu");
        Assert.IsNotNull(step.PendingMenu);
        step = await session.SendAsync("one");
        StringAssert.Contains(step.Text, "Option 1");

        await session.SendAsync("test");
        StringAssert.Contains((await session.SendAsync("hello")).Text, "You typed: hello");
    }

    // A Quest 4 game's Begin() only returns once its start has finished, so a wait in the intro
    // or start script used to leave StartAsync waiting forever.
    [TestMethod]
    public async Task Quest4StartWaitsAreAnswered()
    {
        var session = await StartAsync("quest4-startwait.asl").WaitAsync(TimeSpan.FromSeconds(5));
        var text = session.Opening.Text;
        foreach (var expected in new[] { "Intro before the key.", "Intro after the key.", "Before the wait.", "After the wait." })
        {
            StringAssert.Contains(text, expected);
        }

        StringAssert.Contains((await session.SendAsync("look")).Text, "You are in room.");
    }

    private static Task<HeadlessSession> StartWithKeyWaitsAsync(string filename) =>
        HeadlessSession.StartAsync(new GameData(File.ReadAllBytes(filename), filename),
            options: new HeadlessOptions { KeyWaits = true, Saving = true });

    [TestMethod]
    public async Task KeyWaitsEndTheStepUntilFinished()
    {
        var session = await StartWithKeyWaitsAsync("headless.aslx");
        var step = await session.SendAsync("testkeywaits");
        Assert.IsTrue(step.PendingWait);
        StringAssert.Contains(step.Text, "one");
        Assert.DoesNotContain("two", step.Text);
        // Neither the save nor the timeout can happen part of the way through the script.
        Assert.IsFalse(step.SaveRequested);
        Assert.DoesNotContain("timeout", step.Text);
        await Assert.ThrowsExactlyAsync<InvalidOperationException>(() => session.SendAsync("look"));

        step = await session.FinishWaitAsync();
        Assert.IsTrue(step.PendingWait);
        Assert.AreEqual(HeadlessOutputKind.ClearScreen, step.Output[0].Kind);
        Assert.AreEqual("two\n", step.Text);

        step = await session.FinishWaitAsync();
        Assert.IsFalse(step.PendingWait);
        Assert.IsTrue(step.SaveRequested);
        Assert.AreEqual("three\ntimeout\n", step.Text);
        await Assert.ThrowsExactlyAsync<InvalidOperationException>(() => session.FinishWaitAsync());
    }

    [TestMethod]
    public async Task KeyWaitsIncludeTheWaitCommandsCallback()
    {
        var session = await StartWithKeyWaitsAsync("headless.aslx");
        var step = await session.SendAsync("testwait");
        Assert.IsTrue(step.PendingWait);
        Assert.DoesNotContain("after wait", step.Text);
        Assert.AreEqual("after wait\n", (await session.FinishWaitAsync()).Text);
    }

    [TestMethod]
    public async Task KeyWaitsDontIncludeSoundsOrPauses()
    {
        var session = await StartWithKeyWaitsAsync("headless.aslx");
        var step = await session.SendAsync("testsyncsound");
        Assert.IsFalse(step.PendingWait);
        StringAssert.Contains(step.Text, "before sound\nafter sound\nafter pause");
    }

    [TestMethod]
    public async Task KeyWaitsAreOffByDefault()
    {
        var step = await (await StartAsync()).SendAsync("testkeywaits");
        Assert.IsFalse(step.PendingWait);
        StringAssert.Contains(step.Text, "three");
    }

    [TestMethod]
    public async Task KeyWaitsStopAQuest4GamesOpening()
    {
        var session = await StartWithKeyWaitsAsync("quest4-startwait.asl").WaitAsync(TimeSpan.FromSeconds(5));
        var steps = new List<HeadlessStep> { session.Opening };
        while (steps[^1].PendingWait)
        {
            steps.Add(await session.FinishWaitAsync().WaitAsync(TimeSpan.FromSeconds(5)));
        }

        Assert.HasCount(3, steps);
        // The start script runs before the intro.
        StringAssert.Contains(steps[0].Text, "Before the wait.");
        Assert.DoesNotContain("After the wait.", steps[0].Text);
        StringAssert.Contains(steps[1].Text, "After the wait.\nIntro before the key.");
        Assert.DoesNotContain("Intro after the key.", steps[1].Text);
        StringAssert.Contains(steps[2].Text, "Intro after the key.");
        StringAssert.Contains((await session.SendAsync("look")).Text, "You are in room.");
    }

    [TestMethod]
    public async Task Quest4TimersFireOnTick()
    {
        var session = await StartAsync("quest4.asl");
        await session.SendAsync("tmron");
        var step = await session.TickAsync(12);
        Assert.AreEqual("Tick\nTick\n", step.Text);
    }

    [TestMethod]
    public async Task Quest4GamesCantEvaluate()
    {
        var session = await StartAsync("quest4.asl");
        await Assert.ThrowsAsync<NotSupportedException>(() => session.EvaluateAsync("1"));
    }

    [TestMethod]
    public async Task ReportsWhatThePanesShow()
    {
        var session = await StartAsync();
        CollectionAssert.AreEqual(new[] { "south" }, session.Opening.Exits.ToList());
        CollectionAssert.Contains(session.Opening.Objects.ToList(), "lamp");
        CollectionAssert.DoesNotContain(session.Opening.Objects.ToList(), "south");
        Assert.IsEmpty(session.Opening.Inventory);
        Assert.IsTrue(session.Opening.PanesVisible);
        Assert.IsTrue(session.Opening.CompassVisible);

        var step = await session.SendAsync("take lamp");
        CollectionAssert.AreEqual(new[] { "lamp" }, step.Inventory.ToList());
        CollectionAssert.DoesNotContain(step.Objects.ToList(), "lamp");
    }

    [TestMethod]
    public async Task ReportsWhenTheGameHidesPanesOrCompass()
    {
        var session = await StartAsync();
        var step = await session.SendAsync("testnocompass");
        Assert.IsTrue(step.PanesVisible);
        Assert.IsFalse(step.CompassVisible);

        step = await session.SendAsync("testnopanes");
        Assert.IsFalse(step.PanesVisible);
        Assert.IsFalse(step.CompassVisible);
    }

    [TestMethod]
    public async Task ReportsTheStatusPane()
    {
        var session = await StartAsync();
        CollectionAssert.AreEqual(new[] { "Score: 0" }, session.Opening.Status.ToList());

        var step = await session.SendAsync("testscore");
        CollectionAssert.AreEqual(new[] { "Score: 5" }, step.Status.ToList());
    }

    // A headless player can't save a game or keep a transcript, so it says so rather than seem to
    // (#3103).
    [TestMethod]
    public async Task SaveSaysSavingIsNotAvailable()
    {
        var session = await StartAsync();
        var step = await session.SendAsync("save");
        StringAssert.Contains(step.Text, "Saving isn't available here");
    }

    [TestMethod]
    public async Task TranscriptSaysTranscriptsAreNotAvailable()
    {
        var session = await StartAsync();
        var step = await session.SendAsync("transcript on");
        StringAssert.Contains(step.Text, "Please enter a transcript name.");

        step = await session.SendAsync("mine");
        StringAssert.Contains(step.Text, "Transcripts aren't available here, so this one won't be saved.");

        step = await session.SendAsync("view transcript");
        StringAssert.Contains(step.Text, "Transcripts aren't available here.");
    }

    // qv play saves games itself, so a save command asks it to instead of saying it can't.
    [TestMethod]
    public async Task SavesAndLoadsWhenTheHostCanSave()
    {
        var session = await StartWithOptionsAsync();
        await session.SendAsync("take lamp");
        var step = await session.SendAsync("save");
        Assert.IsTrue(step.SaveRequested);
        Assert.DoesNotContain("Saving isn't available here", step.Text);
        Assert.AreEqual(".quest-save", session.SaveExtension);

        var saved = await StartWithOptionsAsync(saveData: await session.SaveAsync());
        // The end of the output the player had seen: the last command that printed anything.
        Assert.AreEqual("> take lamp\nYou pick it up.\n\n> save\n", saved.Opening.Text);
        CollectionAssert.AreEqual(new[] { "lamp" }, saved.Opening.Inventory.ToList());
        Assert.IsFalse((await saved.SendAsync("look")).SaveRequested);
    }

    // A game refuses saves by setting game.cansave to false, and the save command says why instead
    // of asking the host to save (#3026).
    [TestMethod]
    public async Task SaveIsRefusedWhileTheGameSaysSo()
    {
        var session = await StartWithOptionsAsync();
        await session.SendAsync("testnosave");
        var step = await session.SendAsync("save");
        Assert.IsFalse(step.SaveRequested);
        StringAssert.Contains(step.Text, "You can't save right now.");

        await session.SendAsync("testnosavewhy");
        step = await session.SendAsync("save");
        Assert.IsFalse(step.SaveRequested);
        StringAssert.Contains(step.Text, "Not in the dungeon.");

        await session.SendAsync("testcansave");
        Assert.IsTrue((await session.SendAsync("save")).SaveRequested);
    }

    // The deprecated requestsave script command goes the same way.
    [TestMethod]
    public async Task RequestSaveScriptIsRefusedToo()
    {
        var session = await StartWithOptionsAsync();
        await session.SendAsync("testnosave");
        var step = await session.SendAsync("testrequestsave");
        Assert.IsFalse(step.SaveRequested);
        StringAssert.Contains(step.Text, "You can't save right now.");
    }

    [TestMethod]
    public async Task SavesAndLoadsAQuest4Game()
    {
        var session = await StartWithOptionsAsync("quest4.asl");
        await session.SendAsync("take red book");
        Assert.IsTrue((await session.SendAsync("save")).SaveRequested);
        Assert.AreEqual(".qsg", session.SaveExtension);

        var saved = await StartWithOptionsAsync("quest4.asl", await session.SaveAsync());
        Assert.IsTrue(await saved.AssertAsync("got <book>"));
    }

    [TestMethod]
    public async Task TracksTheTranscriptWhenTheHostKeepsOne()
    {
        var session = await StartWithOptionsAsync();
        Assert.IsFalse(session.TranscriptOn);

        await session.SendAsync("transcript on");
        var step = await session.SendAsync("mine");
        Assert.DoesNotContain("Transcripts aren't available here", step.Text);
        Assert.IsTrue(session.TranscriptOn);
        Assert.AreEqual("mine", session.TranscriptName);

        step = await session.SendAsync("view transcript");
        Assert.IsTrue(step.TranscriptViewRequested);
        Assert.DoesNotContain("Transcripts aren't available here", step.Text);

        await session.SendAsync("save");
        var saved = await StartWithOptionsAsync(saveData: await session.SaveAsync());
        // Core turns a loaded game's transcript back on without its name.
        Assert.IsTrue(saved.TranscriptOn);
        Assert.AreEqual("mine", saved.TranscriptName);

        await session.SendAsync("transcript off");
        Assert.IsFalse(session.TranscriptOn);
    }

    [TestMethod]
    public async Task MarksWhereTheGameClearedTheScreen()
    {
        var session = await StartAsync();
        var step = await session.SendAsync("testclear");
        var output = step.Output.ToList();
        var clear = output.FindIndex(o => o.Kind == HeadlessOutputKind.ClearScreen);
        Assert.IsGreaterThan(0, clear);
        Assert.AreEqual("before clear\n", HeadlessSession.JoinText(output.Take(clear).Select(o => o.Text)).Replace("> testclear\n", ""));
        Assert.AreEqual("after clear\n", HeadlessSession.JoinText(output.Skip(clear + 1).Select(o => o.Text)));
        // Text leaves the marker out.
        Assert.AreEqual("> testclear\nbefore clear\nafter clear\n", step.Text);
    }
}
