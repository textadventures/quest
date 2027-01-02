using System.Text;
using QuestViva.Common;
using Shouldly;

namespace QuestViva.EngineTests;

// A menu built from a list can have the same option twice, such as two objects that are both
// called "key". ShowMenu() and 'show menu' used to fail with a duplicate-key error (#3222).
[TestClass]
public class ShowMenuDuplicateOptionsTests
{
    private static async Task<GameDriver> LoadAsync()
    {
        const string aslx = """
            <asl version="620">
              <include ref="English.aslx"/>
              <include ref="Core.aslx"/>
              <game name="ShowMenuDuplicateOptionsTest"/>
              <object name="room">
                <inherit name="editor_room" />
                <object name="player">
                  <inherit name="defaultplayer" />
                </object>
              </object>
              <command name="cmd_menufn">
                <pattern>menufn</pattern>
                <script>
                  msg ("menu: " + ShowMenu("Pick one", Split("key;key;door", ";"), false))
                </script>
              </command>
              <command name="cmd_menucmd">
                <pattern>menucmd</pattern>
                <script>
                  show menu ("Pick one", Split("key;key;door", ";"), false) {
                    msg ("menu: " + result)
                  }
                </script>
              </command>
            </asl>
            """;
        return await GameDriver.LoadAsync(new GameData(Encoding.UTF8.GetBytes(aslx), "showmenuduplicateoptionstest.aslx"));
    }

    [TestMethod]
    [DataRow("menufn")]
    [DataRow("menucmd")]
    public async Task ShowMenu_SameOptionTwice_ShowsItOnceAndTakesIt(string prompt)
    {
        var driver = await LoadAsync();
        await driver.SendCommandAsync(prompt);

        var output = await driver.SetMenuResponseAsync("key");

        output.ShouldContain("menu: key");
    }
}
