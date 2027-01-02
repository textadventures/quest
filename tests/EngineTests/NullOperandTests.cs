using System.Text;
using QuestViva.Common;
using Shouldly;

namespace QuestViva.EngineTests;

// An operand of a binary operator is evaluated once, even when it comes out null. NCalc 6 cached
// an operand's value with ??=, so a null one was evaluated again when NCalc worked out the result
// itself: a function returning null ran twice, side effects and all, and one returning no value
// printed its error twice (#2378).
[TestClass]
public class NullOperandTests
{
    private static async Task<GameDriver> RunAsync(string startScript)
    {
        var aslx = $"""
            <asl version="610">
              <include ref="English.aslx"/>
              <include ref="Core.aslx"/>
              <game name="NullOperandTest">
                <start type="script">
                  game.calls = 0
                  {startScript}
                </start>
              </game>
              <object name="room">
                <inherit name="editor_room" />
                <object name="player">
                  <inherit name="defaultplayer" />
                </object>
              </object>
              <function name="CountedNull" type="object">
                game.calls = game.calls + 1
                return (null)
              </function>
              <function name="NoReturnValue" type="string">
                game.calls = game.calls + 1
              </function>
            </asl>
            """;
        return await GameDriver.LoadAsync(new GameData(Encoding.UTF8.GetBytes(aslx), "nulloperandtest.aslx"));
    }

    [TestMethod]
    [DataRow("s = \"a\" + CountedNull()", DisplayName = "string concatenation, null on the right")]
    [DataRow("s = CountedNull() + \"a\"", DisplayName = "string concatenation, null on the left")]
    [DataRow("b = CountedNull() = null", DisplayName = "equality")]
    [DataRow("b = CountedNull() &lt;&gt; null", DisplayName = "inequality")]
    [DataRow("b = null = CountedNull()", DisplayName = "equality, null on the right")]
    public async Task NullOperand_IsEvaluatedOnce(string statement)
    {
        var driver = await RunAsync($"""
            {statement}
            msg ("calls: " + game.calls)
            """);

        driver.StartError.ShouldBeNull();
        driver.StartOutput.ShouldContain(line => line.Contains("calls: 1"));
    }

    [TestMethod]
    public async Task FunctionWithNoReturnValue_InAnExpression_RunsAndReportsOnce()
    {
        var driver = await RunAsync("""
            msg ("inline: " + NoReturnValue())
            msg ("calls: " + game.calls)
            """);

        var output = driver.StartOutput;
        output.ShouldContain(line => line.Contains("calls: 1"));
        output.Count(line => line.Contains("Function did not return a value")).ShouldBe(1);
    }
}
