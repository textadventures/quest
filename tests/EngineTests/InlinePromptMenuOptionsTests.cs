using System.Net;
using System.Text;
using QuestViva.Common;
using Shouldly;

namespace QuestViva.EngineTests;

// The game's Display tab options "Keep a menu in the text after a choice is made"
// (donotclearmenus) and "Print the chosen menu option" (showmenuresponses) have always applied to
// the block forms, ShowMenu (...) { } and Ask (...) { }, through CoreFunctions.aslx's
// ShowMenuResponse. From 620 the synchronous forms - ShowMenu(), Ask() and the 'show menu' and
// 'ask' script commands - follow them too (#2357). Before 620 those always took the options away,
// and ShowMenu always printed " - " and the choice, so published games keep that.
[TestClass]
public class InlinePromptMenuOptionsTests
{
    private static async Task<GameDriver> LoadAsync(string version, bool keepMenus = false, bool printResponses = false)
    {
        var aslx = $$"""
            <asl version="{{version}}">
              <include ref="English.aslx"/>
              <include ref="Core.aslx"/>
              <game name="InlinePromptMenuOptionsTest">
                <donotclearmenus type="boolean">{{(keepMenus ? "true" : "false")}}</donotclearmenus>
                <showmenuresponses type="boolean">{{(printResponses ? "true" : "false")}}</showmenuresponses>
              </game>
              <object name="room">
                <inherit name="editor_room" />
                <object name="player">
                  <inherit name="defaultplayer" />
                </object>
                <object name="ball1">
                  <alias>red ball</alias>
                  <take />
                </object>
                <object name="ball2">
                  <alias>blue ball</alias>
                  <take />
                </object>
              </object>
              <command name="cmd_menublockdict">
                <pattern>menublockdict</pattern>
                <script>
                  options = NewStringDictionary()
                  dictionary add (options, "g", "Green")
                  dictionary add (options, "b", "Blue")
                  ShowMenu ("Pick one", options, false) {
                    msg ("menu: " + result)
                  }
                </script>
              </command>
              <command name="cmd_menublockobjects">
                <pattern>menublockobjects</pattern>
                <script>
                  ShowMenu ("Pick one", NewObjectList() + ball1 + ball2, false) {
                    msg ("menu: " + result)
                  }
                </script>
              </command>
              <command name="cmd_menufn">
                <pattern>menufn</pattern>
                <script>
                  msg ("menu: " + ShowMenu("Pick one", Split("Red;Green;Blue", ";"), true))
                </script>
              </command>
              <command name="cmd_menufndict">
                <pattern>menufndict</pattern>
                <script>
                  options = NewStringDictionary()
                  dictionary add (options, "g", "Green")
                  dictionary add (options, "b", "Blue")
                  msg ("menu: " + ShowMenu("Pick one", options, false))
                </script>
              </command>
              <command name="cmd_menublock">
                <pattern>menublock</pattern>
                <script>
                  ShowMenu ("Pick one", Split("Red;Green;Blue", ";"), false) {
                    msg ("menu: " + result)
                  }
                </script>
              </command>
              <command name="cmd_menucmd">
                <pattern>menucmd</pattern>
                <script>
                  show menu ("Pick one", Split("Red;Green;Blue", ";"), false) {
                    msg ("menu: " + result)
                  }
                </script>
              </command>
              <command name="cmd_askfn">
                <pattern>askfn</pattern>
                <script>
                  msg ("ask: " + Ask("Some question?"))
                </script>
              </command>
              <command name="cmd_askcmd">
                <pattern>askcmd</pattern>
                <script>
                  ask ("Some question?") {
                    msg ("ask: " + result)
                  }
                </script>
              </command>
              <command name="cmd_ping">
                <pattern>ping</pattern>
                <script>
                  msg ("pong")
                </script>
              </command>
            </asl>
            """;
        return await GameDriver.LoadAsync(new GameData(Encoding.UTF8.GetBytes(aslx), "inlinepromptmenuoptionstest.aslx"));
    }

    private static List<string> Lines(IEnumerable<string> output) => output.Select(l => WebUtility.HtmlDecode(l)).ToList();

    private static List<string> SectionCalls(GameDriver driver, string fn) =>
        driver.PlayerMock.Invocations
            .Where(i => i.Method.Name == nameof(IPlayer.RunScriptAsync) && (string)i.Arguments[0]! == fn)
            .Select(i => i.Arguments[1] is object[] { Length: > 0 } args ? args[0]?.ToString() ?? "" : "")
            .ToList();

    // Asks the question, then answers it with the given command, and returns the answer's
    // output along with the hideSection and disableSection calls the answer made.
    private static async Task<(List<string> Output, List<string> Hidden, List<string> Disabled)> AnswerAsync(
        GameDriver driver, string prompt, string answer)
    {
        await driver.SendCommandAsync(prompt);
        driver.PlayerMock.Invocations.Clear();
        var output = Lines(await driver.SendCommandAsync(answer));
        return (output, SectionCalls(driver, "QuestUI.hideSection"), SectionCalls(driver, "QuestUI.disableSection"));
    }

    [TestMethod]
    [DataRow("menufn")]
    [DataRow("menucmd")]
    public async Task ShowMenu_Before620_IgnoresTheOptions(string prompt)
    {
        var driver = await LoadAsync("610", keepMenus: true, printResponses: true);
        var (output, hidden, disabled) = await AnswerAsync(driver, prompt, "2");

        output.ShouldContain("- Green");
        output.ShouldNotContain(">> Green");
        output.ShouldContain("menu: Green");
        hidden.ShouldNotBeEmpty();
        disabled.ShouldBeEmpty();
    }

