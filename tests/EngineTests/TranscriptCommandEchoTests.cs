using System.Text;
using QuestViva.Common;
using Shouldly;

namespace QuestViva.EngineTests;

// With command echo off, the output doesn't show what the player typed, so HandleCommand writes
// the command to the transcript itself (#3499).
[TestClass]
public class TranscriptCommandEchoTests
{
    [TestMethod]
    public async Task EchoOff_CommandIsWrittenToTheTranscript()
    {
        var writes = await TranscriptWritesAsync("<savetranscript />", "wave <hello>");

        writes.ShouldHaveSingleItem().ShouldContain("> wave &lt;hello&gt;");
    }

    [TestMethod]
    public async Task EchoOff_TranscriptOff_CommandIsNotWritten()
    {
        (await TranscriptWritesAsync("", "wave")).ShouldBeEmpty();
    }

    [TestMethod]
    public async Task EchoOff_NoTranscript_CommandIsNotWritten()
    {
        (await TranscriptWritesAsync("<savetranscript /><notranscript />", "wave")).ShouldBeEmpty();
    }

    // A clicked {page:...} link sends the page's object name, which the player never sees.
    [TestMethod]
    public async Task EchoOff_PageLink_InternalNameIsNotWritten()
    {
        (await TranscriptWritesAsync("<savetranscript />", "secret_page")).ShouldBeEmpty();
    }

    private static async Task<List<string>> TranscriptWritesAsync(string gameAttributes, string command)
    {
        var aslx = $$"""
            <asl version="610">
              <include ref="English.aslx"/>
              <include ref="Core.aslx"/>
              <game name="TranscriptCommandEchoTest">
                <echocommand type="boolean">false</echocommand>
                {{gameAttributes}}
              </game>
              <object name="room">
                <inherit name="editor_room" />
                <description>{page:secret_page:Read the note}</description>
                <object name="player">
                  <inherit name="defaultplayer" />
                </object>
              </object>
              <object name="secret_page">
                <inherit name="dialoguepage" />
                <description>The note is blank.</description>
              </object>
            </asl>
            """;
        var driver = await GameDriver.LoadAsync(
            new GameData(Encoding.UTF8.GetBytes(aslx), "transcriptcommandechotest.aslx"));
        driver.PlayerMock.Invocations.Clear();

        await driver.SendCommandAsync(command);

        return driver.PlayerMock.Invocations
            .Where(i => i.Method.Name == nameof(IPlayer.RunScriptAsync)
                && (string)i.Arguments[0]! == "QuestUI.transcript.write")
            .Select(i => ((object?[])i.Arguments[1]!)[0]!.ToString()!)
            .ToList();
    }
}
