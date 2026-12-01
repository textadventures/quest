using System.Text;
using QuestViva.Common;
using Shouldly;

namespace QuestViva.EngineTests;

// "transcript off" prints "End of transcript." before it turns the transcript off, so the
// transcript ends with it (#3103). The player records whatever arrives while it's on.
[TestClass]
public class TranscriptOffTests
{
    [TestMethod]
    public async Task EndOfTranscript_IsPrintedBeforeTheTranscriptIsDisabled()
    {
        const string aslx = """
            <asl version="610">
              <include ref="English.aslx"/>
              <include ref="Core.aslx"/>
              <game name="TranscriptOffTest">
                <savetranscript />
              </game>
              <object name="room">
                <inherit name="editor_room" />
                <object name="player">
                  <inherit name="defaultplayer" />
                </object>
              </object>
            </asl>
            """;
        var driver = await GameDriver.LoadAsync(new GameData(Encoding.UTF8.GetBytes(aslx), "transcriptofftest.aslx"));
        driver.PlayerMock.Invocations.Clear();

        await driver.SendCommandAsync("transcript off");

        var calls = driver.PlayerMock.Invocations
            .Where(i => i.Method.Name == nameof(IPlayer.RunScriptAsync))
            .Select(i => (Function: (string)i.Arguments[0]!, Parameters: (object?[]?)i.Arguments[1]))
            .ToList();
        var endMessage = calls.FindIndex(c =>
            c.Function == "QuestUI.addText" && c.Parameters?[0]?.ToString()?.Contains("End of transcript.") == true);
        var disable = calls.FindIndex(c => c.Function == "QuestUI.transcript.disable");

        endMessage.ShouldBeGreaterThanOrEqualTo(0);
        disable.ShouldBeGreaterThan(endMessage);
    }
}