    [TestMethod]
    [DataRow("askfn")]
    [DataRow("askcmd")]
    public async Task Ask_Before620_PrintsNoResponse(string prompt)
    {
        var driver = await LoadAsync("610", keepMenus: true, printResponses: true);
        var (output, hidden, disabled) = await AnswerAsync(driver, prompt, "1");

        output.ShouldNotContain(">> Yes");
        output.ShouldContain("ask: True");
        hidden.ShouldNotBeEmpty();
        disabled.ShouldBeEmpty();
    }

    [TestMethod]
    [DataRow("menufn")]
    [DataRow("menucmd")]
    public async Task ShowMenu_620_ByDefault_ClearsTheMenuAndPrintsNothing(string prompt)
    {
        var driver = await LoadAsync("620");
        var (output, hidden, disabled) = await AnswerAsync(driver, prompt, "2");

        output.ShouldNotContain("- Green");
        output.ShouldNotContain(">> Green");
        output.ShouldContain("menu: Green");
        hidden.ShouldNotBeEmpty();
        disabled.ShouldBeEmpty();
    }

    [TestMethod]
    [DataRow("menufn", "2", ">> Green")]
    [DataRow("menucmd", "2", ">> Green")]
    [DataRow("menufndict", "1", ">> Green")]
    [DataRow("askfn", "1", ">> Yes")]
    [DataRow("askcmd", "2", ">> No")]
    public async Task Prompt_620_PrintResponses_PrintsTheChoiceAsTheBlockFormDoes(string prompt, string answer,
        string expected)
    {
        var driver = await LoadAsync("620", printResponses: true);
        var (output, _, _) = await AnswerAsync(driver, prompt, answer);

        output.ShouldContain(expected);
        output.ShouldNotContain("- Green");
    }

    [TestMethod]
    public async Task ShowMenu_620_PrintResponses_FunctionAndBlockFormsPrintTheSameLine()
    {
        var block = await AnswerAsync(await LoadAsync("620", printResponses: true), "menublock", "2");
        var function = await AnswerAsync(await LoadAsync("620", printResponses: true), "menufn", "2");

        block.Output.ShouldContain(">> Green");
        function.Output.ShouldBe(block.Output);
    }

    // The block form used to echo the option's key, so a string dictionary's option came out as
    // ">> g", and an object list's (other than the disambiguation menu's) as the object's name.
    // It now echoes what the player saw, as the function forms do.
    [TestMethod]
    [DataRow("menublockdict", "1", ">> Green", "menu: g")]
    [DataRow("menublockobjects", "2", ">> blue ball", "menu: ball2")]
    [DataRow("take ball", "1", ">> red ball", "You pick it up.")]
    public async Task BlockForm_PrintResponses_PrintsTheOptionAsThePlayerSawIt(string prompt, string answer,
        string expected, string result)
    {
        var driver = await LoadAsync("620", printResponses: true);
        var (output, _, _) = await AnswerAsync(driver, prompt, answer);

        output.ShouldContain(expected);
        output.ShouldContain(result);
    }

    [TestMethod]
    public async Task BlockForm_PrintResponses_AClickedOptionIsEchoedByItsTextToo()
    {
        // A click sends the key as an event rather than typing the option's number.
        var driver = await LoadAsync("620", printResponses: true);
        await driver.SendCommandAsync("menublockdict");

        var output = Lines(await driver.SendEventAsync("ShowMenuResponse", "b"));

        output.ShouldContain(">> Blue");
        output.ShouldContain("menu: b");
    }

    [TestMethod]
    [DataRow("menufn", "2")]
    [DataRow("menucmd", "2")]
    [DataRow("askfn", "1")]
    [DataRow("askcmd", "1")]
    public async Task Prompt_620_KeepMenus_DisablesTheOptionsInsteadOfHidingThem(string prompt, string answer)
    {
        var driver = await LoadAsync("620", keepMenus: true);
        var (_, hidden, disabled) = await AnswerAsync(driver, prompt, answer);

        disabled.Count.ShouldBe(1);
        hidden.ShouldNotContain(disabled[0]);
    }

    [TestMethod]
    public async Task ShowMenu_620_KeepMenus_SetMenuResponseAlsoDisablesTheOptions()
    {
        var driver = await LoadAsync("620", keepMenus: true);
        await driver.SendCommandAsync("menufn");
        driver.PlayerMock.Invocations.Clear();

        var output = await driver.SetMenuResponseAsync("Blue");

        output.ShouldContain("menu: Blue");
        SectionCalls(driver, "QuestUI.disableSection").Count.ShouldBe(1);
    }

    [TestMethod]
    public async Task ShowMenu_620_KeepMenus_ACancelledMenuIsStillHidden()
    {
        // Core's parser calls ClearMenu, not DisableMenu, when the player types something else.
        var driver = await LoadAsync("620", keepMenus: true, printResponses: true);
        var (output, hidden, disabled) = await AnswerAsync(driver, "menufn", "ping");

        output.ShouldContain("pong");
        output.ShouldAllBe(l => !l.StartsWith(">>"));
        hidden.ShouldNotBeEmpty();
        disabled.ShouldBeEmpty();
    }
}
